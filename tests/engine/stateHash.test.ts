import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AttackId,
  COMBAT_CONFIG,
  computeMatchStateHash,
  createDefaultArenaSnapshot,
  FIGHTER_BODY_HEIGHT,
  FIGHTER_BODY_WIDTH,
  FighterState,
  FNV1A_64_OFFSET,
  FNV1A_64_PRIME,
  Fnv1a64Hasher,
  MatchPhase,
  type FighterSnapshot,
  type MatchStateSnapshot,
} from '../../src/engine/index.ts';

function createBaselineSnapshot(): MatchStateSnapshot {
  const arena = createDefaultArenaSnapshot();
  const makeFighter = (playerIndex: number, fighterId: 'cat_01' | 'cat_02'): FighterSnapshot => ({
    playerIndex,
    fighterId,
    body: {
      x: arena.spawnXs[playerIndex],
      y: arena.spawnY - FIGHTER_BODY_HEIGHT,
      w: FIGHTER_BODY_WIDTH,
      h: FIGHTER_BODY_HEIGHT,
    },
    velocity: { x: 0, y: 0 },
    grounded: true,
    dead: false,
    damagePercent: 0,
    stocks: COMBAT_CONFIG.startingStocks,
    facing: playerIndex === 0 ? 1 : -1,
    jumpsRemaining: 2,
    state: FighterState.Idle,
    currentAttackId: AttackId.None,
    attackFrame: 0,
    attackHasHit: false,
    hitstunFrames: 0,
    invulnFrames: 0,
  });

  return {
    arena,
    fighters: [makeFighter(0, 'cat_01'), makeFighter(1, 'cat_02')],
    phase: MatchPhase.Fighting,
    koBannerTimer: 0,
    matchStartupTicks: 0,
    introBannerState: 0,
    liveTicks: 0,
    respawnTimer: [-1, -1],
    hitSparkAge: 0,
    lastHit: { x: 0, y: 0, valid: false, attackerIndex: 0 },
    hitStopFrames: 0,
    koShakeFrames: 0,
    koShakeOffsetX: 0,
    koShakeOffsetY: 0,
  };
}

describe('Deterministic 64-bit FNV-1a state hashing invariants (M11 contract)', () => {
  it('uses exact 64-bit FNV-1a offset basis and prime matching Match.cpp', () => {
    assert.equal(FNV1A_64_OFFSET, 0xcbf29ce484222325n);
    assert.equal(FNV1A_64_PRIME, 0x100000001b3n);

    // Little-endian 32-bit fold of 0x00000000 -> 4 zero bytes from FNV offset basis
    const h = new Fnv1a64Hasher();
    h.mixUint32(0);
    let expected = FNV1A_64_OFFSET;
    for (let i = 0; i < 4; i++) {
      expected = ((expected ^ 0n) * FNV1A_64_PRIME) & 0xffffffffffffffffn;
    }
    assert.equal(h.value, expected);
  });

  it('returns a non-zero, repeatable 64-bit hash for identical snapshots', () => {
    const s1 = createBaselineSnapshot();
    const s2 = createBaselineSnapshot();
    const h1 = computeMatchStateHash(s1);
    const h2 = computeMatchStateHash(s2);

    assert.notEqual(h1, 0n);
    assert.equal(h1, h2);
    assert.ok(h1 >= 0n && h1 <= 0xffffffffffffffffn);
  });

  it('detects mutations to fighter position, damage, stocks, intro ticks, and hit-stop', () => {
    const base = createBaselineSnapshot();
    const baseHash = computeMatchStateHash(base);

    const moved: MatchStateSnapshot = {
      ...base,
      fighters: [
        { ...base.fighters[0], body: { ...base.fighters[0].body, x: base.fighters[0].body.x + 6 } },
        base.fighters[1],
      ],
    };
    assert.notEqual(computeMatchStateHash(moved), baseHash);

    const damaged: MatchStateSnapshot = {
      ...base,
      fighters: [base.fighters[0], { ...base.fighters[1], damagePercent: 4 }],
    };
    assert.notEqual(computeMatchStateHash(damaged), baseHash);

    const stockLost: MatchStateSnapshot = {
      ...base,
      fighters: [base.fighters[0], { ...base.fighters[1], stocks: 2 }],
    };
    assert.notEqual(computeMatchStateHash(stockLost), baseHash);

    const introAdvanced: MatchStateSnapshot = {
      ...base,
      matchStartupTicks: 1,
    };
    assert.notEqual(computeMatchStateHash(introAdvanced), baseHash);

    const inHitStop: MatchStateSnapshot = {
      ...base,
      hitStopFrames: COMBAT_CONFIG.hitStopFrames,
    };
    assert.notEqual(computeMatchStateHash(inHitStop), baseHash);
  });
});
