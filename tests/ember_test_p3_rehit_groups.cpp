#include "Gameplay/Match.h"
#include "Input/InputManager.h"

#include <cassert>

using namespace ember;

int main() {
    Match match;
    InputManager input;
    match.set_ai(1, nullptr);
    match.force_live_state_for_test();

    match.fighter(0).mark_hit_group(17, 3);
    assert(match.fighter(0).has_hit_group(17));
    const Match::Snapshot checkpoint = match.capture_state();
    const std::uint64_t checkpoint_hash = match.state_hash();
    assert(checkpoint.version == 15);
    assert(checkpoint.fighters[0].hit_group_rehit_ticks[17] == 3);
    assert(match.restore_state(checkpoint));
    assert(match.state_hash() == checkpoint_hash);
    assert(match.fighter(0).has_hit_group(17));

    match.update(input);
    assert(match.fighter(0).has_hit_group(17));
    match.update(input);
    assert(match.fighter(0).has_hit_group(17));
    match.update(input);
    assert(!match.fighter(0).has_hit_group(17));

    match.fighter(0).mark_hit_group(17, 2);
    assert(match.fighter(0).has_hit_group(17));
    match.update(input);
    assert(match.fighter(0).has_hit_group(17));
    match.update(input);
    assert(!match.fighter(0).has_hit_group(17));
    return 0;
}
