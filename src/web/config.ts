import cat01Url from '../assets/images/cat_01_siamese_fighter_1797021847435.jpg';
import cat02Url from '../assets/images/cat_02_white_fighter_1797021846403.jpg';
import cat03Url from '../assets/images/cat_03_black_assassin_1797021863054.jpg';
import {
  AI_DIFFICULTIES,
  AI_RANGES,
  COMBAT_CONFIG,
  DEFAULT_P1_BINDINGS,
  DEFAULT_P2_BINDINGS,
  FIGHTER_IDENTITIES,
  PHYSICS_CONFIG,
  SIMULATION_CONFIG,
} from '../engine/index.ts';
import type { AiDifficultyConfig } from '../engine/ai/config.ts';
import type { Color, FighterId, FighterProfile, Settings } from './types';

export { AI_DIFFICULTIES, AI_RANGES, DEFAULT_P1_BINDINGS, DEFAULT_P2_BINDINGS };
export type { AiDifficultyConfig };

export const CONFIG = SIMULATION_CONFIG;
export const PHYSICS = PHYSICS_CONFIG;
export const COMBAT = COMBAT_CONFIG;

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

const FIGHTER_IMAGE_URLS: Record<FighterId, string> = {
  cat_01: cat01Url,
  cat_02: cat02Url,
  cat_03: cat03Url,
};

export const FIGHTER_ROSTER: FighterProfile[] = FIGHTER_IDENTITIES.map((identity) => ({
  ...identity,
  imageUrl: FIGHTER_IMAGE_URLS[identity.id],
}));

export function getFighterProfile(id: FighterId): FighterProfile {
  return FIGHTER_ROSTER.find((f) => f.id === id) ?? FIGHTER_ROSTER[0];
}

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
    arenaId: 'obsidian_bridge',
    p1Bindings: { ...DEFAULT_P1_BINDINGS },
    p2Bindings: { ...DEFAULT_P2_BINDINGS },
  };
}

export function rgbaStr(c: Color, alphaOverride?: number): string {
  const a = alphaOverride !== undefined ? alphaOverride : c.a / 255;
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${a})`;
}
