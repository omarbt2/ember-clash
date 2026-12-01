#include "Core/Settings.h"
#include "Gameplay/InputMap.h"
#include "Gameplay/Match.h"
#include "Input/InputManager.h"

#include <SDL3/SDL_keycode.h>

#include <cstdio>

using namespace ember;

namespace {

struct Rig {
    Match match;
    InputManager input;

    Rig() {
        Settings defaults;
        defaults.reset_to_defaults();
        InputMap::apply_p1_from_ints(defaults.p1_bindings.data(),
                                     defaults.p1_bindings.size());
        InputMap::apply_p2_from_ints(defaults.p2_bindings.data(),
                                     defaults.p2_bindings.size());
        match.set_ai(0, nullptr);
        match.set_ai(1, nullptr);
        match.force_live_state_for_test();
        tick(180);
    }

    void tick(int count = 1) {
        for (int i = 0; i < count; ++i) {
            match.update(input);
            input.begin_frame_for_test();
        }
    }
};

enum class InputAction {
    Jab, Grab, ForwardTilt, UpTilt, DownTilt,
    ForwardSmash, UpSmash, DownSmash,
    NeutralAir, ForwardAir, BackAir, UpAir, DownAir,
    NeutralSpecial, SideSpecial, UpSpecial, DownSpecial,
};

struct MoveCase {
    const char* name;
    AttackId expected;
    InputAction action;
    bool airborne;
};

void set_key(InputManager& input, SDL_Keycode key) {
    input.set_held_for_test(key, true);
}

bool reaches_move(int slot, FighterId fighter_id, const MoveCase& test) {
    Rig rig;
    if (!rig.match.set_fighter_id(slot, fighter_id)) return false;

    Fighter& fighter = rig.match.fighter(slot);
    if (fighter.state() != Fighter::State::Idle || !fighter.is_grounded()) return false;
    if (test.airborne) fighter.set_grounded_for_test(false);

    const KeyBindings keys = InputMap::bindings(slot);
    switch (test.action) {
    case InputAction::Jab:
        set_key(rig.input, keys.jab);
        break;
    case InputAction::Grab:
        set_key(rig.input, keys.jab);
        set_key(rig.input, keys.shield);
        break;
    case InputAction::ForwardTilt:
        set_key(rig.input, keys.ftilt);
        break;
    case InputAction::UpTilt:
        set_key(rig.input, keys.up);
        set_key(rig.input, keys.jab);
        break;
    case InputAction::DownTilt:
        set_key(rig.input, keys.fast_fall);
        set_key(rig.input, keys.jab);
        break;
    case InputAction::ForwardSmash:
        set_key(rig.input, keys.ftilt);
        set_key(rig.input, keys.smash);
        break;
    case InputAction::UpSmash:
        set_key(rig.input, keys.up);
        set_key(rig.input, keys.ftilt);
        set_key(rig.input, keys.smash);
        break;
    case InputAction::DownSmash:
        set_key(rig.input, keys.fast_fall);
        set_key(rig.input, keys.ftilt);
        set_key(rig.input, keys.smash);
        break;
    case InputAction::NeutralAir:
    case InputAction::ForwardAir:
    case InputAction::BackAir:
    case InputAction::UpAir:
    case InputAction::DownAir:
        set_key(rig.input, keys.nair);
        break;
    case InputAction::NeutralSpecial:
    case InputAction::SideSpecial:
    case InputAction::UpSpecial:
    case InputAction::DownSpecial:
        set_key(rig.input, keys.special);
        break;
    }

    if (test.action == InputAction::UpAir || test.action == InputAction::UpSpecial) {
        set_key(rig.input, keys.up);
    }
    if (test.action == InputAction::DownAir || test.action == InputAction::DownSpecial) {
        set_key(rig.input, keys.fast_fall);
    }
    if (test.action == InputAction::ForwardAir || test.action == InputAction::SideSpecial) {
        set_key(rig.input, slot == 0 ? keys.move_right : keys.move_left);
    }
    if (test.action == InputAction::BackAir) {
        set_key(rig.input, slot == 0 ? keys.move_left : keys.move_right);
    }

    rig.tick();
    return fighter.state() == Fighter::State::Attacking
        && fighter.current_attack_id() == test.expected;
}

bool reaches_jab_string(int slot, FighterId fighter_id) {
    Rig rig;
    if (!rig.match.set_fighter_id(slot, fighter_id)) return false;
    Fighter& fighter = rig.match.fighter(slot);
    const KeyBindings keys = InputMap::bindings(slot);

    set_key(rig.input, keys.jab);
    rig.tick();
    if (fighter.current_attack_id() != AttackId::Jab) return false;

    // Re-press inside the authored Jab -> Jab2 cancel window.
    rig.input.set_held_for_test(keys.jab, false);
    rig.tick();
    for (int i = 0; fighter.attack_frame() < 5 && i < 8; ++i) rig.tick();
    if (fighter.attack_frame() < 5 || fighter.attack_frame() > 8) return false;

    set_key(rig.input, keys.jab);
    rig.tick();
    if (fighter.current_attack_id() != AttackId::Jab2) return false;

    // Re-press inside the authored Jab2 -> Jab3 cancel window.
    rig.input.set_held_for_test(keys.jab, false);
    rig.tick();
    for (int i = 0; fighter.attack_frame() < 6 && i < 10; ++i) rig.tick();
    if (fighter.attack_frame() < 6 || fighter.attack_frame() > 10) return false;

    set_key(rig.input, keys.jab);
    rig.tick();
    return fighter.state() == Fighter::State::Attacking
        && fighter.current_attack_id() == AttackId::Jab3;
}

const char* fighter_name(FighterId id) {
    return id == FighterId::KaelenAshforge ? "Kaelen" : "Torga";
}

} // namespace

