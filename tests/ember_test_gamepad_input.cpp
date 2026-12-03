#include "Gameplay/InputMap.h"
#include "Input/Gamepad.h"
#include "Input/InputManager.h"
#include <SDL3/SDL_gamepad.h>
#include <SDL3/SDL_keycode.h>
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
    return 0;
}