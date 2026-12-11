import { Attack, AttackId } from './types';

const ATTACKS: Record<AttackId, Attack> = {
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

export function getAttack(id: AttackId): Attack {
  return ATTACKS[id] ?? ATTACKS[AttackId.None];
}

export function attackTotalFrames(atk: Attack): number {
  return atk.startupFrames + atk.activeFrames + atk.recoveryFrames;
}

export function attackFrameIsActive(atk: Attack, frame: number): boolean {
  return frame >= atk.startupFrames && frame < atk.startupFrames + atk.activeFrames;
}
