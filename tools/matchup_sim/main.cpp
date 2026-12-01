#include "Gameplay/AiConfig.h"
#include "Gameplay/AiController.h"
#include "Gameplay/Match.h"
#include "Input/InputManager.h"

#include <array>
#include <charconv>
#include <cstddef>
#include <cstdint>
#include <iomanip>
#include <iostream>
#include <memory>
#include <stdexcept>
#include <string>
#include <string_view>

namespace {

struct PairResult {
    int a_wins{0};
    int b_wins{0};
    int draws{0};
    int completed_matches{0};
    int timeouts{0};
    long long total_ticks{0};
    std::array<std::array<int, static_cast<std::size_t>(ember::AttackId::Count)>, 2>
        attack_starts{};
};

int parse_positive_arg(int argc, char** argv, std::string_view name,
                       int fallback, int minimum, int maximum) {
    for (int i = 1; i + 1 < argc; ++i) {
        if (std::string_view{argv[i]} != name) continue;
        const std::string_view value{argv[i + 1]};
        int parsed = 0;
        const auto result = std::from_chars(value.data(), value.data() + value.size(), parsed);
        if (result.ec != std::errc{} || result.ptr != value.data() + value.size()
            || parsed < minimum || parsed > maximum) {
            throw std::runtime_error("invalid value for " + std::string{name});
        }
        return parsed;
    }
    return fallback;
}

std::uint32_t parse_seed_arg(int argc, char** argv, std::uint32_t fallback) {
    for (int i = 1; i + 1 < argc; ++i) {
        if (std::string_view{argv[i]} != "--seed") continue;
        const std::string_view value{argv[i + 1]};
        std::uint32_t parsed = 0;
        const auto result = std::from_chars(value.data(), value.data() + value.size(), parsed);
        if (result.ec != std::errc{} || result.ptr != value.data() + value.size()
            || parsed == 0U) {
            throw std::runtime_error("invalid value for --seed (expected non-zero uint32)");
        }
        return parsed;
    }
    return fallback;
}

const char* attack_name(ember::AttackId id) {
    switch (id) {
    case ember::AttackId::Jab: return "Jab";
    case ember::AttackId::ForwardTilt: return "ForwardTilt";
    case ember::AttackId::NeutralAir: return "NeutralAir";
    case ember::AttackId::UpTilt: return "UpTilt";
    case ember::AttackId::DownTilt: return "DownTilt";
    case ember::AttackId::ForwardSmash: return "ForwardSmash";
    case ember::AttackId::UpSmash: return "UpSmash";
    case ember::AttackId::DownSmash: return "DownSmash";
    case ember::AttackId::ForwardAir: return "ForwardAir";
    case ember::AttackId::BackAir: return "BackAir";
    case ember::AttackId::UpAir: return "UpAir";
    case ember::AttackId::DownAir: return "DownAir";
    case ember::AttackId::NeutralSpecial: return "NeutralSpecial";
    case ember::AttackId::SideSpecial: return "SideSpecial";
    case ember::AttackId::UpSpecial: return "UpSpecial";
    case ember::AttackId::DownSpecial: return "DownSpecial";
    case ember::AttackId::Grab: return "Grab";
    case ember::AttackId::Jab2: return "Jab2";
    case ember::AttackId::Jab3: return "Jab3";
    case ember::AttackId::None:
    case ember::AttackId::Count: return "None";
    }
    return "Unknown";
}

int winner_from_score(const ember::Match& match) {
    const int stocks_a = match.fighter(0).stocks();
    const int stocks_b = match.fighter(1).stocks();
    if (stocks_a != stocks_b) return stocks_a > stocks_b ? 0 : 1;

    const int damage_a = match.fighter(0).damage_percent();
    const int damage_b = match.fighter(1).damage_percent();
    if (damage_a != damage_b) return damage_a < damage_b ? 0 : 1;
    return -1;
}

PairResult simulate_pair(ember::FighterId fighter_a,
                         ember::FighterId fighter_b,
                         int matches,
                         int max_ticks,
                         std::uint32_t seed_base) {
    PairResult result{};
    constexpr ember::Arena::Id arenas[] = {
        ember::Arena::Id::TrainingRing,
        ember::Arena::Id::EmberFoundry,
        ember::Arena::Id::SkyTemple
    };

    for (int game = 0; game < matches; ++game) {
        // Swap positions every game so spawn-side advantage is not attributed
        // to a character. Rotate arenas and deterministic AI seeds as well.
        const bool swap_sides = (game % 2) != 0;
        const ember::FighterId p1 = swap_sides ? fighter_b : fighter_a;
        const ember::FighterId p2 = swap_sides ? fighter_a : fighter_b;

        ember::Match match;
        match.set_arena(arenas[static_cast<std::size_t>(game) % 3U]);
        if (!match.set_fighter_id(0, p1) || !match.set_fighter_id(1, p2)) {
            throw std::runtime_error("failed to configure fighter identities");
        }

        ember::ai::Difficulty p1_difficulty = ember::ai::kHard;
        ember::ai::Difficulty p2_difficulty = ember::ai::kHard;
        const std::uint32_t game_seed =
            seed_base + static_cast<std::uint32_t>(game) * 0x9E3779B9u;
        p1_difficulty.seed = game_seed ^ 0xA511E9B3u;
        p2_difficulty.seed = game_seed ^ 0x63D83595u;
        match.set_ai(0, std::make_unique<ember::AiController>(p1_difficulty));
        match.set_ai(1, std::make_unique<ember::AiController>(p2_difficulty));
        match.force_live_state_for_test();

        ember::InputManager neutral_input;
        std::array<ember::AttackId, ember::Match::kFighterCount> previous_attack{};
        int ticks = 0;
        while (ticks < max_ticks && match.phase() == ember::Match::Phase::Fighting) {
            match.update(neutral_input);
            ++ticks;

            // Count actual transitions into attack states by fighter identity.
            // This exposes which parts of a fighter's authored kit the AI sample
            // did and did not exercise; it is not a move-reachability test.
            for (int slot = 0; slot < ember::Match::kFighterCount; ++slot) {
                const ember::Fighter& fighter = match.fighter(slot);
                const ember::AttackId current =
                    fighter.state() == ember::Fighter::State::Attacking
                        ? fighter.current_attack_id() : ember::AttackId::None;
                const int raw_attack = static_cast<int>(current);
                const std::size_t fighter_index =
                    static_cast<std::size_t>(fighter.fighter_id());
                if (current != ember::AttackId::None
                    && current != previous_attack[static_cast<std::size_t>(slot)]
                    && raw_attack > 0
                    && raw_attack < static_cast<int>(ember::AttackId::Count)
                    && fighter_index < result.attack_starts.size()) {
                    ++result.attack_starts[fighter_index][static_cast<std::size_t>(raw_attack)];
                }
                previous_attack[static_cast<std::size_t>(slot)] = current;
            }
        }
        result.total_ticks += ticks;
        if (match.phase() == ember::Match::Phase::Fighting) ++result.timeouts;
        else ++result.completed_matches;

        const int slot_winner = winner_from_score(match);
        if (slot_winner < 0) {
            ++result.draws;
        } else {
            const ember::FighterId winning_fighter = match.fighter(slot_winner).fighter_id();
            if (winning_fighter == fighter_a) ++result.a_wins;
            else if (winning_fighter == fighter_b) ++result.b_wins;
            else ++result.draws;
        }
    }
    return result;
}

void print_result(ember::FighterId a, ember::FighterId b,
                  int matches, const PairResult& result) {
    const int decided = result.a_wins + result.b_wins;
    const double win_rate = decided == 0
        ? 50.0
        : 100.0 * static_cast<double>(result.a_wins) / static_cast<double>(decided);
    const double average_seconds = matches == 0 ? 0.0
        : static_cast<double>(result.total_ticks)
            / static_cast<double>(matches) / 60.0;

    std::cout << std::left << std::setw(8)
              << (a == ember::FighterId::KaelenAshforge ? "Kaelen" : "Torga")
              << " vs " << std::setw(8)
              << (b == ember::FighterId::KaelenAshforge ? "Kaelen" : "Torga")
              << " | " << result.a_wins << "-" << result.b_wins
              << "-" << result.draws
              << " | A win rate " << std::fixed << std::setprecision(1)
              << win_rate << "%"
              << " | avg " << std::setprecision(1) << average_seconds << "s"
              << " | finished " << result.completed_matches
              << " | timeouts " << result.timeouts
              << ((win_rate >= 40.0 && win_rate <= 60.0 && decided > 0)
                    ? " | IN BAND" : " | OUTSIDE / INSUFFICIENT")
              << '\n';
}

void print_attack_usage(const PairResult& result) {
    for (int fighter_index = 0; fighter_index < 2; ++fighter_index) {
        std::cout << (fighter_index == 0 ? "Kaelen" : "Torga")
                  << " attack starts:";
        bool any = false;
        for (int raw = static_cast<int>(ember::AttackId::Jab);
             raw < static_cast<int>(ember::AttackId::Count); ++raw) {
            const int count = result.attack_starts[static_cast<std::size_t>(fighter_index)]
                                                  [static_cast<std::size_t>(raw)];
            if (count == 0) continue;
            std::cout << ' ' << attack_name(static_cast<ember::AttackId>(raw))
                      << '=' << count;
            any = true;
        }
        if (!any) std::cout << " none";
        std::cout << '\n';
    }
}

} // namespace

