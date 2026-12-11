/**
 * Authoritative combat & match-flow constants.
 * Matches src/Gameplay/CombatConfig.h and existing src/web/config.ts verbatim.
 */
export const COMBAT_CONFIG = {
  knockbackDamageDivisor: 100,
  maxDamagePercent: 999,
  minHitstunFrames: 4,
  startingStocks: 3,
  respawnInvulnSeconds: 1.5,
  respawnDelaySeconds: 0.5,
  koBannerInitialSeconds: 1.5,
  maxHitSparks: 4,
  hitSparkFrames: 6,
  hitStopFrames: 3,
  introBannerReadyFrames: 60,
  introBannerFightFrames: 60,
  aiStartupGraceTicks: 90,
  aiAttackCooldownTicks: 30,
  koShakeMagnitude: 12.0,
  koShakeFrames: 14,
} as const;

export type CombatConfig = typeof COMBAT_CONFIG;
