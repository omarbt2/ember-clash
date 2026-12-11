import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  Arena,
  COMBAT_CONFIG,
  createEmptyCombatIntent,
  createEmptyFighterInputFrame,
  createEmptyPlayerIntent,
  Fighter,
  Match,
  MatchPhase,
  SIMULATION_CONFIG,
} from '../../src/engine/index.ts';

describe('Phase 1C/1D: Arena Collision, One-Way Platforms, Drop-Through & Blast Zones', () => {
  it('fixes the C++ horizontal solid-wall velocity clamping bug on both left and right sides', () => {
    const arena = new Arena();
    const main = arena.mainFloor!;

    // Left wall impact: moving right (vx > 0) into main floor's left face must clamp vx to 0
    const bodyLeft = { x: main.aabb.x - 42, y: main.aabb.y + 16, w: 48, h: 64 };
    const prevLeft = { x: main.aabb.x - 50, y: main.aabb.y + 16, w: 48, h: 64 };
    const velLeft = { x: 8, y: 0 };
    const resLeft = arena.resolveCollision(bodyLeft, velLeft, prevLeft, 0);
    assert.equal(bodyLeft.x, main.aabb.x - bodyLeft.w);
    assert.equal(velLeft.x, 0);
    assert.equal(resLeft.hitWall, 1);

    // Right wall impact: moving left (vx < 0) into main floor's right face must clamp vx to 0
    const bodyRight = { x: main.aabb.x + main.aabb.w - 6, y: main.aabb.y + 16, w: 48, h: 64 };
    const prevRight = { x: main.aabb.x + main.aabb.w + 2, y: main.aabb.y + 16, w: 48, h: 64 };
    const velRight = { x: -8, y: 0 };
    const resRight = arena.resolveCollision(bodyRight, velRight, prevRight, 0);
    assert.equal(bodyRight.x, main.aabb.x + main.aabb.w);
    assert.equal(velRight.x, 0);
    assert.equal(resRight.hitWall, -1);

    // Fallback overlap case (no swept clearance): moving away from wall must NOT be zeroed
    const overlapRight = { x: main.aabb.x + main.aabb.w - 4, y: main.aabb.y + 16, w: 48, h: 64 };
    const velAway = { x: 5, y: 0 };
    arena.resolveCollision(overlapRight, velAway, overlapRight, 0);
    assert.equal(overlapRight.x, main.aabb.x + main.aabb.w);
    assert.equal(velAway.x, 5, 'Velocity moving away from right wall must be preserved');
  });

  it('allows jumping through one-way platforms from underneath and lands stably at varied horizontal speeds', () => {
    const arena = new Arena();
    const oneWay = arena.platforms.find((p) => p.oneWay)!;
    assert.ok(oneWay, 'Expected at least one elevated one-way platform');

    // Jump upward from directly underneath the one-way platform -> must pass cleanly through
    const jumper = new Fighter(0, 'cat_01', arena);
    jumper.body.x = oneWay.aabb.x + 80;
    jumper.body.y = oneWay.aabb.y + oneWay.aabb.h + 6;
    jumper.grounded = false;
    jumper.velocity = { x: 0, y: -14 };

    let roseAbovePlatform = false;
    for (let i = 0; i < 20; i++) {
      jumper.update({ ...createEmptyPlayerIntent(), jumpHeld: true }, createEmptyCombatIntent(), arena);
      if (jumper.body.y + jumper.body.h < oneWay.aabb.y) {
        roseAbovePlatform = true;
        break;
      }
    }
    assert.equal(roseAbovePlatform, true, 'Fighter must pass cleanly up through one-way platform');

    // Now land back down on top across slow, medium, and fast horizontal speeds
    for (const vx of [0, 5, 12]) {
      const lander = new Fighter(0, 'cat_01', arena);
      lander.grounded = false;
      lander.coyoteFrames = 0;
      lander.body.x = oneWay.aabb.x + 12;
      lander.body.y = oneWay.aabb.y - lander.body.h - 16;
      lander.velocity = { x: vx, y: 7 };

      let landedOnOneWay = false;
      for (let i = 0; i < 8; i++) {
        lander.update(createEmptyPlayerIntent(), createEmptyCombatIntent(), arena);
        if (lander.grounded && lander.onOneWayPlatform) {
          landedOnOneWay = true;
          assert.equal(lander.body.y, oneWay.aabb.y - lander.body.h);
          break;
        }
      }
      assert.equal(landedOnOneWay, true, `Expected stable one-way landing at vx=${vx}`);
    }
  });

  it('supports intentional one-way drop-through without accidental drop while holding fast-fall', () => {
    const arena = new Arena();
    const oneWay = arena.platforms.find((p) => p.oneWay)!;
    const f = new Fighter(0, 'cat_01', arena);

    // 1) Falling while continuously holding fastFallHeld must LAND safely on top (no accidental drop!)
    f.grounded = false;
    f.coyoteFrames = 0;
    f.body.x = oneWay.aabb.x + 80;
    f.body.y = oneWay.aabb.y - f.body.h - 24;
    f.velocity = { x: 0, y: 6 };

    for (let i = 0; i < 10; i++) {
      f.update({ ...createEmptyPlayerIntent(), fastFallHeld: true }, createEmptyCombatIntent(), arena);
    }
    assert.equal(f.grounded, true, 'Holding fast-fall while landing must not drop through accidentally');
    assert.equal(f.onOneWayPlatform, true);
    assert.equal(f.body.y, oneWay.aabb.y - f.body.h);

    // 2) Intentional downPressed while standing on one-way platform drops smoothly through to main floor
    f.update({ ...createEmptyPlayerIntent(), downPressed: true }, createEmptyCombatIntent(), arena);
    assert.equal(f.grounded, false);
    assert.ok(f.dropThroughFrames > 0);

    for (let i = 0; i < 30; i++) {
      f.update(createEmptyPlayerIntent(), createEmptyCombatIntent(), arena);
    }
    assert.equal(f.grounded, true);
    assert.equal(f.onOneWayPlatform, false);
    assert.equal(f.body.y, arena.mainFloor!.aabb.y - f.body.h);
  });

  it('detects all 4 blast zones (left, right, top, bottom), decrements stocks, respawns safely with invuln, and ends match at 0 stocks', () => {
    const match = new Match('cat_01', 'cat_02', 'standard', 'local2p');
    match.forceLiveForTest();
    const empty = createEmptyFighterInputFrame();

    // Check all 4 blast zones directly on Arena
    assert.equal(match.arena.isOutOfBlastZones({ x: -400, y: 300, w: 48, h: 64 }), 'left');
    assert.equal(match.arena.isOutOfBlastZones({ x: 1700, y: 300, w: 48, h: 64 }), 'right');
    assert.equal(match.arena.isOutOfBlastZones({ x: 600, y: -400, w: 48, h: 64 }), 'top');
    assert.equal(match.arena.isOutOfBlastZones({ x: 600, y: 1000, w: 48, h: 64 }), 'bottom');
    assert.equal(match.arena.isOutOfBlastZones({ x: 600, y: 400, w: 48, h: 64 }), null);

    // Camp P2 on P1's default spawn point, then knock P1 past top blast zone
    const defaultP1Spawn = match.arena.spawnX(0);
    match.fighters[1].body.x = defaultP1Spawn;
    match.fighters[0].damagePercent = 85;
    match.fighters[0].body.y = match.arena.blastZones.top - 100;

    match.stepWithFrames([empty, empty], SIMULATION_CONFIG.fixedStepSeconds);
    assert.equal(match.fighters[0].dead, true);
    assert.equal(match.fighters[0].stocks, COMBAT_CONFIG.startingStocks - 1);
    assert.ok(match.respawnTimer[0] > 0);

    // Step past respawnDelaySeconds (0.5s = 30 ticks)
    for (let i = 0; i < 32; i++) {
      match.stepWithFrames([empty, empty], SIMULATION_CONFIG.fixedStepSeconds);
    }

    assert.equal(match.fighters[0].dead, false);
    assert.equal(match.fighters[0].damagePercent, 0);
    assert.ok(match.fighters[0].invulnFrames > 60, 'Respawned fighter must receive temporary invulnerability');
    // Safe spawn selection must pick a spawn point far from camping opponent
    assert.ok(
      Math.abs(match.fighters[0].body.x - match.fighters[1].body.x) > 200,
      'Safe respawn must choose spawn point separated from opponent'
    );

    // Drain remaining stocks via left and bottom blast zones -> MatchOver
    match.fighters[0].body.x = match.arena.blastZones.left - 100;
    match.stepWithFrames([empty, empty], SIMULATION_CONFIG.fixedStepSeconds);
    assert.equal(match.fighters[0].stocks, 1);
    for (let i = 0; i < 32; i++) {
      match.stepWithFrames([empty, empty], SIMULATION_CONFIG.fixedStepSeconds);
    }

    match.fighters[0].body.y = match.arena.blastZones.bottom + 50;
    match.stepWithFrames([empty, empty], SIMULATION_CONFIG.fixedStepSeconds);
    assert.equal(match.fighters[0].stocks, 0);
    assert.equal(match.phase, MatchPhase.MatchOver);
  });
});
