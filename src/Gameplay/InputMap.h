#pragma once

#include "Gameplay/Attack.h"
#include "Physics/Motion.h"

#include <SDL3/SDL_keycode.h>

#include <cstddef>
#include <cstdint>

namespace ember {

class InputManager;
class Gamepad;

// ------------------------------------------------------------------
// KeyBindings
//
// Runtime-mutable key mapping for one player. Stored as SDL_Keycode
// values so they round-trip through Settings persistence as
// integers and remain comparable across runs. The struct is
// trivially copyable (POD) so Settings can hold it directly and
// the remap UI can take a copy on confirm.
//
// Defaults are the 13-action Rebirth layout. P1 is the human
// player and P2 currently drives the AI opponent; both layouts
// are persisted and editable so local 2P can use the P2 profile
// when that mode is implemented.
// ------------------------------------------------------------------
struct KeyBindings {
    SDL_Keycode move_left{SDLK_A};
    SDL_Keycode move_right{SDLK_D};
    SDL_Keycode jump{SDLK_W};
    SDL_Keycode fast_fall{SDLK_S};
    SDL_Keycode jab{SDLK_J};
    SDL_Keycode ftilt{SDLK_K};
    SDL_Keycode nair{SDLK_L};
    // Rebirth: combat actions and the rebindable run modifier.
    SDL_Keycode up{SDLK_I};         // aim up (up tilt / up smash / up air / up special)
    SDL_Keycode special{SDLK_U};    // special button (direction picks which special)
    SDL_Keycode smash{SDLK_LSHIFT}; // modifier: strong button becomes a smash
    SDL_Keycode shield{SDLK_O};     // guard / parry
    SDL_Keycode dodge{SDLK_P};      // spot / directional dodge
    SDL_Keycode surge{SDLK_Y};      // Ember Surge
    SDL_Keycode run{SDLK_LCTRL};    // hold to run; independently rebindable

    // Equality is value-wise so Settings can spot a real change
    // before flushing. SDL_Keycode is a 32-bit int, so a hand-rolled
    // operator== is the cleanest path.
    bool operator==(const KeyBindings& o) const {
        return move_left  == o.move_left  &&
               move_right == o.move_right &&
               jump       == o.jump       &&
               fast_fall  == o.fast_fall  &&
               jab        == o.jab        &&
               ftilt      == o.ftilt      &&
               nair       == o.nair       &&
               up         == o.up         &&
               special    == o.special    &&
               smash      == o.smash      &&
               shield     == o.shield     &&
               dodge      == o.dodge      &&
               surge      == o.surge &&
               run        == o.run;
    }
    bool operator!=(const KeyBindings& o) const { return !(*this == o); }

    // Returns a pointer to the slot for the action `index` (0..13)
    // in declaration order, or nullptr if `index` is out of range.
    // The remap UI uses this to look up the active slot when the
    // user is editing a row without a switch in user code.
    SDL_Keycode* slot(int index) {
        switch (index) {
            case 0: return &move_left;
            case 1: return &move_right;
            case 2: return &jump;
            case 3: return &fast_fall;
            case 4: return &jab;
            case 5: return &ftilt;
            case 6: return &nair;
            case 7: return &up;
            case 8: return &special;
            case 9: return &smash;
            case 10: return &shield;
            case 11: return &dodge;
            case 12: return &surge;
            case 13: return &run;
            default: return nullptr;
        }
    }
    const SDL_Keycode* slot(int index) const {
        return const_cast<KeyBindings*>(this)->slot(index);
    }

    // Number of rebindable actions; used to size the remap menu
    // row list and to range-check `slot()`.
    static constexpr int kActionCount = 14;
};

// Translates raw keyboard state into platform-agnostic player intents. This
// is the ONLY translation unit that may reference SDLK_* (apart from the
// InputManager itself). Gamepad and touch layers will plug in alongside
// this file in later milestones without touching Fighter or Arena.
class InputMap {
public:
    // Samples the current input state for the given player and returns
    // motion + combat intents suitable for feeding Fighter::update().
    // Motion and combat are returned separately because they are decoded
    // at different boundaries (Physics for motion, Gameplay for combat),
    // but both come from the same keyboard snapshot per frame.
    struct Sample {
        PlayerIntent motion;
        CombatIntent combat;
    };
    static Sample sample(const InputManager& input, int player_index);
    static Sample sample(const InputManager& input, const Gamepad& gamepad,
                         int player_index);

    // Active bindings for the two player slots. P1 is sampled for
    // the human-controlled fighter; P2's profile is retained for
    // the AI's configured input profile and future local-2P wiring.
    // The Settings screen edits both sets through the shared remap UI.
    static KeyBindings& bindings(int player_index);

    // P1 convenience accessor for call sites that only need the
    // human player's live profile.
    static KeyBindings& p1_bindings() { return bindings(0); }

    // Copies up to 14 integer keycodes from a Settings binding
    // buffer into the live P1 KeyBindings. Called by App on init,
    // remap, defaults restore, and settings save. The signature uses a raw int32_t pointer +
    // count so Settings (Core) does not need to know about
    // KeyBindings (Gameplay) - Core stays a leaf layer.
    static void apply_p1_from_ints(const std::int32_t* keys, std::size_t count);

    // M13.1: same shape as apply_p1_from_ints, but writes the
    // P2 storage. Called by App on init and on every
    // kApplyRemap action that targets a P2 slot. P2 is
    // consumed by the AI in V1.0, but the remap UI persists
    // the bindings so a future 2P local mode does not have
    // to add a settings schema migration.
    static void apply_p2_from_ints(const std::int32_t* keys, std::size_t count);

    // Returns a short, human-readable label for an SDL_Keycode
    // suitable for the remap menu (e.g. SDLK_A -> "A",
    // SDLK_LEFT -> "<-", SDLK_SPACE -> "SPACE"). Writes to
    // `out` (must be at least 8 bytes). The function is
    // pure-C and never allocates, so the menu can call it
    // every frame without touching the allocator. Returns
    // `out` for chaining.
    static const char* key_name(SDL_Keycode key, char* out, std::size_t out_size);
};

} // namespace ember
