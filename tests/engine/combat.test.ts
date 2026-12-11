import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AttackId,
  attackFrameIsActive,
  attackTotalFrames,
  COMBAT_CONFIG,
  computeKnockbackVelocity,
  FIGHTER_BODY_HEIGHT,
  FIGHTER_BODY_WIDTH,
  FIGHTER_IDENTITIES,
  getAttack,
} from '../../src/engine/index.ts';

describe('Combat configuration, attack frame data, and roster identity invariants', () => {
  it('matches verified CombatConfig.h constants verbatim', () => {
    assert.equal(COMBAT_CONFIG.knockbackDamageDivisor, 100);
    assert.equal(COMBAT_CONFIG.maxDamagePercent, 999);
    assert.equal(COMBAT_CONFIG.minHitstunFrames, 4);
    assert.equal(COMBAT_CONFIG.startingStocks, 3);
    assert.equal(COMBAT_CONFIG.respawnInvulnSeconds, 1.5);
    assert.equal(COMBAT_CONFIG.respawnDelaySeconds, 0.5);
    assert.equal(COMBAT_CONFIG.koBannerInitialSeconds, 1.5);
    assert.equal(COMBAT_CONFIG.hitSparkFrames, 6);
    assert.equal(COMBAT_CONFIG.hitStopFrames, 3);
    assert.equal(COMBAT_CONFIG.introBannerReadyFrames, 60);
    assert.equal(COMBAT_CONFIG.introBannerFightFrames, 60);
    assert.equal(COMBAT_CONFIG.aiStartupGraceTicks, 90);
    assert.equal(COMBAT_CONFIG.aiAttackCooldownTicks, 30);
    assert.equal(COMBAT_CONFIG.koShakeMagnitude, 12.0);
    assert.equal(COMBAT_CONFIG.koShakeFrames, 14);
  });

  it('preserves baseline attack frame data and active-window boundaries', () => {
    const jab = getAttack(AttackId.Jab);
    assert.equal(jab.name, 'Jab');
    assert.equal(jab.startupFrames, 3);
    assert.equal(jab.activeFrames, 2);
    assert.equal(jab.recoveryFrames, 6);
    assert.equal(attackTotalFrames(jab), 11);
    assert.equal(jab.requiresGround, true);
    assert.equal(jab.requiresAir, false);
    assert.equal(jab.damage, 4);
    assert.equal(jab.baseKnockback, 4);
    assert.equal(jab.hitstunFrames, 12);
    assert.equal(attackFrameIsActive(jab, 2), false);
    assert.equal(attackFrameIsActive(jab, 3), true);
    assert.equal(attackFrameIsActive(jab, 4), true);
    assert.equal(attackFrameIsActive(jab, 5), false);

    const ftilt = getAttack(AttackId.ForwardTilt);
    assert.equal(ftilt.name, 'ForwardTilt');
    assert.equal(attackTotalFrames(ftilt), 25);
    assert.equal(ftilt.damage, 9);
    assert.equal(ftilt.baseKnockback, 7);
    assert.equal(ftilt.hitstunFrames, 18);
    assert.equal(attackFrameIsActive(ftilt, 7), false);
    assert.equal(attackFrameIsActive(ftilt, 8), true);
    assert.equal(attackFrameIsActive(ftilt, 10), true);
    assert.equal(attackFrameIsActive(ftilt, 11), false);

    const nair = getAttack(AttackId.NeutralAir);
    assert.equal(nair.name, 'NeutralAir');
    assert.equal(attackTotalFrames(nair), 21);
    assert.equal(nair.requiresGround, false);
    assert.equal(nair.requiresAir, true);
    assert.equal(nair.damage, 7);
    assert.equal(nair.baseKnockback, 5);
    assert.equal(nair.hitstunFrames, 16);
    assert.deepEqual(nair.hitbox, { x: -8, y: -8, w: 64, h: 80 });
  });

  it('scales knockback linearly with damage percent and mirrors horizontally with facing', () => {
    const jab = getAttack(AttackId.Jab);
    const kb0 = computeKnockbackVelocity(jab, 1, 0);
    const kb100 = computeKnockbackVelocity(jab, 1, 100);
    const kbLeft = computeKnockbackVelocity(jab, -1, 100);

    const mag0 = Math.hypot(kb0.x, kb0.y);
    const mag100 = Math.hypot(kb100.x, kb100.y);
    assert.ok(Math.abs(mag0 - 4.0) < 1e-9);
    assert.ok(Math.abs(mag100 - 8.0) < 1e-9);
    assert.ok(kb0.x > 0 && kb0.y < 0);
    assert.ok(Math.abs(kbLeft.x + kb100.x) < 1e-9);
    assert.ok(Math.abs(kbLeft.y - kb100.y) < 1e-9);
  });

  it('preserves baseline fighter body metrics and all three approved character identities', () => {
    assert.equal(FIGHTER_BODY_WIDTH, 48);
    assert.equal(FIGHTER_BODY_HEIGHT, 64);
    assert.equal(FIGHTER_IDENTITIES.length, 3);
    assert.deepEqual(
      FIGHTER_IDENTITIES.map((f) => [f.id, f.code, f.name, f.weapon]),
      [
        ['cat_01', 'CAT_01', 'SIAMESE BLADE', 'Twin Curved Blades'],
        ['cat_02', 'CAT_02', 'IVORY TEMPEST', 'Steel-Edge Short Sword'],
        ['cat_03', 'CAT_03', 'EMBER SHADE', 'Black-Steel Dagger'],
      ]
    );
  });
});
