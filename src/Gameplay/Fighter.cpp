#include "Gameplay/Fighter.h"
#include "Core/DeterministicMath.h"

#include "Gameplay/CombatConfig.h"
#include "Graphics/Renderer.h"
#include "Physics/PhysicsConfig.h"
#include "World/Arena.h"

#include <algorithm>
#include <cmath>
#include <string_view>

namespace ember {

namespace {
// Apply one tick of directional influence to a launch vector. DI may rotate
// the current trajectory by at most the configured angle from the original
// knockback direction, without changing its speed. It cannot increase the
// pre-DI downward component; an upward/horizontal launch cannot be steered
// into a downward trajectory. Gravity is applied separately afterwards.
Vec2 apply_directional_influence(Vec2 velocity, Vec2 launch,
                                  double input_x, double input_y) {
    const double current_speed = std::sqrt(
        velocity.x * velocity.x + velocity.y * velocity.y);
    if (current_speed <= 1e-9 || (input_x == 0.0 && input_y == 0.0))
        return velocity;

    const Vec2 candidate{
        velocity.x + input_x * physics::kDirectionalInfluenceAcceleration,
        velocity.y + input_y * physics::kDirectionalInfluenceAcceleration,
    };
    const double candidate_speed = std::sqrt(
        candidate.x * candidate.x + candidate.y * candidate.y);
    if (candidate_speed <= 1e-9) return velocity;

    const double launch_length = std::sqrt(
        launch.x * launch.x + launch.y * launch.y);
    if (launch_length <= 1e-9) return velocity;

    // Compare directions using dot/cross products instead of atan2/remainder.
    // This avoids platform-specific libm angle rounding in the simulation.
    const double dot = launch.x * candidate.x + launch.y * candidate.y;
    const double cross = launch.x * candidate.y - launch.y * candidate.x;
    constexpr math::SinCos kMaxRotation = math::sin_cos_degrees(
        static_cast<int>(physics::kDirectionalInfluenceMaxRotationDegrees));
    const bool within_cone = dot > 0.0
        && std::abs(cross) * kMaxRotation.cos <= dot * kMaxRotation.sin;

    Vec2 steered{};
    if (within_cone) {
        steered = Vec2{
            candidate.x * (current_speed / candidate_speed),
            candidate.y * (current_speed / candidate_speed),
        };
    } else {
        const double sign = cross >= 0.0 ? 1.0 : -1.0;
        const double inverse_launch_length = 1.0 / launch_length;
        const double launch_x = launch.x * inverse_launch_length;
        const double launch_y = launch.y * inverse_launch_length;
        steered = Vec2{
            current_speed * (launch_x * kMaxRotation.cos
                - sign * launch_y * kMaxRotation.sin),
            current_speed * (launch_y * kMaxRotation.cos
                + sign * launch_x * kMaxRotation.sin),
        };
    }

    // DI may make a downward launch less downward, but must never exceed the
    // original launch's downward component. Gravity is applied separately.
    const double max_downward_component = launch.y > 0.0
        ? velocity.y : 0.0;
    if (steered.y > max_downward_component) {
        steered.y = max_downward_component;
        const double horizontal = std::sqrt(std::max(
            0.0, current_speed * current_speed
                 - steered.y * steered.y));
        const double direction = steered.x != 0.0 ? steered.x : launch.x;
        steered.x = std::copysign(horizontal, direction);
    }
    return steered;
}

// Apply gravity (and fast-fall, when held mid-air) to v without touching
// horizontal velocity. Shared by Attacking and Hitstun motion paths.
Vec2 apply_gravity_only(Vec2 v, bool fast_fall_held) {
    v.y += physics::kGravity;
    if (v.y > physics::kTerminalVelocity) {
        v.y = physics::kTerminalVelocity;
    }
    if (fast_fall_held && v.y > 0.0) {
        const double extra = physics::kGravity * (physics::kFastFallMultiplier - 1.0);
        v.y += extra;
        if (v.y > physics::kTerminalVelocity) {
            v.y = physics::kTerminalVelocity;
        }
    }
    return v;
}
} // namespace

Fighter::Fighter(int player_index, const Arena& arena)
    : Fighter(player_index, arena, default_fighter_for_slot(player_index)) {}

Fighter::Fighter(int player_index, const Arena& arena, FighterId fighter_id)
    : player_index_(player_index),
      fighter_id_(fighter_id),
      sprite_(std::make_unique<Sprite>(Sprite::build_animation_strip(
          art::palette_for(player_index, art::color_blind_enabled())))) {
    reset_fighter_hooks(hooks_);
    respawn(arena);
}

void Fighter::respawn(const Arena& arena) {
    reset_fighter_hooks(hooks_);
    body_.x = arena.spawn_x(player_index_);
    body_.y = arena.spawn_y() - kHeight;  // feet flush with the spawn y
    body_.w = kWidth;
    body_.h = kHeight;
    velocity_       = {0.0, 0.0};
    di_reference_velocity_ = {0.0, 0.0};
    grounded_       = true;
    jumps_remaining_ = 2;
    dead_           = false;
    damage_percent_ = 0;
    facing_         = (player_index_ == 0) ? 1 : -1;
    grabbed_by_player_ = -1;
    grab_hold_ticks_ = 0;
    grab_pummel_cooldown_ticks_ = 0;
    staleness_recorded_this_swing_ = false;
    staleness_multiplier_for_current_swing_ = 1.0;
    state_          = State::Idle;
    current_attack_id_ = AttackId::None;
    attack_frame_      = 0;
    attack_has_hit_    = false;
    hit_groups_.fill(0);
    hit_group_rehit_ticks_.fill(0);
    hitstun_frames_    = 0;
    invuln_frames_     = 0;
    shield_ = combat::kShieldMax; guard_frames_ = 0; dodge_frame_ = 0;
    dodge_cooldown_ = 0; surge_frames_ = 0; parry_flash_ = 0;
    up_special_used_ = false; air_dodge_used_ = false;
    tech_buffer_ticks_ = 0; tech_frames_ = 0;
    ledge_lockout_ticks_ = 0; ledge_hang_ticks_ = 0;
    ledge_invulnerability_used_ = false;
    ledge_climb_x_ = 0.0f; ledge_platform_top_ = 0.0f;

    // First call (from the constructor) initializes stocks to the starting
    // value; subsequent calls (from Match on respawn) preserve the count so
    // we don't refill lives mid-match.
    if (stocks_ == 0) {
        stocks_ = combat::kStartingStocks;
    }

    // M6-B: a respawned fighter must not show the previous death's last
    // pose for one tick. Reset the animation driver to Idle and pin the
    // sprite to frame 0 so the first frame after respawn is the clean
    // idle silhouette.
    anim_driver_.reset_to_idle();
    if (sprite_) sprite_->set_current_frame(anim_driver_.global_frame());
}

// Called by Match immediately after a respawn. Durations are already expressed
// in fixed simulation ticks, so no seconds-to-frames conversion is required.
void Fighter::set_respawn_invuln_ticks(int ticks) {
    invuln_frames_ = ticks > 0 ? ticks : 0;
}

// Used by Match::reset() to wipe a rematch's per-fighter state back to a
// fresh match. Resets stocks, damage, and any in-progress attack/hitstun.
void Fighter::reset_for_rematch() {
    reset_fighter_hooks(hooks_);
    stocks_        = combat::kStartingStocks;
    surge_meter_   = 0;
    grabbed_by_player_ = -1;
    grab_hold_ticks_ = 0;
    grab_pummel_cooldown_ticks_ = 0;
    stale_move_history_.fill(AttackId::None);
    stale_history_count_ = 0;
    staleness_recorded_this_swing_ = false;
    staleness_multiplier_for_current_swing_ = 1.0;
    shield_ = combat::kShieldMax; guard_frames_ = 0; dodge_frame_ = 0;
    dodge_cooldown_ = 0; surge_frames_ = 0; parry_flash_ = 0;
    up_special_used_ = false; air_dodge_used_ = false;
    tech_buffer_ticks_ = 0; tech_frames_ = 0;
    ledge_lockout_ticks_ = 0; ledge_hang_ticks_ = 0;
    ledge_invulnerability_used_ = false;
    ledge_climb_x_ = 0.0f; ledge_platform_top_ = 0.0f;
    di_reference_velocity_ = Vec2{0.0, 0.0};
    damage_percent_ = 0;
    dead_           = false;
    invuln_frames_  = 0;
    hitstun_frames_ = 0;
    state_          = State::Idle;
    current_attack_id_ = AttackId::None;
    attack_frame_      = 0;
    attack_has_hit_    = false;
    hit_groups_.fill(0);
    hit_group_rehit_ticks_.fill(0);
}

// P15: rebuild the per-fighter sprite from the current color-blind
// flag. The renderer's sprite cache is keyed on Sprite* identity, so
// we allocate a fresh Sprite (with a fresh address) to ensure the
// cache slot's old texture is dropped and the new palette is uploaded
// on the next render. We also reset the animation driver to Idle
// and pin the sprite to frame 0 so the fighter doesn't show a
// half-faded frame for a tick.
void Fighter::rebuild_sprite_for_palette() {
    sprite_ = std::make_unique<Sprite>(Sprite::build_animation_strip(
        art::palette_for(player_index_, art::color_blind_enabled())));
    if (sprite_) {
        sprite_->set_current_frame(0);
    }
    anim_driver_.reset_to_idle();
}

bool Fighter::try_start_attack(const PlayerIntent& mi, const CombatIntent& ci) {
    // Directions relative to facing.
    const bool right = mi.move_right && !mi.move_left;
    const bool left  = mi.move_left  && !mi.move_right;
    const bool fwd   = (facing_ > 0) ? right : left;
    const bool back  = (facing_ > 0) ? left  : right;
    const bool up    = mi.up_held && !mi.fast_fall_held;
    const bool down  = mi.fast_fall_held && !mi.up_held;

    // Input resolution. Priority: special > jab > strong > air button, which
    // keeps the legacy priority (jab beat ftilt beat nair) intact.
    AttackId requested = AttackId::None;
    auto aerial = [&]() {
        if (up)   return AttackId::UpAir;
        if (down) return AttackId::DownAir;
        if (fwd)  return AttackId::ForwardAir;
        if (back) return AttackId::BackAir;
        return AttackId::NeutralAir;
    };
    if (ci.nair_pressed)  requested = grounded_ ? AttackId::NeutralAir : aerial();
    if (ci.ftilt_pressed) {
        if (!grounded_)            requested = aerial();   // strong button in air = aerial
        else if (ci.smash_held)    requested = up ? AttackId::UpSmash
                                          : down ? AttackId::DownSmash
                                                 : AttackId::ForwardSmash;
        else                       requested = up ? AttackId::UpTilt
                                          : down ? AttackId::DownTilt
                                                 : AttackId::ForwardTilt;
    }
    if (ci.jab_pressed) {
        if (!grounded_)  requested = aerial();
        else             requested = up ? AttackId::UpTilt
                                  : down ? AttackId::DownTilt : AttackId::Jab;
    }
    if (ci.special_pressed) {
        if (up)                requested = AttackId::UpSpecial;
        else if (down)         requested = AttackId::DownSpecial;
        else if (fwd || back)  requested = AttackId::SideSpecial;
        else                   requested = AttackId::NeutralSpecial;
    }
    if (ci.grab_pressed) requested = AttackId::Grab;
    if (requested == AttackId::None) return false;

    // Grab is directional. Resolve an explicit movement direction before
    // creating its hitbox, but keep the standard facing order for aerials:
    // BackAir relies on the previous facing to interpret back input.
    if (requested == AttackId::Grab) {
        if (mi.move_left && !mi.move_right) facing_ = -1;
        else if (mi.move_right && !mi.move_left) facing_ = 1;
    }

    const Attack& atk = get_attack(requested);
    if (atk.requires_ground && !grounded_) return false;
    if (atk.requires_air    &&  grounded_) return false;
    if (atk.once_per_airtime && up_special_used_) return false;
    if (fighter_id_ == FighterId::TorgaStonehide
        && requested == AttackId::NeutralSpecial && !grounded_) return false;

    if (requested == AttackId::SideSpecial && back) facing_ = -facing_;

    current_attack_id_ = requested;
    staleness_multiplier_for_current_swing_ = staleness_multiplier_for(requested);
    staleness_recorded_this_swing_ = false;
    attack_frame_      = 0;
    attack_has_hit_    = false;
    hit_groups_.fill(0);
    hit_group_rehit_ticks_.fill(0);
    state_             = State::Attacking;
    if (atk.self_vx != 0.0f) velocity_.x = static_cast<double>(atk.self_vx) * facing_;
    if (atk.self_vy != 0.0f) {
        velocity_.y = static_cast<double>(atk.self_vy);
        if (atk.self_vy < 0.0f) grounded_ = false;
    }
    if (fighter_id_ == FighterId::TorgaStonehide
        && requested == AttackId::SideSpecial) {
        // Boulder Charge is heavier and slower than Kaelen's Flare Dash.
        velocity_.x = 6.0 * static_cast<double>(facing_);
    } else if (fighter_id_ == FighterId::TorgaStonehide
               && requested == AttackId::UpSpecial) {
        // Rockfall Leap is deliberately shorter and weaker than Rising Phoenix.
        velocity_.y = -8.5;
        grounded_ = false;
    }
    if (atk.once_per_airtime) up_special_used_ = true;
    fighter_hook_attack_started(fighter_id_, hooks_, requested, surge_frames_ > 0);
    return true;
}

bool Fighter::cancel_attack_into(AttackId requested) {
    if (state_ != State::Attacking || requested == AttackId::None
        || requested == AttackId::Count) return false;

    const Attack& attack = get_attack(requested);
    if (!attack_is_well_formed(attack)
        || (attack.requires_ground && !grounded_)
        || (attack.requires_air && grounded_)
        || (attack.once_per_airtime && up_special_used_)) {
        return false;
    }

    current_attack_id_ = requested;
    attack_frame_ = 0;
    attack_has_hit_ = false;
    hit_groups_.fill(0);
    hit_group_rehit_ticks_.fill(0);
    staleness_recorded_this_swing_ = false;
    staleness_multiplier_for_current_swing_ = staleness_multiplier_for(requested);
    fighter_hook_attack_started(fighter_id_, hooks_, requested, surge_frames_ > 0);
    if (attack.self_vx != 0.0f)
        velocity_.x = static_cast<double>(attack.self_vx) * facing_;
    if (attack.self_vy != 0.0f) {
        velocity_.y = static_cast<double>(attack.self_vy);
        if (attack.self_vy < 0.0f) grounded_ = false;
    }
    if (attack.once_per_airtime) up_special_used_ = true;
    return true;
}

void Fighter::add_surge(int amount) {
    if (surge_frames_ > 0 || amount <= 0) return;   // no gain during Surge
    surge_meter_ += amount;
    if (surge_meter_ > combat::kSurgeMeterMax) surge_meter_ = combat::kSurgeMeterMax;
}

void Fighter::stun_for(int frames) {
    if (state_ == State::LedgeHang) {
        ledge_lockout_ticks_ = physics::kLedgeRegrabLockoutTicks;
        ledge_hang_ticks_ = 0;
        grounded_ = false;
    }
    tech_buffer_ticks_ = 0;
    tech_frames_ = 0;
    grabbed_by_player_ = -1;
    grab_hold_ticks_ = 0;
    grab_pummel_cooldown_ticks_ = 0;
    di_reference_velocity_ = velocity_;
    hitstun_frames_ = frames < combat::kMinHitstunFrames ? combat::kMinHitstunFrames : frames;
    state_ = State::Hitstun;
    current_attack_id_ = AttackId::None;
    attack_frame_ = 0;
    attack_has_hit_ = false;
    hit_groups_.fill(0);
    hit_group_rehit_ticks_.fill(0);
    guard_frames_ = 0;
    hooks_.armor_frames = 0;
    hooks_.special_heat_snapshot = 0;
    hooks_.stone_guard_charging = false;
    hooks_.stone_guard_released = false;
    hooks_.stone_guard_charge_ticks = 0;
    hooks_.ember_burst_charging = false;
    hooks_.ember_burst_released = false;
    hooks_.ember_burst_charge_ticks = 0;
    hooks_.ember_ring_spawned = false;
    hooks_.flare_followup_available = false;
    hooks_.flare_followup_window_ticks = 0;
    hooks_.flare_followup_active_ticks = 0;
    counter_frames_ = 0;
    reflector_frames_ = 0;
    staleness_recorded_this_swing_ = false;
    staleness_multiplier_for_current_swing_ = 1.0;
}

Fighter::HitOutcome Fighter::receive_hit(int damage, Vec2 kb, int hitstun, int attacker_facing, bool is_grab) {
    if (dead_ || invuln_frames_ > 0) return HitOutcome::Ignored;
    if (dodge_invulnerable()) {
        add_surge(combat::kSurgeGainDodge);
        return HitOutcome::Dodged;
    }
    if (state_ == State::Guard) {
        if (guard_frames_ <= combat::kParryWindowFrames) {
            parry_flash_ = 12;
            add_surge(combat::kSurgeGainParry);
            return HitOutcome::Parried;
        }
        shield_ -= damage * combat::kShieldDamageCost;
        velocity_.x = combat::kGuardPushback * attacker_facing;
        add_surge(combat::kSurgeGainBlock);
        if (shield_ <= 0) {
            shield_ = combat::kShieldBreakRestore;
            stun_for(combat::kShieldBreakStun);
        }
        return HitOutcome::Blocked;
    }
    if (fighter_hook_absorb_armor(fighter_id_, hooks_, damage, is_grab)) {
        damage_percent_ = std::min(combat::kMaxDamagePercent, damage_percent_ + damage);
        add_surge(damage * combat::kSurgeGainPerDamageTaken);
        return HitOutcome::Armored;
    }
    apply_hit(damage, kb, hitstun);
    add_surge(damage * combat::kSurgeGainPerDamageTaken);
    return HitOutcome::Hit;
}

Fighter::HitOutcome Fighter::receive_grab(int attacker_player, int hold_ticks) {
    if (dead_ || invuln_frames_ > 0 || attacker_player < 0
        || attacker_player >= 2 || attacker_player == player_index_
        || state_ == State::Grabbed) {
        return HitOutcome::Ignored;
    }
    if (dodge_invulnerable()) {
        add_surge(combat::kSurgeGainDodge);
        return HitOutcome::Dodged;
    }

    // A grab bypasses guard and armor. It interrupts a move and holds the
    // target in place; the attacker owns the pummel/throw decision.
    tech_buffer_ticks_ = 0;
    tech_frames_ = 0;
    state_ = State::Grabbed;
    current_attack_id_ = AttackId::None;
    attack_frame_ = 0;
    attack_has_hit_ = false;
    hit_groups_.fill(0);
    hit_group_rehit_ticks_.fill(0);
    velocity_ = Vec2{0.0, 0.0};
    di_reference_velocity_ = Vec2{0.0, 0.0};
    guard_frames_ = 0;
    hooks_.armor_frames = 0;
    hooks_.stone_guard_charging = false;
    hooks_.stone_guard_released = false;
    hooks_.stone_guard_charge_ticks = 0;
    hooks_.ember_burst_charging = false;
    hooks_.ember_burst_released = false;
    hooks_.ember_burst_charge_ticks = 0;
    hooks_.ember_ring_spawned = false;
    hooks_.flare_followup_available = false;
    hooks_.flare_followup_window_ticks = 0;
    hooks_.flare_followup_active_ticks = 0;
    counter_frames_ = 0;
    reflector_frames_ = 0;
    grabbed_by_player_ = attacker_player;
    grab_hold_ticks_ = std::clamp(hold_ticks, 1, combat::kGrabHoldMaxTicks);
    grab_pummel_cooldown_ticks_ = 0;
    staleness_recorded_this_swing_ = false;
    staleness_multiplier_for_current_swing_ = 1.0;
    return HitOutcome::Grabbed;
}

void Fighter::cancel_grab_hold() {
    if (state_ != State::Grabbed) return;
    state_ = State::Idle;
    grabbed_by_player_ = -1;
    grab_hold_ticks_ = 0;
    grab_pummel_cooldown_ticks_ = 0;
    velocity_ = Vec2{0.0, 0.0};
}

bool Fighter::apply_grab_pummel(int damage) {
    if (state_ != State::Grabbed || grab_hold_ticks_ <= 0
        || grab_pummel_cooldown_ticks_ > 0 || damage <= 0) return false;
    damage_percent_ = std::min(combat::kMaxDamagePercent, damage_percent_ + damage);
    grab_pummel_cooldown_ticks_ = combat::kGrabPummelCooldownTicks;
    return true;
}

bool Fighter::apply_grab_throw(int damage, Vec2 knockback_velocity, int hitstun_frames) {
    if (state_ != State::Grabbed || grab_hold_ticks_ <= 0) return false;
    grabbed_by_player_ = -1;
    grab_hold_ticks_ = 0;
    grab_pummel_cooldown_ticks_ = 0;
    apply_hit(damage, knockback_velocity, hitstun_frames);
    return state_ == State::Hitstun;
}

void Fighter::finish_grab_attack() {
    if (state_ != State::Attacking || current_attack_id_ != AttackId::Grab) return;
    state_ = State::Idle;
    current_attack_id_ = AttackId::None;
    attack_frame_ = 0;
    attack_has_hit_ = false;
    hit_groups_.fill(0);
    hit_group_rehit_ticks_.fill(0);
    staleness_recorded_this_swing_ = false;
    staleness_multiplier_for_current_swing_ = 1.0;
}

void Fighter::advance_attack() {
    ++attack_frame_;
    const Attack& atk = get_attack(current_attack_id_);
    if (attack_frame_ >= attack_total_frames(atk)) {
        state_             = State::Idle;
        current_attack_id_ = AttackId::None;
        attack_frame_      = 0;
        attack_has_hit_    = false;
        hit_groups_.fill(0);
    hit_group_rehit_ticks_.fill(0);
        hooks_.special_heat_snapshot = 0;
        hooks_.stone_guard_charging = false;
        hooks_.stone_guard_released = false;
        hooks_.stone_guard_charge_ticks = 0;
        hooks_.ember_burst_charging = false;
        hooks_.ember_burst_released = false;
        hooks_.ember_burst_charge_ticks = 0;
    hooks_.ember_ring_spawned = false;
    hooks_.flare_followup_available = false;
    hooks_.flare_followup_window_ticks = 0;
    hooks_.flare_followup_active_ticks = 0;
        staleness_recorded_this_swing_ = false;
        staleness_multiplier_for_current_swing_ = 1.0;
    }
}

void Fighter::update(const PlayerIntent& motion_intent,
                     const CombatIntent& combat_intent,
                     const Arena& arena) {
    if (dead_) return;

    // Re-hit cooldowns advance on simulation ticks, not render frames.
    for (int& ticks : hit_group_rehit_ticks_) {
        if (ticks > 0) --ticks;
    }

    // --- Tick-based defensive windows -------------------------------------
    if (invuln_frames_ > 0) --invuln_frames_;
    if (dodge_cooldown_ > 0) --dodge_cooldown_;
    if (parry_flash_ > 0) --parry_flash_;
    if (surge_frames_ > 0) --surge_frames_;
    tick_fighter_hooks(fighter_id_, hooks_);
    if (ledge_lockout_ticks_ > 0) --ledge_lockout_ticks_;

    if (counter_cooldown_ticks_ > 0) --counter_cooldown_ticks_;
    if (reflector_cooldown_ticks_ > 0) --reflector_cooldown_ticks_;
    if (counter_frames_ > 0) --counter_frames_;
    if (reflector_frames_ > 0) --reflector_frames_;

    // Counter and Reflector chord actions replace Guard and are unavailable
    // while the fighter is attacking, grabbed, or in hitstun.
    if ((state_ == State::Idle || state_ == State::Guard)
        && combat_intent.counter_pressed && counter_cooldown_ticks_ == 0) {
        state_ = State::Idle;
        guard_frames_ = 0;
        counter_frames_ = combat::kCounterActiveTicks;
        counter_cooldown_ticks_ = combat::kCounterCooldownTicks;
    } else if ((state_ == State::Idle || state_ == State::Guard)
               && combat_intent.reflector_pressed
               && reflector_cooldown_ticks_ == 0) {
        state_ = State::Idle;
        guard_frames_ = 0;
        reflector_frames_ = combat::kReflectorActiveTicks;
        reflector_cooldown_ticks_ = combat::kReflectorCooldownTicks;
    }

    // A grabbed fighter is held still while the attacker chooses to pummel
    // or throw. The hold timeout provides a deterministic escape if no
    // follow-up arrives; no movement/gravity input is applied during it.
    if (state_ == State::Grabbed) {
        if (grab_pummel_cooldown_ticks_ > 0) --grab_pummel_cooldown_ticks_;
        if (grab_hold_ticks_ > 0) --grab_hold_ticks_;
        if (grab_hold_ticks_ <= 0) {
            state_ = State::Idle;
            grabbed_by_player_ = -1;
            grab_hold_ticks_ = 0;
            grab_pummel_cooldown_ticks_ = 0;
        }
        const anim::Context grabbed_context{
            /*.grounded=*/ grounded_,
            /*.dead=*/ dead_,
            /*.attacking=*/ false,
            /*.in_hitstun=*/ false,
            /*.horizontal_speed=*/ 0.0f,
        };
        anim_driver_.tick(grabbed_context);
        if (sprite_) sprite_->set_current_frame(anim_driver_.global_frame());
        return;
    }

    // Torga's Stone Guard freezes its attack clock while the special button
    // is held. Armor is refreshed during the hold unless stamina is broken.
    if (fighter_id_ == FighterId::TorgaStonehide
        && state_ == State::Attacking
        && current_attack_id_ == AttackId::NeutralSpecial
        && hooks_.stone_guard_charging) {
        if (combat_intent.special_released || !combat_intent.special_held) {
            hooks_.stone_guard_charging = false;
            hooks_.stone_guard_released = true;
            hooks_.armor_frames = 0;
            attack_frame_ = 0;
            attack_has_hit_ = false;
            hit_groups_.fill(0);
    hit_group_rehit_ticks_.fill(0);
        } else {
            if (hooks_.stone_guard_charge_ticks < 60)
                ++hooks_.stone_guard_charge_ticks;
            hooks_.armor_frames =
                hooks_.armor_cooldown_ticks == 0 && hooks_.armor_stamina > 0
                ? 20 : 0;
        }
    }

    // Kaelen can hold Ember Burst for up to 40 ticks. The move clock
    // pauses during charge; the captured Forge Heat is already consumed.
    if (fighter_id_ == FighterId::KaelenAshforge
        && state_ == State::Attacking
        && current_attack_id_ == AttackId::NeutralSpecial
        && hooks_.ember_burst_charging) {
        if (combat_intent.special_released || !combat_intent.special_held) {
            hooks_.ember_burst_charging = false;
            hooks_.ember_burst_released = true;
            attack_frame_ = 0;
            attack_has_hit_ = false;
            hit_groups_.fill(0);
    hit_group_rehit_ticks_.fill(0);
        } else if (hooks_.ember_burst_charge_ticks < 40) {
            ++hooks_.ember_burst_charge_ticks;
        }
    }

    // Flare Dash grants a single 10-tick cancel window. Re-pressing
    // Special converts it into a short three-tick follow-up slash.
    if (fighter_id_ == FighterId::KaelenAshforge
        && state_ == State::Attacking
        && current_attack_id_ == AttackId::SideSpecial
        && hooks_.flare_followup_available) {
        if (combat_intent.special_pressed) {
            hooks_.flare_followup_available = false;
            hooks_.flare_followup_window_ticks = 0;
            hooks_.flare_followup_active_ticks = 3;
        } else if (hooks_.flare_followup_window_ticks > 0) {
            --hooks_.flare_followup_window_ticks;
            if (hooks_.flare_followup_window_ticks == 0)
                hooks_.flare_followup_available = false;
        }
    }

    const bool started_tick_in_air_hitstun = state_ == State::Hitstun && !grounded_;
    if (started_tick_in_air_hitstun && combat_intent.shield_pressed) {
        tech_buffer_ticks_ = physics::kTechInputBufferTicks;
    } else if (tech_buffer_ticks_ > 0) {
        --tech_buffer_ticks_;
    }

    // --- State advance -----------------------------------------------------
    if (state_ == State::Hitstun) {
        if (--hitstun_frames_ <= 0) {
            hitstun_frames_ = 0;
            state_ = State::Idle;
            di_reference_velocity_ = Vec2{0.0, 0.0};
        }
    }
    bool cancelled_into_followup = false;
    if (state_ == State::Attacking
        && combat_intent.cancel_attack_id > static_cast<int>(AttackId::None)
        && combat_intent.cancel_attack_id < static_cast<int>(AttackId::Count)) {
        cancelled_into_followup = cancel_attack_into(
            static_cast<AttackId>(combat_intent.cancel_attack_id));
    }
    if (state_ == State::Attacking && !cancelled_into_followup
        && !hooks_.stone_guard_charging && !hooks_.ember_burst_charging
        && !(current_attack_id_ == AttackId::Grab && attack_has_hit_))
        advance_attack();
    if (state_ == State::Dodge) {
        if (++dodge_frame_ >= combat::kDodgeFrames) {
            dodge_frame_ = 0;
            state_ = State::Idle;
        }
    }
    if (state_ == State::Tech) {
        if (++tech_frames_ >= physics::kTechDurationTicks) {
            tech_frames_ = 0;
            state_ = State::Idle;
        }
    }
    if (state_ == State::LedgeHang) {
        ++ledge_hang_ticks_;
    }
    if (state_ == State::Guard) {
        ++guard_frames_;
        shield_ -= combat::kShieldDrainPerFrame;
        if (!combat_intent.shield_held || !grounded_ || shield_ <= 0) {
            if (shield_ <= 0) {
                shield_ = combat::kShieldBreakRestore;
                stun_for(combat::kShieldBreakStun);
            } else {
                state_ = State::Idle;
            }
            guard_frames_ = 0;
        }
    } else if (shield_ < combat::kShieldMax) {
        shield_ += combat::kShieldRegenPerFrame;
        if (shield_ > combat::kShieldMax) shield_ = combat::kShieldMax;
    }

    // --- Ledge actions -----------------------------------------------------
    bool ledge_action_taken = false;
    bool ledge_climbed = false;
    // Ledge hang freezes physics. Up climbs onto the platform, jump launches
    // inward, and steering away (or timeout) drops the fighter cleanly.
    if (state_ == State::LedgeHang) {
        const bool jump = motion_intent.jump_pressed;
        const bool climb = motion_intent.up_held;
        const bool drop_away = (facing_ > 0 && motion_intent.move_left
                                && !motion_intent.move_right)
                            || (facing_ < 0 && motion_intent.move_right
                                && !motion_intent.move_left);
        if (jump) {
            ledge_action_taken = true;
            state_ = State::Idle;
            velocity_.x = physics::kLedgeJumpHorizontalSpeed * facing_;
            velocity_.y = physics::kLedgeJumpVelocity;
            grounded_ = false;
            jumps_remaining_ = 1;
            jump_buffer_ticks_ = 0;
            coyote_ticks_ = 0;
            ledge_lockout_ticks_ = physics::kLedgeRegrabLockoutTicks;
            ledge_hang_ticks_ = 0;
        } else if (climb) {
            ledge_action_taken = true;
            ledge_climbed = true;
            state_ = State::Idle;
            body_.x = ledge_climb_x_;
            body_.y = ledge_platform_top_ - body_.h;
            velocity_ = Vec2{0.0, 0.0};
            grounded_ = true;
            jumps_remaining_ = 2;
            jump_buffer_ticks_ = 0;
            coyote_ticks_ = 0;
            ledge_hang_ticks_ = 0;
        } else if (drop_away || ledge_hang_ticks_ >= physics::kLedgeHangMaxTicks) {
            ledge_action_taken = true;
            state_ = State::Idle;
            velocity_.x = -static_cast<double>(facing_) * 1.5;
            velocity_.y = 2.5;
            grounded_ = false;
            ledge_lockout_ticks_ = physics::kLedgeRegrabLockoutTicks;
            ledge_hang_ticks_ = 0;
        } else {
            velocity_ = Vec2{0.0, 0.0};
            grounded_ = false;
        }
    }

    // --- Ember Surge activation --------------------------------------------
    if (combat_intent.surge_pressed && surge_frames_ == 0
        && surge_meter_ >= combat::kSurgeMeterMax
        && state_ != State::Hitstun && state_ != State::LedgeHang) {
        surge_meter_ = 0;
        surge_frames_ = combat::kSurgeFrames;
    }

    // --- Dodge (from Idle or Guard) ---------------------------------------
    if ((state_ == State::Idle || state_ == State::Guard)
        && combat_intent.dodge_pressed && dodge_cooldown_ == 0
        && (grounded_ || !air_dodge_used_)) {
        state_ = State::Dodge;
        dodge_frame_ = 0;
        guard_frames_ = 0;
        dodge_cooldown_ = combat::kDodgeCooldownFrames;
        dodge_dir_ = motion_intent.move_right && !motion_intent.move_left ? 1
                   : motion_intent.move_left && !motion_intent.move_right ? -1 : 0;
        if (!grounded_) air_dodge_used_ = true;
    }

    // --- Try to start a new attack / guard from Idle -----------------------
    if (state_ == State::Idle) {
        if (!try_start_attack(motion_intent, combat_intent)
            && !combat_intent.counter_pressed && !combat_intent.reflector_pressed
            && combat_intent.shield_held && grounded_ && shield_ > 0) {
            state_ = State::Guard;
            guard_frames_ = 1;
        }
    }

    if (state_ == State::Idle) {
        if (motion_intent.move_left && !motion_intent.move_right) facing_ = -1;
        if (motion_intent.move_right && !motion_intent.move_left) facing_ = 1;
    }

    // --- Motion ------------------------------------------------------------
    const bool is_hanging = state_ == State::LedgeHang;
    if (is_hanging || ledge_climbed) {
        // No integration or collision while attached to a ledge or on the
        // exact tick the climb transition places the fighter on the platform.
    } else if (ledge_action_taken) {
        // A ledge jump/drop is already a fully-resolved movement decision;
        // do not feed its jump edge back into the normal jump-buffer system.
        velocity_ = apply_gravity_only(velocity_, false);
    } else if (state_ == State::Idle) {
        const bool drop_through = motion_intent.fast_fall_held
            && motion_intent.jump_pressed && grounded_
            && arena.supported_by_one_way(body_);
        PlayerIntent effective_intent = motion_intent;
        if (drop_through) effective_intent.jump_pressed = false;
        const MotionState in{velocity_, grounded_, jumps_remaining_,
                             jump_buffer_ticks_, coyote_ticks_};
        const MotionResult out = step_motion(in, effective_intent, profile().motion);
        velocity_ = out.velocity;
        jumps_remaining_ = out.jumps_remaining;
        jump_buffer_ticks_ = out.jump_buffer_ticks;
        coyote_ticks_ = out.coyote_ticks;
        if (effective_intent.jump_released && jumps_remaining_ == 1
            && velocity_.y < physics::kJumpCutVelocity) {
            velocity_.y = physics::kJumpCutVelocity;
        }
    } else if (state_ == State::Tech) {
        velocity_.x *= 0.62;
        if (velocity_.x > -0.08 && velocity_.x < 0.08) velocity_.x = 0.0;
        velocity_.y = 0.0;
    } else if (state_ == State::Guard) {
        velocity_.x *= 0.5;
        velocity_ = apply_gravity_only(velocity_, false);
    } else if (state_ == State::Dodge) {
        velocity_.x = combat::kDodgeSpeed * dodge_dir_;
        if (grounded_) velocity_ = apply_gravity_only(velocity_, false);
        else velocity_.y = 0.0;
    } else if (state_ == State::Attacking) {
        // Ground attacks are committed actions, but they must not preserve
        // stale run momentum indefinitely. Without directional input, bleed
        // horizontal speed using the same per-tick ground-friction rule as
        // normal movement. Side Special is the one authored horizontal
        // lunge in the starter kit (Kaelen's Flare Dash / Torga's Boulder
        // Charge), so its designed propulsion remains untouched.
        const bool committed_lunge = current_attack_id_ == AttackId::SideSpecial;
        if (grounded_ && !committed_lunge
            && !motion_intent.move_left && !motion_intent.move_right) {
            const double speed = std::abs(velocity_.x);
            velocity_.x = speed <= physics::kGroundFriction
                ? 0.0
                : std::copysign(speed - physics::kGroundFriction, velocity_.x);
        }
        velocity_ = apply_gravity_only(velocity_, motion_intent.fast_fall_held);
    } else {
        // Directional influence is applied only in airborne hitstun. It is
        // clamped to the original knockback angle and cannot steer further
        // downward into the stage.
        if (state_ == State::Hitstun && !grounded_) {
            const double dx = motion_intent.move_right == motion_intent.move_left
                ? 0.0 : (motion_intent.move_right ? 1.0 : -1.0);
            const double dy = motion_intent.up_held == motion_intent.fast_fall_held
                ? 0.0 : (motion_intent.up_held ? -1.0 : 1.0);
            velocity_ = apply_directional_influence(
                velocity_, di_reference_velocity_, dx, dy);
        }
        velocity_ = apply_gravity_only(velocity_, motion_intent.fast_fall_held);
    }

    // --- Integrate and resolve collision -----------------------------------
    if (!is_hanging && !ledge_climbed) {
        const bool drop_through = state_ == State::Idle
            && motion_intent.fast_fall_held && motion_intent.jump_pressed
            && arena.supported_by_one_way(body_);
        const bool was_grounded = grounded_;
        const bool torga_boulder_charge =
            fighter_id_ == FighterId::TorgaStonehide
            && state_ == State::Attacking
            && current_attack_id_ == AttackId::SideSpecial;
        const float boulder_start_x = body_.x;
        const double boulder_expected_dx = velocity_.x;
        if (state_ == State::Tech) {
            // Tech movement is a grounded horizontal roll. Probe one pixel
            // below the feet afterwards so walking off the platform ends the
            // grounded recovery instead of levitating at its edge.
            arena.move_and_resolve(body_, velocity_);
            Aabb support_probe = body_;
            support_probe.y += 1.0f;
            Vec2 probe_velocity{0.0, 1.0};
            grounded_ = arena.resolve_collision(support_probe, probe_velocity);
            if (!grounded_) state_ = State::Idle;
        } else {
            grounded_ = arena.move_and_resolve(body_, velocity_, drop_through);
        }

        // Boulder Charge stops at a wall or when it leaves the platform.
        // The ordinary ledge-grab logic below still gets a chance to catch
        // Torga after the move is cancelled at the lip.
        if (torga_boulder_charge) {
            const double moved_x = static_cast<double>(body_.x - boulder_start_x);
            const bool wall_contact = std::abs(moved_x) + 0.5
                                    < std::abs(boulder_expected_dx);
            if (wall_contact || !grounded_) {
                state_ = State::Idle;
                current_attack_id_ = AttackId::None;
                attack_frame_ = 0;
                attack_has_hit_ = false;
                hit_groups_.fill(0);
    hit_group_rehit_ticks_.fill(0);
                velocity_.x = 0.0;
                hooks_.armor_frames = 0;
                staleness_recorded_this_swing_ = false;
                staleness_multiplier_for_current_swing_ = 1.0;
            }
        }

        // A fresh shield press buffered during airborne hitstun becomes a
        // tech when the fighter lands within the eight-tick input window.
        if (!was_grounded && grounded_ && tech_buffer_ticks_ > 0
            && (state_ == State::Hitstun || state_ == State::Idle)) {
            state_ = State::Tech;
            hitstun_frames_ = 0;
            tech_buffer_ticks_ = 0;
            tech_frames_ = 0;
            velocity_.y = 0.0;
            if (motion_intent.move_left != motion_intent.move_right) {
                velocity_.x = motion_intent.move_right ? 4.5 : -4.5;
            } else {
                velocity_.x *= 0.35;
            }
        }

        // Falling near a platform edge can be caught. The arena computes the
        // deterministic hang and climb anchors; Fighter owns the state change.
        if (!grounded_ && ledge_lockout_ticks_ == 0
            && state_ != State::Tech && state_ != State::LedgeHang) {
            const LedgeGrab ledge = arena.find_ledge_grab(body_, velocity_, facing_);
            if (ledge.found) {
                body_.x = ledge.hang_x;
                body_.y = ledge.hang_y;
                velocity_ = Vec2{0.0, 0.0};
                facing_ = ledge.facing_inward;
                state_ = State::LedgeHang;
                current_attack_id_ = AttackId::None;
                attack_frame_ = 0;
                attack_has_hit_ = false;
                hit_groups_.fill(0);
    hit_group_rehit_ticks_.fill(0);
                ledge_climb_x_ = ledge.climb_x;
                ledge_platform_top_ = ledge.platform_top;
                ledge_hang_ticks_ = 0;
                tech_buffer_ticks_ = 0;
                hitstun_frames_ = 0;
                if (!ledge_invulnerability_used_) {
                    invuln_frames_ = std::max(
                        invuln_frames_, physics::kLedgeInvulnerabilityTicks);
                    ledge_invulnerability_used_ = true;
                }
                grounded_ = false;
            }
        }
    }

    if (grounded_) {
        up_special_used_ = false;
        air_dodge_used_ = false;
        ledge_invulnerability_used_ = false;
        jumps_remaining_ = 2;
    }

    // --- Animation driver tick --------------------------------------------
    const anim::Context actx{
        /*.grounded=*/ grounded_,
        /*.dead=*/ dead_,
        /*.attacking=*/ state_ == State::Attacking,
        /*.in_hitstun=*/ state_ == State::Hitstun,
        /*.horizontal_speed=*/ static_cast<float>(velocity_.x < 0 ? -velocity_.x : velocity_.x),
    };
    anim_driver_.tick(actx);
    if (sprite_) sprite_->set_current_frame(anim_driver_.global_frame());
}

Fighter::Snapshot Fighter::capture_state() const {
    return Snapshot{
        player_index_, fighter_id_, body_, velocity_, di_reference_velocity_, grounded_, jumps_remaining_,
        jump_buffer_ticks_, coyote_ticks_, dead_, damage_percent_, facing_,
        state_, current_attack_id_, attack_frame_, attack_has_hit_, hit_groups_,
        hit_group_rehit_ticks_, stale_move_history_, stale_history_count_, staleness_recorded_this_swing_,
        staleness_multiplier_for_current_swing_, hitstun_frames_, stocks_, invuln_frames_, shield_, guard_frames_,
        dodge_frame_, dodge_cooldown_, dodge_dir_, surge_meter_, surge_frames_,
        parry_flash_, up_special_used_, air_dodge_used_,
        ledge_invulnerability_used_, tech_buffer_ticks_,
        tech_frames_, ledge_lockout_ticks_, ledge_hang_ticks_,
        ledge_climb_x_, ledge_platform_top_, anim_driver_.capture(), hooks_,
        grabbed_by_player_, grab_hold_ticks_, grab_pummel_cooldown_ticks_,
        counter_frames_, counter_cooldown_ticks_, reflector_frames_,
        reflector_cooldown_ticks_
    };
}

bool Fighter::restore_state(const Snapshot& snapshot) {
    if (snapshot.player_index != player_index_
        || snapshot.fighter_id != fighter_id_
        || !fighter_hook_state_is_valid_for(fighter_id_, snapshot.hooks)
        || snapshot.stale_history_count < 0 || snapshot.stale_history_count > 8
        || !std::isfinite(snapshot.staleness_multiplier_for_current_swing)
        || snapshot.staleness_multiplier_for_current_swing < 0.60
        || snapshot.staleness_multiplier_for_current_swing > 1.0
        || ((snapshot.state != State::Attacking)
            && (snapshot.staleness_recorded_this_swing
                || snapshot.staleness_multiplier_for_current_swing != 1.0))
        || ((snapshot.hooks.stone_guard_charging
             || snapshot.hooks.stone_guard_released)
            && (fighter_id_ != FighterId::TorgaStonehide
                || snapshot.state != State::Attacking
                || snapshot.current_attack_id != AttackId::NeutralSpecial))
        || ((snapshot.hooks.ember_burst_charging
             || snapshot.hooks.ember_burst_released
             || snapshot.hooks.ember_ring_spawned)
            && (fighter_id_ != FighterId::KaelenAshforge
                || snapshot.state != State::Attacking
                || snapshot.current_attack_id != AttackId::NeutralSpecial))
        || (snapshot.hooks.ember_ring_spawned
            && (!snapshot.hooks.ember_burst_released
                || snapshot.hooks.special_heat_snapshot < kForgeHeatMax))
        || static_cast<int>(snapshot.state) < static_cast<int>(State::Idle)
        || static_cast<int>(snapshot.state) > static_cast<int>(State::Grabbed)
        || snapshot.grabbed_by_player < -1 || snapshot.grabbed_by_player >= 2
        || snapshot.grab_hold_ticks < 0
        || snapshot.grab_hold_ticks > combat::kGrabHoldMaxTicks
        || snapshot.grab_pummel_cooldown_ticks < 0
        || snapshot.grab_pummel_cooldown_ticks > combat::kGrabPummelCooldownTicks
        || snapshot.counter_frames < 0
        || snapshot.counter_frames > combat::kCounterActiveTicks
        || snapshot.counter_cooldown_ticks < 0
        || snapshot.counter_cooldown_ticks > combat::kCounterCooldownTicks
        || snapshot.reflector_frames < 0
        || snapshot.reflector_frames > combat::kReflectorActiveTicks
        || snapshot.reflector_cooldown_ticks < 0
        || snapshot.reflector_cooldown_ticks > combat::kReflectorCooldownTicks
        || (snapshot.state == State::Grabbed
            && (snapshot.grabbed_by_player < 0
                || snapshot.grabbed_by_player == player_index_
                || snapshot.grab_hold_ticks <= 0))
        || (snapshot.state != State::Grabbed
            && (snapshot.grabbed_by_player != -1 || snapshot.grab_hold_ticks != 0
                || snapshot.grab_pummel_cooldown_ticks != 0))
        || static_cast<int>(snapshot.current_attack_id) < static_cast<int>(AttackId::None)
        || static_cast<int>(snapshot.current_attack_id) >= static_cast<int>(AttackId::Count)
        || !std::isfinite(snapshot.body.x) || !std::isfinite(snapshot.body.y)
        || !std::isfinite(snapshot.body.w) || !std::isfinite(snapshot.body.h)
        || !std::isfinite(snapshot.velocity.x) || !std::isfinite(snapshot.velocity.y)
        || !std::isfinite(snapshot.di_reference_velocity.x)
        || !std::isfinite(snapshot.di_reference_velocity.y)
        || !std::isfinite(snapshot.ledge_climb_x)
        || !std::isfinite(snapshot.ledge_platform_top)
        || snapshot.body.w <= 0.0f || snapshot.body.h <= 0.0f
        || (snapshot.facing != -1 && snapshot.facing != 1)
        || snapshot.jumps_remaining < 0 || snapshot.jumps_remaining > 2
        || snapshot.jump_buffer_ticks < 0 || snapshot.coyote_ticks < 0
        || snapshot.damage_percent < 0 || snapshot.damage_percent > combat::kMaxDamagePercent
        || snapshot.attack_frame < 0 || snapshot.hitstun_frames < 0
        || snapshot.stocks < 0 || snapshot.invuln_frames < 0
        || snapshot.shield < 0 || snapshot.guard_frames < 0
        || snapshot.dodge_frame < 0 || snapshot.dodge_cooldown < 0
        || snapshot.dodge_dir < -1 || snapshot.dodge_dir > 1
        || snapshot.shield > combat::kShieldMax
        || snapshot.surge_meter < 0 || snapshot.surge_meter > combat::kSurgeMeterMax
        || snapshot.surge_frames < 0 || snapshot.parry_flash < 0
        || snapshot.tech_buffer_ticks < 0
        || snapshot.tech_buffer_ticks > physics::kTechInputBufferTicks
        || snapshot.tech_frames < 0 || snapshot.tech_frames >= physics::kTechDurationTicks
        || snapshot.ledge_lockout_ticks < 0
        || snapshot.ledge_lockout_ticks > physics::kLedgeRegrabLockoutTicks
        || snapshot.ledge_hang_ticks < 0
        || snapshot.ledge_hang_ticks >= physics::kLedgeHangMaxTicks
        || (snapshot.state == State::Attacking
            && (snapshot.current_attack_id == AttackId::None
                || snapshot.attack_frame >= attack_total_frames(
                    get_attack(snapshot.current_attack_id))))
        || (snapshot.state != State::Attacking
            && snapshot.current_attack_id != AttackId::None)) {
        return false;
    }
    for (const int ticks : snapshot.hit_group_rehit_ticks) {
        if (ticks < 0 || ticks > combat::kMaxMoveRehitTicks) return false;
    }
    for (int i = 0; i < 8; ++i) {
        const AttackId id = snapshot.stale_move_history[static_cast<std::size_t>(i)];
        const bool in_history = i < snapshot.stale_history_count;
        if (static_cast<int>(id) < static_cast<int>(AttackId::None)
            || static_cast<int>(id) >= static_cast<int>(AttackId::Count)
            || (in_history && id == AttackId::None)
            || (!in_history && id != AttackId::None)) {
            return false;
        }
    }

    // Validate animation data before mutating the fighter.
    anim::Driver candidate;
    if (!candidate.restore(snapshot.animation)) return false;

    body_ = snapshot.body;
    velocity_ = snapshot.velocity;
    di_reference_velocity_ = snapshot.di_reference_velocity;
    grounded_ = snapshot.grounded;
    jumps_remaining_ = snapshot.jumps_remaining;
    jump_buffer_ticks_ = snapshot.jump_buffer_ticks;
    coyote_ticks_ = snapshot.coyote_ticks;
    dead_ = snapshot.dead;
    damage_percent_ = snapshot.damage_percent;
    facing_ = snapshot.facing;
    state_ = snapshot.state;
    current_attack_id_ = snapshot.current_attack_id;
    attack_frame_ = snapshot.attack_frame;
    attack_has_hit_ = snapshot.attack_has_hit;
    hit_groups_ = snapshot.hit_groups;
    hit_group_rehit_ticks_ = snapshot.hit_group_rehit_ticks;
    stale_move_history_ = snapshot.stale_move_history;
    stale_history_count_ = snapshot.stale_history_count;
    staleness_recorded_this_swing_ = snapshot.staleness_recorded_this_swing;
    staleness_multiplier_for_current_swing_ = snapshot.staleness_multiplier_for_current_swing;
    hitstun_frames_ = snapshot.hitstun_frames;
    stocks_ = snapshot.stocks;
    invuln_frames_ = snapshot.invuln_frames;
    shield_ = snapshot.shield;
    guard_frames_ = snapshot.guard_frames;
    dodge_frame_ = snapshot.dodge_frame;
    dodge_cooldown_ = snapshot.dodge_cooldown;
    dodge_dir_ = snapshot.dodge_dir;
    surge_meter_ = snapshot.surge_meter;
    surge_frames_ = snapshot.surge_frames;
    parry_flash_ = snapshot.parry_flash;
    up_special_used_ = snapshot.up_special_used;
    air_dodge_used_ = snapshot.air_dodge_used;
    ledge_invulnerability_used_ = snapshot.ledge_invulnerability_used;
    tech_buffer_ticks_ = snapshot.tech_buffer_ticks;
    tech_frames_ = snapshot.tech_frames;
    ledge_lockout_ticks_ = snapshot.ledge_lockout_ticks;
    ledge_hang_ticks_ = snapshot.ledge_hang_ticks;
    ledge_climb_x_ = snapshot.ledge_climb_x;
    ledge_platform_top_ = snapshot.ledge_platform_top;
    anim_driver_ = candidate;
    hooks_ = snapshot.hooks;
    grabbed_by_player_ = snapshot.grabbed_by_player;
    grab_hold_ticks_ = snapshot.grab_hold_ticks;
    grab_pummel_cooldown_ticks_ = snapshot.grab_pummel_cooldown_ticks;
    counter_frames_ = snapshot.counter_frames;
    counter_cooldown_ticks_ = snapshot.counter_cooldown_ticks;
    reflector_frames_ = snapshot.reflector_frames;
    reflector_cooldown_ticks_ = snapshot.reflector_cooldown_ticks;
    if (sprite_) sprite_->set_current_frame(anim_driver_.global_frame());
    return true;
}

bool Fighter::consume_counter() {
    if (counter_frames_ <= 0) return false;
    counter_frames_ = 0;
    return true;
}

bool Fighter::consume_reflector() const {
    return reflector_frames_ > 0;
}

void Fighter::on_ko() {
    dead_ = true;
    grabbed_by_player_ = -1;
    grab_hold_ticks_ = 0;
    grab_pummel_cooldown_ticks_ = 0;
    counter_frames_ = 0;
    reflector_frames_ = 0;
    reset_fighter_hooks(hooks_);
    staleness_recorded_this_swing_ = false;
    staleness_multiplier_for_current_swing_ = 1.0;
    current_attack_id_ = AttackId::None;
    attack_frame_ = 0;
    attack_has_hit_ = false;
    hit_groups_.fill(0);
    hit_group_rehit_ticks_.fill(0);
    grabbed_by_player_ = -1;
    grab_hold_ticks_ = 0;
    grab_pummel_cooldown_ticks_ = 0;
}

double Fighter::staleness_multiplier_for(AttackId move) const {
    if (move == AttackId::None || move == AttackId::Count) return 1.0;
    int occurrences = 0;
    for (int i = 0; i < stale_history_count_; ++i) {
        if (stale_move_history_[static_cast<std::size_t>(i)] == move)
            ++occurrences;
    }
    const double multiplier = 1.0 - 0.05 * static_cast<double>(occurrences);
    return multiplier < 0.60 ? 0.60 : multiplier;
}

void Fighter::record_successful_hit(AttackId move) {
    fighter_hook_successful_hit(fighter_id_, hooks_);
    if (move == AttackId::None || move == AttackId::Count
        || state_ != State::Attacking || current_attack_id_ != move
        || staleness_recorded_this_swing_) return;

    if (stale_history_count_ < static_cast<int>(stale_move_history_.size())) {
        stale_move_history_[static_cast<std::size_t>(stale_history_count_++)] = move;
    } else {
        for (std::size_t i = 1; i < stale_move_history_.size(); ++i)
            stale_move_history_[i - 1] = stale_move_history_[i];
        stale_move_history_.back() = move;
    }
    staleness_recorded_this_swing_ = true;
}

void Fighter::apply_hit(int damage, Vec2 knockback_velocity, int hitstun) {
    if (dead_) return;
    // M5: invulnerable fighters ignore all incoming damage. Used to give the
    // respawning fighter a brief safe window to get back to the stage.
    if (invuln_frames_ > 0) return;
    damage_percent_ += damage;
    if (damage_percent_ > combat::kMaxDamagePercent) {
        damage_percent_ = combat::kMaxDamagePercent;
    }
    if (state_ == State::LedgeHang) {
        ledge_lockout_ticks_ = physics::kLedgeRegrabLockoutTicks;
        ledge_hang_ticks_ = 0;
        grounded_ = false;
    }
    tech_buffer_ticks_ = 0;
    tech_frames_ = 0;
    grabbed_by_player_ = -1;
    grab_hold_ticks_ = 0;
    grab_pummel_cooldown_ticks_ = 0;
    velocity_        = knockback_velocity;
    di_reference_velocity_ = knockback_velocity;
    hitstun_frames_  = hitstun < combat::kMinHitstunFrames
                       ? combat::kMinHitstunFrames
                       : hitstun;
    state_           = State::Hitstun;
    // Cancel any swing in progress; the hit lands regardless of the attack's
    // has_hit flag because the caller already verified the active hitbox.
    current_attack_id_ = AttackId::None;
    attack_frame_      = 0;
    attack_has_hit_    = false;
    hit_groups_.fill(0);
    hit_group_rehit_ticks_.fill(0);
    hooks_.armor_frames = 0;
    hooks_.special_heat_snapshot = 0;
    hooks_.stone_guard_charging = false;
    hooks_.stone_guard_released = false;
    hooks_.stone_guard_charge_ticks = 0;
    hooks_.ember_burst_charging = false;
    hooks_.ember_burst_released = false;
    hooks_.ember_burst_charge_ticks = 0;
    hooks_.ember_ring_spawned = false;
    hooks_.flare_followup_available = false;
    hooks_.flare_followup_window_ticks = 0;
    hooks_.flare_followup_active_ticks = 0;
    counter_frames_ = 0;
    reflector_frames_ = 0;
    staleness_recorded_this_swing_ = false;
    staleness_multiplier_for_current_swing_ = 1.0;
}

Aabb Fighter::active_hitbox() const {
    if (state_ != State::Attacking || attack_has_hit_) return {};
    const Attack& atk = get_attack(current_attack_id_);
    if (!attack_frame_is_active(atk, attack_frame_)) return {};
    // Mirror on x when facing left; the local hitbox is "facing-right".
    const float local_x = (facing_ > 0)
        ? atk.hitbox.x
        : (kWidth - atk.hitbox.x - atk.hitbox.w);
    return Aabb{
        body_.x + local_x,
        body_.y + atk.hitbox.y,
        atk.hitbox.w,
        atk.hitbox.h,
    };
}

namespace {

std::string_view animation_clip_for_attack(AttackId id) {
    switch (id) {
        case AttackId::Jab: return "jab";
        case AttackId::Jab2: return "jab2";
        case AttackId::Jab3: return "jab3";
        case AttackId::ForwardTilt: return "ftilt";
        case AttackId::UpTilt: return "utilt";
        case AttackId::DownTilt: return "dtilt";
        case AttackId::ForwardSmash: return "fsmash";
        case AttackId::UpSmash: return "usmash";
        case AttackId::DownSmash: return "dsmash";
        case AttackId::NeutralAir: return "nair";
        case AttackId::ForwardAir: return "fair";
        case AttackId::BackAir: return "bair";
        case AttackId::UpAir: return "uair";
        case AttackId::DownAir: return "dair";
        case AttackId::NeutralSpecial: return "special_n";
        case AttackId::SideSpecial: return "special_s";
        case AttackId::UpSpecial: return "special_u";
        case AttackId::DownSpecial: return "special_d";
        case AttackId::Grab: return "grab";
        case AttackId::None:
        case AttackId::Count: return "idle";
    }
    return "idle";
}

} // namespace

void Fighter::render(Renderer& renderer, int match_tick) const {
    if (dead_) return;

    std::string_view clip = "idle";
    int clip_tick = match_tick < 0 ? 0 : match_tick;
    if (state_ == State::Attacking) {
        clip = animation_clip_for_attack(current_attack_id_);
        clip_tick = attack_frame_;
    } else if (state_ == State::Hitstun) {
        clip = damage_percent_ >= 30 ? "hit_heavy" : "hit_light";
        clip_tick = 12 - (hitstun_frames_ < 12 ? hitstun_frames_ : 12);
    } else if (state_ == State::Guard) {
        clip = in_parry_window() ? "parry" : "shield";
        clip_tick = match_tick;
    } else if (state_ == State::Dodge) {
        clip = "dodge";
        clip_tick = dodge_frame_;
    } else if (state_ == State::Tech) {
        clip = "land";
        clip_tick = tech_frames_;
    } else if (state_ == State::LedgeHang) {
        clip = "ledge_hang";
        clip_tick = ledge_hang_ticks_;
    } else if (state_ == State::Grabbed) {
        clip = "grab";
        clip_tick = grab_hold_ticks_;
    } else if (!grounded_) {
        if (velocity_.y < -0.1) {
            clip = jumps_remaining_ == 0 ? "double_jump" : "jump";
        } else if (velocity_.y > 5.0) {
            clip = "fast_fall";
        } else {
            clip = "fall";
        }
    } else if (std::abs(velocity_.x) > 2.5) {
        clip = "run";
    } else if (std::abs(velocity_.x) > 0.05) {
        clip = "walk";
    }

    const bool atlas_drawn = !art::color_blind_enabled()
        && renderer.draw_fighter_animation(
            fighter_id_, player_index_, clip, clip_tick, match_tick,
            {body_.x, body_.y, body_.w, body_.h},
            art::kRenderPixelSize, facing_ < 0);

    // Keep the procedural palette sprite as the guaranteed fallback for
    // missing assets, unsupported clips, color-blind palette mode and tests.
    if (!atlas_drawn && sprite_) {
        const float sprite_w = static_cast<float>(Sprite::kSize * art::kRenderPixelSize);
        const float sprite_h = static_cast<float>(Sprite::kSize * art::kRenderPixelSize);
        const float dx = (sprite_w - body_.w) * 0.5f;
        const float dy = (sprite_h - body_.h) * 0.5f;
        renderer.draw_sprite(
            *sprite_,
            { body_.x - dx, body_.y - dy, sprite_w, sprite_h },
            art::kRenderPixelSize,
            facing_ < 0);
    }

    // M5: flashing outline during post-respawn invulnerability. The exact
    // pattern doesn't matter; this is a debug aid that ships in M5 to make
    // the invuln window visible without UI text. M6-A: now drawn around
    // the actual sprite (not the inner body box) so the outline doesn't
    // look like it's cutting off the silhouette.
    if (invuln_frames_ > 0) {
        const float sprite_w = static_cast<float>(
            Sprite::kSize * art::kRenderPixelSize);
        const float sprite_h = static_cast<float>(
            Sprite::kSize * art::kRenderPixelSize);
        const float dx = (sprite_w - body_.w) * 0.5f;
        const float dy = (sprite_h - body_.h) * 0.5f;
        renderer.draw_rect_outline(
            { body_.x - dx, body_.y - dy, sprite_w, sprite_h },
            config::kHudTextColor);
    }

    // M6-C: M3's active-hitbox debug outline is gone. The hit-spark
    // (rendered by Match from last_hit_ / hit_spark_age_) communicates
    // the same thing at the moment the player cares about it - a hit
    // connecting. The hitbox AABB itself is still used by Match's hit
    // resolver; this is a render-only cleanup.
}

} // namespace ember
