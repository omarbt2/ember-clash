import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  arenaRegistry,
  AttackId,
  createEmptyCombatIntent,
  createEmptyFighterInputFrame,
  createEmptyPlayerIntent,
  EMBER_CITADEL_ARENA,
  FighterState,
  FixedStepClock,
  Match,
  MOVEMENT_CONFIG,
  PHYSICS_CONFIG,
  SIMULATION_CONFIG,
} from '../../src/engine/index.ts';
import {
  DEFAULT_CAMERA_CONFIG,
  DynamicCamera,
  type CameraFighterTarget,
} from '../../src/web/camera.ts';
import { PerformanceMonitor } from '../../src/web/perfDiagnostics.ts';

describe('Phase 2.1: Loop Cadence, Performance Diagnostics, Input & Camera Responsiveness', () => {
  it('absorbs 60 Hz rAF jitter without cadence stutter while keeping exact long-term 60 Hz rate', () => {
    const clock = new FixedStepClock({
      ...SIMULATION_CONFIG,
      vsyncSnapToleranceSeconds: 0.0012,
    });

    // Simulate 10 seconds (600 frames) of alternating 16.3ms / 17.0333ms 60 Hz jitter
    let totalTicks = 0;
    let zeroTickFrames = 0;
    let multiTickFrames = 0;

    for (let i = 0; i < 600; i++) {
      const dt = i % 2 === 0 ? 0.0163 : 1 / 30 - 0.0163;
      const ticks = clock.advance(dt, () => {
        totalTicks += 1;
      });
      if (ticks === 0) zeroTickFrames += 1;
      if (ticks > 1) multiTickFrames += 1;
    }

    assert.equal(totalTicks, 600, 'Expected exact 600 sim ticks over 10.0s');
    assert.equal(zeroTickFrames, 0, 'Expected zero 0-tick stutter frames at jittery 60 Hz');
    assert.equal(multiTickFrames, 0, 'Expected zero 2-tick catch-up spikes at jittery 60 Hz');
    assert.equal(clock.isVsyncLocked60Hz, true);
  });

  it('supports high-refresh 120 Hz fractional accumulator interpolation without snapping 8.33ms frames', () => {
    const clock = new FixedStepClock({
      ...SIMULATION_CONFIG,
      vsyncSnapToleranceSeconds: 0.0012,
    });

    const alphas: number[] = [];
    let totalTicks = 0;
    for (let i = 0; i < 120; i++) {
      clock.advance(1 / 120, () => {
        totalTicks += 1;
      });
      alphas.push(clock.interpolationAlpha);
    }

    assert.equal(totalTicks, 60, '120 frames at 120 Hz = 1.0s -> exactly 60 sim ticks');
    assert.equal(clock.isVsyncLocked60Hz, false);
    assert.ok(
      alphas.some((a) => a > 0.45 && a < 0.55),
      'Expected ~0.5 fractional interpolation alpha on alternating 120 Hz frames'
    );
  });

  it('clamps background-tab frame spikes cleanly and records clamped/dropped diagnostics', () => {
    const clock = new FixedStepClock({
      ...SIMULATION_CONFIG,
      vsyncSnapToleranceSeconds: 0.0012,
    });
    const perf = new PerformanceMonitor(false);
    assert.equal(perf.enabled, false, 'Diagnostics overlay must be hidden by default');

    // Simulate 1.5s background tab stall followed by normal 60 Hz frames
    let ticks = 0;
    ticks = clock.advance(1.5, () => {});
    perf.recordFrame({
      frameDeltaMs: 1500,
      simTicks: ticks,
      workMs: 1.2,
      renderMs: 0.8,
      alpha: clock.interpolationAlpha,
      wasClamped: clock.wasLastDeltaClamped,
      droppedAccumulator: clock.droppedAccumulatorOnLastAdvance,
      renderDoneMs: 1502,
    });

    assert.ok(ticks <= SIMULATION_CONFIG.maxSimTicksPerFrame);
    assert.equal(clock.wasLastDeltaClamped, true);

    // Subsequent normal frame must execute normally without backlog burst
    const nextTicks = clock.advance(1 / 60, () => {});
    assert.equal(nextTicks, 1);

    perf.recordInputEvent(1600);
    perf.markInputConsumedInTick(1602.5);
    perf.recordFrame({
      frameDeltaMs: 16.67,
      simTicks: nextTicks,
      workMs: 0.6,
      renderMs: 0.7,
      alpha: 1,
      wasClamped: clock.wasLastDeltaClamped,
      droppedAccumulator: clock.droppedAccumulatorOnLastAdvance,
      renderDoneMs: 1604,
    });

    const snap = perf.snapshot();
    assert.equal(snap.frameStats.sampleCount, 2);
    assert.equal(snap.clampedFrames, 1);
    assert.equal(snap.lastInputToTickMs, 2.5);
    assert.equal(snap.lastInputToRenderMs, 4);
    assert.ok(snap.frameStats.maxFrameMs >= 1500);
    assert.ok(snap.frameStats.medianFrameMs > 0);
    assert.ok(snap.frameStats.p95FrameMs >= snap.frameStats.medianFrameMs);
  });

  it('turns facing on frame 1 for same-tick turnaround attacks and honors 4-frame attack buffer without altering speeds', () => {
    const match = new Match('cat_01', 'cat_02', 'standard', 'local2p');
    match.forceLiveForTest();
    const p1 = match.fighters[0];
    assert.equal(p1.facing, 1);

    // Same tick: press Left + Forward Tilt -> must turn left (-1) BEFORE attack starts!
    const turnaroundFtilt = createEmptyFighterInputFrame();
    turnaroundFtilt.motion.moveLeft = true;
    turnaroundFtilt.combat.ftiltPressed = true;
    const empty = createEmptyFighterInputFrame();

    match.stepWithFrames([turnaroundFtilt, empty]);
    assert.equal(p1.state, FighterState.Attacking);
    assert.equal(p1.currentAttackId, AttackId.ForwardTilt);
    assert.equal(p1.facing, -1, 'Turnaround tilt must face pressed direction on frame 1');

    // Attack pressed 2 frames before Landing lag ends must trigger via 4-frame attack buffer
    match.reset();
    match.forceLiveForTest();
    const f = match.fighters[0];
    f.state = FighterState.Landing;
    f.landingLagFrames = 3;

    const jab = createEmptyFighterInputFrame();
    jab.combat.jabPressed = true;
    match.stepWithFrames([jab, empty]); // remaining lag: 2
    match.stepWithFrames([empty, empty]); // remaining lag: 1
    match.stepWithFrames([empty, empty]); // landing lag finishes -> buffered jab triggers!

    assert.equal(f.state, FighterState.Attacking);
    assert.equal(f.currentAttackId, AttackId.Jab, 'Buffered jab during final 2f of landing lag must trigger');

    // Verify applyHit clears attack buffer so stunned fighters never fire stale pre-hit attacks
    f.state = FighterState.Landing;
    f.landingLagFrames = 4;
    match.stepWithFrames([jab, empty]);
    f.applyHit(5, { x: 2, y: -3 }, 10);
    assert.equal(f.attackBufferFrames, 0);
    assert.equal(f.bufferedAttackId, AttackId.None);

    // Verify core movement speeds remain unchanged
    assert.equal(PHYSICS_CONFIG.walkSpeed, 6.0);
    assert.equal(MOVEMENT_CONFIG.groundRunSpeed, 8.4);
  });

  it('improves camera convergence responsiveness and interpolates sub-frame views without mutating engine state', () => {
    const arena = EMBER_CITADEL_ARENA;
    const cam = new DynamicCamera(arena.world);

    const close: CameraFighterTarget[] = [
      { body: { x: 600, y: 576, w: 48, h: 64 }, dead: false },
      { body: { x: 640, y: 576, w: 48, h: 64 }, dead: false },
    ];
    cam.snapTo({ fighters: close, bounds: arena.cameraBounds, world: arena.world, activeMatch: true });
    const startZoom = cam.state.zoom;

    const far: CameraFighterTarget[] = [
      { body: { x: 200, y: 576, w: 48, h: 64 }, dead: false },
      { body: { x: 1000, y: 576, w: 48, h: 64 }, dead: false },
    ];

    cam.update({ fighters: far, bounds: arena.cameraBounds, world: arena.world, activeMatch: true });
    const targetZoom = cam.state.targetZoom;
    let ticksTo90Zoom = 1;
    for (let i = 2; i <= 40; i++) {
      cam.update({ fighters: far, bounds: arena.cameraBounds, world: arena.world, activeMatch: true });
      if (Math.abs(cam.state.zoom - targetZoom) <= Math.abs(startZoom - targetZoom) * 0.1) {
        ticksTo90Zoom = i;
        break;
      }
    }

    assert.ok(
      ticksTo90Zoom <= 15,
      `Expected crisp camera 90% zoom convergence in <= 15 ticks (got ${ticksTo90Zoom})`
    );
    assert.ok(DEFAULT_CAMERA_CONFIG.positionSmooth >= 0.22);

    // Sub-frame interpolation strictly lies between prevState and state
    const midView = cam.getInterpolatedView(0.5);
    assert.ok(
      midView.zoom >= Math.min(cam.state.prevZoom, cam.state.zoom) - 1e-9 &&
        midView.zoom <= Math.max(cam.state.prevZoom, cam.state.zoom) + 1e-9
    );

    // Render camera + interpolation never mutates deterministic simulation stateHash()
    const m1 = new Match('cat_01', 'cat_02', 'standard', 'cpu', { arenaId: 'sky_spire' });
    const m2 = new Match('cat_01', 'cat_02', 'standard', 'cpu', { arenaId: 'sky_spire' });
    m1.forceLiveForTest();
    m2.forceLiveForTest();
    const c = new DynamicCamera(m1.arena.world);
    const moveRight = {
      motion: { ...createEmptyPlayerIntent(), moveRight: true },
      combat: createEmptyCombatIntent(),
    };
    for (let t = 0; t < 45; t++) {
      m1.stepWithFrames([moveRight, createEmptyFighterInputFrame()]);
      m2.stepWithFrames([moveRight, createEmptyFighterInputFrame()]);
      c.update({
        fighters: m1.fighters,
        bounds: m1.arena.cameraBounds,
        world: m1.arena.world,
        activeMatch: true,
      });
      c.getInterpolatedView(0.5);
      assert.equal(m1.stateHash(), m2.stateHash());
    }
  });

  it('preserves authoritative geometry across all four visually upgraded arenas', () => {
    const expectedIds = ['obsidian_bridge', 'ember_citadel', 'moonlit_rooftops', 'sky_spire'];
    assert.deepEqual(arenaRegistry.ids(), expectedIds);
    assert.equal(arenaRegistry.get('ember_citadel').mainPlatform.aabb.w, 1000);
    assert.equal(arenaRegistry.get('obsidian_bridge').mainPlatform.aabb.w, 1080);
    assert.equal(arenaRegistry.get('moonlit_rooftops').elevatedPlatforms.length, 2);
    assert.equal(arenaRegistry.get('sky_spire').elevatedPlatforms.length, 4);
  });
});
