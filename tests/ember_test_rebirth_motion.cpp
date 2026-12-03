#include "Physics/Motion.h"

#include <cassert>
#include <cmath>

using namespace ember;

int main() {
    MotionState grounded{};
    grounded.grounded = true;
    PlayerIntent jump{};
    jump.jump_pressed = true;
    const MotionResult first = step_motion(grounded, jump);
    assert(first.velocity.y < 0.0);
    assert(first.jumps_remaining == 1);
    assert(first.jump_buffer_ticks == 0);

    MotionState coyote{};
    coyote.grounded = false;
    coyote.jumps_remaining = 2;
    coyote.coyote_ticks = physics::kCoyoteTicks - 1;
    const MotionResult late = step_motion(coyote, jump);
    assert(late.velocity.y < 0.0);
    assert(late.jumps_remaining == 1);
    assert(late.coyote_ticks == 0);

    MotionState expired{};
    expired.grounded = false;
    expired.jumps_remaining = 1;
    expired.coyote_ticks = 0;
    const MotionResult double_jump = step_motion(expired, jump);
    assert(double_jump.velocity.y < 0.0);
    assert(double_jump.jumps_remaining == 0);

    MotionState airborne{};
    airborne.grounded = false;
    airborne.jumps_remaining = 0;
    airborne.jump_buffer_ticks = 3;
    const MotionResult buffered = step_motion(airborne, PlayerIntent{});
    assert(buffered.jump_buffer_ticks == 2);
    MotionState landing{};
    landing.grounded = true;
    landing.jumps_remaining = 2;
    landing.jump_buffer_ticks = buffered.jump_buffer_ticks;
    const MotionResult auto_jump = step_motion(landing, PlayerIntent{});
    assert(auto_jump.velocity.y < 0.0);
    assert(auto_jump.jump_buffer_ticks == 0);

    // Ground acceleration is gradual, run reaches a higher speed, and release
    // friction coasts to a stop instead of changing velocity instantly.
    MotionState on_ground{};
    on_ground.grounded = true;
    PlayerIntent walk{};
    walk.move_right = true;
    MotionResult walk_result = step_motion(on_ground, walk);
    assert(walk_result.velocity.x > 0.0);
    assert(walk_result.velocity.x < physics::kWalkSpeed);
    PlayerIntent run = walk;
    run.run_held = true;
    MotionResult run_result = step_motion(on_ground, run);
    for (int tick = 0; tick < 12; ++tick) {
        walk_result = step_motion(MotionState{walk_result.velocity,
            walk_result.grounded, walk_result.jumps_remaining,
            walk_result.jump_buffer_ticks, walk_result.coyote_ticks}, walk);
        run_result = step_motion(MotionState{run_result.velocity,
            run_result.grounded, run_result.jumps_remaining,
            run_result.jump_buffer_ticks, run_result.coyote_ticks}, run);
    }
    assert(std::abs(walk_result.velocity.x - physics::kWalkSpeed) < 1e-9);
    assert(run_result.velocity.x > walk_result.velocity.x);

    PlayerIntent neutral{};
    MotionResult coast = step_motion(MotionState{walk_result.velocity, true,
        2, 0, 0}, neutral);
    assert(coast.velocity.x < walk_result.velocity.x);
    for (int tick = 0; tick < 10; ++tick) {
        coast = step_motion(MotionState{coast.velocity, true, 2, 0, 0}, neutral);
    }
    assert(std::abs(coast.velocity.x) < 1e-9);

    // Reversing direction applies braking before building speed the other way.
    PlayerIntent left{};
    left.move_left = true;
    const MotionResult braking = step_motion(
        MotionState{Vec2{physics::kWalkSpeed, 0.0}, true, 2, 0, 0}, left);
    assert(braking.velocity.x > 0.0);
    assert(braking.velocity.x < physics::kWalkSpeed);

    // Opposing simultaneous directions cancel rather than choosing a side.
    PlayerIntent contradictory{};
    contradictory.move_left = true;
    contradictory.move_right = true;
    const MotionResult no_direction = step_motion(on_ground, contradictory);
    assert(std::abs(no_direction.velocity.x) < 1e-9);
    return 0;
}
