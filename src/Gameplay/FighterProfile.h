#pragma once

#include "Physics/Motion.h"

#include <cstdint>
#include <string_view>

namespace ember {

// P4 fighter identity is simulation data, not a presentation palette.
// Keep the first-release identities stable so snapshots and replays can
// validate that they are being restored into the same fighter archetype.
enum class FighterId : std::uint8_t {
    KaelenAshforge = 0,
    TorgaStonehide = 1,
};

struct FighterProfile {
    FighterId id;
    std::string_view display_name;
    int weight;
    MotionTuning motion;
};

inline constexpr FighterProfile kKaelenProfile{
    FighterId::KaelenAshforge, "Kaelen Ashforge", 100, {1.00, 1.00}
};
inline constexpr FighterProfile kTorgaProfile{
    FighterId::TorgaStonehide, "Torga Stonehide", 135, {0.80, 0.94}
};

constexpr const FighterProfile& fighter_profile(FighterId id) {
    return id == FighterId::TorgaStonehide ? kTorgaProfile : kKaelenProfile;
}

// The initial local-versus lineup is deterministic: slot 0 is Kaelen and
// slot 1 is Torga. Selection UI may replace this mapping in a later phase.
constexpr FighterId default_fighter_for_slot(int player_index) {
    return player_index == 1 ? FighterId::TorgaStonehide
                             : FighterId::KaelenAshforge;
}

constexpr bool fighter_profile_is_valid(const FighterProfile& profile) {
    return profile.weight >= 60 && profile.weight <= 180
        && profile.motion.walk > 0.0 && profile.motion.walk <= 2.0
        && profile.motion.jump > 0.0 && profile.motion.jump <= 2.0;
}

static_assert(fighter_profile_is_valid(kKaelenProfile));
static_assert(fighter_profile_is_valid(kTorgaProfile));
static_assert(kKaelenProfile.weight < kTorgaProfile.weight);
static_assert(kKaelenProfile.motion.walk > kTorgaProfile.motion.walk);

} // namespace ember
