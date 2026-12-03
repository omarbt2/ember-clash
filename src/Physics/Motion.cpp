#include "Physics/Motion.h"

#include <algorithm>

namespace ember {
namespace {

double approach(double value, double target, double delta) {
    if (value < target) return std::min(value + delta, target);
    if (value > target) return std::max(value - delta, target);
    return target;
}

} // namespace

// All motion constants are expressed per 60 Hz simulation tick. The caller
// must invoke this exactly once for each fixed simulation tick.
MotionResult step_motion(const MotionState& current, const PlayerIntent& intent,
                        MotionTuning tuning) {
    MotionResult next;
    next.velocity = current.velocity;
    next.grounded = current.grounded;
    next.jumps_remaining = current.jumps_remaining;
    next.jump_buffer_ticks = intent.jump_pressed
        ? physics::kJumpBufferTicks : std::max(0, current.jump_buffer_ticks - 1);
    next.coyote_ticks = current.grounded
        ? physics::kCoyoteTicks : std::max(0, current.coyote_ticks - 1);

    const double speed = physics::kWalkSpeed * tuning.walk
        * (intent.run_held ? physics::kRunSpeedMultiplier : 1.0);
    double target_vx = 0.0;
    if (intent.move_left) target_vx -= speed;
    if (intent.move_right) target_vx += speed;

    if (next.grounded) {
        if (target_vx == 0.0) {
            // Release input decelerates smoothly rather than killing all
            // horizontal momentum in one tick.
            next.velocity.x = approach(
                next.velocity.x, 0.0, physics::kGroundFriction);
        } else {
            const bool reversing = next.velocity.x != 0.0
                && ((next.velocity.x < 0.0) != (target_vx < 0.0));
            const double accel = reversing
                ? physics::kGroundBraking : physics::kGroundAcceleration;
            next.velocity.x = approach(
                next.velocity.x, target_vx, accel * tuning.walk);
        }
        next.jumps_remaining = 2;
    } else {
        const double max_delta = physics::kAirControl * physics::kWalkSpeed * tuning.walk;
        next.velocity.x = approach(next.velocity.x, target_vx, max_delta);
    }

    // Buffered jump can fire on landing; coyote time permits a late first jump.
    if (next.jump_buffer_ticks > 0 && (next.grounded || next.coyote_ticks > 0)
        && next.jumps_remaining >= 1) {
        next.velocity.y = physics::kFirstJumpVelocity * tuning.jump;
        next.jumps_remaining = std::max(0, next.jumps_remaining - 1);
        next.grounded = false;
        next.coyote_ticks = 0;
        next.jump_buffer_ticks = 0;
    } else if (next.jump_buffer_ticks > 0 && !next.grounded && next.jumps_remaining > 0) {
        next.velocity.y = physics::kDoubleJumpVelocity * tuning.jump;
        --next.jumps_remaining;
        next.jump_buffer_ticks = 0;
    }

    double gravity = physics::kGravity;
    if (intent.fast_fall_held && next.velocity.y > 0.0)
        gravity *= physics::kFastFallMultiplier;
    next.velocity.y = std::min(next.velocity.y + gravity, physics::kTerminalVelocity);
    return next;
}

} // namespace ember