int main(int argc, char** argv) {
    try {
        const int matches = parse_positive_arg(argc, argv, "--matches", 50, 2, 10000);
        const int max_ticks = parse_positive_arg(argc, argv, "--max-ticks", 5400, 300, 36000);
        const std::uint32_t seed = parse_seed_arg(argc, argv, 0xEC1A5EEDu);

        std::cout << "Ember Clash deterministic matchup simulation\n"
                  << "Difficulty: HARD vs HARD | matches: " << matches
                  << " | max ticks/match: " << max_ticks
                  << " | seed: " << seed << " (per-game deterministic variation)\n"
                  << "Timeout scoring: stocks, then lower damage; exact ties are draws.\n\n";

        const ember::FighterId kaelen = ember::FighterId::KaelenAshforge;
        const ember::FighterId torga = ember::FighterId::TorgaStonehide;
        const PairResult result = simulate_pair(
            kaelen, torga, matches, max_ticks, seed);
        print_result(kaelen, torga, matches, result);
        print_attack_usage(result);

        std::cout << "\nAttack-start counts are sampled from real Fighter state transitions; "
                     "moves with zero starts were not exercised by this AI batch.\n"
                     "This deterministic AI sample is a tuning aid, not a replacement "
                     "for human playtesting.\n";
        return 0;
    } catch (const std::exception& error) {
        std::cerr << "matchup sim: " << error.what() << '\n';
        return 2;
    }
}
