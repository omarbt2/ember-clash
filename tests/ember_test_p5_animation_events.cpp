#include "Graphics/AnimationEventQueue.h"

#include <cassert>

using namespace ember::gfx;

int main() {
    AnimationFrame attack_frame;
    attack_frame.events = {"hit_active_start", "sfx_attack", "vfx_impact"};

    AnimationEventQueue queue;
    assert(queue.pending_count() == 0);

    // The same player's high-refresh render cannot replay an event within
    // one 60 Hz simulation tick.
    assert(queue.append_frame_events(0, 120, attack_frame, 100.0f, 200.0f));
    assert(!queue.append_frame_events(0, 120, attack_frame, 100.0f, 200.0f));
    assert(queue.pending_count() == 3);

    // Player 2 may legitimately emit their event on that same simulation tick.
    assert(queue.append_frame_events(1, 120, attack_frame, 300.0f, 200.0f));
    assert(!queue.append_frame_events(1, 120, attack_frame, 300.0f, 200.0f));
    assert(queue.pending_count() == 6);

    // A new fixed tick is a new event boundary, including a looping clip.
    assert(queue.append_frame_events(0, 121, attack_frame, 100.0f, 200.0f));
    assert(queue.pending_count() == 9);

    const auto events = queue.take();
    assert(events.size() == 9);
    assert(events[0].player_index == 0 && events[0].simulation_tick == 120);
    assert(events[0].name == "hit_active_start");
    assert(events[1].name == "sfx_attack");
    assert(events[2].name == "vfx_impact");
    assert(events[3].player_index == 1 && events[3].simulation_tick == 120);
    assert(events[3].x == 300.0f && events[3].y == 200.0f);
    assert(events[6].player_index == 0 && events[6].simulation_tick == 121);
    assert(queue.take().empty());
    assert(queue.pending_count() == 0);

    // Empty frames do not consume the tick's one-shot allowance.
    AnimationFrame no_events;
    assert(!queue.append_frame_events(0, 122, no_events, 0.0f, 0.0f));
    assert(queue.append_frame_events(0, 122, attack_frame, 10.0f, 20.0f));

    queue.reset();
    assert(queue.take().empty());
    assert(queue.append_frame_events(0, 120, attack_frame, 0.0f, 0.0f));
    return 0;
}
