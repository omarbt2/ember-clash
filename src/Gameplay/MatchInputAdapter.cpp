#include "Gameplay/Match.h"

#include "Gameplay/InputMap.h"
#include "Input/InputManager.h"

namespace ember {

void Match::update(const InputManager& input) {
    std::array<InputFrame, kFighterCount> frames{};
    for (int i = 0; i < kFighterCount; ++i) {
        const InputMap::Sample sample = InputMap::sample(input, i);
        frames[static_cast<std::size_t>(i)].motion = sample.motion;
        frames[static_cast<std::size_t>(i)].combat = sample.combat;
    }
    update(frames);
}

} // namespace ember
