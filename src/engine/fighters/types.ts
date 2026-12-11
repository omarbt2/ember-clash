import type { Aabb, AttackId, FighterId, FighterState, Vec2 } from '../core/types.ts';

export const FIGHTER_BODY_WIDTH = 48;
export const FIGHTER_BODY_HEIGHT = 64;

export interface ActiveHitbox {
  readonly groupIndex: number;
  readonly box: Aabb;
  readonly damage: number;
  readonly baseKnockback: number;
  readonly hitstunFrames: number;
  readonly knockbackAngleX: number;
  readonly knockbackAngleY: number;
}

export interface FighterSnapshot {
  readonly playerIndex: number;
  readonly fighterId: FighterId;
  readonly body: Readonly<Aabb>;
  readonly velocity: Readonly<Vec2>;
  readonly grounded: boolean;
  readonly dead: boolean;
  readonly damagePercent: number;
  readonly stocks: number;
  readonly facing: 1 | -1;
  readonly jumpsRemaining: number;
  readonly state: FighterState;
  readonly currentAttackId: AttackId;
  readonly attackFrame: number;
  readonly attackHasHit: boolean;
  readonly hitGroupsHit?: number;
  readonly hitstunFrames: number;
  readonly invulnFrames: number;
  readonly coyoteFrames?: number;
  readonly jumpBufferFrames?: number;
  readonly dropThroughFrames?: number;
  readonly landingLagFrames?: number;
  readonly knockdownFrames?: number;
  readonly techFrames?: number;
  readonly onOneWayPlatform?: boolean;
}
