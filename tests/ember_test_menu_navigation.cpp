#include "Audio/Audio.h"
#include "Input/Gamepad.h"
#include "Input/InputManager.h"
#include "UI/Menu.h"

#include <SDL3/SDL_gamepad.h>

#include <cassert>

int main() {
    using namespace ember;

    Menu menu;
    InputManager keyboard;
    Gamepad pad;
    Audio audio;
    assert(audio.initialize());

    menu.set_state_for_test(Menu::State::kModeSelect);
    assert(menu.selected_index_for_test() == 0);

    // One analog-stick flick moves once, not once per rendered frame.
    pad.set_axes_for_test(0, -30000, 0, 0);
    menu.update(keyboard, pad, audio);
    assert(menu.selected_index_for_test() == 3);
    for (int frame = 0; frame < 12; ++frame) {
        menu.update(keyboard, pad, audio);
        assert(menu.selected_index_for_test() == 3);
    }

    // A neutral interval rearms navigation; one d-pad press also moves once.
    pad.set_axes_for_test(0, 0, 0, 0);
    menu.update(keyboard, pad, audio);
    pad.set_held_for_test(SDL_GAMEPAD_BUTTON_DPAD_DOWN, true);
    menu.update(keyboard, pad, audio);
    assert(menu.selected_index_for_test() == 0);
    for (int frame = 0; frame < 12; ++frame) {
        menu.update(keyboard, pad, audio);
        assert(menu.selected_index_for_test() == 0);
    }

    // Long holds retain deliberate repeat, rather than skipping several rows
    // immediately. The first repeat starts after the configured 20-frame delay.
    pad.set_held_for_test(SDL_GAMEPAD_BUTTON_DPAD_DOWN, false);
    menu.update(keyboard, pad, audio);
    pad.set_held_for_test(SDL_GAMEPAD_BUTTON_DPAD_UP, true);
    menu.update(keyboard, pad, audio);
    assert(menu.selected_index_for_test() == 3);
    for (int frame = 0; frame < 19; ++frame) {
        menu.update(keyboard, pad, audio);
        assert(menu.selected_index_for_test() == 3);
    }
    menu.update(keyboard, pad, audio);
    assert(menu.selected_index_for_test() == 2);

    // Settings left/right uses the same pulse path, preventing volume jumps
    // while a stick remains held.
    Settings settings;
    settings.reset_to_defaults();
    menu.set_settings_for_test(&settings);

    const auto& settings_rows =
        menu.entries_for_state_for_test(Menu::State::kSettings);
    assert(settings_rows.size() == static_cast<std::size_t>(Menu::kSettingsBackIndex + 1));
    assert(settings_rows[Menu::kSettingsBindStartIndex + 13].label == "P1 RUN (HOLD)");
    assert(settings_rows[Menu::kSettingsBindStartIndex
                         + Menu::kSettingsActionsPerPlayer + 13].label == "P2 RUN (HOLD)");
    const auto& control_rows =
        menu.entries_for_state_for_test(Menu::State::kControls);
    assert(control_rows[13].label == "P1 RUN (HOLD)");
    assert(control_rows[27].label == "P2 RUN (HOLD)");
    assert(control_rows.back().label == "BACK TO TITLE");

    menu.set_state_for_test(Menu::State::kSettings);
    const int initial_volume = settings.master_volume;
    pad.set_held_for_test(SDL_GAMEPAD_BUTTON_DPAD_UP, false);
    pad.set_axes_for_test(30000, 0, 0, 0);
    menu.update(keyboard, pad, audio);
    assert(settings.master_volume == initial_volume + 10);
    for (int frame = 0; frame < 12; ++frame) {
        menu.update(keyboard, pad, audio);
        assert(settings.master_volume == initial_volume + 10);
    }

    audio.shutdown();
    return 0;
}