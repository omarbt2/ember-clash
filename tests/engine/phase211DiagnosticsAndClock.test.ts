import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  arenaRegistry,
  createEmptyFighterInputFrame,
  FixedStepClock,
  Match,
  SIMULATION_CONFIG,
} from '../../src/engine/index.ts';
import { computeCroppedBlitRect } from '../../src/web/arenaBlitMath.ts';
import { DynamicCamera } from '../../src/web/camera.ts';
import {
  ISOLATION_MODES,
  normalizeInputTimestamp,
  PerformanceMonitor,
  RAF_RING_CAPACITY,
} from '../../src/web/perfDiagnostics.ts';

describe('Phase 2.1.1: Profiler Audit, FixedStepClock Backlog & Viewport-Cropped Arena Math', () => {
  it('separates clamped deltas, float epsilon, and true dropped ticks in FixedStepClock (including 77.7ms stalls)', () => {
    const clock = new FixedStepClock({
      ...SIMULATION_CONFIG,
      vsyncSnapToleranceSeconds: 0.0012,
    });

    // Exact 4-tick boundary (66.6667ms) must NOT falsely report droppedAccumulator from IEEE-754 noise
    const boundaryTicks = clock.advance(1 / 15, () => {});
    assert.equal(boundaryTicks, 4);
    assert.equal(clock.wasLastDeltaClamped, false);
    assert.equal(clock.droppedAccumulatorOnLastAdvance, false);
    assert.equal(clock.droppedSimulationSecondsOnLastAdvance, 0);
    assert.equal(clock.skippedSimTicksOnLastAdvance, 0);
    assert.equal(clock.vsyncSnappedOnLastAdvance, false);

    // Simulate 77.70ms frames from the browser report:
    // Proof that vsyncSnapToleranceSeconds does NOT trigger at 77.7ms, and clamp excess (~11.03ms) is tracked cleanly.
    const stallTicks = clock.advance(0.0777, () => {});
    assert.equal(stallTicks, 4);
    assert.equal(clock.vsyncSnappedOnLastAdvance, false);
    assert.equal(clock.wasLastDeltaClamped, true);
    assert.equal(clock.droppedAccumulatorOnLastAdvance, false);
    assert.ok(
      Math.abs(clock.clampedExcessSecondsOnLastAdvance - (0.0777 - 1 / 15)) < 1e-6,
      'Expected ~11.03ms clamped excess on 77.7ms frame'
    );

    // Big spike (250ms): skips whole simulation ticks and reports dropped time cleanly
    const bigTicks = clock.advance(0.25, () => {});
    assert.equal(bigTicks, 4);
    assert.ok(clock.skippedSimTicksOnLastAdvance >= 10);
    assert.ok(clock.droppedSimulationSecondsOnLastAdvance > 0.18);

    // Tighter maxSimTicksPerFrame=2 with 60ms delta genuinely discards leftover accumulator (>1e-6)
    const tightClock = new FixedStepClock({
      ...SIMULATION_CONFIG,
      maxSimTicksPerFrame: 2,
      vsyncSnapToleranceSeconds: 0.0012,
    });
    const tightTicks = tightClock.advance(0.06, () => {});
    assert.equal(tightTicks, 2);
    assert.equal(tightClock.droppedAccumulatorOnLastAdvance, true);
    assert.ok(tightClock.droppedAccumulatorSecondsOnLastAdvance > 0.025);
    assert.ok(tightClock.skippedSimTicksOnLastAdvance >= 1);
  });

  it('maintains 600-sample rAF window, 10 stage timings, clean reset, and input timestamp validation', () => {
    const perf = new PerformanceMonitor(false);
    assert.equal(RAF_RING_CAPACITY, 600);
    assert.deepEqual(ISOLATION_MODES, ['normal', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);

    // Inject an 8270ms tab-switch spike in frame 0, then flush 600 clean 16.67ms frames
    perf.recordFrame({
      frameDeltaMs: 8270.5,
      simTicks: 4,
      workMs: 2.0,
      renderMs: 3.0,
      alpha: 1,
      wasClamped: true,
      droppedAccumulator: true,
      droppedSimMs: 8203.8,
      skippedSimTicks: 492,
      renderDoneMs: 8275,
      outsideCallbackGapMs: 8265.5,
      totalCallbackMs: 5.0,
    });

    for (let i = 0; i < 600; i++) {
      perf.recordFrame({
        frameDeltaMs: 16.6667,
        simTicks: 1,
        workMs: 0.4,
        renderMs: 1.2,
        alpha: 1,
        wasClamped: false,
        droppedAccumulator: false,
        droppedSimMs: 0,
        skippedSimTicks: 0,
        pendingBacklogMs: 0.1,
        vsyncSnapped: false,
        renderDoneMs: 9000 + i * 16.6667,
        outsideCallbackGapMs: 15.0,
        totalCallbackMs: 1.6667,
        inputPollMs: 0.05,
        menuUpdateMs: 0.02,
        simStepMs: 0.25,
        cameraUpdateMs: 0.03,
        particleUpdateMs: 0.05,
        arenaDrawMs: 0.85,
        fighterDrawMs: 0.35,
        hudDrawMs: 0.06,
        menuDrawMs: 0,
        perfOverlayMs: 0.01,
        isGameplayActive: true,
      });
    }

    const windowed = perf.snapshot();
    assert.equal(windowed.frameStats.sampleCount, 600);
    assert.ok(windowed.frameStats.maxFrameMs < 17, 'Stale 8270ms spike must age out of 600-sample window');
    assert.equal(windowed.clampedFrames, 0, 'Windowed clamp counter must reflect active 600 frames');
    assert.equal(windowed.droppedSimMs, 0);
    assert.equal(windowed.skippedSimTicks, 0);
    assert.ok(windowed.totalClampedSinceReset === 1, 'Cumulative-since-reset preserves total separately');
    assert.ok(Math.abs(windowed.stages.canvasRenderMs - 1.2) < 1e-6);
    assert.ok(Math.abs(windowed.stages.outsideCallbackGapMs - 15.0) < 1e-6);
    assert.ok(Math.abs(windowed.frameStats.renderFps - 60) < 0.2);

    // Explicit reset clears both window and cumulative counters
    perf.reset();
    const afterReset = perf.snapshot();
    assert.equal(afterReset.frameStats.sampleCount, 0);
    assert.equal(afterReset.frameStats.maxFrameMs, 0);
    assert.equal(afterReset.totalFramesSinceReset, 0);
    assert.equal(afterReset.totalClampedSinceReset, 0);
    assert.equal(afterReset.resetCount, 1);

    // Input timestamp normalization rejects epoch-origin mismatches or negative values
    assert.equal(normalizeInputTimestamp(1700000000000, 1200), 1200);
    assert.equal(normalizeInputTimestamp(1500, 1200), 1200);
    assert.equal(normalizeInputTimestamp(-5, 1200), 1200);
    assert.equal(normalizeInputTimestamp(1194.5, 1200), 1194.5);

    // Paused menu frames must not pollute gameplay end-to-end input latency
    perf.recordInputEvent(100);
    perf.recordFrame({
      frameDeltaMs: 16.67,
      simTicks: 0,
      workMs: 0.2,
      renderMs: 0.8,
      alpha: 1,
      wasClamped: false,
      droppedAccumulator: false,
      renderDoneMs: 500,
      isGameplayActive: false,
    });
    assert.equal(perf.snapshot().lastInputToRenderMs, null);
  });

  it('computes strictly valid viewport-cropped offscreen blit rects across all 4 arenas and camera zooms', () => {
    const layerX = -320;
    const layerY = -260;
    const layerW = 1960;
    const layerH = 1240;

    for (const def of arenaRegistry.list()) {
      const cam = new DynamicCamera(def.world);
      // Extreme zoom-in and extreme zoom-out cases
      const rects = [
        { x: 0, y: 0, w: 1280, h: 720 },
        { x: 240, y: 120, w: 1280 / 1.32, h: 720 / 1.32 },
        { x: -120, y: -80, w: 1280 / 0.8, h: 720 / 0.8 },
        { x: cam.state.x, y: cam.state.y, w: cam.state.visibleWidth, h: cam.state.visibleHeight },
      ];
      for (const r of rects) {
        const blit = computeCroppedBlitRect(layerX, layerY, layerW, layerH, r.x, r.y, r.w, r.h);
        assert.ok(blit !== null, `Expected visible blit rect on ${def.id}`);
        assert.ok(blit.sx >= 0 && blit.sy >= 0);
        assert.ok(blit.sx + blit.sw <= layerW);
        assert.ok(blit.sy + blit.sh <= layerH);
        assert.ok(blit.sw > 0 && blit.sh > 0);
      }
    }

    // Offscreen platform completely outside camera returns null (culled)
    assert.equal(computeCroppedBlitRect(2000, 100, 200, 30, 0, 0, 1280, 720), null);
  });

  it('keeps active 600-tick match determinism untouched after Phase 2.1.1 changes', () => {
    const m1 = new Match('cat_01', 'cat_03', 'hard', 'cpu', { arenaId: 'ember_citadel' });
    const m2 = new Match('cat_01', 'cat_03', 'hard', 'cpu', { arenaId: 'ember_citadel' });
    m1.forceLiveForTest();
    m2.forceLiveForTest();
    const empty = createEmptyFighterInputFrame();
    for (let t = 0; t < 600; t++) {
      m1.stepWithFrames([empty, empty]);
      m2.stepWithFrames([empty, empty]);
    }
    assert.equal(m1.stateHash(), m2.stateHash());
  });
});
