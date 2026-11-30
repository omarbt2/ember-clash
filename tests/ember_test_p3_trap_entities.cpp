#include "Gameplay/Match.h"
#include "Input/InputManager.h"

#include <cassert>

using namespace ember;

int main() {
    {
        Match match;
        InputManager input;
        match.set_ai(0, nullptr);
        match.set_ai(1, nullptr);
        match.force_live_state_for_test();

        Fighter& victim = match.fighter(1);
        victim.body().x = 360.0f;
        victim.body().y = 300.0f;
        const Aabb bounds = victim.body();

        const int slot = match.spawn_trap(
            0, bounds, 4, 90, 5, 2, 12,
            40, 2, 5, 1, 2, false);
        assert(slot == 0);

        // A second live trap from the same owner exceeds max_per_owner.
        assert(match.spawn_trap(
            0, Aabb{bounds.x + 100.0f, bounds.y, 24.0f, 12.0f},
            3, 90, 2, 2, 8, 30, 0, 10, 1, 2, false) == -1);

        Match::Snapshot checkpoint = match.capture_state();
        assert(checkpoint.version == 14);
        const Match::TrapState& saved = checkpoint.traps[static_cast<std::size_t>(slot)];
        assert(saved.active && saved.owner_index == 0);
        assert(saved.angle == 90);
        assert(saved.ticks_remaining == 40);
        assert(saved.arm_delay_ticks == 2);
        assert(saved.rehit_cooldown_ticks == 5);
        assert(saved.max_per_owner == 1);
        assert(saved.target_mask == 2);
        assert(!saved.die_with_owner);

        const std::uint64_t checkpoint_hash = match.state_hash();
        assert(match.restore_state(checkpoint));
        assert(match.state_hash() == checkpoint_hash);

        match.update(input);
        auto state = match.capture_state();
        assert(state.traps[0].active);
        assert(state.traps[0].arm_delay_ticks == 1);
        assert(match.fighter(1).damage_percent() == 0);

        match.update(input);
        state = match.capture_state();
        assert(state.traps[0].active);
        assert(state.traps[0].arm_delay_ticks == 0);
        assert(match.fighter(1).damage_percent() == 0);

        match.update(input);
        state = match.capture_state();
        assert(match.fighter(1).damage_percent() == 4);
        assert(state.traps[0].rehit_ticks[1] == 5);
        assert(state.traps[0].ticks_remaining == 37);
    }

    {
        Match match;
        InputManager input;
        match.set_ai(0, nullptr);
        match.set_ai(1, nullptr);
        match.force_live_state_for_test();

        Fighter& victim = match.fighter(1);
        victim.body().x = 360.0f;
        victim.body().y = 300.0f;

        // A mask targeting only P1 must not damage P2 (the owner is also
        // excluded by the trap's owner rule).
        assert(match.spawn_trap(
            0, victim.body(), 4, 90, 5, 2, 12,
            30, 0, 5, 1, 1, false) == 0);
        for (int i = 0; i < 4; ++i) match.update(input);
        assert(match.fighter(1).damage_percent() == 0);
    }

    {
        Match match;
        InputManager input;
        match.set_ai(0, nullptr);
        match.set_ai(1, nullptr);
        match.force_live_state_for_test();

        Fighter& victim = match.fighter(1);
        victim.body().x = 360.0f;
        victim.body().y = 300.0f;
        assert(match.spawn_trap(
            0, victim.body(), 4, 90, 5, 2, 12,
            30, 0, 5, 1, 2, true) == 0);

        match.fighter(0).set_dead_for_test(true);
        match.update(input);
        assert(!match.capture_state().traps[0].active);
    }

    {
        Match match;
        // Invalid owner, zero-sized geometry, and invalid target masks are rejected.
        assert(match.spawn_trap(
            -1, Aabb{1.0f, 1.0f, 20.0f, 10.0f},
            4, 90, 5, 2, 12, 30, 0, 5, 1, 2, false) == -1);
        assert(match.spawn_trap(
            0, Aabb{1.0f, 1.0f, 0.0f, 10.0f},
            4, 90, 5, 2, 12, 30, 0, 5, 1, 2, false) == -1);
        assert(match.spawn_trap(
            0, Aabb{1.0f, 1.0f, 20.0f, 10.0f},
            4, 90, 5, 2, 12, 30, 0, 5, 1, 4, false) == -1);
    }
    return 0;
}
