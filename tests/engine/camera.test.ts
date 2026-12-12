import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createEmptyFighterInputFrame,
  EMBER_CITADEL_ARENA,
  Match,
  SKY_SPIRE_ARENA,
} from '../../src/engine/index.ts';
import {
  DEFAULT_CAMERA_CONFIG,
  DynamicCamera,
  type CameraFighterTarget,
} from '../../src/web/camera.ts';

function isPointVisible(cam: DynamicCamera, x: number, y: number): boolean {
  const s = cam.state;
  return (
    x >= s.x - 1 &&
    x <= s.x + s.visibleWidth + 1 &&
    y >= s.y - 1 &&
    y <= s.y + s.visibleHeight + 1
  );
}

describe('Phase 2D/2G: Dynamic Camera Tracking, Zoom, Bounds & Edge Cases', () => {
  it('tracks the midpoint smoothly and zooms in when fighters stand close together', () => {
    const arena = EMBER_CITADEL_ARENA;
    const cam = new DynamicCamera(arena.world);
    const closeFighters: CameraFighterTarget[] = [
      { body: { x: 600, y: 576, w: 48, h: 64 }, dead: false },
      { body: { x: 660, y: 576, w: 48, h: 64 }, dead: false },
    ];

    const initialZoom = cam.state.zoom;
    for (let i = 0; i < 60; i++) {
      cam.update({
        fighters: closeFighters,
        bounds: arena.cameraBounds,
        world: arena.world,
        activeMatch: true,
      });
    }

    assert.ok(cam.state.zoom > initialZoom + 0.15, 'Camera should smoothly zoom in when fighters are close');
    assert.ok(
      cam.state.zoom <= arena.cameraBounds.maxZoom + 1e-6,
      'Zoom must respect arena maxZoom clamp'
    );
    assert.ok(
      Math.abs(cam.state.centerX - 654) < 20,
      'Camera centerX should converge near fighter midpoint'
    );
    assert.equal(isPointVisible(cam, 624, 608), true);
    assert.equal(isPointVisible(cam, 684, 608), true);
  });

  it('zooms out smoothly when fighters separate to opposite sides and keeps both visible', () => {
    const arena = EMBER_CITADEL_ARENA;
    const cam = new DynamicCamera(arena.world);

    // Start zoomed in on close fighters
    const close: CameraFighterTarget[] = [
      { body: { x: 600, y: 576, w: 48, h: 64 }, dead: false },
      { body: { x: 640, y: 576, w: 48, h: 64 }, dead: false },
    ];
    cam.snapTo({ fighters: close, bounds: arena.cameraBounds, world: arena.world, activeMatch: true });
    const zoomedInScale = cam.state.zoom;

    // Move fighters to opposite stage ends
    const far: CameraFighterTarget[] = [
      { body: { x: 160, y: 576, w: 48, h: 64 }, dead: false },
      { body: { x: 1070, y: 576, w: 48, h: 64 }, dead: false },
    ];

    let maxSingleTickZoomDelta = 0;
    let prevZoom = cam.state.zoom;
    for (let i = 0; i < 80; i++) {
      cam.update({ fighters: far, bounds: arena.cameraBounds, world: arena.world, activeMatch: true });
      const delta = Math.abs(cam.state.zoom - prevZoom);
      if (delta > maxSingleTickZoomDelta) maxSingleTickZoomDelta = delta;
      prevZoom = cam.state.zoom;
    }

    assert.ok(cam.state.zoom < zoomedInScale - 0.2, 'Camera must zoom out as distance grows');
    assert.ok(
      cam.state.zoom >= arena.cameraBounds.minZoom - 1e-6,
      'Camera zoom must never drop below arena minZoom'
    );
    assert.ok(
      maxSingleTickZoomDelta <= DEFAULT_CAMERA_CONFIG.maxZoomDeltaPerTick + 1e-6,
      'Zoom transitions must be smooth without abrupt snaps'
    );
    assert.equal(isPointVisible(cam, 184, 608), true, 'Left fighter must remain visible');
    assert.equal(isPointVisible(cam, 1094, 608), true, 'Right fighter must remain visible');
  });

  it('respects arena camera bounds near blast zones and frames high vertical action on Sky Spire', () => {
    const spire = SKY_SPIRE_ARENA;
    const cam = new DynamicCamera(spire.world);

    // Fighter 1 on top crown perch (y=276), Fighter 2 on main floor (y=644)
    const verticalFighters: CameraFighterTarget[] = [
      { body: { x: 616, y: 212, w: 48, h: 64 }, dead: false },
      { body: { x: 616, y: 580, w: 48, h: 64 }, dead: false },
    ];

    for (let i = 0; i < 80; i++) {
      cam.update({
        fighters: verticalFighters,
        bounds: spire.cameraBounds,
        world: spire.world,
        activeMatch: true,
      });
    }

    assert.equal(isPointVisible(cam, 640, 212), true, 'High crown fighter must remain framed');
    assert.equal(isPointVisible(cam, 640, 644), true, 'Main plinth fighter must remain framed');
    assert.ok(cam.state.x >= spire.cameraBounds.minX - 1e-6, 'Left view edge must respect cameraBounds.minX');
    assert.ok(
      cam.state.x + cam.state.visibleWidth <= spire.cameraBounds.maxX + 1e-6,
      'Right view edge must respect cameraBounds.maxX'
    );
    assert.ok(cam.state.y >= spire.cameraBounds.minY - 1e-6, 'Top view edge must respect cameraBounds.minY');
    assert.ok(
      cam.state.y + cam.state.visibleHeight <= spire.cameraBounds.maxY + 1e-6,
      'Bottom view edge must respect cameraBounds.maxY'
    );

    // Off-stage fighter near right blast zone must NOT pull viewport outside cameraBounds
    const offStageFighters: CameraFighterTarget[] = [
      { body: { x: 700, y: 580, w: 48, h: 64 }, dead: false },
      { body: { x: 1490, y: 840, w: 48, h: 64 }, dead: false },
    ];
    for (let i = 0; i < 80; i++) {
      cam.update({
        fighters: offStageFighters,
        bounds: spire.cameraBounds,
        world: spire.world,
        activeMatch: true,
      });
    }
    assert.ok(cam.state.x + cam.state.visibleWidth <= spire.cameraBounds.maxX + 1e-6);
    assert.ok(cam.state.y + cam.state.visibleHeight <= spire.cameraBounds.maxY + 1e-6);
  });

  it('handles KO/respawn and menu-to-play transitions smoothly without modifying engine stateHash', () => {
    const matchA = new Match('cat_01', 'cat_02', 'standard', 'cpu', { arenaId: 'obsidian_bridge' });
    const matchB = new Match('cat_01', 'cat_02', 'standard', 'cpu', { arenaId: 'obsidian_bridge' });
    matchA.forceLiveForTest();
    matchB.forceLiveForTest();

    const cam = new DynamicCamera(matchA.arena.world);
    const empty = createEmptyFighterInputFrame();

    // Start in menu overview, then transition to live play, then KO + respawn P2
    cam.update({
      fighters: matchA.fighters,
      bounds: matchA.arena.cameraBounds,
      world: matchA.arena.world,
      activeMatch: false,
    });

    for (let t = 0; t < 120; t++) {
      matchA.stepWithFrames([empty, empty]);
      matchB.stepWithFrames([empty, empty]);

      if (t === 40) {
        matchA.fighters[1].body.y = matchA.arena.blastZones.bottom + 40;
        matchB.fighters[1].body.y = matchB.arena.blastZones.bottom + 40;
      }

      const prevX = cam.state.centerX;
      const prevY = cam.state.centerY;
      cam.update({
        fighters: matchA.fighters,
        bounds: matchA.arena.cameraBounds,
        world: matchA.arena.world,
        activeMatch: true,
      });

      // Verify smooth non-teleporting camera movement during KO/respawn
      assert.ok(
        Math.hypot(cam.state.centerX - prevX, cam.state.centerY - prevY) < 90,
        `Camera jumped abruptly on tick ${t}`
      );
      assert.ok(Number.isFinite(cam.state.centerX) && Number.isFinite(cam.state.zoom));

      // Crucial determinism guarantee: running camera on matchA never mutates engine state
      assert.equal(
        matchA.stateHash(),
        matchB.stateHash(),
        `Camera update altered deterministic match stateHash at tick ${t}`
      );
    }
  });
});
