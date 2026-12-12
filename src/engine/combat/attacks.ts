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
function makeFallbackAttack(
  id: AttackId,
  name: string,
  opts: Partial<Attack> & Pick<Attack, 'startupFrames' | 'activeFrames' | 'recoveryFrames' | 'requiresGround' | 'requiresAir' | 'damage' | 'baseKnockback' | 'hitstunFrames' | 'knockbackAngleX' | 'knockbackAngleY' | 'hitbox'>
): Attack {
  return {
    id,
    name,
    ...opts,
  };
}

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
    category: 'ground',
    inputMapping: 'Attack (Neutral Ground)',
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
    category: 'ground',
    inputMapping: 'Forward + Attack (Ground)',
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
    category: 'aerial',
    inputMapping: 'Attack (Neutral Air)',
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
  [AttackId.UpTilt]: makeFallbackAttack(AttackId.UpTilt, 'UpTilt', {
    category: 'ground',
    startupFrames: 6,
    activeFrames: 4,
    recoveryFrames: 11,
    requiresGround: true,
    requiresAir: false,
    damage: 7,
    baseKnockback: 6,
    hitstunFrames: 16,
    knockbackAngleX: 0.12,
    knockbackAngleY: -0.99,
    hitbox: { x: -4, y: -30, w: 56, h: 46 },
  }),
  [AttackId.DownTilt]: makeFallbackAttack(AttackId.DownTilt, 'DownTilt', {
    category: 'ground',
    startupFrames: 5,
    activeFrames: 3,
    recoveryFrames: 10,
    requiresGround: true,
    requiresAir: false,
    damage: 6,
    baseKnockback: 5,
    hitstunFrames: 15,
    knockbackAngleX: 0.72,
    knockbackAngleY: -0.69,
    hitbox: { x: 16, y: 38, w: 44, h: 24 },
  }),
  [AttackId.DashAttack]: makeFallbackAttack(AttackId.DashAttack, 'DashAttack', {
    category: 'ground',
    startupFrames: 7,
    activeFrames: 5,
    recoveryFrames: 14,
    requiresGround: true,
    requiresAir: false,
    damage: 8,
    baseKnockback: 7,
    hitstunFrames: 17,
    knockbackAngleX: 0.85,
    knockbackAngleY: -0.52,
    hitbox: { x: 16, y: 16, w: 46, h: 32 },
  }),
  [AttackId.ForwardAir]: makeFallbackAttack(AttackId.ForwardAir, 'ForwardAir', {
    category: 'aerial',
    startupFrames: 7,
    activeFrames: 4,
    recoveryFrames: 13,
    requiresGround: false,
    requiresAir: true,
    damage: 9,
    baseKnockback: 7,
    hitstunFrames: 16,
    knockbackAngleX: 0.92,
    knockbackAngleY: -0.39,
    hitbox: { x: 20, y: 8, w: 46, h: 38 },
  }),
  [AttackId.BackAir]: makeFallbackAttack(AttackId.BackAir, 'BackAir', {
    category: 'aerial',
    startupFrames: 7,
    activeFrames: 4,
    recoveryFrames: 14,
    requiresGround: false,
    requiresAir: true,
    damage: 10,
    baseKnockback: 8.5,
    hitstunFrames: 18,
    knockbackAngleX: -0.94,
    knockbackAngleY: -0.34,
    hitbox: { x: -42, y: 8, w: 46, h: 34 },
  }),
  [AttackId.UpAir]: makeFallbackAttack(AttackId.UpAir, 'UpAir', {
    category: 'aerial',
    startupFrames: 6,
    activeFrames: 4,
    recoveryFrames: 12,
    requiresGround: false,
    requiresAir: true,
    damage: 8,
    baseKnockback: 7,
    hitstunFrames: 16,
    knockbackAngleX: 0.08,
    knockbackAngleY: -0.99,
    hitbox: { x: -4, y: -32, w: 56, h: 42 },
  }),
  [AttackId.DownAir]: makeFallbackAttack(AttackId.DownAir, 'DownAir', {
    category: 'aerial',
    startupFrames: 9,
    activeFrames: 4,
    recoveryFrames: 16,
    requiresGround: false,
    requiresAir: true,
    damage: 10,
    baseKnockback: 8,
    hitstunFrames: 18,
    knockbackAngleX: 0.15,
    knockbackAngleY: 0.98,
    hitbox: { x: 2, y: 38, w: 44, h: 42 },
  }),
  [AttackId.ForwardSmash]: makeFallbackAttack(AttackId.ForwardSmash, 'ForwardSmash', {
    category: 'smash',
    startupFrames: 14,
    activeFrames: 4,
    recoveryFrames: 20,
    requiresGround: true,
    requiresAir: false,
    damage: 15,
    baseKnockback: 11.5,
    hitstunFrames: 24,
    knockbackAngleX: 0.9,
    knockbackAngleY: -0.44,
    hitbox: { x: 22, y: 4, w: 52, h: 38 },
  }),
  [AttackId.UpSmash]: makeFallbackAttack(AttackId.UpSmash, 'UpSmash', {
    category: 'smash',
    startupFrames: 13,
    activeFrames: 5,
    recoveryFrames: 20,
    requiresGround: true,
    requiresAir: false,
    damage: 14,
    baseKnockback: 11,
    hitstunFrames: 24,
    knockbackAngleX: 0.1,
    knockbackAngleY: -0.99,
    hitbox: { x: -6, y: -38, w: 60, h: 52 },
  }),
  [AttackId.DownSmash]: makeFallbackAttack(AttackId.DownSmash, 'DownSmash', {
    category: 'smash',
    startupFrames: 12,
    activeFrames: 5,
    recoveryFrames: 19,
    requiresGround: true,
    requiresAir: false,
    damage: 13,
    baseKnockback: 10.5,
    hitstunFrames: 22,
    knockbackAngleX: 0.85,
    knockbackAngleY: -0.52,
    hitbox: { x: -24, y: 30, w: 96, h: 32 },
  }),
  [AttackId.NeutralSpecial]: makeFallbackAttack(AttackId.NeutralSpecial, 'NeutralSpecial', {
    category: 'special',
    startupFrames: 10,
    activeFrames: 4,
    recoveryFrames: 15,
    requiresGround: false,
    requiresAir: false,
    cooldownFrames: 30,
    damage: 10,
    baseKnockback: 8,
    hitstunFrames: 18,
    knockbackAngleX: 0.9,
    knockbackAngleY: -0.44,
    hitbox: { x: 18, y: 12, w: 46, h: 34 },
  }),
  [AttackId.SideSpecial]: makeFallbackAttack(AttackId.SideSpecial, 'SideSpecial', {
    category: 'special',
    startupFrames: 9,
    activeFrames: 8,
    recoveryFrames: 16,
    requiresGround: false,
    requiresAir: false,
    cooldownFrames: 45,
    damage: 11,
    baseKnockback: 8.5,
    hitstunFrames: 19,
    knockbackAngleX: 0.88,
    knockbackAngleY: -0.47,
    hitbox: { x: 14, y: 12, w: 48, h: 36 },
  }),
  [AttackId.UpSpecial]: makeFallbackAttack(AttackId.UpSpecial, 'UpSpecial', {
    category: 'special',
    startupFrames: 6,
    activeFrames: 10,
    recoveryFrames: 16,
    requiresGround: false,
    requiresAir: false,
    cooldownFrames: 24,
    grantsHelplessOnEnd: true,
    damage: 9,
    baseKnockback: 8,
    hitstunFrames: 17,
    knockbackAngleX: 0.25,
    knockbackAngleY: -0.97,
    hitbox: { x: 0, y: -20, w: 52, h: 56 },
  }),
  [AttackId.DownSpecial]: makeFallbackAttack(AttackId.DownSpecial, 'DownSpecial', {
    category: 'special',
    startupFrames: 8,
    activeFrames: 5,
    recoveryFrames: 18,
    requiresGround: false,
    requiresAir: false,
    cooldownFrames: 48,
    damage: 10,
    baseKnockback: 8.5,
    hitstunFrames: 18,
    knockbackAngleX: 0.7,
    knockbackAngleY: -0.71,
    hitbox: { x: -12, y: 18, w: 72, h: 42 },
  }),
};

export type AttackCatalog = Readonly<Record<AttackId, Attack>>;

export function getAttack(id: AttackId, catalog: AttackCatalog = BASELINE_ATTACKS): Attack {
  return catalog[id] ?? BASELINE_ATTACKS[id] ?? BASELINE_ATTACKS[AttackId.None];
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
        shieldDamageBonus: atk.shieldDamageBonus,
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
