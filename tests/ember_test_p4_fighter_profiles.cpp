#include "Gameplay/FighterProfile.h"
#include "Gameplay/Fighter.h"
#include "World/Arena.h"
#include "Physics/Motion.h"

#include <algorithm>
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
    MotionResult kaelen_motion{};
    MotionResult torga_motion{};
    MotionState kaelen_state = state;
    MotionState torga_state = state;
    for (int tick = 0; tick < 16; ++tick) {
        kaelen_motion = step_motion(kaelen_state, move_right, kaelen.motion);
        torga_motion = step_motion(torga_state, move_right, torga.motion);
        kaelen_state = MotionState{kaelen_motion.velocity, kaelen_motion.grounded,
            kaelen_motion.jumps_remaining, kaelen_motion.jump_buffer_ticks,
            kaelen_motion.coyote_ticks};
        torga_state = MotionState{torga_motion.velocity, torga_motion.grounded,
            torga_motion.jumps_remaining, torga_motion.jump_buffer_ticks,
            torga_motion.coyote_ticks};
    }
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

    // P3 move staleness uses the last eight successful moves. A swing adds
    // itself once even when it has multiple hitbox groups; its multiplier is
    // captured at attack start and does not change mid-swing.
    Arena arena;
    Fighter stale_torga(1, arena, FighterId::TorgaStonehide);
    for (int hit = 0; hit < 8; ++hit) {
        CombatIntent jab{};
        jab.jab_pressed = true;
        stale_torga.update(PlayerIntent{}, jab, arena);
        const double expected = std::max(0.60, 1.0 - 0.05 * hit);
        assert(std::abs(stale_torga.current_swing_staleness_multiplier()
                        - expected) < 1e-9);

        stale_torga.record_successful_hit(AttackId::Jab);
        stale_torga.record_successful_hit(AttackId::Jab); // same swing: no duplicate
        const double after_hit = std::max(0.60, 1.0 - 0.05 * (hit + 1));
        assert(std::abs(stale_torga.staleness_multiplier_for(AttackId::Jab)
                        - after_hit) < 1e-9);

        for (int tick = 0; tick < attack_total_frames(get_attack(AttackId::Jab)); ++tick)
            stale_torga.update(PlayerIntent{}, CombatIntent{}, arena);
    }
    assert(std::abs(stale_torga.staleness_multiplier_for(AttackId::Jab)
                    - 0.60) < 1e-9);
    assert(std::abs(stale_torga.staleness_multiplier_for(AttackId::ForwardTilt)
                    - 1.0) < 1e-9);

    const Fighter::Snapshot stale_checkpoint = stale_torga.capture_state();
    Fighter restored_torga(1, arena, FighterId::TorgaStonehide);
    assert(restored_torga.restore_state(stale_checkpoint));
    assert(std::abs(restored_torga.staleness_multiplier_for(AttackId::Jab)
                    - 0.60) < 1e-9);
    return 0;
}
