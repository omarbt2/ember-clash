
#include "Gameplay/Match.h"

#include "Core/Config.h"
#include "Core/DeterministicMath.h"
#include "Core/Logger.h"
#include "Gameplay/AiController.h"
#include "Gameplay/Attack.h"
#include "Data/ContentPaths.h"
#include "Data/HitboxEngine.h"
#include "Data/MoveContent.h"
#include "Gameplay/CombatConfig.h"
#include "Gameplay/Fighter.h"
#include "Graphics/Renderer.h"
#include "UI/Hud.h"

#include <algorithm>
#include <bit>
#include <cmath>
#include <limits>
#include <string>

namespace ember {

namespace {

// Resolve one active content hitbox against one hurtbox. Defence is resolved
// by the defender (guard/parry/dodge/invulnerability), not bypassed by Match.
// Any non-ignored contact consumes the current attack's one-hit budget.
Fighter::HitOutcome apply_attack(Fighter& attacker, Fighter& target,
                                 const data::ActiveHitbox& hitbox,
                                 AttackId attack_id, int group,
                                 int attacker_facing, bool surge_active,
                                 int heat_percent, double staleness_multiplier,
                                  int target_damage_at_tick_start) {
    if (attacker.has_hit_group(group)) return Fighter::HitOutcome::Ignored;

    // Grab bypasses Guard and Armor. It captures the target for a bounded
    // window instead of applying conventional damage/knockback on contact.
    if (attack_id == AttackId::Grab) {
        const int hold_ticks = std::clamp(
            combat::kGrabHoldBaseTicks
                + target.damage_percent() / combat::kGrabHoldDamageBonusDivisor,
            1, combat::kGrabHoldMaxTicks);
        const Fighter::HitOutcome grab_outcome =
            target.receive_grab(attacker.player_index(), hold_ticks);
        if (grab_outcome != Fighter::HitOutcome::Ignored
            && attacker.state() == Fighter::State::Attacking
            && attacker.current_attack_id() == AttackId::Grab) {
            attacker.mark_hit_group(group, hitbox.rehit_ticks);
        }
        return grab_outcome;
    }

    // Grab bypasses Counter. Other melee attacks are stopped during its
    // active window, and the attacker receives a bounded punish.
    if (target.counter_active() && target.consume_counter()) {
        attacker.stun_for(combat::kCounterAttackerStunTicks);
        target.add_surge(combat::kCounterSurgeGain);
        return Fighter::HitOutcome::Countered;
    }

    const double damage_scale = surge_active ? combat::kSurgeDamageMul : 1.0;
    const double knockback_scale = surge_active ? combat::kSurgeKnockbackMul : 1.0;
    const bool is_kaelen_special =
        attacker.fighter_id() == FighterId::KaelenAshforge
        && (attack_id == AttackId::NeutralSpecial
            || attack_id == AttackId::SideSpecial
            || attack_id == AttackId::UpSpecial
            || attack_id == AttackId::DownSpecial);
    const int effective_heat_percent = is_kaelen_special ? heat_percent : 100;
    const int scaled_damage = static_cast<int>(std::lround(
        hitbox.damage * damage_scale
        * static_cast<double>(effective_heat_percent) / 100.0
        * staleness_multiplier));

    // All attacks scheduled on this tick use the same pre-resolution damage
    // snapshot. This makes simultaneous trades independent of fighter index.
    const double damage_after_hit = static_cast<double>(target_damage_at_tick_start
                                                        + scaled_damage);
    const double damage_growth = static_cast<double>(hitbox.knockback_scale)
        * damage_after_hit / static_cast<double>(combat::kKnockbackDamageDivisor);
    const double weight_scale = 100.0 / static_cast<double>(target.profile().weight);
    const double kb = (static_cast<double>(hitbox.base_knockback) + damage_growth)
                    * weight_scale * knockback_scale
                    * static_cast<double>(effective_heat_percent) / 100.0;

    // Content angle convention: degrees, 0 = forward, 90 = upward, 270 = downward.
    const math::SinCos direction = math::sin_cos_degrees(hitbox.angle);
    const double sx = direction.cos * static_cast<double>(attacker_facing);
    const double sy = -direction.sin;
    const double mag = std::sqrt(sx * sx + sy * sy);
    const double nx  = (mag > 1e-6) ? sx / mag : sx;
    const double ny  = (mag > 1e-6) ? sy / mag : sy;
    const Vec2 knockback_velocity{nx * kb, ny * kb};

    const Fighter::HitOutcome outcome = target.receive_hit(
        scaled_damage, knockback_velocity, hitbox.hitstun, attacker_facing);
    if (outcome == Fighter::HitOutcome::Ignored) return outcome;

    // The move may already have been cancelled by a simultaneous incoming
    // hit. Do not resurrect its attack state just to mark a contact.
    if (outcome == Fighter::HitOutcome::Parried) {
        attacker.stun_for(combat::kParryAttackerStun);
    } else if (attacker.state() == Fighter::State::Attacking
               && attacker.current_attack_id() == attack_id) {
        attacker.mark_hit_group(group, hitbox.rehit_ticks);
    }
    if (outcome == Fighter::HitOutcome::Hit
        || outcome == Fighter::HitOutcome::Armored) {
        // Armor prevents flinch, not contact: it still takes damage and a
        // clean connection can build Forge Heat / Surge.
        attacker.add_surge(scaled_damage * combat::kSurgeGainPerDamageDealt);
        attacker.record_successful_hit(attack_id);
    }
    return outcome;
}

const char* move_id_for_attack(AttackId id) {
    switch (id) {
    case AttackId::Jab: return "jab";
    case AttackId::ForwardTilt: return "ftilt";
    case AttackId::NeutralAir: return "nair";
    case AttackId::UpTilt: return "utilt";
    case AttackId::DownTilt: return "dtilt";
    case AttackId::ForwardSmash: return "fsmash";
    case AttackId::UpSmash: return "usmash";
    case AttackId::DownSmash: return "dsmash";
    case AttackId::ForwardAir: return "fair";
    case AttackId::BackAir: return "bair";
    case AttackId::UpAir: return "uair";
    case AttackId::DownAir: return "dair";
    case AttackId::NeutralSpecial: return "special_n";
    case AttackId::SideSpecial: return "special_s";
    case AttackId::UpSpecial: return "special_u";
    case AttackId::DownSpecial: return "special_d";
    case AttackId::Grab: return "grab";
    case AttackId::Jab2: return "jab2";
    case AttackId::Jab3: return "jab3";
    case AttackId::None: case AttackId::Count: break;
    }
    return nullptr;
}

const data::MoveDefinition* find_move(const data::MoveCatalog& catalog, AttackId id) {
    const char* key = move_id_for_attack(id);
    if (key == nullptr) return nullptr;
    for (const data::MoveDefinition& move : catalog.moves) {
        if (move.id == key) return &move;
    }
    return nullptr;
}

AttackId attack_id_for_move_id(const std::string& move_id) {
    for (int raw = static_cast<int>(AttackId::Jab);
         raw < static_cast<int>(AttackId::Count); ++raw) {
        const AttackId candidate = static_cast<AttackId>(raw);
        const char* key = move_id_for_attack(candidate);
        if (key != nullptr && move_id == key) return candidate;
    }
    return AttackId::None;
}

// Midpoint of the AABB. Used for hit-spark placement.
Vec2 aabb_center(const Aabb& a) {
    return Vec2{ a.x + a.w * 0.5f, a.y + a.h * 0.5f };
}

// Per-match xorshift32 keeps presentation randomness deterministic and
// isolated: two simultaneous matches must not consume one shared process RNG.
std::uint32_t next_shake_random(std::uint32_t& state) {
    // xorshift32 has an absorbing zero state; keep the generator non-zero.
    if (state == 0) state = 0x6D2B79F5u;
    std::uint32_t value = state;
    value ^= value << 13;
    value ^= value >> 17;
    value ^= value << 5;
    state = value;
    return value;
}

float shake_offset_1d(float magnitude, std::uint32_t& state) {
    const double unit = static_cast<double>(next_shake_random(state))
                      / static_cast<double>(std::numeric_limits<std::uint32_t>::max());
    return static_cast<float>((unit * 2.0 - 1.0) * magnitude);
}

} // namespace

Match::Match()
    : respawn_timer_{ -1, -1 } {
    data::ContentError content_error;
    const std::string executable_directory = data::executable_directory();

#ifdef EMBER_SOURCE_DIR
    const std::string source_directory = EMBER_SOURCE_DIR;
#else
    const std::string source_directory;
#endif
    const std::string catalog_path = data::resolve_move_catalog_path(
        {}, executable_directory, source_directory);
    move_catalog_loaded_ = data::load_move_catalog(catalog_path, move_catalog_, content_error);
    if (!move_catalog_loaded_) {
        Logger::warn("Move content unavailable; using legacy attack hitboxes: " + content_error.message);
    }

    const std::array<const char*, 2> fighter_catalog_paths{
        "assets/data/fighters/kaelen.json",
        "assets/data/fighters/torga.json"
    };
    for (std::size_t i = 0; i < fighter_catalog_paths.size(); ++i) {
        data::ContentError fighter_error;
        const std::string fighter_path = data::resolve_content_asset_path(
            fighter_catalog_paths[i], {}, executable_directory, source_directory);
        fighter_move_overrides_loaded_[i] = data::load_move_catalog(
            fighter_path, fighter_move_overrides_[i], fighter_error);
        if (!fighter_move_overrides_loaded_[i]) {
            Logger::warn("Fighter move overrides unavailable for index " + std::to_string(i)
                         + ": " + fighter_error.message);
        }
    }
    reset();
    // M4 default: P1 is human-controlled, P2 is the bot. The future
    // difficulty-select screen will swap this; the harness can override it
    // via set_ai() before each tick.
    ai_[1] = std::make_unique<AiController>();
}

Match::~Match() = default;

const data::MoveDefinition* Match::find_move_for_slot(int fighter_index,
                                                       AttackId move) const {
    if (fighter_index >= 0 && fighter_index < kFighterCount) {
        const std::size_t fighter_id_index = static_cast<std::size_t>(
            fighter_ids_[static_cast<std::size_t>(fighter_index)]);
        if (fighter_id_index < fighter_move_overrides_.size()
            && fighter_move_overrides_loaded_[fighter_id_index]) {
            if (const data::MoveDefinition* override_move =
                    find_move(fighter_move_overrides_[fighter_id_index], move)) {
                return override_move;
            }
        }
    }
    return move_catalog_loaded_ ? find_move(move_catalog_, move) : nullptr;
}

std::uint64_t Match::fighter_move_hash_for_id(FighterId fighter_id) const {
    const std::size_t index = static_cast<std::size_t>(fighter_id);
    if (index >= fighter_move_overrides_.size()
        || !fighter_move_overrides_loaded_[index]) return 0;
    return fighter_move_overrides_[index].content_hash;
}

std::uint64_t Match::fighter_move_hash_for_slot(int fighter_index) const {
    if (fighter_index < 0 || fighter_index >= kFighterCount) return 0;
    return fighter_move_hash_for_id(fighter_ids_[static_cast<std::size_t>(fighter_index)]);
}

const data::MoveDefinition* Match::move_definition_for_test(
    int fighter_index, AttackId move) const {
    return find_move_for_slot(fighter_index, move);
}

std::size_t Match::fighter_move_override_count_for_test(int fighter_index) const {
    if (fighter_index < 0 || fighter_index >= kFighterCount) return 0;
    const std::size_t fighter_id_index = static_cast<std::size_t>(
        fighter_ids_[static_cast<std::size_t>(fighter_index)]);
    if (fighter_id_index >= fighter_move_overrides_.size()
        || !fighter_move_overrides_loaded_[fighter_id_index]) return 0;
    return fighter_move_overrides_[fighter_id_index].moves.size();
}

void Match::reset() {
    arena_.reset(arena_id_);
    traps_.fill(TrapState{});
    projectiles_.fill(ProjectileState{});
    for (int i = 0; i < kFighterCount; ++i) {
        fighters_[i] = std::make_unique<Fighter>(i, arena_, fighter_ids_[static_cast<std::size_t>(i)]);
        respawn_timer_[i] = -1;
    }
    // AI controllers are not owned by the fighters; reset their internal
    // state but keep them attached so a rematch keeps the same difficulty.
    for (int i = 0; i < kFighterCount; ++i) {
        if (ai_[i]) ai_[i]->reset_for_test();
    }
    ko_banner_ticks_ = 0;
    phase_           = Phase::Fighting;
    last_hit_        = HitEvent{0.0f, 0.0f, false};
    hit_spark_age_   = 0;
    hit_stop_frames_ = 0;
    ko_shake_frames_ = 0;
    ko_shake_offset_x_ = 0.0f;
    ko_shake_offset_y_ = 0.0f;
    shake_rng_state_ = kDefaultShakeRngSeed;
    // P15: start the intro sequence (READY/FIGHT). The first frame
    // after reset shows "READY..."; the banner transitions to "FIGHT!"
    // after kIntroBannerReadyFrames and clears after
    // kIntroBannerReadyFrames + kIntroBannerFightFrames. AI physics
    // is gated on intro_banner_state_ == 2 in Match::update.
    match_startup_ticks_ = 0;
    intro_banner_state_  = 0;
    live_ticks_          = 0;
}

bool Match::set_fighter_id(int fighter_index, FighterId fighter_id_value) {
    if (fighter_index < 0 || fighter_index >= kFighterCount
        || static_cast<int>(fighter_id_value) < static_cast<int>(FighterId::KaelenAshforge)
        || static_cast<int>(fighter_id_value) > static_cast<int>(FighterId::TorgaStonehide)) {
        return false;
    }

    const std::size_t slot = static_cast<std::size_t>(fighter_index);
    fighter_ids_[slot] = fighter_id_value;
    fighters_[slot] = std::make_unique<Fighter>(fighter_index, arena_, fighter_id_value);
    respawn_timer_[slot] = -1;
    return true;
}

FighterId Match::fighter_id(int fighter_index) const {
    if (fighter_index < 0 || fighter_index >= kFighterCount)
        return FighterId::KaelenAshforge;
    return fighter_ids_[static_cast<std::size_t>(fighter_index)];
}

int Match::spawn_trap(int owner_index, Aabb bounds, int damage, int angle,
                      int base_knockback, int knockback_scale, int hitstun,
                      int lifetime_ticks, int arm_delay_ticks, int rehit_cooldown_ticks,
                      int max_per_owner, int target_mask, bool die_with_owner) {
    if (owner_index < 0 || owner_index >= kFighterCount
        || !std::isfinite(bounds.x) || !std::isfinite(bounds.y)
        || !std::isfinite(bounds.w) || !std::isfinite(bounds.h)
        || bounds.w <= 0.0f || bounds.h <= 0.0f
        || damage <= 0 || damage > 60 || angle < 0 || angle >= 360
        || base_knockback < 0 || base_knockback > 300
        || knockback_scale < 0 || knockback_scale > 100
        || hitstun < 0 || hitstun > 180
        || lifetime_ticks <= 0 || lifetime_ticks > 300
        || arm_delay_ticks < 0 || arm_delay_ticks > 300
        || rehit_cooldown_ticks <= 0 || rehit_cooldown_ticks > 300
        || max_per_owner < 1 || max_per_owner > static_cast<int>(kMaxTraps)
        || target_mask < 1 || target_mask > ((1 << kFighterCount) - 1)) {
        return -1;
    }

    int owned = 0;
    for (const TrapState& trap : traps_) {
        if (trap.active && trap.owner_index == owner_index) ++owned;
    }
    if (owned >= max_per_owner) return -1;

    for (std::size_t i = 0; i < traps_.size(); ++i) {
        TrapState& trap = traps_[i];
        if (trap.active) continue;
        trap = TrapState{};
        trap.active = true;
        trap.owner_index = owner_index;
        trap.bounds = bounds;
        trap.damage = damage;
        trap.angle = angle;
        trap.base_knockback = base_knockback;
        trap.knockback_scale = knockback_scale;
        trap.hitstun = hitstun;
        trap.ticks_remaining = lifetime_ticks;
        trap.arm_delay_ticks = arm_delay_ticks;
        trap.rehit_cooldown_ticks = rehit_cooldown_ticks;
        trap.max_per_owner = max_per_owner;
        trap.target_mask = target_mask;
        trap.die_with_owner = die_with_owner;
        trap.rehit_ticks.fill(0);
        return static_cast<int>(i);
    }
    return -1;
}

int Match::spawn_projectile(int owner_index, Aabb bounds, Vec2 velocity,
                            int damage, int angle, int base_knockback,
                            int knockback_scale, int hitstun, int lifetime_ticks,
                            int priority, int hp, bool die_with_owner,
                            bool piercing) {
    if (owner_index < 0 || owner_index >= kFighterCount
        || !std::isfinite(bounds.x) || !std::isfinite(bounds.y)
        || !std::isfinite(bounds.w) || !std::isfinite(bounds.h)
        || bounds.w <= 0.0f || bounds.h <= 0.0f
        || !std::isfinite(velocity.x) || !std::isfinite(velocity.y)
        || (velocity.x == 0.0 && velocity.y == 0.0)
        || damage <= 0 || damage > 100 || angle < 0 || angle >= 360
        || base_knockback < 0 || knockback_scale < 0 || hitstun < 0
        || lifetime_ticks <= 0 || lifetime_ticks > combat::kProjectileMaxLifetimeTicks
        || priority < 0 || priority > 1000 || hp <= 0 || hp > 100) {
        return -1;
    }

    for (std::size_t i = 0; i < projectiles_.size(); ++i) {
        ProjectileState& projectile = projectiles_[i];
        if (projectile.active) continue;
        projectile = ProjectileState{};
        projectile.active = true;
        projectile.owner_index = owner_index;
        projectile.bounds = bounds;
        projectile.velocity = velocity;
        projectile.damage = damage;
        projectile.angle = angle;
        projectile.base_knockback = base_knockback;
        projectile.knockback_scale = knockback_scale;
        projectile.hitstun = hitstun;
        projectile.priority = priority;
        projectile.hp = hp;
        projectile.ticks_remaining = lifetime_ticks;
        projectile.die_with_owner = die_with_owner;
        projectile.piercing = piercing;
        return static_cast<int>(i);
    }
    return -1;
}

void Match::set_ai(int fighter_index, std::unique_ptr<AiController> controller) {
    if (fighter_index < 0 || fighter_index >= kFighterCount) return;
    ai_[fighter_index] = std::move(controller);
}

void Match::set_ai(int fighter_index, std::nullptr_t) {
    set_ai(fighter_index, std::unique_ptr<AiController>{});
}

bool Match::is_ai(int fighter_index) const {
    if (fighter_index < 0 || fighter_index >= kFighterCount) return false;
    return ai_[fighter_index] != nullptr;
}

const AiController* Match::ai(int fighter_index) const {
    if (fighter_index < 0 || fighter_index >= kFighterCount) return nullptr;
    return ai_[fighter_index].get();
}

AiController* Match::ai_mutable(int fighter_index) {
    if (fighter_index < 0 || fighter_index >= kFighterCount) return nullptr;
    return ai_[fighter_index].get();
}

void Match::update(const std::array<InputFrame, kFighterCount>& inputs) {
    // M6-C: tick the post-KO shake at the TOP of update so the first
    // frame after the match-end transition (which sets ko_shake_frames_
    // to kKoShakeFrames) does not also decrement it. Without this, the
    // first observable value is kKoShakeFrames-1, which is awkward for
    // tests and inconsistent with how hit-stop's first observable value
    // is kHitStopFrames (not decremented until the *next* update).
    if (ko_shake_frames_ > 0) {
        --ko_shake_frames_;
        const float t = static_cast<float>(ko_shake_frames_)
                      / static_cast<float>(combat::kKoShakeFrames);
        const float mag = combat::kKoShakeMagnitude * t;
        ko_shake_offset_x_ = shake_offset_1d(mag, shake_rng_state_);
        ko_shake_offset_y_ = shake_offset_1d(mag, shake_rng_state_);
    } else {
        ko_shake_offset_x_ = 0.0f;
        ko_shake_offset_y_ = 0.0f;
    }

    // M5: when the match is over, freeze all fighter motion and just let
    // the KO banner timer tick. The rematch reset comes from App when the
    // player presses R.
    if (phase_ == Phase::MatchOver) {
        ++ko_banner_ticks_;
        if (hit_spark_age_ > 0) --hit_spark_age_;
        return;
    }

    // P15: intro sequence gate. The very first
    // (kIntroBannerReadyFrames + kIntroBannerFightFrames) frames of
    // every match (and rematch) are intro frames: physics, AI, and
    // hit resolution are FROZEN so the player can see the spawn
    // positions and react to the "READY..." / "FIGHT!" banners
    // without the bot immediately running in. During this window
    // we still tick match_startup_ticks_ and recompute
    // intro_banner_state_ so the Hud can render the right banner,
    // and we still age any active hit-spark so a hit that landed
    // the previous frame does not freeze on screen. We also let the
    // KO shake tick down (a held shake from a prior match's
    // last hit would otherwise linger into the next match, but
    // reset() clears ko_shake_frames_ to 0 so this is a no-op in
    // practice).
    if (intro_banner_state_ != 2) {
        ++match_startup_ticks_;
        if (match_startup_ticks_ < combat::kIntroBannerReadyFrames) {
            intro_banner_state_ = 0;  // "READY..."
        } else if (match_startup_ticks_ <
            combat::kIntroBannerReadyFrames
                + combat::kIntroBannerFightFrames) {
            intro_banner_state_ = 1;  // "FIGHT!"
        } else {
            // Intro done; mark state 2 ("live"). The match has not
            // been "playing" yet - the first frame of live play is
            // the next call to update(). The AI's
            // kAiStartupGraceTicks gate is consulted inside
            // AiController, which reads match_startup_ticks_ to
            // decide whether the grace window is still active.
            intro_banner_state_ = 2;
        }
        if (hit_spark_age_ > 0) --hit_spark_age_;
        return;
    }

    // P15: we are now in live play. Increment the monotonic live
    // play age counter that downstream systems (AI startup grace,
    // future "match has been live for N seconds" logic) use to
    // schedule post-intro behaviour. match_startup_ticks_ is
    // frozen at this point, so live_ticks_ is the only correct
    // counter for the "frames since play started" question.
    ++live_ticks_;

    // M6-C: hit-stop. While a hit is "fresh" the match freezes - motion
    // and AI are paused so the hit registers with weight, but the hit-
    // spark still ages. We still want input sampled (the player may be
    // buffering an input for the moment the freeze ends), so we update
    // AI/motion ONLY when not in hit-stop.
    if (hit_stop_frames_ > 0) {
        --hit_stop_frames_;
        if (hit_spark_age_ > 0) --hit_spark_age_;
        return;
    }

    // 1) Death-zone detection (pre-update). M5: Match owns the alive->dead
    //    transition so the stock decrement + respawn timer kick in in the
    //    same frame the fighter falls off. Done before Fighter::update so
    //    a fighter that was already past the death zone at frame start
    //    gets the bookkeeping this frame instead of next. The KO tick is
    //    the timer's start boundary, not one of its 30 elapsed wait ticks.
    std::array<bool, kFighterCount> died_this_tick{};
    std::array<PlayerIntent, kFighterCount> tick_motion_intents{};
    std::array<CombatIntent, kFighterCount> tick_combat_intents{};
    for (int i = 0; i < kFighterCount; ++i) {
        Fighter& f = *fighters_[i];
        if (!f.is_dead() && arena_.is_out_of_bounds(f.body())) {
            f.on_ko();
            died_this_tick[static_cast<std::size_t>(i)] = true;
            if (f.stocks() > 0) {
                f.set_stocks_for_test(f.stocks() - 1);
            }
            if (f.stocks() > 0) {
                respawn_timer_[i] = combat::kRespawnDelayTicks;
            }
        }
    }

    // 2) Drive each fighter. AI-controlled fighters ask their controller
    //    for intents; everyone else uses the keyboard. Dead fighters are
    //    skipped here; their respawn timer ticks down in step 4.
    for (int i = 0; i < kFighterCount; ++i) {
        Fighter& self = *fighters_[i];
        if (self.is_dead()) continue;

        PlayerIntent motion{};
        CombatIntent combat{};
        if (ai_[i]) {
            const int opp_idx = (i == 0) ? 1 : 0;
            const Fighter& opp = *fighters_[opp_idx];
            ai_[i]->decide(self, opp, arena_,
                           live_ticks_,
                           motion, combat);
            motion.jump_held = true;
        } else {
            if (i == 0 && training_recorder_.playing()) {
                training::RecordedFrame frame{};
                if (training_recorder_.next(frame)) {
                    motion = frame.motion;
                    combat = frame.combat;
                }
            } else {
                const InputFrame& frame = inputs[static_cast<std::size_t>(i)];
                motion = frame.motion;
                combat = frame.combat;
                if (i == 0 && training_recorder_.recording()) {
                    training_recorder_.record(motion, combat);
                }
            }
        }
        // Cancel windows are authored in move content. A fresh Jab edge
        // selects an allowed target; Fighter performs the validated change
        // before advancing the old move clock.
        if (combat.jab_pressed && self.state() == Fighter::State::Attacking
            && move_catalog_loaded_) {
            const data::MoveDefinition* current_move =
                find_move_for_slot(i, self.current_attack_id());
            if (current_move != nullptr && current_move->has_cancel
                && self.attack_frame() >= current_move->cancel.from_tick
                && self.attack_frame() <= current_move->cancel.to_tick) {
                for (const std::string& target : current_move->cancel.targets) {
                    const AttackId target_id = attack_id_for_move_id(target);
                    if (target_id != AttackId::None) {
                        combat.cancel_attack_id = static_cast<int>(target_id);
                        break;
                    }
                }
            }
        }

        tick_motion_intents[static_cast<std::size_t>(i)] = motion;
        tick_combat_intents[static_cast<std::size_t>(i)] = combat;
        self.update(motion, combat, arena_);
    }

    // A held target is released immediately if the grabber is interrupted,
    // KO'd, or otherwise leaves the active Grab swing. This also handles
    // simultaneous trades where the grabber is stunned in the same tick.
    for (int target_index = 0; target_index < kFighterCount; ++target_index) {
        Fighter& target = *fighters_[target_index];
        if (!target.is_grabbed()) continue;
        const int owner = target.grabbed_by_player();
        if (owner < 0 || owner >= kFighterCount
            || fighters_[owner]->is_dead()
            || fighters_[owner]->state() != Fighter::State::Attacking
            || fighters_[owner]->current_attack_id() != AttackId::Grab
            || !fighters_[owner]->attack_has_hit()) {
            target.cancel_grab_hold();
        }
    }

    // Persistent traps are value-owned entities. They can arm after a
    // deterministic delay, target a configured player mask, and use their
    // authored re-hit interval. Lifetime advances while unarmed as well.
    for (TrapState& trap : traps_) {
        if (!trap.active) continue;
        if (trap.die_with_owner && fighters_[trap.owner_index]->is_dead()) {
            trap = TrapState{};
            continue;
        }
        if (trap.arm_delay_ticks > 0) {
            --trap.arm_delay_ticks;
        } else {
            data::ActiveHitbox trap_hitbox{};
            trap_hitbox.shape = data::HitboxShape::Aabb;
            trap_hitbox.bounds = trap.bounds;
            trap_hitbox.damage = trap.damage;
            trap_hitbox.base_knockback = trap.base_knockback;
            trap_hitbox.knockback_scale = trap.knockback_scale;
            trap_hitbox.hitstun = trap.hitstun;
            const math::SinCos trap_direction = math::sin_cos_degrees(trap.angle);
            for (int target_index = 0; target_index < kFighterCount; ++target_index) {
                if (target_index == trap.owner_index
                    || (trap.target_mask & (1 << target_index)) == 0) continue;
                Fighter& target = *fighters_[target_index];
                int& rehit = trap.rehit_ticks[static_cast<std::size_t>(target_index)];
                if (rehit > 0) {
                    --rehit;
                    continue;
                }
                if (target.is_dead()
                    || !data::hitbox_overlaps(trap_hitbox, target.body())) continue;
                const double damage_after_hit = static_cast<double>(target.damage_percent() + trap.damage);
                const double damage_growth = static_cast<double>(trap.knockback_scale)
                    * damage_after_hit / static_cast<double>(combat::kKnockbackDamageDivisor);
                const double kb = (static_cast<double>(trap.base_knockback) + damage_growth)
                    * (100.0 / static_cast<double>(target.profile().weight));
                const double direction = target.body().x + target.body().w * 0.5
                                       >= trap.bounds.x + trap.bounds.w * 0.5 ? 1.0 : -1.0;
                const Vec2 launch{trap_direction.cos * direction * kb,
                                  -trap_direction.sin * kb};
                const Fighter::HitOutcome outcome = target.receive_hit(
                    trap.damage, launch, trap.hitstun, direction > 0.0 ? 1 : -1);
                if (outcome == Fighter::HitOutcome::Ignored
                    || outcome == Fighter::HitOutcome::Dodged) continue;
                rehit = trap.rehit_cooldown_ticks;
                const Vec2 center = aabb_center(trap.bounds);
                last_hit_ = HitEvent{static_cast<float>(center.x), static_cast<float>(center.y), true};
                hit_spark_age_ = combat::kHitSparkFrames;
                if (outcome == Fighter::HitOutcome::Hit)
                    hit_stop_frames_ = combat::kHitStopFrames;
                if (outcome == Fighter::HitOutcome::Hit)
                    fighters_[trap.owner_index]->add_surge(trap.damage * combat::kSurgeGainPerDamageDealt);
            }
        }
        if (--trap.ticks_remaining <= 0) trap = TrapState{};
    }

    // P3 projectiles are authoritative match entities. They advance in fixed
    // ticks and resolve against the defender's Counter/Reflector/Guard/Armor.
    for (ProjectileState& projectile : projectiles_) {
        if (!projectile.active) continue;
        if (projectile.die_with_owner
            && fighters_[projectile.owner_index]->is_dead()) {
            projectile = ProjectileState{};
            continue;
        }

        for (int& rehit : projectile.rehit_ticks)
            if (rehit > 0) --rehit;

        projectile.bounds.x += static_cast<float>(projectile.velocity.x);
        projectile.bounds.y += static_cast<float>(projectile.velocity.y);
        if (arena_.is_out_of_bounds(projectile.bounds)) {
            projectile = ProjectileState{};
            continue;
        }

        data::ActiveHitbox active_projectile{};
        active_projectile.shape = data::HitboxShape::Aabb;
        active_projectile.bounds = projectile.bounds;
        active_projectile.damage = projectile.damage;
        active_projectile.angle = projectile.angle;
        active_projectile.base_knockback = projectile.base_knockback;
        active_projectile.knockback_scale = projectile.knockback_scale;
        active_projectile.hitstun = projectile.hitstun;

        bool handled = false;
        for (int target_index = 0; target_index < kFighterCount; ++target_index) {
            if (target_index == projectile.owner_index) continue;
            Fighter& target = *fighters_[target_index];
            int& rehit = projectile.rehit_ticks[static_cast<std::size_t>(target_index)];
            if (rehit > 0 || target.is_dead()
                || !data::hitbox_overlaps(active_projectile, target.body())) {
                continue;
            }

            if (target.counter_active() && target.consume_counter()) {
                const int owner = projectile.owner_index;
                if (owner >= 0 && owner < kFighterCount
                    && !fighters_[owner]->is_dead()) {
                    fighters_[owner]->stun_for(combat::kCounterAttackerStunTicks);
                }
                target.add_surge(combat::kCounterSurgeGain);
                projectile = ProjectileState{};
                handled = true;
                break;
            }

            if (target.reflector_active()) {
                if (projectile.reflect_count >= combat::kMaxProjectileReflects) {
                    projectile = ProjectileState{};
                } else {
                    projectile.owner_index = target_index;
                    projectile.velocity.x = -projectile.velocity.x;
                    projectile.velocity.y = -projectile.velocity.y;
                    projectile.angle = (projectile.angle + 180) % 360;
                    ++projectile.reflect_count;
                    projectile.rehit_ticks[static_cast<std::size_t>(target_index)] = 3;
                    target.add_surge(combat::kCounterSurgeGain / 2);
                }
                handled = true;
                break;
            }

            const math::SinCos projectile_direction =
                math::sin_cos_degrees(projectile.angle);
            const double damage_after_hit = static_cast<double>(
                target.damage_percent() + projectile.damage);
            const double damage_growth = static_cast<double>(projectile.knockback_scale)
                * damage_after_hit / static_cast<double>(combat::kKnockbackDamageDivisor);
            const double knockback = (static_cast<double>(projectile.base_knockback)
                                      + damage_growth)
                * (100.0 / static_cast<double>(target.profile().weight));
            const Vec2 launch{
                projectile_direction.cos * knockback,
                -projectile_direction.sin * knockback
            };
            const Fighter::HitOutcome outcome = target.receive_hit(
                projectile.damage, launch, projectile.hitstun,
                projectile.velocity.x >= 0.0 ? 1 : -1);

            if (outcome == Fighter::HitOutcome::Ignored
                || outcome == Fighter::HitOutcome::Dodged) {
                continue;
            }

            rehit = 15;
            const Vec2 center = aabb_center(projectile.bounds);
            last_hit_ = HitEvent{static_cast<float>(center.x),
                                 static_cast<float>(center.y), true};
            hit_spark_age_ = combat::kHitSparkFrames;
            if (outcome == Fighter::HitOutcome::Hit)
                hit_stop_frames_ = combat::kHitStopFrames;

            const int owner = projectile.owner_index;
            if (owner >= 0 && owner < kFighterCount
                && outcome == Fighter::HitOutcome::Hit) {
                fighters_[owner]->add_surge(
                    projectile.damage * combat::kSurgeGainPerDamageDealt);
            }
            if (!projectile.piercing) {
                projectile = ProjectileState{};
            } else {
                --projectile.hp;
                if (projectile.hp <= 0) projectile = ProjectileState{};
            }
            handled = true;
            break;
        }
        if (handled || !projectile.active) continue;
        if (--projectile.ticks_remaining <= 0)
            projectile = ProjectileState{};
    }

    // Projectile-vs-projectile clashes at their post-movement bounds.
    const auto projectile_overlap = [](const Aabb& a, const Aabb& b) {
        return a.x < b.x + b.w && a.x + a.w > b.x
            && a.y < b.y + b.h && a.y + a.h > b.y;
    };
    for (std::size_t i = 0; i < projectiles_.size(); ++i) {
        ProjectileState& a = projectiles_[i];
        if (!a.active) continue;
        for (std::size_t j = i + 1; j < projectiles_.size(); ++j) {
            ProjectileState& b = projectiles_[j];
            if (!b.active || a.owner_index == b.owner_index
                || !projectile_overlap(a.bounds, b.bounds)) continue;
            if (a.priority > b.priority) {
                if (--b.hp <= 0) b = ProjectileState{};
            } else if (b.priority > a.priority) {
                if (--a.hp <= 0) a = ProjectileState{};
            } else {
                if (--a.hp <= 0) a = ProjectileState{};
                if (--b.hp <= 0) b = ProjectileState{};
            }
        }
    }

    // 3) Gather every attack that was active at the start of hit resolution
    // before applying any hit. Without this two-phase pass, fighter 0 could
    // stun fighter 1 and erase its already-active hitbox before fighter 1's
    // turn, making trades depend on player index rather than the simulation.
    struct PendingAttack {
        bool active{false};
        AttackId move{AttackId::None};
        int facing{1};
        bool surge_active{false};
        int heat_percent{100};
        int heat_stacks{0};
        double staleness_multiplier{1.0};
        std::vector<data::ActiveHitbox> hitboxes;
    };
    std::array<PendingAttack, kFighterCount> pending_attacks{};
    std::array<int, kFighterCount> damage_at_tick_start{};
    for (int i = 0; i < kFighterCount; ++i) {
        damage_at_tick_start[static_cast<std::size_t>(i)] =
            fighters_[i]->damage_percent();
    }

    for (int a = 0; a < kFighterCount; ++a) {
        Fighter& attacker = *fighters_[a];
        if (attacker.state() != Fighter::State::Attacking) continue;

        PendingAttack& pending = pending_attacks[static_cast<std::size_t>(a)];
        pending.move = attacker.current_attack_id();
        pending.facing = attacker.facing();
        pending.surge_active = attacker.surge_active();
        pending.heat_percent = attacker.special_heat_percent();
        pending.staleness_multiplier = attacker.current_swing_staleness_multiplier();
        pending.heat_stacks = attacker.fighter_id() == FighterId::KaelenAshforge
            && (pending.move == AttackId::NeutralSpecial
                || pending.move == AttackId::SideSpecial
                || pending.move == AttackId::UpSpecial
                || pending.move == AttackId::DownSpecial)
            ? attacker.special_heat_snapshot() : attacker.forge_heat();

        // Any move may author one persistent trap recipe. This runs outside
        // fighter-specific hitbox hooks so content-authored traps work for
        // future fighters and moves without another Match special-case.
        if (move_catalog_loaded_) {
            const data::MoveDefinition* authored =
                find_move_for_slot(a, pending.move);
            if (authored != nullptr && authored->has_trap
                && attacker.attack_frame() == authored->trap.spawn_tick
                && pending.heat_stacks >= authored->trap.min_heat) {
                const data::TrapDefinition& recipe = authored->trap;
                const Aabb& body = attacker.body();
                const Aabb bounds{
                    body.x + (pending.facing > 0 ? recipe.offset_x
                        : body.w - recipe.offset_x - recipe.size_x),
                    body.y + recipe.offset_y, recipe.size_x, recipe.size_y
                };
                if (spawn_trap(a, bounds, recipe.damage, recipe.angle,
                               recipe.base_knockback, recipe.knockback_scale,
                               recipe.hitstun, recipe.lifetime_ticks,
                               recipe.arm_delay_ticks, recipe.rehit_ticks,
                               recipe.max_per_owner, recipe.target_mask,
                               recipe.die_with_owner) >= 0
                    && attacker.fighter_id() == FighterId::KaelenAshforge
                    && pending.move == AttackId::NeutralSpecial) {
                    attacker.mark_ember_ring_spawned();
                }
            }
        }
        // Move data may author one moving projectile. Spawn it at the exact
        // authored attack tick; its value-only state is handled by the normal
        // bounded pool, collision, ownership, snapshot and replay paths.
        if (move_catalog_loaded_) {
            const data::MoveDefinition* authored =
                find_move_for_slot(a, pending.move);
            if (authored != nullptr && authored->has_projectile
                && attacker.attack_frame() == authored->projectile.spawn_tick
                && pending.heat_stacks >= authored->projectile.min_heat) {
                const data::ProjectileDefinition& recipe = authored->projectile;
                const Aabb& body = attacker.body();
                const Aabb bounds{
                    body.x + (pending.facing > 0 ? recipe.offset_x
                        : body.w - recipe.offset_x - recipe.size_x),
                    body.y + recipe.offset_y, recipe.size_x, recipe.size_y
                };
                const Vec2 velocity{
                    static_cast<double>(recipe.velocity_x * pending.facing),
                    static_cast<double>(recipe.velocity_y)
                };
                (void)spawn_projectile(a, bounds, velocity, recipe.damage,
                    recipe.angle, recipe.base_knockback, recipe.knockback_scale,
                    recipe.hitstun, recipe.lifetime_ticks, recipe.priority,
                    recipe.hp, recipe.die_with_owner, recipe.piercing);
            }
        }

        if (attacker.fighter_id() == FighterId::TorgaStonehide
            && pending.move == AttackId::SideSpecial) {
            // Boulder Charge is a heavy armored shoulder rush. Its own
            // hurtbox collision logic in Fighter stops it at walls/ledges.
            if (attacker.attack_frame() >= 6 && attacker.attack_frame() <= 13) {
                const Aabb& body = attacker.body();
                data::ActiveHitbox boulder{};
                boulder.shape = data::HitboxShape::Aabb;
                boulder.bounds = Aabb{
                    attacker.facing() > 0 ? body.x + body.w - 4.0f : body.x - 60.0f,
                    body.y + 8.0f, 64.0f, 48.0f
                };
                boulder.damage = 12;
                boulder.angle = 25;
                boulder.base_knockback = 9;
                boulder.knockback_scale = 8;
                boulder.hitstun = 20;
                boulder.group = 0;
                pending.hitboxes.push_back(boulder);
            }
        } else if (attacker.fighter_id() == FighterId::TorgaStonehide
                   && pending.move == AttackId::UpSpecial) {
            // Rockfall Leap is a short vertical recovery. The impact becomes
            // active only on descent; landing creates a broad ground slam.
            if (attacker.attack_frame() >= 12 && attacker.attack_frame() <= 30
                && attacker.velocity().y >= 0.0) {
                const Aabb& body = attacker.body();
                data::ActiveHitbox rockfall{};
                rockfall.shape = data::HitboxShape::Aabb;
                if (attacker.is_grounded()) {
                    rockfall.bounds = Aabb{
                        body.x - 16.0f, body.y + body.h - 20.0f, 80.0f, 20.0f
                    };
                    rockfall.damage = 10;
                    rockfall.angle = 78;
                    rockfall.base_knockback = 8;
                    rockfall.knockback_scale = 7;
                    rockfall.hitstun = 18;
                } else {
                    rockfall.bounds = Aabb{
                        body.x + 6.0f, body.y + body.h - 4.0f, 36.0f, 22.0f
                    };
                    rockfall.damage = 5;
                    rockfall.angle = 285;
                    rockfall.base_knockback = 4;
                    rockfall.knockback_scale = 4;
                    rockfall.hitstun = 12;
                }
                rockfall.group = 0;
                pending.hitboxes.push_back(rockfall);
            }
        } else if (attacker.fighter_id() == FighterId::TorgaStonehide
                   && pending.move == AttackId::DownSpecial) {
            // Quake Stomp is strongest when Torga is grounded; the airborne
            // dive is a smaller anti-air/landing option rather than a full ring.
            if (attacker.attack_frame() >= 14 && attacker.attack_frame() <= 18) {
                const Aabb& body = attacker.body();
                data::ActiveHitbox quake{};
                quake.shape = data::HitboxShape::Aabb;
                if (attacker.is_grounded()) {
                    quake.bounds = Aabb{
                        body.x - 24.0f, body.y + body.h - 22.0f, 96.0f, 22.0f
                    };
                    quake.damage = 11;
                    quake.angle = 82;
                    quake.base_knockback = 9;
                    quake.knockback_scale = 7;
                    quake.hitstun = 20;
                } else {
                    quake.bounds = Aabb{
                        body.x + 4.0f, body.y + body.h - 8.0f, 40.0f, 24.0f
                    };
                    quake.damage = 4;
                    quake.angle = 285;
                    quake.base_knockback = 3;
                    quake.knockback_scale = 3;
                    quake.hitstun = 10;
                }
                quake.group = 0;
                pending.hitboxes.push_back(quake);
            }
        } else if (attacker.fighter_id() == FighterId::TorgaStonehide
                   && pending.move == AttackId::NeutralSpecial) {
            // Stone Guard has no hitbox while it is charging. On release it
            // emits a three-tick forward shove whose power scales with charge.
            if (attacker.stone_guard_released()
                && attacker.attack_frame() >= 1 && attacker.attack_frame() <= 3) {
                const Aabb& body = attacker.body();
                const int charge = attacker.stone_guard_charge_ticks();
                data::ActiveHitbox shove{};
                shove.shape = data::HitboxShape::Aabb;
                shove.bounds = Aabb{
                    static_cast<float>(attacker.facing() > 0
                        ? body.x + body.w - 4.0f : body.x - 64.0f),
                    body.y + 10.0f, 68.0f, 44.0f
                };
                shove.damage = std::min(12, 6 + charge / 10);
                shove.angle = 24;
                shove.base_knockback = 7 + charge / 12;
                shove.knockback_scale = 6;
                shove.hitstun = 18;
                shove.group = 0;
                pending.hitboxes.push_back(shove);
            }
        } else if (attacker.fighter_id() == FighterId::KaelenAshforge
                   && pending.move == AttackId::DownSpecial) {
            // Ground Slam is a two-stage move. During descent it has a small
            // downward blade hit (group 0); the first grounded tick in the
            // extended active window produces a wider shockwave (group 1).
            if (attacker.attack_frame() >= 14 && attacker.attack_frame() <= 30
                && attacker.velocity().y >= 0.0) {
                const Aabb& body = attacker.body();
                data::ActiveHitbox slam{};
                slam.shape = data::HitboxShape::Aabb;
                if (attacker.is_grounded()) {
                    slam.bounds = Aabb{
                        body.x - 24.0f, body.y + body.h - 22.0f, 96.0f, 22.0f
                    };
                    slam.damage = 11;
                    slam.angle = 82;
                    slam.base_knockback = 9;
                    slam.knockback_scale = 9;
                    slam.hitstun = 22;
                    slam.group = 1;
                } else {
                    slam.bounds = Aabb{
                        body.x + 6.0f, body.y + body.h - 5.0f, 36.0f, 24.0f
                    };
                    slam.damage = 5;
                    slam.angle = 285;
                    slam.base_knockback = 4;
                    slam.knockback_scale = 4;
                    slam.hitstun = 12;
                    slam.group = 0;
                }
                pending.hitboxes.push_back(slam);
            }
        } else if (attacker.fighter_id() == FighterId::KaelenAshforge
                   && pending.move == AttackId::NeutralSpecial) {
            // Ember Burst is charged while held. The released radial blast
            // grows with charge time; the Forge Heat snapshot scales its
            // damage and knockback in apply_attack().
            if (attacker.ember_burst_released()
                && attacker.attack_frame() >= 1 && attacker.attack_frame() <= 3) {
                const Aabb& body = attacker.body();
                const int charge = attacker.ember_burst_charge_ticks();
                data::ActiveHitbox burst{};
                burst.shape = data::HitboxShape::Aabb;
                burst.bounds = Aabb{body.x - 20.0f, body.y - 6.0f, 88.0f, 76.0f};
                burst.damage = std::min(13, 8 + charge / 8);
                burst.angle = 45;
                burst.base_knockback = 7 + charge / 10;
                burst.knockback_scale = 7;
                burst.hitstun = 18;
                burst.group = 0;
                pending.hitboxes.push_back(burst);

            }
        } else {
            const data::MoveDefinition* move = move_catalog_loaded_
                ? find_move_for_slot(a, pending.move) : nullptr;
            if (move != nullptr) {
                pending.hitboxes = data::hitboxes_at_tick(
                    *move, attacker.attack_frame(), attacker.body(), pending.facing,
                    pending.heat_stacks);
                if (attacker.fighter_id() == FighterId::KaelenAshforge
                    && pending.move == AttackId::SideSpecial
                    && attacker.flare_followup_active_ticks() > 0
                    && !attacker.has_hit_group(1)) {
                    const Aabb& body = attacker.body();
                    data::ActiveHitbox followup{};
                    followup.shape = data::HitboxShape::Aabb;
                    followup.bounds = Aabb{
                        pending.facing > 0 ? body.x + body.w - 2.0f : body.x - 42.0f,
                        body.y + 10.0f, 44.0f, 34.0f
                    };
                    followup.damage = 5;
                    followup.angle = 34;
                    followup.base_knockback = 5;
                    followup.knockback_scale = 4;
                    followup.hitstun = 14;
                    followup.group = 1;
                    pending.hitboxes.push_back(followup);

                    // The follow-up leaves a short-lived ember patch using
                    // the shared trap lifecycle and bounded owner limit.
                    if (attacker.flare_followup_active_ticks() == 3) {
                        const Aabb trail_bounds{
                            pending.facing > 0 ? body.x - 16.0f
                                               : body.x + body.w - 32.0f,
                            body.y + body.h - 12.0f, 48.0f, 12.0f
                        };
                        (void)spawn_trap(a, trail_bounds, 2, 70, 2, 2, 8,
                                         18, 0, 18, 1, 3, false);
                    }
                }
            } else {
                const Aabb legacy = attacker.active_hitbox();
                if (legacy.w > 0.0f && legacy.h > 0.0f) {
                    data::ActiveHitbox fallback{};
                    fallback.shape = data::HitboxShape::Aabb;
                    fallback.bounds = legacy;
                    const Attack& attack = get_attack(pending.move);
                    fallback.damage = attack.damage;
                    fallback.angle = static_cast<int>(std::lround(
                        std::atan2(-attack.knockback_angle_y, attack.knockback_angle_x)
                        * 180.0 / 3.14159265358979323846));
                    fallback.base_knockback = attack.base_knockback;
                    fallback.knockback_scale = 0;
                    fallback.hitstun = attack.hitstun_frames;
                    pending.hitboxes.push_back(fallback);
                }
            }
        }
        std::vector<data::ActiveHitbox> unconsumed_hitboxes;
        unconsumed_hitboxes.reserve(pending.hitboxes.size());
        for (const data::ActiveHitbox& hitbox : pending.hitboxes) {
            if (!attacker.has_hit_group(hitbox.group))
                unconsumed_hitboxes.push_back(hitbox);
        }
        pending.hitboxes = std::move(unconsumed_hitboxes);
        pending.active = !pending.hitboxes.empty();
    }

    // Resolve direct hitbox clashes before hurtbox contacts. A nine-point
    // damage advantage wins priority; otherwise both swings are cancelled
    // into the ten-tick clank recovery. If the boxes only touch the opposing
    // hurtboxes without colliding with each other, the attacks may trade.
    PendingAttack& p0 = pending_attacks[0];
    PendingAttack& p1 = pending_attacks[1];
    if (p0.active && p1.active) {
        data::ClashOutcome clash = data::ClashOutcome::NoClash;
        for (const data::ActiveHitbox& h0 : p0.hitboxes) {
            for (const data::ActiveHitbox& h1 : p1.hitboxes) {
                clash = data::resolve_hitbox_clash(
                    h0, h1, combat::kClankPriorityThreshold);
                if (clash != data::ClashOutcome::NoClash) break;
            }
            if (clash != data::ClashOutcome::NoClash) break;
        }

        switch (clash) {
            case data::ClashOutcome::FighterAWins:
                fighters_[1]->stun_for(combat::kClankRecoveryTicks);
                p1.active = false;
                break;
            case data::ClashOutcome::FighterBWins:
                fighters_[0]->stun_for(combat::kClankRecoveryTicks);
                p0.active = false;
                break;
            case data::ClashOutcome::MutualClank:
                fighters_[0]->stun_for(combat::kClankRecoveryTicks);
                fighters_[1]->stun_for(combat::kClankRecoveryTicks);
                p0.active = false;
                p1.active = false;
                break;
            case data::ClashOutcome::NoClash:
                break;
        }
    }

    for (int a = 0; a < kFighterCount; ++a) {
        PendingAttack& pending = pending_attacks[static_cast<std::size_t>(a)];
        if (!pending.active) continue;
        const int d = (a == 0) ? 1 : 0;
        Fighter& attacker = *fighters_[a];
        Fighter& target = *fighters_[d];
        if (target.is_dead()) continue;

        std::array<bool, 256> groups_resolved_this_tick{};
        for (const data::ActiveHitbox& active : pending.hitboxes) {
            if (active.group < 0 || active.group > 255) continue;
            const std::size_t group_index = static_cast<std::size_t>(active.group);
            if (groups_resolved_this_tick[group_index]
                || attacker.has_hit_group(active.group)
                || !data::hitbox_overlaps(active, target.body())) {
                continue;
            }
            groups_resolved_this_tick[group_index] = true;

            const Fighter::HitOutcome outcome = apply_attack(
                attacker, target, active, pending.move, active.group,
                pending.facing, pending.surge_active, pending.heat_percent,
                pending.staleness_multiplier,
                damage_at_tick_start[static_cast<std::size_t>(d)]);
            const bool defensive_interrupt =
                outcome == Fighter::HitOutcome::Countered
                || outcome == Fighter::HitOutcome::Parried;
            if (outcome != Fighter::HitOutcome::Ignored) {
                // Parry/Counter are real contact events too: register the
                // feedback marker before cancelling the remaining groups.
                const Vec2 center = aabb_center(active.bounds);
                last_hit_ = HitEvent{static_cast<float>(center.x),
                                     static_cast<float>(center.y), true};
                hit_spark_age_ = combat::kHitSparkFrames;
                if (outcome == Fighter::HitOutcome::Hit)
                    hit_stop_frames_ = combat::kHitStopFrames;
            }
            if (defensive_interrupt) break;
        }
    }

    // 3.5) Resolve P3 grab follow-ups after both fighters have advanced.
    // Jab while the target is held is a pummel. Strong or Special releases a
    // directional throw. The captured target timer expires naturally if the
    // attacker does not choose a follow-up in time.
    for (int attacker_index = 0; attacker_index < kFighterCount; ++attacker_index) {
        const int target_index = (attacker_index == 0) ? 1 : 0;
        Fighter& attacker = *fighters_[attacker_index];
        Fighter& target = *fighters_[target_index];
        if (attacker.state() != Fighter::State::Attacking
            || attacker.current_attack_id() != AttackId::Grab
            || !attacker.attack_has_hit()) {
            continue;
        }

        if (!target.is_grabbed()
            || target.grabbed_by_player() != attacker_index) {
            attacker.finish_grab_attack();
            continue;
        }

        const CombatIntent& combat_intent =
            tick_combat_intents[static_cast<std::size_t>(attacker_index)];
        const PlayerIntent& motion_intent =
            tick_motion_intents[static_cast<std::size_t>(attacker_index)];

        if (combat_intent.jab_pressed) {
            target.apply_grab_pummel(combat::kGrabPummelDamage);
        }

        if (combat_intent.ftilt_pressed || combat_intent.special_pressed) {
            const bool up = motion_intent.up_held && !motion_intent.fast_fall_held;
            const bool down = motion_intent.fast_fall_held && !motion_intent.up_held;
            const bool right = motion_intent.move_right && !motion_intent.move_left;
            const bool left = motion_intent.move_left && !motion_intent.move_right;
            const bool forward = attacker.facing() > 0 ? right : left;
            const bool backward = attacker.facing() > 0 ? left : right;

            const int charge_bonus = std::clamp(
                (combat::kGrabHoldMaxTicks - target.grab_hold_ticks()) / 10, 0, 4);
            const int throw_damage = combat::kGrabThrowDamage + charge_bonus;
            const double weight_scale =
                100.0 / static_cast<double>(target.profile().weight);
            const double throw_power =
                (12.0 + static_cast<double>(target.damage_percent()) * 0.03)
                * weight_scale;

            Vec2 throw_velocity{};
            if (up) {
                throw_velocity = Vec2{0.0, -throw_power * 1.25};
            } else if (down) {
                throw_velocity = Vec2{static_cast<double>(attacker.facing())
                                          * throw_power * 0.20,
                                      throw_power * 0.85};
            } else if (backward) {
                throw_velocity = Vec2{-static_cast<double>(attacker.facing())
                                          * throw_power,
                                      -throw_power * 0.15};
            } else {
                // Neutral defaults to a forward throw.
                (void)forward;
                throw_velocity = Vec2{static_cast<double>(attacker.facing())
                                          * throw_power,
                                      -throw_power * 0.45};
            }

            if (target.apply_grab_throw(throw_damage, throw_velocity,
                                        combat::kGrabThrowHitstun)) {
                attacker.finish_grab_attack();
                attacker.add_surge(throw_damage * combat::kSurgeGainPerDamageDealt);
            }
            continue;
        }

        if (!target.is_grabbed()) attacker.finish_grab_attack();
    }

    // 4) Respawn tick: when a fighter's timer reaches 0, respawn them and
    //    apply the post-respawn invulnerability window. Skipped once the
    //    fighter's stocks have hit 0 - they stay off-stage and the match
    //    ends.
    for (int i = 0; i < kFighterCount; ++i) {
        if (died_this_tick[static_cast<std::size_t>(i)]) continue;
        if (respawn_timer_[i] < 0) continue;
        if (--respawn_timer_[i] <= 0) {
            respawn_timer_[i] = -1;
            fighters_[i]->respawn(arena_);
            fighters_[i]->set_respawn_invuln_ticks(
                combat::kRespawnInvulnTicks);
        }
    }

    // 5) Match-end check: when at least one fighter has 0 stocks, the
    //    match is over.
    bool any_out = false;
    for (int i = 0; i < kFighterCount; ++i) {
        if (fighters_[i]->stocks() <= 0) {
            any_out = true;
            break;
        }
    }
    if (any_out) {
        phase_           = Phase::MatchOver;
        ko_banner_ticks_ = 0;
        // M6-C: arm the post-KO shake. The actual offset is set
        // immediately to a fresh random value at full magnitude, then
        // ticked at the top of subsequent updates. We initialize the
        // offset here so the very first frame the renderer reads (this
        // same frame, via App::render) shows a meaningful shake rather
        // than the zero default.
        ko_shake_frames_ = combat::kKoShakeFrames;
        const float mag = combat::kKoShakeMagnitude;
        ko_shake_offset_x_ = shake_offset_1d(mag, shake_rng_state_);
        ko_shake_offset_y_ = shake_offset_1d(mag, shake_rng_state_);
    }

    // 6) Hit-spark aging (the normal, non-frozen tick). The shake is
    // ticked at the top of update so the post-KO frame doesn't both
    // arm and decay it.
    if (hit_spark_age_ > 0) --hit_spark_age_;
}

void Match::render(Renderer& renderer, bool show_hitbox_debug) const {
    arena_.render(renderer);
    for (int i = 0; i < kFighterCount; ++i) {
        fighters_[i]->render(renderer, live_ticks_);
    }

    if (show_hitbox_debug) {
        // Hurtboxes are the exact fighter AABBs passed to the combat resolver.
        const config::Color hurtbox_ink{245, 245, 250, 255};
        const config::Color p1_hitbox_ink{255, 92, 78, 255};
        const config::Color p2_hitbox_ink{80, 190, 255, 255};
        const config::Color trap_ink{255, 220, 86, 255};
        const config::Color projectile_ink{220, 132, 255, 255};

        for (int slot = 0; slot < kFighterCount; ++slot) {
            const Fighter& fighter = *fighters_[slot];
            if (fighter.is_dead()) continue;

            const Aabb& hurtbox = fighter.body();
            renderer.draw_rect_outline(
                {hurtbox.x, hurtbox.y, hurtbox.w, hurtbox.h}, hurtbox_ink);

            if (fighter.state() != Fighter::State::Attacking) continue;
            const data::MoveDefinition* move =
                find_move_for_slot(slot, fighter.current_attack_id());
            if (move == nullptr) continue;

            const AttackId attack_id = fighter.current_attack_id();
            const bool kaelen_heat_move =
                fighter.fighter_id() == FighterId::KaelenAshforge
                && (attack_id == AttackId::NeutralSpecial
                    || attack_id == AttackId::SideSpecial
                    || attack_id == AttackId::UpSpecial
                    || attack_id == AttackId::DownSpecial);
            const int available_heat = kaelen_heat_move
                ? fighter.special_heat_snapshot() : fighter.forge_heat();
            const auto hitboxes = data::hitboxes_at_tick(
                *move, fighter.attack_frame(), hurtbox, fighter.facing(),
                available_heat);
            const config::Color ink = slot == 0
                ? p1_hitbox_ink : p2_hitbox_ink;

            for (const data::ActiveHitbox& hitbox : hitboxes) {
                const Renderer::Rect bounds{
                    hitbox.bounds.x, hitbox.bounds.y,
                    hitbox.bounds.w, hitbox.bounds.h};
                if (hitbox.shape == data::HitboxShape::Circle) {
                    renderer.draw_circle_outline(bounds, ink);
                } else {
                    renderer.draw_rect_outline(bounds, ink);
                }
            }
        }

        // Persistent traps and moving projectiles use their authoritative
        // current Match-state bounds, not a second debug-only approximation.
        for (const TrapState& trap : traps_) {
            if (trap.active) {
                renderer.draw_rect_outline(
                    {trap.bounds.x, trap.bounds.y, trap.bounds.w, trap.bounds.h},
                    trap_ink);
            }
        }
        for (const ProjectileState& projectile : projectiles_) {
            if (projectile.active) {
                renderer.draw_rect_outline(
                    {projectile.bounds.x, projectile.bounds.y,
                     projectile.bounds.w, projectile.bounds.h},
                    projectile_ink);
            }
        }
    }

    // M5 HUD: per-fighter damage-floats above their heads, then the
    // M5 HUD: per-fighter damage-floats above their heads, then the
    // fighter cards in the top corners.
    for (int i = 0; i < kFighterCount; ++i) {
        ui::Hud::draw_damage_floats(renderer, *fighters_[i]);
    }
    ui::Hud::draw_fighter_card(renderer, *fighters_[0], 0);
    ui::Hud::draw_fighter_card(renderer, *fighters_[1], 1);

    // Hit-spark overlay.
    if (hit_spark_age_ > 0 && last_hit_.valid) {
        ui::Hud::draw_hit_spark(renderer, last_hit_.x, last_hit_.y,
                                hit_spark_age_);
    }

    // P15: intro banner is drawn after the hit-spark so it sits
    // on top. draw_intro_banner() is a no-op once the intro is
    // over, so we can call it unconditionally here.
    ui::Hud::draw_intro_banner(renderer, *this);

    // KO banner last so it sits on top of everything else.
    ui::Hud::draw_ko_banner(renderer, *this, *fighters_[0], *fighters_[1]);
}

const Fighter& Match::fighter(int index) const {
    return *fighters_[index];
}

// --------------------------------------------------------------------
// M11: simulation-state fingerprint. This folds exact floating-point bits,
// every fighter resource/timer that can affect later ticks, AI runtime and
// tuning state, training playback, and match-flow timers. It is a desync
// diagnostic for identical builds/configurations; it does not promise
// cross-platform floating-point determinism.
// --------------------------------------------------------------------
Match::Snapshot Match::capture_state() const {
    Snapshot snapshot{};
    snapshot.version = 17;
    snapshot.move_content_hash = move_catalog_loaded_ ? move_catalog_.content_hash : 0;
    for (int slot = 0; slot < kFighterCount; ++slot) {
        snapshot.fighter_move_content_hash[static_cast<std::size_t>(slot)] =
            fighter_move_hash_for_slot(slot);
    }
    snapshot.arena_id = arena_id_;
    snapshot.traps = traps_;
    snapshot.projectiles = projectiles_;
    for (int i = 0; i < kFighterCount; ++i) {
        snapshot.fighters[static_cast<std::size_t>(i)] = fighters_[i]->capture_state();
        snapshot.has_ai[static_cast<std::size_t>(i)] = ai_[i] != nullptr;
        if (ai_[i]) {
            snapshot.ai[static_cast<std::size_t>(i)] = ai_[i]->capture();
        }
    }
    snapshot.training = training_recorder_.capture();
    snapshot.respawn_timer = respawn_timer_;
    snapshot.ko_banner_ticks = ko_banner_ticks_;
    snapshot.phase = phase_;
    snapshot.last_hit_x = last_hit_.x;
    snapshot.last_hit_y = last_hit_.y;
    snapshot.last_hit_valid = last_hit_.valid;
    snapshot.hit_spark_age = hit_spark_age_;
    snapshot.match_startup_ticks = match_startup_ticks_;
    snapshot.intro_banner_state = intro_banner_state_;
    snapshot.live_ticks = live_ticks_;
    snapshot.hit_stop_frames = hit_stop_frames_;
    snapshot.ko_shake_frames = ko_shake_frames_;
    snapshot.ko_shake_offset_x = ko_shake_offset_x_;
    snapshot.ko_shake_offset_y = ko_shake_offset_y_;
    snapshot.shake_rng_state = shake_rng_state_;
    return snapshot;
}

bool Match::restore_state(const Snapshot& snapshot) {
    if (snapshot.version != 17
        || snapshot.move_content_hash != (move_catalog_loaded_ ? move_catalog_.content_hash : 0)
        || static_cast<int>(snapshot.arena_id) < static_cast<int>(Arena::Id::TrainingRing)
        || static_cast<int>(snapshot.arena_id) > static_cast<int>(Arena::Id::SkyTemple)
        || static_cast<int>(snapshot.phase) < static_cast<int>(Phase::Fighting)
        || static_cast<int>(snapshot.phase) > static_cast<int>(Phase::MatchOver)
        || !std::isfinite(snapshot.last_hit_x) || !std::isfinite(snapshot.last_hit_y)
        || !std::isfinite(snapshot.ko_shake_offset_x)
        || !std::isfinite(snapshot.ko_shake_offset_y)
        || snapshot.ko_banner_ticks < 0 || snapshot.hit_spark_age < 0
        || snapshot.match_startup_ticks < 0
        || snapshot.intro_banner_state < 0 || snapshot.intro_banner_state > 2
        || snapshot.live_ticks < 0 || snapshot.hit_stop_frames < 0
        || snapshot.ko_shake_frames < 0) {
        return false;
    }
    for (int timer : snapshot.respawn_timer) {
        if (timer < -1) return false;
    }
    for (const TrapState& trap : snapshot.traps) {
        if (!trap.active) {
            if (trap.owner_index != -1) return false;
            continue;
        }
        if (trap.owner_index < 0 || trap.owner_index >= kFighterCount
            || !std::isfinite(trap.bounds.x) || !std::isfinite(trap.bounds.y)
            || !std::isfinite(trap.bounds.w) || !std::isfinite(trap.bounds.h)
            || trap.bounds.w <= 0.0f || trap.bounds.h <= 0.0f
            || trap.damage <= 0 || trap.damage > 60 || trap.angle < 0 || trap.angle >= 360
            || trap.base_knockback < 0 || trap.base_knockback > 300
            || trap.knockback_scale < 0 || trap.knockback_scale > 100
            || trap.hitstun < 0 || trap.hitstun > 180
            || trap.ticks_remaining <= 0 || trap.ticks_remaining > 300
            || trap.arm_delay_ticks < 0 || trap.arm_delay_ticks > 300
            || trap.rehit_cooldown_ticks <= 0 || trap.rehit_cooldown_ticks > 300
            || trap.max_per_owner < 1 || trap.max_per_owner > static_cast<int>(kMaxTraps)
            || trap.target_mask < 1 || trap.target_mask > 3) {
            return false;
        }
        for (int rehit : trap.rehit_ticks) {
            if (rehit < 0 || rehit > 300) return false;
        }
    }

    for (const ProjectileState& projectile : snapshot.projectiles) {
        if (!projectile.active) {
            if (projectile.owner_index != -1) return false;
            continue;
        }
        if (projectile.owner_index < 0 || projectile.owner_index >= kFighterCount
            || !std::isfinite(projectile.bounds.x) || !std::isfinite(projectile.bounds.y)
            || !std::isfinite(projectile.bounds.w) || !std::isfinite(projectile.bounds.h)
            || projectile.bounds.w <= 0.0f || projectile.bounds.h <= 0.0f
            || !std::isfinite(projectile.velocity.x)
            || !std::isfinite(projectile.velocity.y)
            || (projectile.velocity.x == 0.0 && projectile.velocity.y == 0.0)
            || projectile.damage <= 0 || projectile.damage > 100
            || projectile.angle < 0 || projectile.angle >= 360
            || projectile.base_knockback < 0 || projectile.knockback_scale < 0
            || projectile.hitstun < 0 || projectile.priority < 0
            || projectile.priority > 1000 || projectile.hp <= 0 || projectile.hp > 100
            || projectile.ticks_remaining <= 0
            || projectile.ticks_remaining > combat::kProjectileMaxLifetimeTicks
            || projectile.reflect_count < 0
            || projectile.reflect_count > combat::kMaxProjectileReflects) {
            return false;
        }
        for (int rehit : projectile.rehit_ticks) {
            if (rehit < 0 || rehit > combat::kProjectileMaxLifetimeTicks) return false;
        }
    }

    // Validate and build all replacement objects before changing the live
    // match. An invalid snapshot therefore leaves the current simulation intact.
    Arena candidate_arena;
    candidate_arena.reset(snapshot.arena_id);

    std::array<std::unique_ptr<Fighter>, kFighterCount> candidate_fighters{};
    std::array<std::unique_ptr<AiController>, kFighterCount> candidate_ai{};
    for (int i = 0; i < kFighterCount; ++i) {
        const Fighter::Snapshot& fighter_snapshot =
            snapshot.fighters[static_cast<std::size_t>(i)];
        if (static_cast<int>(fighter_snapshot.fighter_id)
                < static_cast<int>(FighterId::KaelenAshforge)
            || static_cast<int>(fighter_snapshot.fighter_id)
                > static_cast<int>(FighterId::TorgaStonehide)
            || snapshot.fighter_move_content_hash[static_cast<std::size_t>(i)]
                != fighter_move_hash_for_id(fighter_snapshot.fighter_id)) {
            return false;
        }
        candidate_fighters[static_cast<std::size_t>(i)] =
            std::make_unique<Fighter>(i, candidate_arena, fighter_snapshot.fighter_id);
        if (!candidate_fighters[static_cast<std::size_t>(i)]->restore_state(
                snapshot.fighters[static_cast<std::size_t>(i)])) {
            return false;
        }
        if (snapshot.has_ai[static_cast<std::size_t>(i)]) {
            const auto& ai_snapshot = snapshot.ai[static_cast<std::size_t>(i)];
            auto controller = std::make_unique<AiController>(ai_snapshot.difficulty);
            if (!controller->restore(ai_snapshot)) return false;
            candidate_ai[static_cast<std::size_t>(i)] = std::move(controller);
        }
    }
    training::Recorder candidate_training;
    if (!candidate_training.restore(snapshot.training)) return false;

    arena_ = candidate_arena;
    arena_id_ = snapshot.arena_id;
    fighters_ = std::move(candidate_fighters);
    for (int i = 0; i < kFighterCount; ++i)
        fighter_ids_[static_cast<std::size_t>(i)] =
            snapshot.fighters[static_cast<std::size_t>(i)].fighter_id;
    ai_ = std::move(candidate_ai);
    traps_ = snapshot.traps;
    projectiles_ = snapshot.projectiles;
    training_recorder_ = candidate_training;
    respawn_timer_ = snapshot.respawn_timer;
    ko_banner_ticks_ = snapshot.ko_banner_ticks;
    phase_ = snapshot.phase;
    last_hit_ = HitEvent{snapshot.last_hit_x, snapshot.last_hit_y,
                         snapshot.last_hit_valid};
    hit_spark_age_ = snapshot.hit_spark_age;
    match_startup_ticks_ = snapshot.match_startup_ticks;
    intro_banner_state_ = snapshot.intro_banner_state;
    live_ticks_ = snapshot.live_ticks;
    hit_stop_frames_ = snapshot.hit_stop_frames;
    ko_shake_frames_ = snapshot.ko_shake_frames;
    ko_shake_offset_x_ = snapshot.ko_shake_offset_x;
    ko_shake_offset_y_ = snapshot.ko_shake_offset_y;
    shake_rng_state_ = snapshot.shake_rng_state;
    return true;
}

std::uint64_t Match::state_hash() const {
    return state_hash_impl(nullptr);
}

std::array<std::uint64_t, 8> Match::state_hash_sections() const {
    std::array<std::uint64_t, 8> sections{};
    (void)state_hash_impl(&sections);
    return sections;
}

std::uint64_t Match::state_hash_impl(
    std::array<std::uint64_t, 8>* checkpoints) const {
    static_assert(sizeof(float) == sizeof(std::uint32_t));
    static_assert(sizeof(double) == sizeof(std::uint64_t));
    static_assert(std::numeric_limits<float>::is_iec559);
    static_assert(std::numeric_limits<double>::is_iec559);

    // FNV-1a 64-bit. Floating-point values are folded by their exact IEEE-754
    // representation; numeric casts would erase fractional movement and can
    // hide a desync until it becomes visually obvious.
    constexpr std::uint64_t kFnvOffset = 0xcbf29ce484222325ULL;
    constexpr std::uint64_t kFnvPrime  = 0x100000001b3ULL;
    std::uint64_t h = kFnvOffset;

    auto mix32 = [&](std::uint32_t value) {
        for (int byte = 0; byte < 4; ++byte) {
            h ^= (value >> (byte * 8)) & 0xFFu;
            h *= kFnvPrime;
        }
    };
    auto mix64 = [&](std::uint64_t value) {
        mix32(static_cast<std::uint32_t>(value));
        mix32(static_cast<std::uint32_t>(value >> 32));
    };
    auto mix_f32 = [&](float value) {
        mix32(std::bit_cast<std::uint32_t>(value));
    };
    auto mix_f64 = [&](double value) {
        mix64(std::bit_cast<std::uint64_t>(value));
    };
    auto mix_bool = [&](bool value) { mix32(value ? 1u : 0u); };

    // Content identity is simulation-relevant: matching frame state with a
    // different move catalog must not be treated as a replay-equivalent state.
    mix64(move_catalog_loaded_ ? move_catalog_.content_hash : 0);
    for (int slot = 0; slot < kFighterCount; ++slot)
        mix64(fighter_move_hash_for_slot(slot));

    if (checkpoints != nullptr) (*checkpoints)[0] = h;

    // --- Arena data ---
    mix32(static_cast<std::uint32_t>(arena_.id()));
    for (const Platform& platform : arena_.platforms()) {
        mix_f32(platform.aabb.x);
        mix_f32(platform.aabb.y);
        mix_f32(platform.aabb.w);
        mix_f32(platform.aabb.h);
        mix_bool(platform.one_way);
        mix_bool(platform.ledge_grabbable);
    }
    mix_f32(arena_.blast_zone().left);
    mix_f32(arena_.blast_zone().right);
    mix_f32(arena_.blast_zone().top);
    mix_f32(arena_.blast_zone().bottom);
    mix_f32(arena_.spawn_x(0));
    mix_f32(arena_.spawn_x(1));
    mix_f32(arena_.spawn_y());

    if (checkpoints != nullptr) (*checkpoints)[1] = h;

    // --- Persistent trap entities ---
    for (const TrapState& trap : traps_) {
        mix_bool(trap.active);
        mix32(static_cast<std::uint32_t>(trap.owner_index));
        mix_f32(trap.bounds.x);
        mix_f32(trap.bounds.y);
        mix_f32(trap.bounds.w);
        mix_f32(trap.bounds.h);
        mix32(static_cast<std::uint32_t>(trap.damage));
        mix32(static_cast<std::uint32_t>(trap.base_knockback));
        mix32(static_cast<std::uint32_t>(trap.knockback_scale));
        mix32(static_cast<std::uint32_t>(trap.hitstun));
        mix32(static_cast<std::uint32_t>(trap.angle));
        mix32(static_cast<std::uint32_t>(trap.ticks_remaining));
        mix32(static_cast<std::uint32_t>(trap.arm_delay_ticks));
        mix32(static_cast<std::uint32_t>(trap.rehit_cooldown_ticks));
        mix32(static_cast<std::uint32_t>(trap.max_per_owner));
        mix32(static_cast<std::uint32_t>(trap.target_mask));
        mix_bool(trap.die_with_owner);
        for (int rehit : trap.rehit_ticks)
            mix32(static_cast<std::uint32_t>(rehit));
    }

    if (checkpoints != nullptr) (*checkpoints)[2] = h;

    // --- Projectile pool ---
    for (const ProjectileState& projectile : projectiles_) {
        mix_bool(projectile.active);
        mix32(static_cast<std::uint32_t>(projectile.owner_index + 1));
        mix_f32(projectile.bounds.x);
        mix_f32(projectile.bounds.y);
        mix_f32(projectile.bounds.w);
        mix_f32(projectile.bounds.h);
        mix_f64(projectile.velocity.x);
        mix_f64(projectile.velocity.y);
        mix32(static_cast<std::uint32_t>(projectile.damage));
        mix32(static_cast<std::uint32_t>(projectile.angle));
        mix32(static_cast<std::uint32_t>(projectile.base_knockback));
        mix32(static_cast<std::uint32_t>(projectile.knockback_scale));
        mix32(static_cast<std::uint32_t>(projectile.hitstun));
        mix32(static_cast<std::uint32_t>(projectile.priority));
        mix32(static_cast<std::uint32_t>(projectile.hp));
        mix32(static_cast<std::uint32_t>(projectile.ticks_remaining));
        mix32(static_cast<std::uint32_t>(projectile.reflect_count));
        mix_bool(projectile.die_with_owner);
        mix_bool(projectile.piercing);
        for (int rehit : projectile.rehit_ticks)
            mix32(static_cast<std::uint32_t>(rehit));
    }

    if (checkpoints != nullptr) (*checkpoints)[3] = h;

    // --- All fighter state that can affect a later simulation tick ---
    for (int i = 0; i < kFighterCount; ++i) {
        const Fighter& f = *fighters_[i];
        const Aabb& body = f.body();
        mix_f32(body.x);
        mix_f32(body.y);
        mix_f32(body.w);
        mix_f32(body.h);
        mix_f64(f.velocity().x);
        mix_f64(f.velocity().y);
        mix_bool(f.is_grounded());
        mix_bool(f.is_dead());
        mix32(static_cast<std::uint32_t>(f.player_index()));
        mix32(static_cast<std::uint32_t>(f.fighter_id()));
        const Fighter::Snapshot fighter_state = f.capture_state();
        mix32(fighter_state.hooks.forge_heat);
        mix32(fighter_state.hooks.forge_heat_idle_ticks);
        mix32(fighter_state.hooks.special_heat_snapshot);
        mix32(fighter_state.hooks.armor_stamina);
        mix32(fighter_state.hooks.armor_frames);
        mix32(fighter_state.hooks.armor_regen_ticks);
        mix32(fighter_state.hooks.armor_cooldown_ticks);
        mix32(fighter_state.hooks.stone_guard_charging ? 1u : 0u);
        mix32(fighter_state.hooks.stone_guard_released ? 1u : 0u);
        mix32(fighter_state.hooks.stone_guard_charge_ticks);
        mix32(fighter_state.hooks.ember_burst_charging ? 1u : 0u);
        mix32(fighter_state.hooks.ember_burst_released ? 1u : 0u);
        mix32(fighter_state.hooks.ember_burst_charge_ticks);
        mix32(fighter_state.hooks.ember_ring_spawned ? 1u : 0u);
        mix32(fighter_state.hooks.flare_followup_available ? 1u : 0u);
        mix32(fighter_state.hooks.flare_followup_window_ticks);
        mix32(fighter_state.hooks.flare_followup_active_ticks);
        mix32(static_cast<std::uint32_t>(fighter_state.grabbed_by_player + 1));
        mix32(static_cast<std::uint32_t>(fighter_state.grab_hold_ticks));
        mix32(static_cast<std::uint32_t>(fighter_state.grab_pummel_cooldown_ticks));
        mix32(static_cast<std::uint32_t>(fighter_state.counter_frames));
        mix32(static_cast<std::uint32_t>(fighter_state.counter_cooldown_ticks));
        mix32(static_cast<std::uint32_t>(fighter_state.reflector_frames));
        mix32(static_cast<std::uint32_t>(fighter_state.reflector_cooldown_ticks));
        mix32(static_cast<std::uint32_t>(fighter_state.stale_history_count));
        for (const AttackId stale_move : fighter_state.stale_move_history)
            mix32(static_cast<std::uint32_t>(stale_move));
        mix32(fighter_state.staleness_recorded_this_swing ? 1u : 0u);
        mix_f64(fighter_state.staleness_multiplier_for_current_swing);
        for (const std::uint64_t group_mask : fighter_state.hit_groups)
            mix64(group_mask);
        for (const int ticks : fighter_state.hit_group_rehit_ticks)
            mix32(static_cast<std::uint32_t>(ticks));
        mix32(static_cast<std::uint32_t>(f.damage_percent()));
        mix32(static_cast<std::uint32_t>(f.stocks()));
        mix32(static_cast<std::uint32_t>(f.facing()));
        mix32(static_cast<std::uint32_t>(f.jumps_remaining()));
        mix32(static_cast<std::uint32_t>(f.jump_buffer_ticks()));
        mix32(static_cast<std::uint32_t>(f.coyote_ticks()));
        mix32(static_cast<std::uint32_t>(f.state()));
        mix32(static_cast<std::uint32_t>(f.current_attack_id()));
        mix32(static_cast<std::uint32_t>(f.attack_frame()));
        mix_bool(f.attack_has_hit());
        mix32(static_cast<std::uint32_t>(f.hitstun_frames()));
        mix32(static_cast<std::uint32_t>(fighter_state.grabbed_by_player + 1));
        mix32(static_cast<std::uint32_t>(fighter_state.grab_hold_ticks));
        mix32(static_cast<std::uint32_t>(fighter_state.grab_pummel_cooldown_ticks));
        mix32(static_cast<std::uint32_t>(f.invuln_frames()));
        mix32(static_cast<std::uint32_t>(f.shield()));
        mix32(static_cast<std::uint32_t>(f.guard_frames()));
        mix32(static_cast<std::uint32_t>(f.dodge_frame()));
        mix32(static_cast<std::uint32_t>(f.dodge_cooldown()));
        mix32(static_cast<std::uint32_t>(f.dodge_direction()));
        mix32(static_cast<std::uint32_t>(f.surge_meter()));
        mix32(static_cast<std::uint32_t>(f.surge_frames()));
        mix32(static_cast<std::uint32_t>(f.parry_flash()));
        mix_bool(f.up_special_used());
        mix_bool(f.air_dodge_used());
        mix32(static_cast<std::uint32_t>(f.tech_buffer_ticks()));
        mix32(static_cast<std::uint32_t>(f.tech_frames()));
        mix32(static_cast<std::uint32_t>(f.ledge_lockout_ticks()));
        mix32(static_cast<std::uint32_t>(f.ledge_hang_ticks()));
        mix_f64(fighter_state.di_reference_velocity.x);
        mix_f64(fighter_state.di_reference_velocity.y);
        mix_bool(fighter_state.ledge_invulnerability_used);
        mix_f32(fighter_state.ledge_climb_x);
        mix_f32(fighter_state.ledge_platform_top);
        // Animation timing affects the next visible frame and is included so
        // snapshots that restore a different animation cursor cannot hash as
        // equivalent simulation checkpoints.
        mix32(static_cast<std::uint32_t>(fighter_state.animation.pose));
        mix32(static_cast<std::uint32_t>(fighter_state.animation.frame_in_pose));
        mix32(static_cast<std::uint32_t>(fighter_state.animation.ticks_until_next));
        mix32(static_cast<std::uint32_t>(fighter_state.animation.timing.idle_ticks_per_frame));
        mix32(static_cast<std::uint32_t>(fighter_state.animation.timing.walk_ticks_per_frame));
        mix32(static_cast<std::uint32_t>(fighter_state.animation.timing.jump_ticks_per_frame));
        mix32(static_cast<std::uint32_t>(fighter_state.animation.timing.attack_ticks_per_frame));
        mix32(static_cast<std::uint32_t>(fighter_state.animation.timing.hitstun_ticks_per_frame));
    }

    if (checkpoints != nullptr) (*checkpoints)[4] = h;

    // --- AI controller state and tuning ---
    for (int i = 0; i < kFighterCount; ++i) {
        const AiController* controller = ai_[i].get();
        mix_bool(controller != nullptr);
        if (!controller) continue;

        mix32(static_cast<std::uint32_t>(controller->state()));
        mix32(static_cast<std::uint32_t>(controller->state_ticks()));
        mix32(static_cast<std::uint32_t>(controller->last_attack_tick()));
        mix32(controller->rng_state());
        mix_bool(controller->skip_grace_for_test());

        const ai::Difficulty& difficulty = controller->difficulty();
        mix32(static_cast<std::uint32_t>(difficulty.reaction_delay_ticks));
        mix32(static_cast<std::uint32_t>(difficulty.attack_frequency));
        mix32(static_cast<std::uint32_t>(difficulty.recovery_priority));
        mix32(static_cast<std::uint32_t>(difficulty.defensive_threshold_percent));
        mix32(static_cast<std::uint32_t>(difficulty.jump_aggression));
        mix32(difficulty.seed);
    }

    if (checkpoints != nullptr) (*checkpoints)[5] = h;

    // --- Training recording / playback state ---
    mix32(static_cast<std::uint32_t>(training_recorder_.size()));
    mix32(static_cast<std::uint32_t>(training_recorder_.cursor()));
    mix_bool(training_recorder_.recording());
    mix_bool(training_recorder_.playing());
    mix_bool(training_recorder_.overflowed());
    for (std::size_t i = 0; i < training_recorder_.size(); ++i) {
        const training::RecordedFrame* frame = training_recorder_.frame_at(i);
        if (!frame) {
            mix32(0xFFFFFFFFu);
            continue;
        }
        const PlayerIntent& motion = frame->motion;
        const CombatIntent& combat = frame->combat;
        mix_bool(motion.move_left);
        mix_bool(motion.move_right);
        mix_bool(motion.jump_pressed);
        mix_bool(motion.jump_held);
        mix_bool(motion.jump_released);
        mix_bool(motion.fast_fall_held);
        mix_bool(motion.up_held);
        mix_bool(motion.run_held);
        mix_bool(combat.jab_pressed);
        mix_bool(combat.grab_pressed);
        mix_bool(combat.counter_pressed);
        mix_bool(combat.reflector_pressed);
        mix_bool(combat.ftilt_pressed);
        mix_bool(combat.nair_pressed);
        mix_bool(combat.special_pressed);
        mix_bool(combat.special_held);
        mix_bool(combat.special_released);
        mix_bool(combat.smash_held);
        mix_bool(combat.shield_held);
        mix_bool(combat.shield_pressed);
        mix_bool(combat.dodge_pressed);
        mix_bool(combat.surge_pressed);
    }

    if (checkpoints != nullptr) (*checkpoints)[6] = h;

    // --- Match flow, timers, hit feedback and simulation-age counters ---
    mix32(static_cast<std::uint32_t>(phase_));
    mix32(static_cast<std::uint32_t>(ko_banner_ticks_));
    mix32(static_cast<std::uint32_t>(match_startup_ticks_));
    mix32(static_cast<std::uint32_t>(intro_banner_state_));
    mix32(static_cast<std::uint32_t>(live_ticks_));
    for (int timer : respawn_timer_) mix32(static_cast<std::uint32_t>(timer));
    mix32(static_cast<std::uint32_t>(hit_spark_age_));
    mix_f32(last_hit_.x);
    mix_f32(last_hit_.y);
    mix_bool(last_hit_.valid);
    mix32(static_cast<std::uint32_t>(hit_stop_frames_));
    mix32(static_cast<std::uint32_t>(ko_shake_frames_));
    mix32(shake_rng_state_);
    mix_f32(ko_shake_offset_x_);
    mix_f32(ko_shake_offset_y_);

    if (checkpoints != nullptr) (*checkpoints)[7] = h;

    return h;
}

} // namespace ember
