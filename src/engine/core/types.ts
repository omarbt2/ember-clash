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
}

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
