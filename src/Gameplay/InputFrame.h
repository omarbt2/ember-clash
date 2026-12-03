#pragma once

#include "Gameplay/Attack.h"
#include "Physics/Motion.h"

#include <type_traits>

namespace ember {

// Device-independent input sampled at the simulation-tick boundary.
// Keyboard, controller, replay and network adapters all translate into this
// value before Match advances; the simulation never interprets SDL keycodes.
struct InputFrame {
    PlayerIntent motion{};
    CombatIntent combat{};
};

static_assert(std::is_trivially_copyable_v<InputFrame>);

} // namespace ember
