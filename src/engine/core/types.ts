export interface Vec2 {
  x: number;
  y: number;
}

export interface Aabb {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Color {
  r: number;
  g: number;
  b: number;
  a: number;
}

export enum AttackId {
  None = 0,
  Jab = 1,
  ForwardTilt = 2,
  NeutralAir = 3,
  UpTilt = 4,
  DownTilt = 5,
  DashAttack = 6,
  ForwardAir = 7,
  BackAir = 8,
  UpAir = 9,
  DownAir = 10,
  ForwardSmash = 11,
  UpSmash = 12,
  DownSmash = 13,
  NeutralSpecial = 14,
  SideSpecial = 15,
  UpSpecial = 16,
  DownSpecial = 17,
}

export type MoveCategory = 'ground' | 'aerial' | 'smash' | 'special';
export type MoveFacingBehavior = 'lock' | 'flip_to_input' | 'preserve' | 'reverse';

export interface MoveCancelRule {
  readonly trigger: 'onHit' | 'onShield' | 'alwaysAfterActive';
  readonly allowedTargets: readonly AttackId[];
  readonly windowStartFrame: number;
  readonly windowEndFrame?: number;
}

export interface MoveImpulse {
  readonly frame: number;
  readonly vx?: number;
  readonly vy?: number;
  readonly addVx?: number;
  readonly addVy?: number;
  readonly overrideAirGravity?: boolean;
}

export interface MoveAnimationSpec {
  readonly pose:
    | 'slash_light'
    | 'slash_heavy'
    | 'spin'
    | 'uppercut'
    | 'low_sweep'
    | 'dash_lunge'
    | 'thrust'
    | 'dive_kick'
    | 'pounce'
    | 'counter'
    | 'parry_slash'
    | 'twin_flurry'
    | 'upper_ascent';
  readonly lungePx?: number;
  readonly tiltAngle?: number;
  readonly trailStyle?:
    | 'arc'
    | 'twin_arc'
    | 'thrust'
    | 'spin'
    | 'crescent'
    | 'ember_flash'
    | 'shield_burst';
}

export interface MoveVfxSpec {
  readonly accentIntensity: number;
  readonly arcRadius?: number;
  readonly arcStartRad?: number;
  readonly arcEndRad?: number;
  readonly sparkOnHit?: boolean;
  readonly heavyImpact?: boolean;
}

export interface CounterWindowSpec {
  readonly startFrame: number;
  readonly endFrame: number;
  readonly damageMultiplier: number;
  readonly minDamage: number;
  readonly maxDamage: number;
  readonly riposteAttackId: AttackId;
}

export interface AttackHitGroup {
  readonly groupIndex: number;
  readonly startFrame: number;
  readonly endFrame: number;
  readonly damage: number;
  readonly baseKnockback: number;
  readonly hitstunFrames: number;
  readonly knockbackAngleX: number;
  readonly knockbackAngleY: number;
  readonly hitbox: Aabb;
  readonly shieldDamageBonus?: number;
  readonly backstabBonus?: boolean;
  readonly sweetspot?: boolean;
}

export interface Attack {
  id: AttackId;
  name: string;
  startupFrames: number;
  activeFrames: number;
  recoveryFrames: number;
  requiresGround: boolean;
  requiresAir: boolean;
  damage: number;
  baseKnockback: number;
  hitstunFrames: number;
  knockbackAngleX: number;
  knockbackAngleY: number;
  hitbox: Aabb;
  /** Optional explicit multi-hit groups. When omitted, attack deals a single hit across activeFrames. */
  hitGroups?: readonly AttackHitGroup[];
  /** Phase 3 data-driven metadata */
  category?: MoveCategory;
  inputMapping?: string;
  facingBehavior?: MoveFacingBehavior;
  cooldownFrames?: number;
  cancelRules?: readonly MoveCancelRule[];
  impulses?: readonly MoveImpulse[];
  invulnWindow?: { readonly startFrame: number; readonly endFrame: number };
  superArmorWindow?: { readonly startFrame: number; readonly endFrame: number };
  counterWindow?: CounterWindowSpec;
  grantsHelplessOnEnd?: boolean;
  landingLagFrames?: number;
  shieldDamageBonus?: number;
  backstabMultiplier?: number;
  animation?: MoveAnimationSpec;
  vfx?: MoveVfxSpec;
}

export interface PlayerIntent {
  moveLeft: boolean;
  moveRight: boolean;
  jumpPressed: boolean;
  fastFallHeld: boolean;
  /** True while jump button is held (used for short-hop vs full-hop; omitted defaults to full-hop). */
  jumpHeld?: boolean;
  /** True while explicit run/sprint modifier is held. */
  runHeld?: boolean;
  /** Edge-triggered downward press for intentional one-way platform drop-through. */
  downPressed?: boolean;
  /** Edge-triggered tech press for ground tech upon hitstun landing. */
  techPressed?: boolean;
}

export interface CombatIntent {
  jabPressed: boolean;
  ftiltPressed: boolean;
  nairPressed: boolean;
  /** Phase 3 extended directional & move inputs (optional for backward compatibility). */
  upHeld?: boolean;
  upPressed?: boolean;
  downHeld?: boolean;
  attackPressed?: boolean;
  specialPressed?: boolean;
  smashPressed?: boolean;
  shieldHeld?: boolean;
  dodgePressed?: boolean;
  moveOverride?: AttackId;
}

export interface FighterInputFrame {
  motion: PlayerIntent;
  combat: CombatIntent;
}

export enum FighterState {
  Idle = 0,
  Attacking = 1,
  Hitstun = 2,
  Landing = 3,
  Knockdown = 4,
  TechRoll = 5,
  Shielding = 6,
  ShieldStun = 7,
  ShieldBreak = 8,
  Dodge = 9,
}

export type DodgeKind = 'none' | 'spot' | 'roll' | 'air';

export enum MatchPhase {
  Fighting = 0,
  MatchOver = 1,
}

export enum SfxId {
  None = 0,
  MenuMove = 1,
  MenuConfirm = 2,
  MenuCancel = 3,
  MenuBack = 4,
  Jump = 5,
  DoubleJump = 6,
  HitLight = 7,
  HitHeavy = 8,
  HitSpark = 9,
  Ko = 10,
  MatchStart = 11,
  Rematch = 12,
  Pause = 13,
  Unpause = 14,
  LoadingTick = 15,
  Error = 16,
  ShieldHit = 17,
  ShieldBreak = 18,
  Dodge = 19,
  CounterTrigger = 20,
}

export type FighterId = 'cat_01' | 'cat_02' | 'cat_03';
export type ArenaId =
  | 'ember_citadel'
  | 'moonlit_rooftops'
  | 'obsidian_bridge'
  | 'sky_spire';
export type DifficultyName = 'easy' | 'standard' | 'hard';
export type GameMode = 'cpu' | 'local2p';

export interface KeyBindings {
  moveLeft: string;
  moveRight: string;
  jump: string;
  fastFall: string;
  jab: string;
  ftilt: string;
  nair: string;
}

export interface Settings {
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  masterMute: boolean;
  sfxMute: boolean;
  musicMute: boolean;
  screenShake: boolean;
  colorBlindPalette: boolean;
  aiDifficulty: DifficultyName;
  gameMode: GameMode;
  p1Fighter: FighterId;
  p2Fighter: FighterId;
  arenaId: ArenaId;
  p1Bindings: KeyBindings;
  p2Bindings: KeyBindings;
}

export interface FighterIdentity {
  id: FighterId;
  code: string;
  name: string;
  subtitle: string;
  weapon: string;
  accentColor: Color;
  slashPrimary: string;
  slashSecondary: string;
  badgeColor: string;
}

export interface FighterProfile extends FighterIdentity {
  imageUrl: string;
}

export interface HitEvent {
  x: number;
  y: number;
  valid: boolean;
  attackerIndex: number;
}

export type IntroBannerState = 0 | 1 | 2;
export type BlastZoneSide = 'left' | 'right' | 'top' | 'bottom';

export interface BlastZones {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}
