import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AttackId,
  BASELINE_ATTACKS,
  COMBAT_CONFIG,
  createEmptyFighterInputFrame,
  FighterState,
  Match,
  SIMULATION_CONFIG,
  type AttackCatalog,
} from '../../src/engine/index.ts';

describe('Phase 1E: Combat Hit Registration, Multi-Hit, Hit-Stop & Simultaneous Resolution', () => {
  it('deals damage strictly once per single-hit swing across multi-frame active windows (C++ attack_has_hit_ regression)', () => {
    const match = new Match('cat_01', 'cat_02', 'standard', 'local2p');
    match.forceLiveForTest();

    // Place P2 inside P1's Jab reach
    match.fighters[0].body.x = 500;
    match.fighters[1].body.x = 532;

    const jabFrame = createEmptyFighterInputFrame();
    jabFrame.combat.jabPressed = true;
    const empty = createEmptyFighterInputFrame();

    match.stepWithFrames([jabFrame, empty]);
    for (let i = 0; i < 16; i++) {
      match.stepWithFrames([empty, empty]);
    }

    // Jab has 2 active frames and 4 damage -> must deal EXACTLY 4, never 8!
    assert.equal(match.fighters[1].damagePercent, 4);
    assert.equal(match.lastHit.valid, true);
  });

  it('interrupts opponent attacks on hit, triggers hit-stop, and ignores hits while invulnerable', () => {
    const match = new Match('cat_01', 'cat_02', 'standard', 'local2p');
    match.forceLiveForTest();
    const empty = createEmptyFighterInputFrame();

    // Invulnerable target must reject hit completely
    match.fighters[0].body.x = 500;
    match.fighters[1].body.x = 532;
    match.fighters[1].invulnFrames = 30;

    const jab = createEmptyFighterInputFrame();
    jab.combat.jabPressed = true;
    match.stepWithFrames([jab, empty]);
    for (let i = 0; i < 12; i++) match.stepWithFrames([empty, empty]);

    assert.equal(match.fighters[1].damagePercent, 0);
    assert.equal(match.fighters[1].state, FighterState.Idle);
    assert.equal(match.hitStopFrames, 0);

    // Now test interruption: P2 starts slow FTilt (8f startup), P1 hits with fast Jab (3f startup)
    match.reset();
    match.forceLiveForTest();
    match.fighters[0].body.x = 500;
    match.fighters[1].body.x = 532;

    const p1Jab = createEmptyFighterInputFrame();
    p1Jab.combat.jabPressed = true;
    const p2Ftilt = createEmptyFighterInputFrame();
    p2Ftilt.combat.ftiltPressed = true;

    match.stepWithFrames([p1Jab, p2Ftilt]);
    assert.equal(match.fighters[0].state, FighterState.Attacking);
    assert.equal(match.fighters[1].state, FighterState.Attacking);

    let sawHitStop = false;
    for (let i = 0; i < 6; i++) {
      match.stepWithFrames([empty, empty]);
      if (match.toSnapshot().hitStopFrames === COMBAT_CONFIG.hitStopFrames) {
        sawHitStop = true;
        break;
      }
    }

    assert.equal(sawHitStop, true, 'Expected hit-stop frames upon clean hit');
    assert.equal(match.fighters[1].state, FighterState.Hitstun);
    assert.equal(match.fighters[1].currentAttackId, AttackId.None, 'Interrupted attack must clear');
    assert.equal(match.fighters[1].damagePercent, 4);
    assert.equal(match.fighters[0].damagePercent, 0);
  });

  it('resolves simultaneous same-tick overlapping swings as a true trade without P1 priority bias', () => {
    const match = new Match('cat_01', 'cat_02', 'standard', 'local2p');
    match.forceLiveForTest();
    const empty = createEmptyFighterInputFrame();

    match.fighters[0].body.x = 500;
    match.fighters[0].facing = 1;
    match.fighters[1].body.x = 530;
    match.fighters[1].facing = -1;

    const jab = createEmptyFighterInputFrame();
    jab.combat.jabPressed = true;

    match.stepWithFrames([jab, jab]);
    for (let i = 0; i < 6; i++) {
      match.stepWithFrames([empty, empty]);
    }

    assert.equal(match.fighters[0].damagePercent, 4, 'P1 must take trade damage');
    assert.equal(match.fighters[1].damagePercent, 4, 'P2 must take trade damage');
    assert.equal(match.fighters[0].state, FighterState.Hitstun);
    assert.equal(match.fighters[1].state, FighterState.Hitstun);
  });

  it('supports explicitly configured multi-hit attacks hitting once per configured hit group', () => {
    const multiHitCatalog: AttackCatalog = {
      ...BASELINE_ATTACKS,
      [AttackId.Jab]: {
        ...BASELINE_ATTACKS[AttackId.Jab],
        startupFrames: 2,
        activeFrames: 6,
        recoveryFrames: 6,
        hitGroups: [
          {
            groupIndex: 0,
            startFrame: 2,
            endFrame: 3,
            damage: 3,
            baseKnockback: 1.5,
            hitstunFrames: 10,
            knockbackAngleX: 0.4,
            knockbackAngleY: -0.2,
            hitbox: { x: 12, y: 20, w: 36, h: 24 },
          },
          {
            groupIndex: 1,
            startFrame: 5,
            endFrame: 7,
            damage: 5,
            baseKnockback: 5,
            hitstunFrames: 14,
            knockbackAngleX: 0.9,
            knockbackAngleY: -0.4,
            hitbox: { x: 12, y: 16, w: 46, h: 28 },
          },
        ],
      },
    };

    const match = new Match('cat_01', 'cat_02', 'standard', 'local2p', {
      attackCatalog: multiHitCatalog,
    });
    match.forceLiveForTest();
    const empty = createEmptyFighterInputFrame();

    match.fighters[0].body.x = 500;
    match.fighters[1].body.x = 526;

    const jab = createEmptyFighterInputFrame();
    jab.combat.jabPressed = true;
    match.stepWithFrames([jab, empty], SIMULATION_CONFIG.fixedStepSeconds);

    for (let i = 0; i < 20; i++) {
      match.stepWithFrames([empty, empty], SIMULATION_CONFIG.fixedStepSeconds);
    }

    // Group 0 (3 dmg) + Group 1 (5 dmg) = 8 dmg total; each group hits strictly once
    assert.equal(match.fighters[1].damagePercent, 8);
  });
});
