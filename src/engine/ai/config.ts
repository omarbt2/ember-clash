import type { DifficultyName } from '../core/types.ts';

export interface AiDifficultyConfig {
  reactionDelayTicks: number;
  attackFrequency: number;
  recoveryPriority: number;
  defensiveThresholdPercent: number;
  jumpAggression: number;
  seed: number;
}

/**
 * Authoritative AI difficulty presets matching src/Gameplay/AiConfig.h verbatim.
 */
export const AI_DIFFICULTIES: Readonly<Record<DifficultyName, Readonly<AiDifficultyConfig>>> = {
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

/**
 * Authoritative AI range and state duration constants matching src/Gameplay/AiConfig.h verbatim.
 */
export const AI_RANGES = {
  jabRangePx: 60.0,
  ftiltRangePx: 90.0,
  nairRangePx: 70.0,
  retreatDurationTicks: 60,
  defendDurationTicks: 30,
} as const;
