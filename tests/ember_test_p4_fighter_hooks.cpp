#include "Gameplay/Fighter.h"
#include "Data/HitboxEngine.h"

#include <cassert>
#include <type_traits>

using namespace ember;

int main() {
    static_assert(std::is_trivially_copyable_v<FighterHookState>);
    static_assert(std::is_trivially_copyable_v<Fighter::Snapshot>);
    Fighter::Snapshot fighter_snapshot{};
    assert(fighter_snapshot.fighter_id == FighterId::KaelenAshforge);
    assert(fighter_hook_state_is_valid_for(fighter_snapshot.fighter_id,
                                           fighter_snapshot.hooks));
    FighterHookState kaelen{};

    for (int i = 0; i < 5; ++i)
        fighter_hook_successful_hit(FighterId::KaelenAshforge, kaelen);
    assert(kaelen.forge_heat == kForgeHeatMax);
    assert(kaelen.forge_heat_idle_ticks == 0);

    fighter_hook_attack_started(FighterId::KaelenAshforge, kaelen,
                                AttackId::ForwardTilt, false);
    assert(kaelen.forge_heat == 3);
    assert(kaelen.special_heat_snapshot == 0);

    fighter_hook_attack_started(FighterId::KaelenAshforge, kaelen,
                                AttackId::NeutralSpecial, false);
    assert(kaelen.forge_heat == 0);
    assert(kaelen.special_heat_snapshot == 3);
    assert(forge_heat_special_percent(kaelen) == 130);

    // P4 Rising Phoenix authors a second hit group that is gated behind
    // maximum Forge Heat. The same content evaluator enforces that gate.
    data::MoveDefinition phoenix{};
    phoenix.id = "special_u";
    phoenix.startup = 5;
    phoenix.active = 8;
    phoenix.hitboxes.push_back(data::HitboxKeyframe{
        5, 12, data::HitboxShape::Aabb, 4.0f, -20.0f, 40.0f, 60.0f,
        7, 84, 6, 6, 14, 0, 0, "rising_phoenix"
    });
    phoenix.hitboxes.push_back(data::HitboxKeyframe{
        10, 12, data::HitboxShape::Aabb, 4.0f, -24.0f, 40.0f, 60.0f,
        4, 90, 3, 3, 8, 1, 3, "phoenix_followup"
    });
    const Aabb test_body{100.0f, 100.0f, 48.0f, 64.0f};
    const auto unheated_phoenix = data::hitboxes_at_tick(phoenix, 10, test_body, 1, 0);
    const auto heated_phoenix = data::hitboxes_at_tick(phoenix, 10, test_body, 1,
                                                       kaelen.special_heat_snapshot);
    assert(unheated_phoenix.size() == 1U);
    assert(heated_phoenix.size() == 2U);
    assert(heated_phoenix[1].group == 1 && heated_phoenix[1].damage == 4);
    fighter_hook_successful_hit(FighterId::KaelenAshforge, kaelen);
    assert(kaelen.forge_heat == 1);

    for (int i = 0; i < kForgeHeatDecayTicks; ++i)
        tick_fighter_hooks(FighterId::KaelenAshforge, kaelen);
    assert(kaelen.forge_heat == 0);
    assert(kaelen.forge_heat_idle_ticks == 0);

    FighterHookState torga{};
    fighter_hook_attack_started(FighterId::TorgaStonehide, torga,
                                AttackId::NeutralSpecial, false);
    assert(torga.armor_frames == 20);
    assert(fighter_hook_absorb_armor(FighterId::TorgaStonehide, torga, 10, false));
    assert(torga.armor_stamina == 60);
    assert(torga.armor_frames == 20);

    assert(!fighter_hook_absorb_armor(FighterId::TorgaStonehide, torga, 5, true));
    assert(torga.armor_stamina == 60);

    assert(!fighter_hook_absorb_armor(FighterId::TorgaStonehide, torga, 11, false));
    assert(torga.armor_frames == 0);
    assert(torga.armor_cooldown_ticks == kTorgaArmorBreakCooldown);
    for (int i = 0; i < kTorgaArmorBreakCooldown; ++i)
        tick_fighter_hooks(FighterId::TorgaStonehide, torga);
    assert(torga.armor_cooldown_ticks == 0);

    for (int i = 0; i < kTorgaArmorRegenPeriod; ++i)
        tick_fighter_hooks(FighterId::TorgaStonehide, torga);
    assert(torga.armor_stamina == 61);

    torga.armor_stamina = 40;
    torga.armor_frames = 8;
    assert(fighter_hook_absorb_armor(FighterId::TorgaStonehide, torga, 10, false));
    assert(torga.armor_stamina == 0);
    assert(torga.armor_frames == 0);
    assert(torga.armor_cooldown_ticks == kTorgaArmorBreakCooldown);

    assert(fighter_hook_state_is_valid(kaelen));
    assert(fighter_hook_state_is_valid(torga));
    assert(fighter_hook_state_is_valid_for(FighterId::KaelenAshforge, kaelen));
    assert(fighter_hook_state_is_valid_for(FighterId::TorgaStonehide, torga));
    assert(!fighter_hook_state_is_valid_for(FighterId::KaelenAshforge, torga));
    FighterHookState invalid{};
    invalid.forge_heat = 4;
    assert(!fighter_hook_state_is_valid(invalid));
    reset_fighter_hooks(kaelen);
    assert(kaelen.forge_heat == 0 && kaelen.special_heat_snapshot == 0);
    return 0;
}
