import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  aabbIntersects,
  Arena,
  ArenaRegistry,
  arenaRegistry,
  createEmptyCombatIntent,
  createEmptyFighterInputFrame,
  createEmptyPlayerIntent,
  DEFAULT_SELECT_ARENA_ID,
  EMBER_CITADEL_ARENA,
  Fighter,
  FIGHTER_BODY_HEIGHT,
  FIGHTER_BODY_WIDTH,
  listArenaDefinitions,
  Match,
  MOONLIT_ROOFTOPS_ARENA,
  OBSIDIAN_BRIDGE_ARENA,
  SKY_SPIRE_ARENA,
  validateArenaDefinition,
  type ArenaDefinition,
} from '../../src/engine/index.ts';

function verifyStageGameplayInvariants(def: ArenaDefinition): void {
  // 1. Definition passes validator
  const validation = validateArenaDefinition(def);
  assert.equal(validation.valid, true, `Validation failed for ${def.id}: ${validation.errors.join('; ')}`);

  // 2. Arena loads exact platform coordinates
  const arena = new Arena(def);
  assert.equal(arena.arenaId, def.id);
  assert.equal(arena.platforms.length, 1 + def.elevatedPlatforms.length);
  assert.deepEqual(arena.mainFloor?.aabb, def.mainPlatform.aabb);
  for (let i = 0; i < def.elevatedPlatforms.length; i++) {
    assert.deepEqual(arena.platforms[i + 1].aabb, def.elevatedPlatforms[i].aabb);
    assert.equal(arena.platforms[i + 1].oneWay, Boolean(def.elevatedPlatforms[i].oneWay ?? true));
  }

  // 3. Safe non-overlapping spawns on solid ground
  const match = new Match('cat_01', 'cat_02', 'standard', 'cpu', { arenaId: def.id });
  match.forceLiveForTest();
  const [p1, p2] = match.fighters;
  assert.equal(p1.body.x, def.spawnPoints[0].x);
  assert.equal(p2.body.x, def.spawnPoints[1].x);
  assert.equal(p1.body.y + p1.body.h, def.spawnPoints[0].y);
  assert.equal(p2.body.y + p2.body.h, def.spawnPoints[1].y);
  assert.equal(aabbIntersects(p1.body, p2.body), false, `${def.id}: P1 and P2 spawns must not overlap`);
  for (const p of arena.platforms) {
    if (!p.oneWay) {
      assert.equal(aabbIntersects(p1.body, p.aabb), false, `${def.id}: P1 spawned inside solid geometry`);
      assert.equal(aabbIntersects(p2.body, p.aabb), false, `${def.id}: P2 spawned inside solid geometry`);
    }
  }

  // 4. Main floor ground stability & horizontal solid wall collision
  const main = arena.mainFloor!;
  const wallBody = {
    x: main.aabb.x - FIGHTER_BODY_WIDTH + 4,
    y: main.aabb.y + 16,
    w: FIGHTER_BODY_WIDTH,
    h: FIGHTER_BODY_HEIGHT,
  };
  const wallVel = { x: 6, y: 0 };
  const wallRes = arena.resolveCollision(wallBody, wallVel, {
    ...wallBody,
    x: main.aabb.x - FIGHTER_BODY_WIDTH - 2,
  });
  assert.equal(wallRes.hitWall, 1, `${def.id}: left solid face must block rightward entry`);
  assert.equal(wallBody.x, main.aabb.x - FIGHTER_BODY_WIDTH);
  assert.equal(wallVel.x, 0);

  // 5. Elevated one-way platforms: jump up through, land on top, intentional drop-through
  const oneWays = arena.platforms.filter((p) => p.oneWay);
  for (const plat of oneWays) {
    const f = new Fighter(0, 'cat_01', arena);
    // Upward pass-through from below
    f.grounded = false;
    f.body.x = plat.aabb.x + Math.max(4, Math.min(20, plat.aabb.w * 0.5 - FIGHTER_BODY_WIDTH * 0.5));
    f.body.y = plat.aabb.y + 12;
    f.prevBody = { ...f.body, y: plat.aabb.y + 24 };
    f.velocity = { x: 0, y: -12 };
    f.update(createEmptyPlayerIntent(), createEmptyCombatIntent(), arena);
    assert.equal(f.grounded, false, `${def.id} (${plat.label}): upward jump must pass through one-way platform`);

    // Swept landing from above
    f.body.y = plat.aabb.y - FIGHTER_BODY_HEIGHT - 8;
    f.prevBody = { ...f.body };
    f.velocity = { x: 0, y: 10 };
    f.grounded = false;
    f.update(createEmptyPlayerIntent(), createEmptyCombatIntent(), arena);
    assert.equal(f.grounded, true, `${def.id} (${plat.label}): falling fighter must land on one-way platform`);
    assert.equal(f.onOneWayPlatform, true);
    assert.equal(f.body.y + f.body.h, plat.aabb.y);

    // Wait for landing lag to finish, then test intentional drop-through via downPressed
    for (let i = 0; i < 8; i++) {
      f.update(createEmptyPlayerIntent(), createEmptyCombatIntent(), arena);
    }
    f.update(
      { ...createEmptyPlayerIntent(), fastFallHeld: true, downPressed: true },
      createEmptyCombatIntent(),
      arena
    );
    for (let i = 0; i < 6; i++) {
      f.update(createEmptyPlayerIntent(), createEmptyCombatIntent(), arena);
    }
    assert.ok(
      f.body.y + f.body.h > plat.aabb.y + 10,
      `${def.id} (${plat.label}): intentional downPressed must drop through one-way platform`
    );
  }

  // 6. All 4 blast zones trigger KO & safe respawn
  const bz = arena.blastZones;
  assert.equal(arena.isOutOfBlastZones({ x: bz.left - 60, y: main.aabb.y - 64, w: 48, h: 64 }), 'left');
  assert.equal(arena.isOutOfBlastZones({ x: bz.right + 10, y: main.aabb.y - 64, w: 48, h: 64 }), 'right');
  assert.equal(arena.isOutOfBlastZones({ x: main.aabb.x + 100, y: bz.top - 80, w: 48, h: 64 }), 'top');
  assert.equal(arena.isOutOfBlastZones({ x: main.aabb.x + 100, y: bz.bottom + 10, w: 48, h: 64 }), 'bottom');

  // 7. Off-stage AI recovery route works on this arena
  const recMatch = new Match('cat_01', 'cat_02', 'hard', 'cpu', { arenaId: def.id });
  recMatch.forceLiveForTest();
  recMatch.ai[1]!.setSkipGraceForTest(true);
  const bot = recMatch.fighters[1];
  bot.grounded = false;
  bot.coyoteFrames = 0;
  bot.jumpsRemaining = 2;
  bot.body.x = main.aabb.x + main.aabb.w + 65;
  bot.body.y = main.aabb.y + 8;
  bot.velocity = { x: 1.5, y: 2 };
  const empty = createEmptyFighterInputFrame();
  let recovered = false;
  for (let i = 0; i < 120; i++) {
    recMatch.stepWithFrames([empty, empty]);
    if (bot.grounded && !bot.dead) {
      recovered = true;
      break;
    }
  }
  assert.equal(recovered, true, `${def.id}: CPU must be able to recover from right off-stage launch`);
}

