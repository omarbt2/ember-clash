#pragma once

#include "Core/Math.h"
#include "Gameplay/ArtConfig.h"
#include "Gameplay/Attack.h"
#include "Gameplay/Sprite.h"
#include "Gameplay/Animation.h"
#include "Physics/Motion.h"
#include "Gameplay/CombatConfig.h"
#include "Gameplay/FighterProfile.h"
#include "Gameplay/FighterHooks.h"

#include <array>
#include <cstdint>
#include <memory>
#include <type_traits>

namespace ember {

class Arena;
class Renderer;

// One fighter on the stage. Holds its own physics + combat state and exposes
// a single update() entry point. All game-facing mutations go through
// update() so the per-tick story is consistent.
class Fighter {
public:
    static constexpr float kWidth  = 48.0f;
    static constexpr float kHeight = 64.0f;

    enum class State {
        Idle,        // default: motion is fully driven by input
        Attacking,   // startup / active / recovery, frame is attack_frame_
        Hitstun,     // locked out; velocity came from a hit
        Dead,        // off-stage; Match handles the respawn transition
        Guard,       // Rebirth: shielding on the ground
        Dodge,       // Rebirth: spot / directional dodge with invuln window
        Tech,        // defensive landing recovery after a buffered tech input
        LedgeHang,   // hanging from a stage edge, awaiting jump/climb/drop
        Grabbed,     // held by the opponent before pummel/throw/release
    };

    // Result of an incoming attack, reported to Match.
    enum class HitOutcome { Ignored, Hit, Blocked, Parried, Dodged, Armored, Grabbed, Countered };

    // Complete value-only fighter simulation snapshot. Sprite ownership is
    // presentation-only; its animation driver state is included so a restore
    // also resumes the same visual frame without serializing an SDL texture.
    struct Snapshot {
        int player_index{0};
        FighterId fighter_id{FighterId::KaelenAshforge};
        Aabb body{};
        Vec2 velocity{};
        Vec2 di_reference_velocity{};
        bool grounded{false};
        int jumps_remaining{2};
        int jump_buffer_ticks{0};
        int coyote_ticks{0};
        bool dead{false};
        int damage_percent{0};
        int facing{1};
        State state{State::Idle};
        AttackId current_attack_id{AttackId::None};
        int attack_frame{0};
        bool attack_has_hit{false};
        std::array<std::uint64_t, 4> hit_groups{};
        std::array<int, 256> hit_group_rehit_ticks{};
        std::array<AttackId, 8> stale_move_history{};
        int stale_history_count{0};
        bool staleness_recorded_this_swing{false};
        double staleness_multiplier_for_current_swing{1.0};
        int hitstun_frames{0};
        int stocks{0};
        int invuln_frames{0};
        int shield{0};
        int guard_frames{0};
        int dodge_frame{0};
        int dodge_cooldown{0};
        int dodge_dir{0};
        int surge_meter{0};
        int surge_frames{0};
        int parry_flash{0};
        bool up_special_used{false};
        bool air_dodge_used{false};
        bool ledge_invulnerability_used{false};
        int tech_buffer_ticks{0};
        int tech_frames{0};
        int ledge_lockout_ticks{0};
        int ledge_hang_ticks{0};
        float ledge_climb_x{0.0f};
        float ledge_platform_top{0.0f};
        anim::Driver::Snapshot animation{};
        FighterHookState hooks{};
        int grabbed_by_player{-1};
        int grab_hold_ticks{0};
        int grab_pummel_cooldown_ticks{0};
        int counter_frames{0};
        int counter_cooldown_ticks{0};
        int reflector_frames{0};
        int reflector_cooldown_ticks{0};
    };
    static_assert(std::is_trivially_copyable_v<Snapshot>);

    // 0 = P1, 1 = P2. Determines spawn position (via Arena) and palette.
    Fighter(int player_index, const Arena& arena);
    Fighter(int player_index, const Arena& arena, FighterId fighter_id);

