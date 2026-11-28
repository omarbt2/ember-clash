#include "Gameplay/FighterProfile.h"
#include "Physics/Motion.h"

#include <cassert>
#include <cmath>

using namespace ember;

int main() {
    const FighterProfile& kaelen = fighter_profile(FighterId::KaelenAshforge);
    const FighterProfile& torga = fighter_profile(FighterId::TorgaStonehide);

    assert(kaelen.display_name == "Kaelen Ashforge");
    assert(torga.display_name == "Torga Stonehide");
    assert(kaelen.weight == 100);
    assert(torga.weight == 135);
    assert(default_fighter_for_slot(0) == FighterId::KaelenAshforge);
    assert(default_fighter_for_slot(1) == FighterId::TorgaStonehide);

    // Profiles must affect the actual platform-agnostic simulation, not just
    // metadata or the color palette.
    MotionState state{};
    state.grounded = true;
    PlayerIntent move_right{};
    move_right.move_right = true;
    const MotionResult kaelen_motion = step_motion(state, move_right, kaelen.motion);
    const MotionResult torga_motion = step_motion(state, move_right, torga.motion);
    assert(kaelen_motion.velocity.x > torga_motion.velocity.x);
    assert(std::abs(kaelen_motion.velocity.x - 6.0) < 1e-9);
    assert(std::abs(torga_motion.velocity.x - 4.8) < 1e-9);

    PlayerIntent jump{};
    jump.jump_pressed = true;
    const MotionResult kaelen_jump = step_motion(state, jump, kaelen.motion);
    const MotionResult torga_jump = step_motion(state, jump, torga.motion);
    assert(kaelen_jump.velocity.y < torga_jump.velocity.y);

    const double kaelen_launch_scale = 100.0 / kaelen.weight;
    const double torga_launch_scale = 100.0 / torga.weight;
    assert(std::abs(kaelen_launch_scale - 1.0) < 1e-9);
    assert(torga_launch_scale < kaelen_launch_scale);

    assert(fighter_profile_is_valid(kaelen));
    assert(fighter_profile_is_valid(torga));
    return 0;
}
