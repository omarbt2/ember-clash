import cat01Url from '../assets/images/cat_01_siamese_fighter_1797021847435.jpg';
import cat02Url from '../assets/images/cat_02_white_fighter_1797021846403.jpg';
import cat03Url from '../assets/images/cat_03_black_assassin_1797021863054.jpg';
import type { Color, DifficultyName, FighterId, FighterProfile, KeyBindings, Settings } from './types';

export const CONFIG = {
  windowTitle: 'Ember Clash',
  renderWidth: 1280,
  renderHeight: 720,
  targetFps: 60,
  fixedStepSeconds: 1 / 60,
  maxDeltaSeconds: 1 / 15,
  maxSimTicksPerFrame: 4,
  matchZoom: 1.24,
} as const;

export const COLORS: Record<string, Color> = {
  clear: { r: 14, g: 18, b: 30, a: 255 },
  fighterP1: { r: 235, g: 95, b: 75, a: 255 },
  fighterP2: { r: 80, g: 155, b: 235, a: 255 },
  fighterP1CB: { r: 255, g: 215, b: 55, a: 255 },
  fighterP2CB: { r: 55, g: 150, b: 245, a: 255 },
  accent: { r: 240, g: 200, b: 80, a: 255 },
  hudText: { r: 245, g: 245, b: 250, a: 255 },
  hudTextColorBlind: { r: 255, g: 220, b: 60, a: 255 },
  hudStockLost: { r: 65, g: 70, b: 88, a: 255 },
  koBanner: { r: 250, g: 230, b: 90, a: 255 },
  hitSparkInner: { r: 255, g: 255, b: 230, a: 255 },
  hitSparkOuter: { r: 250, g: 180, b: 60, a: 255 },
  arenaBgTop: { r: 18, g: 24, b: 44, a: 255 },
  arenaBgBottom: { r: 8, g: 12, b: 24, a: 255 },
  arenaPlatformTop: { r: 92, g: 162, b: 214, a: 255 },
  arenaPlatformBody: { r: 48, g: 92, b: 138, a: 255 },
  arenaPlatformRim: { r: 240, g: 212, b: 90, a: 255 },
  arenaDeathZoneTint: { r: 140, g: 30, b: 40, a: 255 },
};

export const PHYSICS = {
  gravity: 0.8,
  walkSpeed: 6.0,
  firstJumpVelocity: -14.0,
  doubleJumpVelocity: -12.0,
  airControl: 0.7,
  terminalVelocity: 16.0,
  fastFallMultiplier: 1.5,
} as const;

export const COMBAT = {
  knockbackDamageDivisor: 100,
  maxDamagePercent: 999,
  minHitstunFrames: 4,
  startingStocks: 3,
  respawnInvulnSeconds: 1.5,
  respawnDelaySeconds: 0.5,
  koBannerInitialSeconds: 1.5,
  hitSparkFrames: 6,
  hitStopFrames: 3,
  introBannerReadyFrames: 60,
  introBannerFightFrames: 60,
  aiStartupGraceTicks: 90,
  aiAttackCooldownTicks: 30,
  koShakeMagnitude: 12.0,
  koShakeFrames: 14,
} as const;

export interface AiDifficultyConfig {
  reactionDelayTicks: number;
  attackFrequency: number;
  recoveryPriority: number;
  defensiveThresholdPercent: number;
  jumpAggression: number;
  seed: number;
}

export const AI_DIFFICULTIES: Record<DifficultyName, AiDifficultyConfig> = {
  easy: {
    reactionDelayTicks: 70,
    attackFrequency: 35,
    recoveryPriority: 50,
    defensiveThresholdPercent: 100,
    jumpAggression: 20,
    seed: 0xe45e,
  },
  standard: {
    reactionDelayTicks: 40,
    attackFrequency: 60,
    recoveryPriority: 80,
    defensiveThresholdPercent: 90,
    jumpAggression: 35,
    seed: 0xc1a5,
  },
  hard: {
    reactionDelayTicks: 18,
    attackFrequency: 85,
    recoveryPriority: 95,
    defensiveThresholdPercent: 70,
    jumpAggression: 55,
    seed: 0xb0b5,
  },
};

export const AI_RANGES = {
  jabRangePx: 60.0,
  ftiltRangePx: 90.0,
  nairRangePx: 70.0,
  retreatDurationTicks: 60,
  defendDurationTicks: 30,
} as const;

export const FIGHTER_ROSTER: FighterProfile[] = [
  {
    id: 'cat_01',
    code: 'CAT_01',
    name: 'SIAMESE BLADE',
    subtitle: 'Siamese Feline Fighter',
    weapon: 'Twin Curved Blades',
    imageUrl: cat01Url,
    accentColor: { r: 235, g: 138, b: 78, a: 255 },
    slashPrimary: '#ffdc96',
    slashSecondary: '#e8784a',
    badgeColor: '#e88b4a',
  },
  {
    id: 'cat_02',
    code: 'CAT_02',
    name: 'IVORY TEMPEST',
    subtitle: 'White Feline Fighter',
    weapon: 'Steel-Edge Short Sword',
    imageUrl: cat02Url,
    accentColor: { r: 112, g: 190, b: 245, a: 255 },
    slashPrimary: '#e4f6ff',
    slashSecondary: '#66b8f2',
    badgeColor: '#66b8f2',
  },
  {
    id: 'cat_03',
    code: 'CAT_03',
    name: 'EMBER SHADE',
    subtitle: 'Black Feline Assassin',
    weapon: 'Black-Steel Dagger',
    imageUrl: cat03Url,
    accentColor: { r: 238, g: 156, b: 58, a: 255 },
    slashPrimary: '#ffd27a',
    slashSecondary: '#c85e2a',
    badgeColor: '#d97a36',
  },
];

export function getFighterProfile(id: FighterId): FighterProfile {
  return FIGHTER_ROSTER.find((f) => f.id === id) ?? FIGHTER_ROSTER[0];
}

export const DEFAULT_P1_BINDINGS: KeyBindings = {
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  jump: 'KeyW',
  fastFall: 'KeyS',
  jab: 'KeyJ',
  ftilt: 'KeyK',
  nair: 'KeyL',
};

export const DEFAULT_P2_BINDINGS: KeyBindings = {
  moveLeft: 'ArrowLeft',
  moveRight: 'ArrowRight',
  jump: 'ArrowUp',
  fastFall: 'ArrowDown',
  jab: 'Numpad1',
  ftilt: 'Numpad2',
  nair: 'Numpad3',
};

export function createDefaultSettings(): Settings {
  return {
    masterVolume: 80,
    sfxVolume: 80,
    musicVolume: 60,
    masterMute: false,
    sfxMute: false,
    musicMute: false,
    screenShake: true,
    colorBlindPalette: false,
    aiDifficulty: 'standard',
    gameMode: 'cpu',
    p1Fighter: 'cat_01',
    p2Fighter: 'cat_02',
    p1Bindings: { ...DEFAULT_P1_BINDINGS },
    p2Bindings: { ...DEFAULT_P2_BINDINGS },
  };
}

export function rgbaStr(c: Color, alphaOverride?: number): string {
  const a = alphaOverride !== undefined ? alphaOverride : c.a / 255;
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${a})`;
}
