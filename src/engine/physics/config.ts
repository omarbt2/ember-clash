/**
 * Authoritative baseline physics constants (units: pixels per 60 Hz simulation tick).
 * Matches src/Physics/PhysicsConfig.h verbatim — do not alter without explicit approval.
 */
export const PHYSICS_CONFIG = {
  gravity: 0.8,
  walkSpeed: 6.0,
  firstJumpVelocity: -14.0,
  doubleJumpVelocity: -12.0,
  airControl: 0.7,
  terminalVelocity: 16.0,
  fastFallMultiplier: 1.5,
} as const;

export type PhysicsConfig = typeof PHYSICS_CONFIG;

/**
 * Phase 1 movement, platform, landing, DI, and tech tuning constants (60 Hz tick units).
 * Built cleanly on top of PHYSICS_CONFIG without modifying baseline constants.
 */
export const MOVEMENT_CONFIG = {
  // Ground locomotion
  groundAccel: 0.9,
  groundRunSpeed: 8.4,
  groundRunAccel: 1.15,
  runRampTicks: 14,
  groundFriction: 0.75,
  turnaroundTraction: 1.65,
  hitstunGroundDrag: 0.88,
  attackGroundDrag: 0.86,

  // Jumping, short-hop, buffer, and coyote time
  shortHopVelocity: -9.2,
  shortHopWindowFrames: 4,
  jumpBufferFrames: 6,
  coyoteTimeFrames: 5,

  // Air locomotion & Directional Influence (DI)
  airAccel: 0.55,
  airMaxSpeed: 6.2,
  airDrag: 0.04,
  diAccelX: 0.16,
  diAccelY: 0.12,
  diLaunchAngleRadians: (18 * Math.PI) / 180,

  // One-way platform drop-through
  dropThroughFrames: 10,
  oneWayTopSnapEpsilon: 4,

  // Landing, knockdown, and ground tech
  normalLandingLagFrames: 4,
  aerialLandingLagFrames: 8,
  hardLandingVelocityThreshold: 8.0,
  knockdownImpactThreshold: 3.0,
  knockdownDurationFrames: 24,
  knockdownGetupInvulnFrames: 8,
  techWindowFrames: 10,
  techRollDurationFrames: 14,
  techRollInvulnFrames: 10,
  techRollSpeed: 5.5,
} as const;

export type MovementConfig = typeof MOVEMENT_CONFIG;