    int player_index() const { return player_index_; }
    const Aabb& body() const { return body_; }
    bool is_grounded() const { return grounded_; }
    bool is_dead() const { return dead_; }
    bool is_invulnerable() const { return invuln_frames_ > 0; }
    int  stocks() const { return stocks_; }
    int  damage_percent() const { return damage_percent_; }
    int  jumps_remaining() const { return jumps_remaining_; }
    int  jump_buffer_ticks() const { return jump_buffer_ticks_; }
    int  coyote_ticks() const { return coyote_ticks_; }
    int  facing() const { return facing_; }                 // +1 or -1
    State state() const { return state_; }
    AttackId current_attack_id() const { return current_attack_id_; }
    int  attack_frame() const { return attack_frame_; }
    int  hitstun_frames() const { return hitstun_frames_; }
    int  invuln_frames() const { return invuln_frames_; }
    const Vec2& velocity() const { return velocity_; }     // read-only (M4 AI)
    // --- Rebirth Phase 2 accessors ---
    int  guard_frames() const { return guard_frames_; }
    int  shield() const { return shield_; }
    int  dodge_frame() const { return dodge_frame_; }
    int  dodge_cooldown() const { return dodge_cooldown_; }
    int  dodge_direction() const { return dodge_dir_; }
    bool dodge_invulnerable() const {
        return state_ == State::Dodge && dodge_frame_ >= combat::kDodgeInvulnStart
            && dodge_frame_ < combat::kDodgeInvulnEnd;
    }
    bool in_parry_window() const {
        return state_ == State::Guard && guard_frames_ <= combat::kParryWindowFrames;
    }
    int  surge_meter() const { return surge_meter_; }
    int  surge_frames() const { return surge_frames_; }
    FighterId fighter_id() const { return fighter_id_; }
    const FighterProfile& profile() const { return fighter_profile(fighter_id_); }
    int  forge_heat() const { return hooks_.forge_heat; }
    int  special_heat_snapshot() const { return hooks_.special_heat_snapshot; }
    int  special_heat_percent() const { return forge_heat_special_percent(hooks_); }
    int  armor_stamina() const { return hooks_.armor_stamina; }
    int  armor_frames() const { return hooks_.armor_frames; }
    bool stone_guard_charging() const { return hooks_.stone_guard_charging; }
    bool stone_guard_released() const { return hooks_.stone_guard_released; }
    int  stone_guard_charge_ticks() const { return hooks_.stone_guard_charge_ticks; }
    bool ember_burst_charging() const { return hooks_.ember_burst_charging; }
    bool ember_burst_released() const { return hooks_.ember_burst_released; }
    int  ember_burst_charge_ticks() const { return hooks_.ember_burst_charge_ticks; }
    bool ember_ring_spawned() const { return hooks_.ember_ring_spawned; }
    void mark_ember_ring_spawned() { hooks_.ember_ring_spawned = true; }
    bool flare_followup_available() const { return hooks_.flare_followup_available; }
    int flare_followup_active_ticks() const { return hooks_.flare_followup_active_ticks; }
    bool armor_active() const { return fighter_id_ == FighterId::TorgaStonehide
        && hooks_.armor_frames > 0 && hooks_.armor_stamina > 0
        && hooks_.armor_cooldown_ticks == 0; }
    void record_successful_hit(AttackId move = AttackId::None);
    double staleness_multiplier_for(AttackId move) const;
    double current_swing_staleness_multiplier() const {
        return staleness_multiplier_for_current_swing_;
    }
    void on_ko();
    bool surge_active() const { return surge_frames_ > 0; }
    bool attack_has_hit() const { return attack_has_hit_; }
    bool is_grabbed() const { return state_ == State::Grabbed; }
    bool counter_active() const { return counter_frames_ > 0; }
    bool reflector_active() const { return reflector_frames_ > 0; }
    bool consume_counter();
    bool consume_reflector() const;
    bool cancel_attack_into(AttackId requested);
    int grabbed_by_player() const { return grabbed_by_player_; }
    int grab_hold_ticks() const { return grab_hold_ticks_; }
    int grab_pummel_cooldown_ticks() const { return grab_pummel_cooldown_ticks_; }
    bool has_hit_group(int group) const {
        if (group < 0 || group > 255) return true;
        const auto index = static_cast<std::size_t>(group);
        const auto word = index / 64U;
        const auto bit = static_cast<unsigned>(index % 64U);
        const bool permanently_consumed =
            (hit_groups_[word] & (std::uint64_t{1} << bit)) != 0;
        return permanently_consumed || hit_group_rehit_ticks_[index] > 0;
    }
    void mark_hit_group(int group, int rehit_ticks = 0) {
        if (group < 0 || group > 255) return;
        const auto index = static_cast<std::size_t>(group);
        const auto word = index / 64U;
        const auto bit = static_cast<unsigned>(index % 64U);
        if (rehit_ticks > 0 && rehit_ticks <= combat::kMaxMoveRehitTicks) {
            hit_group_rehit_ticks_[index] = rehit_ticks;
            hit_groups_[word] &= ~(std::uint64_t{1} << bit);
        } else {
            hit_group_rehit_ticks_[index] = 0;
            hit_groups_[word] |= (std::uint64_t{1} << bit);
        }
        attack_has_hit_ = true;
    }
    const std::array<std::uint64_t, 4>& hit_groups() const { return hit_groups_; }
    int  parry_flash() const { return parry_flash_; }
    bool up_special_used() const { return up_special_used_; }
    bool air_dodge_used() const { return air_dodge_used_; }
    int tech_buffer_ticks() const { return tech_buffer_ticks_; }
    int tech_frames() const { return tech_frames_; }
    int ledge_lockout_ticks() const { return ledge_lockout_ticks_; }
    int ledge_hang_ticks() const { return ledge_hang_ticks_; }
    bool ledge_invulnerability_used() const { return ledge_invulnerability_used_; }
    bool is_ledge_hanging() const { return state_ == State::LedgeHang; }
    void mark_attack_hit() { mark_hit_group(0); }
    void add_surge(int amount);
    void stun_for(int frames);   // generic stun (parried attacker, shield break)
    void set_surge_meter_for_test(int m) { surge_meter_ = m; }
    void set_forge_heat_for_test(int stacks) {
        hooks_.forge_heat = static_cast<std::uint8_t>(
            stacks < 0 ? 0 : (stacks > kForgeHeatMax ? kForgeHeatMax : stacks));
        hooks_.forge_heat_idle_ticks = 0;
    }

