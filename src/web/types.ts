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
}

export interface PlayerIntent {
  moveLeft: boolean;
  moveRight: boolean;
  jumpPressed: boolean;
  fastFallHeld: boolean;
}

export interface CombatIntent {
  jabPressed: boolean;
  ftiltPressed: boolean;
  nairPressed: boolean;
}

export enum FighterState {
  Idle = 0,
  Attacking = 1,
  Hitstun = 2,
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
  p1Bindings: KeyBindings;
  p2Bindings: KeyBindings;
}

export interface FighterProfile {
  id: FighterId;
  code: string;
  name: string;
  subtitle: string;
  weapon: string;
  imageUrl: string;
  accentColor: Color;
  slashPrimary: string;
  slashSecondary: string;
  badgeColor: string;
}

export interface HitEvent {
  x: number;
  y: number;
  valid: boolean;
  attackerIndex: number;
}
