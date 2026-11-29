#include "Gameplay/AiConfig.h"
#include "Gameplay/AiController.h"
#include "Gameplay/Match.h"
#include "Input/InputManager.h"

#include <charconv>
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
    long long total_ticks{0};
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
        int ticks = 0;
        while (ticks < max_ticks && match.phase() == ember::Match::Phase::Fighting) {
            match.update(neutral_input);
            ++ticks;
        }
        result.total_ticks += ticks;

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
              << ((win_rate >= 40.0 && win_rate <= 60.0 && decided > 0)
                    ? " | IN BAND" : " | OUTSIDE / INSUFFICIENT")
              << '\n';
}

} // namespace

int main(int argc, char** argv) {
    try {
        const int matches = parse_positive_arg(argc, argv, "--matches", 50, 2, 10000);
        const int max_ticks = parse_positive_arg(argc, argv, "--max-ticks", 5400, 300, 36000);
        const std::uint32_t seed = 0xEC1A5EEDu;

        std::cout << "Ember Clash deterministic matchup simulation\n"
                  << "Difficulty: HARD vs HARD | matches: " << matches
                  << " | max ticks/match: " << max_ticks
                  << " | fixed seed family; per-game variation\n"
                  << "Timeout scoring: stocks, then lower damage; exact ties are draws.\n\n";

        const ember::FighterId kaelen = ember::FighterId::KaelenAshforge;
        const ember::FighterId torga = ember::FighterId::TorgaStonehide;
        const PairResult result = simulate_pair(
            kaelen, torga, matches, max_ticks, seed);
        print_result(kaelen, torga, matches, result);

        std::cout << "\nThis deterministic AI sample is a tuning aid, not a replacement "
                     "for human playtesting. Increase --matches and --max-ticks for "
                     "a more useful estimate.\n";
        return 0;
    } catch (const std::exception& error) {
        std::cerr << "matchup sim: " << error.what() << '\n';
        return 2;
    }
}
