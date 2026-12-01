#pragma once

#include "Graphics/AnimationCatalog.h"

#include <array>
#include <string>
#include <utility>
#include <vector>

namespace ember::gfx {

struct RuntimeAnimationEvent {
    int player_index{0};
    int simulation_tick{0};
    std::string name;
    float x{0.0f};
    float y{0.0f};
};

// Turns authored per-frame events into a bounded-by-simulation-time event
// stream. A player can emit at most once per fixed tick even when the renderer
// runs faster than 60 Hz. Different players may emit on the same tick.
class AnimationEventQueue {
public:
    bool append_frame_events(int player_index, int simulation_tick,
                             const AnimationFrame& frame,
                             float x, float y) {
        if (player_index < 0 || player_index >= static_cast<int>(last_tick_.size())
            || frame.events.empty()) {
            return false;
        }
        int& last_tick = last_tick_[static_cast<std::size_t>(player_index)];
        if (last_tick == simulation_tick) return false;

        for (const std::string& event_name : frame.events) {
            events_.push_back(RuntimeAnimationEvent{
                player_index, simulation_tick, event_name, x, y});
        }
        last_tick = simulation_tick;
        return true;
    }

    std::vector<RuntimeAnimationEvent> take() {
        std::vector<RuntimeAnimationEvent> result;
        result.swap(events_);
        return result;
    }

    void reset() {
        events_.clear();
        last_tick_.fill(-1);
    }

    std::size_t pending_count() const noexcept { return events_.size(); }

private:
    std::array<int, 2> last_tick_{{-1, -1}};
    std::vector<RuntimeAnimationEvent> events_;
};

} // namespace ember::gfx
