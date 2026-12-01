#include "Gameplay/Match.h"

#include <cassert>

using namespace ember;

int main() {
    Match match;
    match.set_ai(0, nullptr);
    match.set_ai(1, nullptr);

    const data::MoveDefinition* kaelen_ftilt =
        match.move_definition_for_test(0, AttackId::ForwardTilt);
    const data::MoveDefinition* torga_ftilt =
        match.move_definition_for_test(1, AttackId::ForwardTilt);
    assert(kaelen_ftilt != nullptr);
    assert(match.fighter_id(0) == FighterId::KaelenAshforge);
    assert(match.fighter_id(1) == FighterId::TorgaStonehide);
    assert(torga_ftilt != nullptr);
    assert(kaelen_ftilt->startup == 8);
    assert(torga_ftilt->startup == 10);
    assert(kaelen_ftilt->active == torga_ftilt->active);
    assert(torga_ftilt->recovery > kaelen_ftilt->recovery);
    assert(kaelen_ftilt->hitboxes[0].damage == 9);
    assert(torga_ftilt->hitboxes[0].damage == 8);
    assert(kaelen_ftilt->hitboxes[0].offset_x != torga_ftilt->hitboxes[0].offset_x);

    // Each fighter resolves UAir from its own complete catalog: 7% vs 5%.
    const data::MoveDefinition* kaelen_uair =
        match.move_definition_for_test(0, AttackId::UpAir);
    const data::MoveDefinition* torga_uair =
        match.move_definition_for_test(1, AttackId::UpAir);
    assert(kaelen_uair != nullptr && torga_uair != nullptr);
    assert(kaelen_uair->hitboxes[0].damage == 7);
    assert(torga_uair->hitboxes[0].damage == 5);

    // Both fighter-specific Jab definitions currently deal 3%.
    const data::MoveDefinition* kaelen_jab =
        match.move_definition_for_test(0, AttackId::Jab);
    const data::MoveDefinition* torga_jab =
        match.move_definition_for_test(1, AttackId::Jab);
    assert(kaelen_jab != nullptr && torga_jab != nullptr);
    assert(kaelen_jab->hitboxes[0].damage == 3);
    assert(torga_jab->hitboxes[0].damage == 3);

    // Both fighter override files are complete 19-move catalogs.
    assert(match.fighter_move_override_count_for_test(0) == 19U);
    assert(match.fighter_move_override_count_for_test(1) == 19U);
    for (int raw = static_cast<int>(AttackId::Jab);
         raw < static_cast<int>(AttackId::Count); ++raw) {
        const AttackId move = static_cast<AttackId>(raw);
        assert(match.move_definition_for_test(0, move) != nullptr);
        assert(match.move_definition_for_test(1, move) != nullptr);
    }

    const data::MoveDefinition* kaelen_burst =
        match.move_definition_for_test(0, AttackId::NeutralSpecial);
    const data::MoveDefinition* torga_guard =
        match.move_definition_for_test(1, AttackId::NeutralSpecial);
    assert(kaelen_burst != nullptr && kaelen_burst->has_trap);
    assert(torga_guard != nullptr && !torga_guard->has_trap);

    const Match::Snapshot checkpoint = match.capture_state();
    assert(checkpoint.version == 15);
    assert(checkpoint.fighter_move_content_hash[0] != 0);
    assert(checkpoint.fighter_move_content_hash[1] != 0);
    const std::uint64_t checkpoint_hash = match.state_hash();
    assert(match.restore_state(checkpoint));
    assert(match.state_hash() == checkpoint_hash);

    Match::Snapshot incompatible = checkpoint;
    ++incompatible.fighter_move_content_hash[1];
    assert(!match.restore_state(incompatible));
    assert(match.state_hash() == checkpoint_hash);

    // A slot may be changed to the other fighter identity and restored from
    // a snapshot carrying the correct override hash for that identity.
    assert(match.set_fighter_id(0, FighterId::TorgaStonehide));
    assert(match.restore_state(checkpoint));
    assert(match.fighter_id(0) == FighterId::KaelenAshforge);
    assert(match.state_hash() == checkpoint_hash);
    return 0;
}
