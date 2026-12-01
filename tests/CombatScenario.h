#pragma once

// Small reusable end-to-end combat scenario DSL for headless gameplay tests.
// Scenarios use the production InputMap -> Match::update -> Fighter route;
// only the SDL event source is replaced by InputManager's documented test seam.

#include "Core/Settings.h"
#include "Gameplay/InputMap.h"
#include "Gameplay/Match.h"
#include "Input/InputManager.h"

#include <SDL3/SDL_keycode.h>

#include <cassert>
#include <memory>

namespace ember::test {

enum class Button {
    Left, Right, Jump, Down,
    Jab, Strong, Air, Up, Special, Smash, Shield, Dodge, Surge
};

class CombatScenario {
public:
    struct Branch {
        Match match;
        InputManager input;
        bool restored{false};

        explicit Branch(const Match::Snapshot& snapshot)
            : restored(match.restore_state(snapshot)) {}

        void step(int ticks = 1) {
            for (int i = 0; i < ticks; ++i) {
                match.update(input);
                input.begin_frame_for_test();
            }
        }
    };

    CombatScenario() {
        Settings defaults;
        defaults.reset_to_defaults();
        InputMap::apply_p1_from_ints(defaults.p1_bindings.data(),
                                     defaults.p1_bindings.size());
        InputMap::apply_p2_from_ints(defaults.p2_bindings.data(),
                                     defaults.p2_bindings.size());
        match_.set_ai(0, nullptr);
        match_.set_ai(1, nullptr);
        match_.force_live_state_for_test();
    }

    Match& match() { return match_; }
    const Match& match() const { return match_; }
    InputManager& input() { return input_; }
    int elapsed_ticks() const { return elapsed_ticks_; }

    CombatScenario& fighter(int slot, FighterId id) {
        assert(slot >= 0 && slot < Match::kFighterCount);
        assert(match_.set_fighter_id(slot, id));
        return *this;
    }

    CombatScenario& position(int slot, float x, float y) {
        assert(slot >= 0 && slot < Match::kFighterCount);
        match_.fighter(slot).body().x = x;
        match_.fighter(slot).body().y = y;
        return *this;
    }

    CombatScenario& grounded(int slot, bool value) {
        assert(slot >= 0 && slot < Match::kFighterCount);
        match_.fighter(slot).set_grounded_for_test(value);
        return *this;
    }

    CombatScenario& velocity(int slot, Vec2 value) {
        assert(slot >= 0 && slot < Match::kFighterCount);
        match_.fighter(slot).velocity() = value;
        return *this;
    }

    CombatScenario& hold(int slot, Button button) {
        input_.set_held_for_test(key_for(slot, button), true);
        return *this;
    }

    CombatScenario& release(int slot, Button button) {
        input_.set_held_for_test(key_for(slot, button), false);
        return *this;
    }

    CombatScenario& clear_inputs() {
        input_.clear_for_test();
        return *this;
    }

    void step(int ticks = 1) {
        for (int i = 0; i < ticks; ++i) {
            match_.update(input_);
            input_.begin_frame_for_test();
            ++elapsed_ticks_;
        }
    }

    std::unique_ptr<Branch> fork() const {
        auto branch = std::make_unique<Branch>(match_.capture_state());
        assert(branch->restored);
        assert(branch->match.state_hash() == match_.state_hash());
        return branch;
    }

    // Run both timelines from the same snapshot/input point. A hash comparison
    // after every tick catches missed timers, ownership, pools or hidden state.
    void step_in_lockstep(Branch& branch, int ticks) {
        assert(branch.restored);
        for (int i = 0; i < ticks; ++i) {
            step();
            branch.step();
            assert(match_.state_hash() == branch.match.state_hash());
        }
    }

private:
    static SDL_Keycode key_for(int slot, Button button) {
        assert(slot >= 0 && slot < Match::kFighterCount);
        const KeyBindings& keys = InputMap::bindings(slot);
        switch (button) {
            case Button::Left: return keys.move_left;
            case Button::Right: return keys.move_right;
            case Button::Jump: return keys.jump;
            case Button::Down: return keys.fast_fall;
            case Button::Jab: return keys.jab;
            case Button::Strong: return keys.ftilt;
            case Button::Air: return keys.nair;
            case Button::Up: return keys.up;
            case Button::Special: return keys.special;
            case Button::Smash: return keys.smash;
            case Button::Shield: return keys.shield;
            case Button::Dodge: return keys.dodge;
            case Button::Surge: return keys.surge;
        }
        return SDLK_UNKNOWN;
    }

    Match match_;
    InputManager input_;
    int elapsed_ticks_{0};
};

} // namespace ember::test
