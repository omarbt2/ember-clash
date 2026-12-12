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

export const DEFENSE_CONFIG = {
  maxShieldHp: 60,
  shieldDecayPerFrame: 0.12,
  shieldRegenPerFrame: 0.16,
  shieldReleaseLagFrames: 5,
  shieldStunBaseFrames: 4,
  shieldStunPerDamage: 0.55,
  shieldBreakStunFrames: 105,
  shieldBreakPopVy: -10.5,
  shieldPushbackScale: 0.42,
  spotDodgeDurationFrames: 18,
  spotDodgeInvulnStart: 2,
  spotDodgeInvulnEnd: 11,
  rollDurationFrames: 24,
  rollInvulnStart: 3,
  rollInvulnEnd: 13,
  rollSpeed: 8.8,
  airDodgeDurationFrames: 26,
  airDodgeInvulnStart: 3,
  airDodgeInvulnEnd: 14,
  airDodgeSpeed: 7.4,
  airDodgeLandingLagFrames: 10,
} as const;

export type CombatConfig = typeof COMBAT_CONFIG;
export type DefenseConfig = typeof DEFENSE_CONFIG;
