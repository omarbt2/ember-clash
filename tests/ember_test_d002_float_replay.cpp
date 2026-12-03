// D-002 numeric gate probe. Run the same 100k-tick input stream under each
// compiler/optimization configuration and compare the emitted replay digest.
// This probe records constrained-float behavior; it does not decide D-002 by
// itself and does not substitute for Windows/MSVC or Emscripten evidence.
#include "Gameplay/AiController.h"
#include "Gameplay/Match.h"
#include "Gameplay/InputFrame.h"

#include <cstdint>
#include <cstdio>
#include <memory>
#include <string_view>

namespace {
constexpr int kReplayTicks = 100'000;

std::uint32_t next_random(std::uint32_t& value) {
    value ^= value << 13;
    value ^= value >> 17;
    value ^= value << 5;
    return value;
}

void fold_hash(std::uint64_t& digest, std::uint64_t state) {
    // FNV-1a over a defined little-endian byte sequence, independent of host
    // memory layout or struct padding.
    for (unsigned byte = 0; byte < 8; ++byte) {
        digest ^= static_cast<std::uint8_t>(state >> (byte * 8));
        digest *= 1099511628211ull;
    }
}
} // namespace

int main(int argc, char** argv) {
    const bool trace = argc == 2 && std::string_view{argv[1]} == "--trace";
    if (argc > 2 || (argc == 2 && !trace)) {
        std::fprintf(stderr, "usage: ember_test_d002_float_replay [--trace]\n");
        return 2;
    }
    using namespace ember;
    // Match owns bounded recorder/snapshot state. Keep the large engine object
    // off the small Emscripten C stack, especially in -O0 diagnostic builds.
    auto match = std::make_unique<Match>();
    match->force_live_state_for_test();
    if (!match->move_content_loaded_for_test()) {
        std::fprintf(stderr,
            "D002 replay requires the shared move catalog and both fighter overrides\n");
        return 3;
    }
    ai::Difficulty difficulty = ai::kStandard;
    difficulty.seed = 0xD0022026u;
    match->set_ai(1, std::make_unique<AiController>(difficulty));

    std::uint32_t rng = 0xA341316Cu;
    bool previous_jump = false;
    bool previous_jab = false;
    bool previous_ftilt = false;
    bool previous_nair = false;
    bool previous_special = false;
    bool previous_shield = false;
    bool previous_dodge = false;
    bool previous_surge = false;
    std::uint64_t digest = 14695981039346656037ull;
    std::string trace_output;
    if (trace) {
        trace_output.reserve(static_cast<std::size_t>(kReplayTicks) * 38u);
        std::printf("D002_INITIAL_STATE_HASH=%016llx\n",
            static_cast<unsigned long long>(match->state_hash()));
    }
    for (int tick = 0; tick < kReplayTicks; ++tick) {
        const std::uint32_t a = next_random(rng);
        const std::uint32_t b = next_random(rng);
        const bool left = (a & 0x7u) == 0u;
        const bool right = (a & 0x18u) != 0u;
        const bool jump = (a & 0x3FFu) == 0x11u;
        const bool fast_fall = (a & 0x1F00u) == 0x800u;
        const bool jab = (b & 0x1Fu) == 0u;
        const bool ftilt = (b & 0x7Fu) == 0x21u;
        const bool nair = (b & 0xFFu) == 0x42u;
        const bool up = (b & 0x3FFu) == 0x155u;
        const bool special = (a & 0xFFFFu) == 0xBEEFu;
        const bool smash = (a & 0x3FFFu) == 0x1222u;
        const bool shield = (b & 0x1FFu) < 3u;
        const bool dodge = (a & 0x7FFu) == 0x333u;
        const bool surge = (b & 0xFFFFu) == 0xCAFEu;

        std::array<InputFrame, Match::kFighterCount> frames{};
        InputFrame& p1 = frames[0];
        p1.motion.move_left = left;
        p1.motion.move_right = right;
        p1.motion.jump_pressed = jump && !previous_jump;
        p1.motion.fast_fall_held = fast_fall;
        p1.motion.up_held = up;

        const bool jab_edge = jab && !previous_jab;
        const bool ftilt_edge = ftilt && !previous_ftilt;
        const bool nair_edge = nair && !previous_nair;
        const bool special_edge = special && !previous_special;
        const bool shield_edge = shield && !previous_shield;
        const bool dodge_edge = dodge && !previous_dodge;
        const bool surge_edge = surge && !previous_surge;

        p1.combat.grab_pressed = jab_edge && shield;
        p1.combat.jab_pressed = jab_edge && !p1.combat.grab_pressed;
        p1.combat.reflector_pressed = ftilt_edge && shield;
        p1.combat.ftilt_pressed = ftilt_edge && !p1.combat.reflector_pressed;
        p1.combat.nair_pressed = nair_edge;
        p1.combat.counter_pressed = special_edge && shield;
        p1.combat.special_pressed = special_edge && !p1.combat.counter_pressed;
        p1.combat.special_held = special;
        p1.combat.special_released = !special && previous_special;
        p1.combat.smash_held = smash;
        p1.combat.shield_held = shield;
        p1.combat.shield_pressed = shield_edge;
        p1.combat.dodge_pressed = dodge_edge;
        p1.combat.surge_pressed = surge_edge;

        match->update(frames);
        previous_jump = jump;
        previous_jab = jab;
        previous_ftilt = ftilt;
        previous_nair = nair;
        previous_special = special;
        previous_shield = shield;
        previous_dodge = dodge;
        previous_surge = surge;
        const std::uint64_t state = match->state_hash();
        if (trace) {
            char line[64]{};
            const int length = std::snprintf(line, sizeof(line),
                "D002_TICK_HASH=%d:%016llx\n", tick + 1,
                static_cast<unsigned long long>(state));
            if (length <= 0 || static_cast<std::size_t>(length) >= sizeof(line)) {
                std::fprintf(stderr, "failed to format D-002 trace at tick %d\n", tick + 1);
                return 4;
            }
            trace_output.append(line, static_cast<std::size_t>(length));
            if (tick == 0 || tick == 157) {
                static constexpr std::array<const char*, 8> kSections{
                    "content", "arena", "traps", "projectiles",
                    "fighters", "ai", "training", "match_flow"
                };
                const auto sections = match->state_hash_sections();
                for (std::size_t i = 0; i < sections.size(); ++i) {
                    char section_line[96]{};
                    const int section_length = std::snprintf(section_line,
                        sizeof(section_line), "D002_SECTION_HASH=%d:%s:%016llx\n",
                        tick + 1, kSections[i],
                        static_cast<unsigned long long>(sections[i]));
                    if (section_length <= 0
                        || static_cast<std::size_t>(section_length) >= sizeof(section_line)) {
                        std::fprintf(stderr, "failed to format D-002 section at tick %d\n", tick + 1);
                        return 6;
                    }
                    trace_output.append(section_line, static_cast<std::size_t>(section_length));
                }

                // Narrow diagnostics at the known first-divergence checkpoints.
                // Hex-float formatting preserves the exact value needed to
                // distinguish simulation drift from hash/serialization drift.
                const Match::Snapshot snapshot = match->capture_state();
                for (int fighter_index = 0; fighter_index < Match::kFighterCount;
                     ++fighter_index) {
                    const Fighter::Snapshot& fighter =
                        snapshot.fighters[static_cast<std::size_t>(fighter_index)];
                    char fighter_line[768]{};
                    const int fighter_length = std::snprintf(fighter_line,
                        sizeof(fighter_line),
                        "D002_FIGHTER_STATE=%d:%d:body=%a,%a,%a,%a:velocity=%a,%a:di=%a,%a:"
                        "grounded=%d:jumps=%d:jump_buffer=%d:coyote=%d:dead=%d:damage=%d:"
                        "facing=%d:state=%d:attack=%d:%d:stocks=%d:shield=%d:surge=%d:"
                        "hooks=%u,%u,%u,%u,%u,%u,%u,%u,%u,%u,%u,%u,%u,%u,%u,%u,%u\n",
                        tick + 1, fighter_index,
                        static_cast<double>(fighter.body.x),
                        static_cast<double>(fighter.body.y),
                        static_cast<double>(fighter.body.w),
                        static_cast<double>(fighter.body.h),
                        fighter.velocity.x, fighter.velocity.y,
                        fighter.di_reference_velocity.x,
                        fighter.di_reference_velocity.y,
                        fighter.grounded ? 1 : 0, fighter.jumps_remaining,
                        fighter.jump_buffer_ticks, fighter.coyote_ticks,
                        fighter.dead ? 1 : 0, fighter.damage_percent,
                        fighter.facing, static_cast<int>(fighter.state),
                        static_cast<int>(fighter.current_attack_id), fighter.attack_frame,
                        fighter.stocks, fighter.shield, fighter.surge_meter,
                        static_cast<unsigned>(fighter.hooks.forge_heat),
                        static_cast<unsigned>(fighter.hooks.forge_heat_idle_ticks),
                        static_cast<unsigned>(fighter.hooks.special_heat_snapshot),
                        static_cast<unsigned>(fighter.hooks.armor_stamina),
                        static_cast<unsigned>(fighter.hooks.armor_frames),
                        static_cast<unsigned>(fighter.hooks.armor_regen_ticks),
                        static_cast<unsigned>(fighter.hooks.armor_cooldown_ticks),
                        fighter.hooks.stone_guard_charging ? 1U : 0U,
                        fighter.hooks.stone_guard_released ? 1U : 0U,
                        static_cast<unsigned>(fighter.hooks.stone_guard_charge_ticks),
                        fighter.hooks.ember_burst_charging ? 1U : 0U,
                        fighter.hooks.ember_burst_released ? 1U : 0U,
                        static_cast<unsigned>(fighter.hooks.ember_burst_charge_ticks),
                        fighter.hooks.ember_ring_spawned ? 1U : 0U,
                        fighter.hooks.flare_followup_available ? 1U : 0U,
                        static_cast<unsigned>(fighter.hooks.flare_followup_window_ticks),
                        static_cast<unsigned>(fighter.hooks.flare_followup_active_ticks));
                    if (fighter_length <= 0
                        || static_cast<std::size_t>(fighter_length) >= sizeof(fighter_line)) {
                        std::fprintf(stderr, "failed to format D-002 fighter diagnostic\n");
                        return 7;
                    }
                    trace_output.append(fighter_line,
                                        static_cast<std::size_t>(fighter_length));
                }
                if (snapshot.has_ai[1]) {
                    const AiController::Snapshot& ai = snapshot.ai[1];
                    char ai_line[192]{};
                    const int ai_length = std::snprintf(ai_line, sizeof(ai_line),
                        "D002_AI_STATE=%d:state=%d:ticks=%d:last_attack=%d:rng=%08x:"
                        "reaction=%d:frequency=%d:seed=%08x\n",
                        tick + 1, static_cast<int>(ai.state), ai.state_ticks,
                        ai.last_attack_tick, static_cast<unsigned>(ai.rng),
                        ai.difficulty.reaction_delay_ticks,
                        ai.difficulty.attack_frequency,
                        static_cast<unsigned>(ai.difficulty.seed));
                    if (ai_length <= 0
                        || static_cast<std::size_t>(ai_length) >= sizeof(ai_line)) {
                        std::fprintf(stderr, "failed to format D-002 AI diagnostic\n");
                        return 8;
                    }
                    trace_output.append(ai_line, static_cast<std::size_t>(ai_length));
                }
            }
        }
        fold_hash(digest, state);
    }

    if (trace && !trace_output.empty()) {
        const std::size_t written = std::fwrite(
            trace_output.data(), 1u, trace_output.size(), stdout);
        if (written != trace_output.size()) {
            std::fprintf(stderr, "failed to write complete D-002 trace (%zu/%zu bytes)\n",
                written, trace_output.size());
            return 5;
        }
    }
    std::printf("D002_FLOAT_REPLAY_HASH=%016llx TICKS=%d\n",
        static_cast<unsigned long long>(digest), kReplayTicks);
    return 0;
}
