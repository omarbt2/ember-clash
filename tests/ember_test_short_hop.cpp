#include "Gameplay/Fighter.h"
#include "World/Arena.h"
#include <cassert>

int main() {
    using namespace ember;
    Arena arena;
    Fighter short_hop(0, arena);
    Fighter full_hop(0, arena);
    short_hop.set_grounded_for_test(true);
    full_hop.set_grounded_for_test(true);

    PlayerIntent held_jump{};
    held_jump.jump_pressed = true;
    held_jump.jump_held = true;
    short_hop.update(held_jump, CombatIntent{}, arena);
    full_hop.update(held_jump, CombatIntent{}, arena);

    PlayerIntent released{};
    short_hop.update(released, CombatIntent{}, arena);
    full_hop.update(held_jump, CombatIntent{}, arena);
    assert(short_hop.velocity().y > full_hop.velocity().y);
    assert(short_hop.velocity().y >= physics::kJumpCutVelocity);

    // Double jump is not clipped by the first-jump release rule.
    PlayerIntent second_jump{};
    second_jump.jump_pressed = true;
    second_jump.jump_held = true;
    full_hop.update(second_jump, CombatIntent{}, arena);
    assert(full_hop.jumps_remaining() == 0);
    assert(full_hop.velocity().y < physics::kJumpCutVelocity);
    return 0;
}