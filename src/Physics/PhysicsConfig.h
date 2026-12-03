#pragma once

// -----------------------------------------------------------------------------
// Physics tuning constants.
// All lengths are pixels and all per-tick values assume a 60 Hz simulation.
// -----------------------------------------------------------------------------

namespace ember::physics {

inline constexpr double kGravity = 0.8;
inline constexpr double kWalkSpeed = 6.0;

// Ground movement: accelerate into a run, brake more firmly on direction
// reversals, and coast to a stop when input is released.
inline constexpr double kGroundAcceleration = 1.15;
inline constexpr double kGroundBraking = 1.80;
inline constexpr double kGroundFriction = 0.90;

inline constexpr int kJumpBufferTicks = 6;
inline constexpr int kCoyoteTicks = 6;
inline constexpr double kRunSpeedMultiplier = 1.45;
inline constexpr double kFirstJumpVelocity = -14.0;
inline constexpr double kDoubleJumpVelocity = -12.0;
inline constexpr double kJumpCutVelocity = -7.0;

inline constexpr double kAirControl = 0.70;
inline constexpr double kTerminalVelocity = 16.0;
inline constexpr double kFastFallMultiplier = 1.5;

inline constexpr double kDirectionalInfluenceAcceleration = 0.14;
inline constexpr double kDirectionalInfluenceMaxRotationDegrees = 15.0;

inline constexpr int kTechInputBufferTicks = 8;
inline constexpr int kTechDurationTicks = 10;
inline constexpr int kLedgeInvulnerabilityTicks = 40;
inline constexpr int kLedgeRegrabLockoutTicks = 12;
inline constexpr int kLedgeHangMaxTicks = 180;
inline constexpr double kLedgeJumpVelocity = -12.0;
inline constexpr double kLedgeJumpHorizontalSpeed = 3.5;

} // namespace ember::physics
