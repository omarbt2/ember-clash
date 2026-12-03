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

    PlayerIntent first_press{};
    first_press.jump_pressed = true;
    first_press.jump_held = true;
    short_hop.update(first_press, CombatIntent{}, arena);
    full_hop.update(first_press, CombatIntent{}, arena);

    PlayerIntent release{};
    release.jump_released = true;
    short_hop.update(release, CombatIntent{}, arena);

    // Holding the key is a level, not a new press. This keeps the first jump
    // high without accidentally triggering the reserved double-jump.
    PlayerIntent held_only{};
    held_only.jump_held = true;
    full_hop.update(held_only, CombatIntent{}, arena);
    assert(full_hop.jumps_remaining() == 1);

    assert(short_hop.velocity().y > full_hop.velocity().y);
    assert(short_hop.velocity().y >= physics::kJumpCutVelocity);

    // A deliberate second press in the air still launches the double-jump.
    PlayerIntent second_press{};
    second_press.jump_pressed = true;
    second_press.jump_held = true;
    full_hop.update(second_press, CombatIntent{}, arena);
    assert(full_hop.jumps_remaining() == 0);
    assert(full_hop.velocity().y < physics::kJumpCutVelocity);
    return 0;
}