    // Mutable accessors are intentionally not part of the public surface;
    // they're for the headless combat test and for engine glue that needs
    // to teleport a fighter (e.g. cinematic intros, debug overlays). The
    // gameplay update path never uses them.
    Aabb& body() { return body_; }
    Vec2& velocity() { return velocity_; }

    // World-space hitbox for the swing currently in the active window, or
    // an empty AABB if no attack is active. Match uses this for hit tests.
    Aabb active_hitbox() const;

    // Resets the fighter to full health at its designated spawn position.
    void respawn(const Arena& arena);

    // Applies the post-respawn invulnerability window. Match calls this right
    // after a respawn so the freshly-spawned fighter can't be combo'd
    // immediately by an opponent camping the spawn platform.
    void set_respawn_invuln_ticks(int ticks);

    // Wipes per-match progression (stocks, damage, attack/hitstun state) so
    // Match::reset() can start a rematch without touching the body/position
    // reset that respawn() already handled.
    void reset_for_rematch();

    // P15: rebuild the per-fighter sprite from the current color-
    // blind palette flag. Called by App when the user toggles the
    // COLOR BLIND setting so the visual change is immediate. The
    // sprite is otherwise built once in the ctor using the palette
    // that was current at construction time; without this hook the
    // setting only took effect on the NEXT rematch, which read as
    // "the toggle does nothing" during play.
    void rebuild_sprite_for_palette();

    // Test-only setters. Used by the headless harness to inject state
    // without going through combat or the death zone. Production code
    // should never call these; the public update/respawn path is the only
    // sanctioned way to mutate a fighter.
    void set_dead_for_test(bool dead)  { dead_ = dead; }
    void set_stocks_for_test(int stocks) { stocks_ = stocks; }
    void set_invuln_frames_for_test(int f) { invuln_frames_ = f; }
    void set_jump_buffer_ticks_for_test(int ticks) { jump_buffer_ticks_ = ticks; }
    void set_coyote_ticks_for_test(int ticks) { coyote_ticks_ = ticks; }
    void set_attack_has_hit_for_test(bool hit) {
        if (hit) mark_hit_group(0);
        else {
            attack_has_hit_ = false;
            hit_groups_.fill(0);
            hit_group_rehit_ticks_.fill(0);
        }
    }
    void set_guard_state_for_test(int shield, int frames) {
        shield_ = shield;
        guard_frames_ = frames;
    }
    void set_dodge_state_for_test(int frame, int cooldown, int direction) {
        dodge_frame_ = frame;
        dodge_cooldown_ = cooldown;
        dodge_dir_ = direction;
    }
    void set_surge_state_for_test(int meter, int frames) {
        surge_meter_ = meter;
        surge_frames_ = frames;
    }
    void set_parry_flash_for_test(int frames) { parry_flash_ = frames; }
    void set_up_special_used_for_test(bool used) { up_special_used_ = used; }
    void set_air_dodge_used_for_test(bool used) { air_dodge_used_ = used; }
    void set_grounded_for_test(bool grounded) { grounded_ = grounded; }

    // One fixed simulation tick. Motion/combat intents are platform-agnostic;
    // all timers and tuning values advance exactly once per call.
    void update(const PlayerIntent& motion_intent,
                const CombatIntent& combat_intent,
                const Arena& arena);

