import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  arenaRegistry,
  createEmptyFighterInputFrame,
  DEFAULT_SELECT_ARENA_ID,
  Match,
} from '../../src/engine/index.ts';
import {
  getArenaSelectList,
  resolveArenaSelectIndex,
  stepArenaSelect,
} from '../../src/web/arenaSelectState.ts';
import { DynamicCamera } from '../../src/web/camera.ts';

describe('Phase 2E/2H: Arena Select Navigation, Confirmation & Render-Detached Determinism', () => {
  it('defaults Arena Select to Obsidian Bridge and exposes all four stages with metadata', () => {
    const arenas = getArenaSelectList();
    assert.equal(arenas.length, 4);
    const defaultIdx = resolveArenaSelectIndex(undefined);
    assert.equal(arenas[defaultIdx].id, DEFAULT_SELECT_ARENA_ID);
    assert.equal(arenas[defaultIdx].id, 'obsidian_bridge');

    for (const a of arenas) {
      assert.ok(a.name.length > 0);
      assert.ok(a.description.length > 0);
      assert.ok(a.subtitle.length > 0);
    }
  });

  it('supports 2x2 grid navigation without accidentally confirming a match and initializes Match on confirm', () => {
    const idle = { left: false, right: false, up: false, down: false, confirm: false, cancel: false };
    let idx = resolveArenaSelectIndex('obsidian_bridge');

    // Navigate right (0 -> 1: Ember Citadel)
    const step1 = stepArenaSelect(idx, { ...idle, right: true });
    assert.equal(step1.moved, true);
    assert.equal(step1.confirmed, false);
    assert.equal(step1.arenaId, 'ember_citadel');
    idx = step1.selectedIndex;

    // Navigate down (1 -> 3: Sky Spire) — even if confirm is held on same tick, navigation wins!
    const step2 = stepArenaSelect(idx, { ...idle, down: true, confirm: true });
    assert.equal(step2.moved, true);
    assert.equal(step2.confirmed, false, 'Directional navigation must never accidentally start a match');
    assert.equal(step2.arenaId, 'sky_spire');
    idx = step2.selectedIndex;

    // Navigate left (3 -> 2: Moonlit Rooftops)
    const step3 = stepArenaSelect(idx, { ...idle, left: true });
    assert.equal(step3.moved, true);
    assert.equal(step3.arenaId, 'moonlit_rooftops');
    idx = step3.selectedIndex;

    // Cancel returns cleanly without starting a match
    const cancelStep = stepArenaSelect(idx, { ...idle, cancel: true });
    assert.equal(cancelStep.cancelled, true);
    assert.equal(cancelStep.confirmed, false);
    assert.equal(cancelStep.arenaId, 'moonlit_rooftops');

    // Explicit confirm starts Match with exact Moonlit Rooftops geometry
    const confirmStep = stepArenaSelect(idx, { ...idle, confirm: true });
    assert.equal(confirmStep.confirmed, true);
    assert.equal(confirmStep.arenaId, 'moonlit_rooftops');

    const match = new Match('cat_01', 'cat_03', 'standard', 'cpu', { arenaId: confirmStep.arenaId });
    const expected = arenaRegistry.get('moonlit_rooftops');
    assert.equal(match.arenaId, 'moonlit_rooftops');
    assert.deepEqual(match.arena.mainFloor?.aabb, expected.mainPlatform.aabb);
    assert.equal(match.arena.platforms.length, 1 + expected.elevatedPlatforms.length);
  });

  it('maintains identical deterministic stateHash across all four arenas regardless of camera updates', () => {
    const empty = createEmptyFighterInputFrame();
    for (const arenaDef of getArenaSelectList()) {
      const mPlain = new Match('cat_01', 'cat_02', 'standard', 'cpu', { arenaId: arenaDef.id });
      const mWithCam = new Match('cat_01', 'cat_02', 'standard', 'cpu', { arenaId: arenaDef.id });
      mPlain.forceLiveForTest();
      mWithCam.forceLiveForTest();

      const cam = new DynamicCamera(mWithCam.arena.world);
      for (let t = 0; t < 180; t++) {
        mPlain.stepWithFrames([empty, empty]);
        mWithCam.stepWithFrames([empty, empty]);
        cam.update({
          fighters: mWithCam.fighters,
          bounds: mWithCam.arena.cameraBounds,
          world: mWithCam.arena.world,
          activeMatch: true,
        });
      }

      assert.equal(
        mWithCam.stateHash(),
        mPlain.stateHash(),
        `${arenaDef.id}: camera updates must never drift simulation determinism`
      );
    }
  });
});
