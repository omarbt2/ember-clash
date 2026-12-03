#include "CombatScenario.h"

#include <cassert>
#include <memory>

using namespace ember;

int main() {
    test::CombatScenario source;
    source.fighter(0, FighterId::KaelenAshforge)
          .fighter(1, FighterId::TorgaStonehide)
          .grounded(0, true)
          .grounded(1, true);

    // The checkpoint deliberately contains both live entity types.
    const float entity_y = source.match().fighter(0).body().y + 12.0f;
    assert(source.match().spawn_projectile(
        0, Aabb{600.0f, entity_y, 18.0f, 14.0f}, Vec2{0.5, 0.0},
        3, 30, 4, 3, 8, 120, 5, 2, false, true) == 0);
    assert(source.match().spawn_trap(
        1, Aabb{700.0f, entity_y, 24.0f, 12.0f},
        2, 90, 2, 2, 8, 120, 0, 15, 1, 1, false) == 0);

    const Match::Snapshot checkpoint = source.match().capture_state();
    assert(checkpoint.projectiles[0].active);
    assert(checkpoint.projectiles[0].piercing);
    assert(checkpoint.traps[0].active);
    const std::uint64_t checkpoint_hash = source.match().state_hash();

    // Create two divergent branches and an independent replay of each one.
    // Both branches start from identical fighter + projectile + trap state.
    auto branch_a = source.fork();
    auto branch_a_replay = source.fork();
    auto branch_b = source.fork();
    auto branch_b_replay = source.fork();
    assert(branch_a->match.state_hash() == checkpoint_hash);
    assert(branch_a_replay->match.state_hash() == checkpoint_hash);
    assert(branch_b->match.state_hash() == checkpoint_hash);
    assert(branch_b_replay->match.state_hash() == checkpoint_hash);

    const KeyBindings p1 = InputMap::bindings(0);
    const KeyBindings p2 = InputMap::bindings(1);
    // Branch A: P1 retreats while P2 guards.
    branch_a->input.set_held_for_test(p1.move_left, true);
    branch_a->input.set_held_for_test(p2.shield, true);
    branch_a_replay->input.set_held_for_test(p1.move_left, true);
    branch_a_replay->input.set_held_for_test(p2.shield, true);
    // Branch B: P1 advances while P2 dodges.
    branch_b->input.set_held_for_test(p1.move_right, true);
    branch_b->input.set_held_for_test(p2.dodge, true);
    branch_b_replay->input.set_held_for_test(p1.move_right, true);
    branch_b_replay->input.set_held_for_test(p2.dodge, true);

    for (int tick = 0; tick < 24; ++tick) {
        branch_a->step();
        branch_a_replay->step();
        branch_b->step();
        branch_b_replay->step();

        // Compare every simulation tick, including the changing entity state.
        assert(branch_a->match.state_hash() == branch_a_replay->match.state_hash());
        assert(branch_b->match.state_hash() == branch_b_replay->match.state_hash());
    }

    // Distinct live inputs must create distinct branch outcomes, while each
    // branch remains exactly reproducible from the common entity snapshot.
    assert(branch_a->match.state_hash() != branch_b->match.state_hash());
    assert(branch_a->match.fighter(0).body().x
           != branch_b->match.fighter(0).body().x);

    const Match::Snapshot final_a = branch_a->match.capture_state();
    const Match::Snapshot final_b = branch_b->match.capture_state();
    assert(final_a.projectiles[0].active && final_b.projectiles[0].active);
    assert(final_a.traps[0].active && final_b.traps[0].active);
    assert(final_a.projectiles[0].ticks_remaining < checkpoint.projectiles[0].ticks_remaining);
    assert(final_a.traps[0].ticks_remaining < checkpoint.traps[0].ticks_remaining);
    return 0;
}
