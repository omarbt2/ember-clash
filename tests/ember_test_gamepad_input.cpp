#include "Gameplay/InputMap.h"
#include "Gameplay/Match.h"
#include "Input/Gamepad.h"
#include "Input/InputManager.h"
#include <SDL3/SDL_gamepad.h>
#include <SDL3/SDL_keycode.h>
#include <array>
#include <cassert>

int main() {
    using namespace ember;
    InputManager keyboard;
    Gamepad pad;

    pad.set_held_for_test(SDL_GAMEPAD_BUTTON_SOUTH, true);
    auto sample = InputMap::sample(keyboard, pad, 0);
    assert(sample.motion.jump_pressed && sample.motion.jump_held);
    pad.begin_frame_for_test();
    sample = InputMap::sample(keyboard, pad, 0);
    assert(!sample.motion.jump_pressed && sample.motion.jump_held);

    pad.set_axes_for_test(-22000, 19000, 0, 0);
    sample = InputMap::sample(keyboard, pad, 0);
    assert(sample.motion.move_left && sample.motion.fast_fall_held);

    pad.set_axes_for_test(0, 0, 20000, 0);
    sample = InputMap::sample(keyboard, pad, 0);
    assert(sample.combat.shield_held && sample.combat.shield_pressed);
    pad.begin_frame_for_test();
    sample = InputMap::sample(keyboard, pad, 0);
    assert(sample.combat.shield_held && !sample.combat.shield_pressed);

    pad.set_axes_for_test(0, 0, 0, 22000);
    pad.set_held_for_test(SDL_GAMEPAD_BUTTON_WEST, true);
    pad.set_held_for_test(SDL_GAMEPAD_BUTTON_EAST, true);
    pad.set_held_for_test(SDL_GAMEPAD_BUTTON_RIGHT_SHOULDER, true);
    pad.set_held_for_test(SDL_GAMEPAD_BUTTON_LEFT_STICK, true);
    pad.set_held_for_test(SDL_GAMEPAD_BUTTON_RIGHT_STICK, true);
    sample = InputMap::sample(keyboard, pad, 0);
    assert(sample.combat.jab_pressed && sample.combat.dodge_pressed);
    assert(sample.combat.special_pressed && sample.combat.special_held);
    assert(sample.combat.smash_held && sample.combat.surge_pressed);
    assert(sample.motion.run_held);

    keyboard.set_held_for_test(SDLK_D, true);
    keyboard.set_held_for_test(SDLK_LCTRL, true);
    sample = InputMap::sample(keyboard, pad, 0);
    assert(sample.motion.move_right && sample.motion.run_held);
    const auto p2 = InputMap::sample(keyboard, pad, 1);
    assert(!p2.motion.jump_pressed && !p2.combat.jab_pressed);

    // A second independently sampled controller must drive P2 without
    // leaking its button edges into P1.
    pad.clear_for_test();
    Gamepad pad2{1};
    pad2.set_held_for_test(SDL_GAMEPAD_BUTTON_SOUTH, true);
    const auto p2_gamepad = InputMap::sample(keyboard, pad2, 1);
    assert(p2_gamepad.motion.jump_pressed && p2_gamepad.motion.jump_held);
    const auto p1_isolated = InputMap::sample(keyboard, pad, 0);
    assert(!p1_isolated.motion.jump_pressed && !p1_isolated.motion.jump_held);
    pad2.clear_for_test();

    // End-to-end: sampled controller frames must affect the real Match fighter.
    keyboard.clear_for_test();
    Match match;
    match.set_ai(1, nullptr);
    match.force_live_state_for_test();
    std::array<InputFrame, Match::kFighterCount> frames{};
    for (int tick = 0; tick < 180; ++tick) match.update(frames);
    assert(match.fighter(0).is_grounded());

    pad.clear_for_test();
    pad.set_axes_for_test(22000, 0, 0, 0);
    auto live = InputMap::sample(keyboard, pad, 0);
    frames[0].motion = live.motion;
    frames[0].combat = live.combat;
    match.update(frames);
    assert(match.fighter(0).velocity().x > 0.0);

    pad.set_axes_for_test(0, 0, 0, 0);
    pad.set_held_for_test(SDL_GAMEPAD_BUTTON_SOUTH, true);
    live = InputMap::sample(keyboard, pad, 0);
    frames[0].motion = live.motion;
    match.update(frames);
    assert(match.fighter(0).velocity().y < 0.0);
    assert(match.fighter(0).jumps_remaining() == 1);

    // Release A to cut the first jump, then press A again for a separate double jump.
    pad.begin_frame_for_test();
    pad.set_held_for_test(SDL_GAMEPAD_BUTTON_SOUTH, false);
    live = InputMap::sample(keyboard, pad, 0);
    frames[0].motion = live.motion;
    match.update(frames);
    assert(match.fighter(0).velocity().y > -10.0);

    pad.begin_frame_for_test();
    pad.set_held_for_test(SDL_GAMEPAD_BUTTON_SOUTH, true);
    live = InputMap::sample(keyboard, pad, 0);
    frames[0].motion = live.motion;
    match.update(frames);
    assert(match.fighter(0).jumps_remaining() == 0);
    assert(match.fighter(0).velocity().y < physics::kJumpCutVelocity);
    return 0;
}