#pragma once

#include "Gameplay/Attack.h"
#include "Gameplay/FighterProfile.h"

#include <algorithm>
#include <cstdint>
#include <type_traits>

namespace ember {

// Compact, value-only character-hook state. It is deliberately independent
// of SDL/rendering and is embedded directly in Fighter::Snapshot.
struct FighterHookState {
    std::uint8_t forge_heat{0};                 // Kaelen: 0..3
    std::uint16_t forge_heat_idle_ticks{0};     // decay one stack every 360 ticks
    std::uint8_t special_heat_snapshot{0};      // consumed stacks for current special
    std::uint8_t armor_stamina{100};            // Torga: 0..100
    std::uint8_t armor_frames{0};               // active armor window
    std::uint8_t armor_regen_ticks{0};          // 1 stamina / 6 ticks
    std::uint8_t armor_cooldown_ticks{0};       // break lockout, <= 90
    bool stone_guard_charging{false};            // Torga: hold to charge
    bool stone_guard_released{false};            // Torga: shove is active after release
    std::uint8_t stone_guard_charge_ticks{0};    // capped at 60 ticks
    bool ember_burst_charging{false};             // Kaelen: hold to charge
    bool ember_burst_released{false};             // Kaelen: burst is ready
    std::uint8_t ember_burst_charge_ticks{0};     // capped at 40 ticks
    bool ember_ring_spawned{false};                // max-Heat flame trap was created
    bool flare_followup_available{false};           // Kaelen: re-press Special window
    std::uint8_t flare_followup_window_ticks{0};    // 10-tick cancel window
    std::uint8_t flare_followup_active_ticks{0};    // follow-up slash active frames
};
static_assert(std::is_trivially_copyable_v<FighterHookState>);

inline constexpr int kForgeHeatMax = 3;
inline constexpr int kForgeHeatDecayTicks = 360;
inline constexpr int kTorgaArmorMaxStamina = 100;
inline constexpr int kTorgaArmorThreshold = 10;
inline constexpr int kTorgaArmorCostPerDamage = 4;
inline constexpr int kTorgaArmorBreakCooldown = 90;
inline constexpr int kTorgaArmorRegenPeriod = 6;

constexpr bool fighter_hook_state_is_valid(const FighterHookState& state) {
    return state.forge_heat <= kForgeHeatMax
        && state.forge_heat_idle_ticks < kForgeHeatDecayTicks
        && state.special_heat_snapshot <= kForgeHeatMax
        && state.armor_stamina <= kTorgaArmorMaxStamina
        && state.armor_frames <= 20
        && state.armor_regen_ticks < kTorgaArmorRegenPeriod
        && state.armor_cooldown_ticks <= kTorgaArmorBreakCooldown
        && state.stone_guard_charge_ticks <= 60
        && !(state.stone_guard_charging && state.stone_guard_released)
        && state.ember_burst_charge_ticks <= 40
        && !(state.ember_burst_charging && state.ember_burst_released)
        && state.flare_followup_window_ticks <= 10
        && state.flare_followup_active_ticks <= 3
        && !(state.flare_followup_available && state.flare_followup_active_ticks > 0)
        && (state.flare_followup_available
            ? state.flare_followup_window_ticks > 0
            : state.flare_followup_window_ticks == 0);
}

constexpr bool fighter_hook_state_is_valid_for(FighterId id,
                                                const FighterHookState& state) {
    if (!fighter_hook_state_is_valid(state)) return false;
    if (id == FighterId::KaelenAshforge) {
        return state.armor_stamina == kTorgaArmorMaxStamina
            && state.armor_frames == 0 && state.armor_regen_ticks == 0
            && state.armor_cooldown_ticks == 0
            && !state.stone_guard_charging && !state.stone_guard_released
            && state.stone_guard_charge_ticks == 0;
    }
    return state.forge_heat == 0 && state.forge_heat_idle_ticks == 0
        && state.special_heat_snapshot == 0
        && !state.ember_burst_charging && !state.ember_burst_released
        && state.ember_burst_charge_ticks == 0 && !state.ember_ring_spawned
        && !state.flare_followup_available
        && state.flare_followup_window_ticks == 0
        && state.flare_followup_active_ticks == 0;
}

inline void tick_fighter_hooks(FighterId id, FighterHookState& state) {
    if (id == FighterId::KaelenAshforge && state.forge_heat > 0) {
        if (++state.forge_heat_idle_ticks >= kForgeHeatDecayTicks) {
            --state.forge_heat;
            state.forge_heat_idle_ticks = 0;
        }
    } else {
        state.forge_heat_idle_ticks = 0;
    }

    if (state.flare_followup_active_ticks > 0)
        --state.flare_followup_active_ticks;
    if (state.armor_frames > 0) --state.armor_frames;
    if (state.armor_cooldown_ticks > 0) {
        --state.armor_cooldown_ticks;
        state.armor_regen_ticks = 0;
    } else if (id == FighterId::TorgaStonehide
               && state.armor_frames == 0
               && state.armor_stamina < kTorgaArmorMaxStamina) {
        if (++state.armor_regen_ticks >= kTorgaArmorRegenPeriod) {
            ++state.armor_stamina;
            state.armor_regen_ticks = 0;
        }
    } else {
        state.armor_regen_ticks = 0;
    }
}

inline void fighter_hook_attack_started(FighterId id, FighterHookState& state,
                                        AttackId attack, bool surge_active) {
    state.special_heat_snapshot = 0;
    if (id == FighterId::KaelenAshforge
        && (attack == AttackId::NeutralSpecial || attack == AttackId::SideSpecial
            || attack == AttackId::UpSpecial || attack == AttackId::DownSpecial)) {
        state.special_heat_snapshot = state.forge_heat;
        state.forge_heat = 0;
        state.forge_heat_idle_ticks = 0;
        if (attack == AttackId::NeutralSpecial) {
            state.ember_burst_charging = true;
            state.ember_burst_released = false;
            state.ember_burst_charge_ticks = 0;
            state.ember_ring_spawned = false;
        } else if (attack == AttackId::SideSpecial) {
            state.flare_followup_available = true;
            state.flare_followup_window_ticks = 10;
            state.flare_followup_active_ticks = 0;
        }
    }

    if (id != FighterId::TorgaStonehide) return;
    if (attack == AttackId::NeutralSpecial) {
        state.stone_guard_charging = true;
        state.stone_guard_released = false;
        state.stone_guard_charge_ticks = 0;
        state.armor_frames = 20; // Stone Guard charge window
    } else if (attack == AttackId::SideSpecial || attack == AttackId::ForwardSmash) {
        state.armor_frames = 8;
    } else if (surge_active
               && (attack == AttackId::ForwardSmash || attack == AttackId::UpSmash
                   || attack == AttackId::DownSmash)) {
        state.armor_frames = 8;
    }
}

inline void fighter_hook_successful_hit(FighterId id, FighterHookState& state) {
    if (id != FighterId::KaelenAshforge) return;
    state.forge_heat = static_cast<std::uint8_t>(
        std::min(kForgeHeatMax, static_cast<int>(state.forge_heat) + 1));
    state.forge_heat_idle_ticks = 0;
}

// Returns true when a hit is absorbed by Torga's armor. Larger hits break
// the active window and continue through normal hitstun; grabs bypass armor.
inline bool fighter_hook_absorb_armor(FighterId id, FighterHookState& state,
                                     int damage, bool is_grab) {
    if (id != FighterId::TorgaStonehide || is_grab || state.armor_frames == 0
        || state.armor_stamina == 0 || damage <= 0) return false;
    if (damage > kTorgaArmorThreshold) {
        state.armor_frames = 0;
        state.armor_cooldown_ticks = kTorgaArmorBreakCooldown;
        state.armor_regen_ticks = 0;
        return false;
    }

    const int cost = damage * kTorgaArmorCostPerDamage;
    if (state.armor_stamina < cost) {
        state.armor_frames = 0;
        state.armor_cooldown_ticks = kTorgaArmorBreakCooldown;
        state.armor_regen_ticks = 0;
        return false;
    }
    state.armor_stamina = static_cast<std::uint8_t>(state.armor_stamina - cost);
    if (state.armor_stamina == 0) {
        state.armor_frames = 0;
        state.armor_cooldown_ticks = kTorgaArmorBreakCooldown;
        state.armor_regen_ticks = 0;
    }
    return true;
}

constexpr int forge_heat_special_percent(const FighterHookState& state) {
    return 100 + static_cast<int>(state.special_heat_snapshot) * 10;
}

inline void reset_fighter_hooks(FighterHookState& state) {
    state = FighterHookState{};
}

} // namespace ember
