import { AttackId, type Attack, type AttackHitGroup, type Vec2 } from '../core/types.ts';
import { COMBAT_CONFIG } from './config.ts';

/**
 * Baseline attack frame data preserved from src/web/attacks.ts (no constants altered).
 * Note on C++ reference delta (src/Gameplay/Attack.cpp):
 *   - Frame timings, damage, knockback, hitstun, and angles match Attack.cpp verbatim.
 *   - Jab hitbox here is {12, 24, 32, 18} vs Attack.cpp {12, 24, 28, 16}.
 *   - ForwardTilt hitbox here is {24, 8, 42, 26} vs Attack.cpp {24, 8, 40, 24}.
 *   - NeutralAir hitbox {-8, -8, 64, 80} matches Attack.cpp verbatim.
 */
export const BASELINE_ATTACKS: Readonly<Record<AttackId, Attack>> = {
  [AttackId.None]: {
    id: AttackId.None,
    name: 'None',
    startupFrames: 0,
    activeFrames: 0,
    recoveryFrames: 0,
    requiresGround: false,
    requiresAir: false,
    damage: 0,
    baseKnockback: 0,
    hitstunFrames: 0,
    knockbackAngleX: 0,
    knockbackAngleY: 0,
    hitbox: { x: 0, y: 0, w: 0, h: 0 },
  },
  [AttackId.Jab]: {
    id: AttackId.Jab,
    name: 'Jab',
    startupFrames: 3,
    activeFrames: 2,
    recoveryFrames: 6,
    requiresGround: true,
    requiresAir: false,
    damage: 4,
    baseKnockback: 4,
    hitstunFrames: 12,
    knockbackAngleX: 0.95,
    knockbackAngleY: -0.3,
    hitbox: { x: 12, y: 24, w: 32, h: 18 },
  },
  [AttackId.ForwardTilt]: {
    id: AttackId.ForwardTilt,
    name: 'ForwardTilt',
    startupFrames: 8,
    activeFrames: 3,
    recoveryFrames: 14,
    requiresGround: true,
    requiresAir: false,
    damage: 9,
    baseKnockback: 7,
    hitstunFrames: 18,
    knockbackAngleX: 0.97,
    knockbackAngleY: -0.25,
    hitbox: { x: 24, y: 8, w: 42, h: 26 },
  },
  [AttackId.NeutralAir]: {
    id: AttackId.NeutralAir,
    name: 'NeutralAir',
    startupFrames: 5,
    activeFrames: 4,
    recoveryFrames: 12,
    requiresGround: false,
    requiresAir: true,
    damage: 7,
    baseKnockback: 5,
    hitstunFrames: 16,
    knockbackAngleX: 0.0,
    knockbackAngleY: -1.0,
    hitbox: { x: -8, y: -8, w: 64, h: 80 },
  },
};

export type AttackCatalog = Readonly<Record<AttackId, Attack>>;

export function getAttack(id: AttackId, catalog: AttackCatalog = BASELINE_ATTACKS): Attack {
  return catalog[id] ?? BASELINE_ATTACKS[AttackId.None];
}

export function attackTotalFrames(atk: Attack): number {
  return atk.startupFrames + atk.activeFrames + atk.recoveryFrames;
}

export function attackFrameIsActive(atk: Attack, frame: number): boolean {
  if (atk.hitGroups && atk.hitGroups.length > 0) {
    return atk.hitGroups.some((g) => frame >= g.startFrame && frame <= g.endFrame);
  }
  return frame >= atk.startupFrames && frame < atk.startupFrames + atk.activeFrames;
}

/**
 * Returns all hit groups active on the given attack frame.
 * For standard single-hit attacks (no explicit hitGroups), synthesizes group 0
 * over [startupFrames, startupFrames + activeFrames - 1].
 */
export function getActiveHitGroups(atk: Attack, frame: number): AttackHitGroup[] {
  if (atk.hitGroups && atk.hitGroups.length > 0) {
    return atk.hitGroups.filter((g) => frame >= g.startFrame && frame <= g.endFrame);
  }
  if (frame >= atk.startupFrames && frame < atk.startupFrames + atk.activeFrames) {
    return [
      {
        groupIndex: 0,
        startFrame: atk.startupFrames,
        endFrame: atk.startupFrames + atk.activeFrames - 1,
        damage: atk.damage,
        baseKnockback: atk.baseKnockback,
        hitstunFrames: atk.hitstunFrames,
        knockbackAngleX: atk.knockbackAngleX,
        knockbackAngleY: atk.knockbackAngleY,
        hitbox: atk.hitbox,
      },
    ];
  }
  return [];
}

/**
 * Knockback formula matching src/Gameplay/Match.cpp::apply_attack and src/web/match.ts:
 *   knockback = baseKnockback * (1 + targetDamagePercent / knockbackDamageDivisor)
 */
export function computeKnockbackVelocity(
  atk: Pick<Attack, 'baseKnockback' | 'knockbackAngleX' | 'knockbackAngleY'>,
  attackerFacing: 1 | -1,
  targetDamagePercent: number
): Vec2 {
  const kb =
    atk.baseKnockback * (1.0 + targetDamagePercent / COMBAT_CONFIG.knockbackDamageDivisor);
  const sx = atk.knockbackAngleX * attackerFacing;
  const sy = atk.knockbackAngleY;
  const mag = Math.hypot(sx, sy);
  const nx = mag > 1e-6 ? sx / mag : sx;
  const ny = mag > 1e-6 ? sy / mag : sy;
  return { x: nx * kb, y: ny * kb };
}