int main() {
    const MoveCase cases[] = {
        {"Jab", AttackId::Jab, InputAction::Jab, false},
        {"Grab", AttackId::Grab, InputAction::Grab, false},
        {"ForwardTilt", AttackId::ForwardTilt, InputAction::ForwardTilt, false},
        {"UpTilt", AttackId::UpTilt, InputAction::UpTilt, false},
        {"DownTilt", AttackId::DownTilt, InputAction::DownTilt, false},
        {"ForwardSmash", AttackId::ForwardSmash, InputAction::ForwardSmash, false},
        {"UpSmash", AttackId::UpSmash, InputAction::UpSmash, false},
        {"DownSmash", AttackId::DownSmash, InputAction::DownSmash, false},
        {"NeutralAir", AttackId::NeutralAir, InputAction::NeutralAir, true},
        {"ForwardAir", AttackId::ForwardAir, InputAction::ForwardAir, true},
        {"BackAir", AttackId::BackAir, InputAction::BackAir, true},
        {"UpAir", AttackId::UpAir, InputAction::UpAir, true},
        {"DownAir", AttackId::DownAir, InputAction::DownAir, true},
        {"NeutralSpecial", AttackId::NeutralSpecial, InputAction::NeutralSpecial, false},
        {"SideSpecial", AttackId::SideSpecial, InputAction::SideSpecial, false},
        {"UpSpecial", AttackId::UpSpecial, InputAction::UpSpecial, false},
        {"DownSpecial", AttackId::DownSpecial, InputAction::DownSpecial, false},
    };

    const FighterId fighters[] = {
        FighterId::KaelenAshforge,
        FighterId::TorgaStonehide,
    };
    int passed = 0;
    int failed = 0;

    for (int slot = 0; slot < Match::kFighterCount; ++slot) {
        for (const FighterId fighter_id : fighters) {
            for (const MoveCase& test : cases) {
                const bool ok = reaches_move(slot, fighter_id, test);
                std::printf("  %s  slot=%d %s %s\n",
                            ok ? "PASS" : "FAIL", slot,
                            fighter_name(fighter_id), test.name);
                ok ? ++passed : ++failed;
            }

            const bool chain_ok = reaches_jab_string(slot, fighter_id);
            std::printf("  %s  slot=%d %s Jab -> Jab2 -> Jab3\n",
                        chain_ok ? "PASS" : "FAIL", slot, fighter_name(fighter_id));
            chain_ok ? ++passed : ++failed;
        }
    }

    std::printf("\n=== P4-REACHABILITY: %d pass, %d fail ===\n", passed, failed);
    return failed == 0 ? 0 : 1;
}
