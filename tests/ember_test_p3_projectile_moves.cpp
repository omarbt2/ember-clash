#include "Core/Settings.h"
#include "Gameplay/InputMap.h"
#include "Gameplay/Match.h"
#include "Input/InputManager.h"

#include <cassert>

using namespace ember;

namespace {
void tick(Match& match, InputManager& input) {
    match.update(input);
    input.begin_frame_for_test();
}

const Match::ProjectileState* find_owned_projectile(
    const Match::Snapshot& snapshot, int owner) {
    for (const Match::ProjectileState& projectile : snapshot.projectiles) {
        if (projectile.active && projectile.owner_index == owner) return &projectile;
    }
    return nullptr;
}
}

int main() {
    Settings defaults;
    defaults.reset_to_defaults();
    InputMap::apply_p1_from_ints(defaults.p1_bindings.data(),
                                 defaults.p1_bindings.size());
    InputMap::apply_p2_from_ints(defaults.p2_bindings.data(),
                                 defaults.p2_bindings.size());

    Match match;
    assert(match.set_fighter_id(0, FighterId::KaelenAshforge));
    assert(match.set_fighter_id(1, FighterId::TorgaStonehide));
    match.set_ai(0, nullptr);
    match.set_ai(1, nullptr);
    match.force_live_state_for_test();

    // Leave enough space that the melee hitbox cannot connect. The authored
    // Quake Stomp shockwave must travel to the opponent as a separate entity.
    Fighter& kaelen = match.fighter(0);
    Fighter& torga = match.fighter(1);
    kaelen.body().x = 180.0f;
    torga.body().x = 350.0f;
    kaelen.body().y = torga.body().y;
    kaelen.set_grounded_for_test(true);
    torga.set_grounded_for_test(true);
    kaelen.velocity() = Vec2{0.0, 0.0};
    torga.velocity() = Vec2{0.0, 0.0};

    const data::MoveDefinition* quake =
        match.move_definition_for_test(1, AttackId::DownSpecial);
    assert(quake != nullptr && quake->has_projectile);
    assert(quake->projectile.spawn_tick == 18);

    InputManager input;
    const KeyBindings p2 = InputMap::bindings(1);
    input.set_held_for_test(p2.special, true);
    input.set_held_for_test(p2.fast_fall, true);

    Match::Snapshot active_snapshot{};
    bool captured_active_projectile = false;
    for (int i = 0; i < 40; ++i) {
        tick(match, input);
        const Match::Snapshot current = match.capture_state();
        if (const auto* projectile = find_owned_projectile(current, 1)) {
            assert(projectile->damage == 4);
            assert(projectile->velocity.x < 0.0);
            assert(projectile->ticks_remaining > 0);
            active_snapshot = current;
            captured_active_projectile = true;
            break;
        }
    }
    assert(captured_active_projectile);

    Match restored;
    assert(restored.restore_state(active_snapshot));
    assert(restored.state_hash() == match.state_hash());

    input.set_held_for_test(p2.special, false);
    input.set_held_for_test(p2.fast_fall, false);
    InputManager restored_input;
    bool projectile_hit = false;
    for (int i = 0; i < 40; ++i) {
        tick(match, input);
        tick(restored, restored_input);
        assert(match.state_hash() == restored.state_hash());
        assert(match.fighter(0).damage_percent() ==
               restored.fighter(0).damage_percent());
        if (match.fighter(0).damage_percent() >= 4) {
            projectile_hit = true;
            break;
        }
    }
    assert(projectile_hit);
    assert(match.fighter(0).damage_percent() == 4);
    assert(restored.fighter(0).damage_percent() == 4);
    return 0;
}