describe('Phase 2A/2C: Arena Registry, Validation & Per-Stage Geometry', () => {
  it('rejects invalid arena definitions and duplicate IDs', () => {
    const reg = new ArenaRegistry();
    reg.register(EMBER_CITADEL_ARENA);

    // Duplicate ID rejected
    assert.throws(() => reg.register(EMBER_CITADEL_ARENA), /Duplicate arena id/);

    // Missing/invalid main floor
    const badMain = validateArenaDefinition({
      ...EMBER_CITADEL_ARENA,
      id: 'bad_main',
      mainPlatform: { aabb: { x: 100, y: 600, w: 0, h: 40 }, isMainFloor: true, oneWay: false },
    });
    assert.equal(badMain.valid, false);

    // One-way main floor rejected
    const oneWayMain = validateArenaDefinition({
      ...EMBER_CITADEL_ARENA,
      id: 'oneway_main',
      mainPlatform: { ...EMBER_CITADEL_ARENA.mainPlatform, oneWay: true },
    });
    assert.equal(oneWayMain.valid, false);

    // Platform outside blast zones rejected
    const outPlat = validateArenaDefinition({
      ...EMBER_CITADEL_ARENA,
      id: 'out_plat',
      elevatedPlatforms: [
        { aabb: { x: -500, y: 400, w: 200, h: 20 }, isMainFloor: false, oneWay: true },
      ],
    });
    assert.equal(outPlat.valid, false);

    // Spawn inside solid floor rejected
    const spawnInSolid = validateArenaDefinition({
      ...EMBER_CITADEL_ARENA,
      id: 'spawn_solid',
      spawnPoints: [
        { x: 340, y: 680, facing: 1 },
        { x: 892, y: 640, facing: -1 },
      ],
    });
    assert.equal(spawnInSolid.valid, false);

    // Overlapping spawns rejected
    const overlappingSpawns = validateArenaDefinition({
      ...EMBER_CITADEL_ARENA,
      id: 'spawn_overlap',
      spawnPoints: [
        { x: 500, y: 640, facing: 1 },
        { x: 520, y: 640, facing: -1 },
      ],
    });
    assert.equal(overlappingSpawns.valid, false);

    // Invalid blast zone bounds rejected
    const badBlast = validateArenaDefinition({
      ...EMBER_CITADEL_ARENA,
      id: 'bad_blast',
      blastZones: { left: 500, right: 200, top: -200, bottom: 900 },
    });
    assert.equal(badBlast.valid, false);
  });

  it('ARENA 01 — Ember Citadel passes layout, collision, spawn, blast-zone, and recovery checks', () => {
    verifyStageGameplayInvariants(EMBER_CITADEL_ARENA);
    // Verify symmetrical side bastions
    const [left, right] = EMBER_CITADEL_ARENA.elevatedPlatforms;
    assert.equal(left.aabb.y, right.aabb.y);
    assert.equal(left.aabb.w, right.aabb.w);
    const leftCenter = left.aabb.x + left.aabb.w * 0.5;
    const rightCenter = right.aabb.x + right.aabb.w * 0.5;
    assert.equal(leftCenter + rightCenter, EMBER_CITADEL_ARENA.world.width);
  });

  it('ARENA 02 — Moonlit Rooftops passes asymmetrical height, collision, spawn, blast-zone, and recovery checks', () => {
    verifyStageGameplayInvariants(MOONLIT_ROOFTOPS_ARENA);
    const [left, right] = MOONLIT_ROOFTOPS_ARENA.elevatedPlatforms;
    assert.notEqual(left.aabb.y, right.aabb.y, 'Moonlit Rooftops must have staggered asymmetrical heights');
    assert.equal(MOONLIT_ROOFTOPS_ARENA.metadata.layoutType, 'asymmetrical');
  });

  it('ARENA 03 — Obsidian Bridge passes wide competitive span, symmetry, collision, spawn, and recovery checks', () => {
    verifyStageGameplayInvariants(OBSIDIAN_BRIDGE_ARENA);
    assert.ok(OBSIDIAN_BRIDGE_ARENA.mainPlatform.aabb.w >= 1040, 'Obsidian Bridge must have wide flat main deck');
    const [west, east] = OBSIDIAN_BRIDGE_ARENA.elevatedPlatforms;
    assert.equal(west.aabb.y, east.aabb.y);
    assert.equal(west.aabb.w, east.aabb.w);
    assert.equal(west.aabb.x + west.aabb.w * 0.5 + east.aabb.x + east.aabb.w * 0.5, OBSIDIAN_BRIDGE_ARENA.world.width);
    assert.equal(OBSIDIAN_BRIDGE_ARENA.metadata.recommendedForCompetitive, true);
  });

  it('ARENA 04 — Sky Spire passes narrow main plinth, multi-tier vertical progression, collision, spawn, and recovery checks', () => {
    verifyStageGameplayInvariants(SKY_SPIRE_ARENA);
    assert.ok(SKY_SPIRE_ARENA.mainPlatform.aabb.w < EMBER_CITADEL_ARENA.mainPlatform.aabb.w);
    assert.ok(SKY_SPIRE_ARENA.elevatedPlatforms.length >= 3, 'Sky Spire must have multi-tier vertical platforms');
    const heights = new Set(SKY_SPIRE_ARENA.elevatedPlatforms.map((p) => p.aabb.y));
    assert.ok(heights.size >= 3, 'Sky Spire must span at least 3 distinct vertical tiers');
    assert.ok(
      SKY_SPIRE_ARENA.blastZones.top < EMBER_CITADEL_ARENA.blastZones.top,
      'Sky Spire must expand upper blast zone for vertical play'
    );
    assert.equal(SKY_SPIRE_ARENA.metadata.layoutType, 'vertical');
  });

  it('registers all four distinct built-in arenas with Obsidian Bridge as Arena Select default', () => {
    const all = listArenaDefinitions();
    assert.equal(all.length, 4);
    const ids = new Set(all.map((a) => a.id));
    assert.equal(ids.has('ember_citadel'), true);
    assert.equal(ids.has('moonlit_rooftops'), true);
    assert.equal(ids.has('obsidian_bridge'), true);
    assert.equal(ids.has('sky_spire'), true);
    assert.equal(DEFAULT_SELECT_ARENA_ID, 'obsidian_bridge');
    assert.equal(arenaRegistry.has(DEFAULT_SELECT_ARENA_ID), true);

    // Every registered stage has distinct layout signature
    const signatures = new Set(
      all.map((a) =>
        JSON.stringify([
          a.mainPlatform.aabb,
          a.elevatedPlatforms.map((p) => p.aabb),
        ])
      )
    );
    assert.equal(signatures.size, 4, 'All 4 arenas must have genuinely distinct collision geometry');
  });

  it('runs deterministic CPU matches, safe respawns, and clean state-isolated arena switching across all 4 stages', () => {
    const allIds = ['obsidian_bridge', 'ember_citadel', 'moonlit_rooftops', 'sky_spire'] as const;
    const match = new Match('cat_01', 'cat_02', 'hard', 'cpu', { arenaId: allIds[0] });
    const empty = createEmptyFighterInputFrame();

    for (const id of allIds) {
      match.configure('cat_01', 'cat_03', 'hard', 'cpu', id);
      match.reset();
      match.forceLiveForTest();
      match.ai[1]!.setSkipGraceForTest(true);

      const expected = arenaRegistry.get(id);
      assert.equal(match.arenaId, id);
      assert.deepEqual(match.arena.mainFloor?.aabb, expected.mainPlatform.aabb);
      assert.equal(match.fighters[0].damagePercent, 0, `${id}: damage must not leak across arena switch`);
      assert.equal(match.fighters[1].damagePercent, 0);
      assert.equal(match.fighters[0].stocks, 3, `${id}: stocks must reset cleanly across arena switch`);
      assert.equal(match.fighters[1].stocks, 3);
      assert.equal(match.fighters[0].body.x, expected.spawnPoints[0].x);
      assert.equal(match.fighters[1].body.x, expected.spawnPoints[1].x);

      // Run 120 ticks of live CPU match
      for (let t = 0; t < 120; t++) {
        match.stepWithFrames([empty, empty]);
      }

      // Force a bottom KO on P1 and verify respawn lands cleanly on this arena's spawn points
      match.fighters[0].body.y = expected.blastZones.bottom + 50;
      match.stepWithFrames([empty, empty]);
      assert.equal(match.fighters[0].dead, true);
      assert.equal(match.fighters[0].stocks, 2);
      for (let t = 0; t < 70; t++) {
        match.stepWithFrames([empty, empty]);
      }
      assert.equal(match.fighters[0].dead, false, `${id}: P1 must respawn cleanly`);
      assert.ok(match.fighters[0].invulnFrames > 0, `${id}: Respawn must grant invulnerability`);
      assert.equal(
        match.fighters[0].body.y + match.fighters[0].body.h,
        expected.mainPlatform.aabb.y,
        `${id}: Respawned fighter must stand on this arena main floor`
      );
    }
  });
});