    Snapshot capture_state() const;
    bool restore_state(const Snapshot& snapshot);

    // Applies a hit from an external attacker. Sets damage, knockback
    // velocity, hitstun, and transitions to Hitstun. No effect on a dead
    // fighter. Knockback vector is in world space (caller has already
    // applied the attacker's facing).
    void apply_hit(int damage,
                   Vec2 knockback_velocity,
                   int hitstun_frames);

    // Rebirth Phase 2: full hit resolution including guard, parry, dodge.
    HitOutcome receive_hit(int damage, Vec2 knockback_velocity,
                           int hitstun_frames, int attacker_facing,
                           bool is_grab = false);
    HitOutcome receive_grab(int attacker_player, int hold_ticks);
    void cancel_grab_hold();
    bool apply_grab_pummel(int damage);
    bool apply_grab_throw(int damage, Vec2 knockback_velocity, int hitstun_frames);
    void finish_grab_attack();

    // Renders the fighter using its assigned palette color. When in an
    // active attack frame, also draws the active hitbox outline in red so
    // combat is visible during M3 development. The hitbox overlay is a
    // debug aid; remove it when M6 ships real sprites.
    void render(Renderer& renderer, int match_tick) const;

private:
    int   player_index_{0};
    FighterId fighter_id_{FighterId::KaelenAshforge};
    Aabb  body_{};
    Vec2  velocity_{};
    Vec2  di_reference_velocity_{};
    bool  grounded_{false};
    int   jumps_remaining_{2};
    int   jump_buffer_ticks_{0};
    int   coyote_ticks_{0};
    bool  dead_{false};
    int   damage_percent_{0};
    int   facing_{1};

    // M6-B: per-fighter procedural sprite with an animation strip.
    // Built from art::kPalette{P1,P2} at construction via
    // Sprite::build_animation_strip, which produces 6 frames covering
    // Idle (1) + Walk (2) + Jump (1) + Attack (1) + Hitstun (1). The
    // sprite's current frame is selected by anim_driver_ once per
    // render() call. The Renderer uploads whichever frame is current
    // into a cached SDL_Texture (see Renderer::draw_sprite).
    std::unique_ptr<Sprite> sprite_;

    // M6-B: animation driver. Picks the pose (Idle/Walk/Jump/Attack/
    // Hitstun) from (grounded, velocity, state), advances the per-pose
    // frame timer, and exposes the global frame index for the sprite.
    // Headless-testable via src/Gameplay/Animation.{h,cpp}.
    anim::Driver anim_driver_{};
    FighterHookState hooks_{};

    // Combat state
    State     state_           {State::Idle};
    AttackId  current_attack_id_{AttackId::None};
    int       attack_frame_    {0};
    bool      attack_has_hit_  {false};
    std::array<std::uint64_t, 4> hit_groups_{};
    std::array<int, 256> hit_group_rehit_ticks_{};
    std::array<AttackId, 8> stale_move_history_{};
    int       stale_history_count_{0};
    bool      staleness_recorded_this_swing_{false};
    double    staleness_multiplier_for_current_swing_{1.0};
    int       grabbed_by_player_{-1};
    int       grab_hold_ticks_{0};
    int       grab_pummel_cooldown_ticks_{0};
    int       counter_frames_{0};
    int       counter_cooldown_ticks_{0};
    int       reflector_frames_{0};
    int       reflector_cooldown_ticks_{0};
    int       hitstun_frames_  {0};

    // M5 match-flow state
    int   stocks_{0};
    int   invuln_frames_{0};

    // Internal: attempt to start a new attack based on combat_intent and
    // current grounded state. Returns true if an attack was started.
    int   shield_{600};
    int   guard_frames_{0};
    int   dodge_frame_{0};
    int   dodge_cooldown_{0};
    int   dodge_dir_{0};
    int   surge_meter_{0};
    int   surge_frames_{0};
    int   parry_flash_{0};
    bool  up_special_used_{false};
    bool  air_dodge_used_{false};
    bool  ledge_invulnerability_used_{false};
    int   tech_buffer_ticks_{0};
    int   tech_frames_{0};
    int   ledge_lockout_ticks_{0};
    int   ledge_hang_ticks_{0};
    float ledge_climb_x_{0.0f};
    float ledge_platform_top_{0.0f};

    bool try_start_attack(const PlayerIntent& motion_intent,
                          const CombatIntent& combat_intent);

    // Internal: advance the attack clock; return to Idle when the swing ends.
    void advance_attack();
};

} // namespace ember
