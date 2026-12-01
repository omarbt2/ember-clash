#include "CombatScenario.h"

#include <cassert>

using namespace ember;

namespace {

const Match::ProjectileState* find_owned_projectile(
    const Match::Snapshot& snapshot, int owner) {
    for (const Match::ProjectileState& projectile : snapshot.projectiles) {
        if (projectile.active && projectile.owner_index == owner) return &projectile;
    }
    return nullptr;
}

const Match::TrapState* find_owned_trap(const Match::Snapshot& snapshot, int owner) {
    for (const Match::TrapState& trap : snapshot.traps) {
        if (trap.active && trap.owner_index == owner) return &trap;
    }
    return nullptr;
}

} // namespace

int main() {
    test::CombatScenario scenario;
    scenario.fighter(0, FighterId::KaelenAshforge)
            .fighter(1, FighterId::TorgaStonehide);
    // Preserve the arena's real spawn height. Placing the fighters at an
    // arbitrary y coordinate above the floor made P1 fall out of the
    // projectile's path before the authored spawn tick.
    const float floor_spawn_y = scenario.match().fighter(1).body().y;
    scenario.position(0, 180.0f, floor_spawn_y)
            .position(1, 350.0f, floor_spawn_y)
            .grounded(0, true)
            .grounded(1, true)
            .velocity(0, Vec2{0.0, 0.0})
            .velocity(1, Vec2{0.0, 0.0});

    // The shared Quake Stomp hitbox cannot reach P1 from this spacing. Its
    // fighter-specific JSON recipe must spawn a separate moving projectile.
    const data::MoveDefinition* quake =
        scenario.match().move_definition_for_test(1, AttackId::DownSpecial);
    assert(quake != nullptr && quake->has_projectile);
    assert(quake->projectile.spawn_tick == 18);

    scenario.hold(1, test::Button::Special).hold(1, test::Button::Down);
    bool captured_active_projectile = false;
    for (int i = 0; i < 40; ++i) {
        scenario.step();
        const Match::Snapshot current = scenario.match().capture_state();
        if (const auto* projectile = find_owned_projectile(current, 1)) {
            assert(projectile->damage == 4);
            assert(projectile->velocity.x < 0.0); // P2 faces left toward P1.
            assert(projectile->ticks_remaining > 0);
            captured_active_projectile = true;
            break;
        }
    }
    assert(captured_active_projectile);

    // Keep a second authoritative entity alive in the same checkpoint.
    // This exercises the shared snapshot/replay boundary for both entity pools.
    assert(scenario.match().spawn_trap(
        0, Aabb{900.0f, 500.0f, 24.0f, 12.0f},
        2, 90, 2, 2, 8, 300, 0, 15, 1, 2, false) == 0);

    const Match::Snapshot checkpoint = scenario.match().capture_state();
    assert(find_owned_projectile(checkpoint, 1) != nullptr);
    assert(find_owned_trap(checkpoint, 0) != nullptr);
    const std::uint64_t checkpoint_hash = scenario.match().state_hash();

    auto branch = scenario.fork();
    assert(branch->match.state_hash() == checkpoint_hash);

    scenario.release(1, test::Button::Special).release(1, test::Button::Down);
    bool projectile_hit = false;
    for (int i = 0; i < 40; ++i) {
        scenario.step_in_lockstep(*branch, 1);
        const int live_damage = scenario.match().fighter(0).damage_percent();
        const int branch_damage = branch->match.fighter(0).damage_percent();
        assert(live_damage == branch_damage);
        if (live_damage >= 4) {
            projectile_hit = true;
            break;
        }
    }

    assert(projectile_hit);
    assert(scenario.match().fighter(0).damage_percent() == 4);
    assert(branch->match.fighter(0).damage_percent() == 4);
    assert(scenario.elapsed_ticks() > 18);
    return 0;
}
