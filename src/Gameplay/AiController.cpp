#include "Gameplay/AiController.h"

#include "Core/Logger.h"
#include "Gameplay/Attack.h"
#include "Gameplay/CombatConfig.h"
#include "Gameplay/Fighter.h"
#include "World/Arena.h"

#include <algorithm>
#include <cmath>

namespace ember {

AiController::AiController(ai::Difficulty difficulty)
    : difficulty_(difficulty)
    , rng_(difficulty.seed) {}

// --------------------------------------------------------------------
// RNG
// --------------------------------------------------------------------
std::uint32_t AiController::next_rand() {
    // xorshift32. Must be non-zero; the constructor seeds from difficulty.seed
    // which we constrain to a non-zero value below.
    std::uint32_t x = rng_;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    rng_ = x;
    return x;
}

int AiController::rand_percent() {
    return static_cast<int>(next_rand() % 100u);
}

// --------------------------------------------------------------------
// Geometry helpers
// --------------------------------------------------------------------
float AiController::body_center_distance(const Fighter& a, const Fighter& b) {
    const float ax = a.body().x + a.body().w * 0.5f;
    const float ay = a.body().y + a.body().h * 0.5f;
    const float bx = b.body().x + b.body().w * 0.5f;
    const float by = b.body().y + b.body().h * 0.5f;
    const float dx = ax - bx;
    const float dy = ay - by;
    return std::sqrt(dx * dx + dy * dy);
}

float AiController::horizontal_gap(const Fighter& a, const Fighter& b) {
    // Distance between the two body edges along x. Zero = touching; positive
    // = there is air between them. Negative = overlapping (shouldn't happen
    // post-collision but is fine; the AI just sees "very close").
    if (a.body().x + a.body().w < b.body().x) {
        return b.body().x - (a.body().x + a.body().w);
    }
    if (b.body().x + b.body().w < a.body().x) {
        return a.body().x - (b.body().x + b.body().w);
    }
    return 0.0f;
}

bool AiController::in_jab_range(const Fighter& self, const Fighter& opp) {
    return horizontal_gap(self, opp) <= ai::kJabRangePx;
}

bool AiController::in_ftilt_range(const Fighter& self, const Fighter& opp) {
    return horizontal_gap(self, opp) <= ai::kFtiltRangePx;
}

bool AiController::in_nair_range(const Fighter& self, const Fighter& opp) {
    // Nair is centred on the body; useful when both fighters are airborne
    // and close. We additionally require a small vertical gap so the AI
    // doesn't commit to a nair when both are standing.
    if (!opp.is_grounded() && !self.is_grounded()) {
        return body_center_distance(self, opp) <= ai::kNairRangePx;
    }
    return false;
}

bool AiController::is_off_stage(const Fighter& self, const Arena& arena) {
    // A fighter is "off stage" when they have either:
    //   * fallen below the death zone (lost), or
    //   * drifted beyond either horizontal edge while airborne.
    // The M4 AI recovers from "drifted off horizontally while in the air";
    // the Match itself still teleports truly-dead fighters back, so the
    // Recover state only fires in the brief window between launch and KO.
    if (self.body().y > arena.death_zone_y()) return true;

    float leftmost_x = 1.0e9f;
    float rightmost_x = -1.0e9f;
    for (const Platform& p : arena.platforms()) {
        leftmost_x = std::min(leftmost_x, p.aabb.x);
        rightmost_x = std::max(rightmost_x, p.aabb.x + p.aabb.w);
    }
    // Both edges must transition to Recover; the old right-only test left
    // a launched bot drifting left without a recovery state transition.
    if (!self.is_grounded()
        && (self.body().x < leftmost_x
            || self.body().x + self.body().w > rightmost_x)) {
        return true;
    }
    return false;
}

// --------------------------------------------------------------------
// Public entry point
// --------------------------------------------------------------------
void AiController::decide(const Fighter& self,
                          const Fighter& opp,
                          const Arena& arena,
                          int    live_ticks,
                          PlayerIntent& m,
                          CombatIntent& c) {
    // P15: post-FIGHT startup grace. The match passes
    // match.live_ticks() here as the live_ticks argument.
    // This is the correct age counter for post-intro
    // decisions because match_startup_ticks_ is FROZEN at
    // the end of the intro. Previously we mistakenly used
    // match_startup_ticks_ here, which meant the grace
    // gate was satisfied forever (match_startup_ticks_ never
    // grew past the intro's last frame) and the bot never
    // acted after the intro ended. live_ticks_ is
    // monotonic from the first frame of live play, so it
    // works correctly here.
    if (live_ticks >= 0
        && live_ticks < combat::kAiStartupGraceTicks
        && !force_skip_grace_for_test_) {
        // Stand still, no combat intents. The bot still
        // faces the opponent because Fighter::update
        // re-evaluates facing each tick. We DO still
        // advance the state machine so a bot that gets
        // hit during the grace still progresses Idle ->
        // Recover (M4-AI test 6 exercises this exact
        // path: apply_hit with off-stage velocity, the
        // bot must reach Recover) and a bot that is
        // already Approaching can still enter Defend
        // (M7-AI exercises this exact path). The intent
        // to stand still is the only thing the grace
        // affects.
        //
        // However, we MUST NOT let the FSM commit an
        // attack during the grace: the attack intent is
        // zeroed so the Fighter never sees the rising
        // edge, and the FSM would then immediately
        // transition Attack -> Retreat/Idle, which puts
        // the bot into Retreat/Idle well before the
        // grace ends. By the time the grace ends, the
        // bot has to spend another kRetreatDurationTicks
        // (60) + reaction_delay (40) + reaction_delay
        // (40) ticks getting back into a useful state,
        // which is more than the post-grace test
        // budgets (P15-PLAYABILITY scenario 6 expects
        // attacks within 4s after a 1.5s grace).
        //
        // The fix: snapshot state_ before the FSM tick.
        // If the tick transitioned INTO Attack, undo
        // the transition (restore state_, reset
        // state_ticks_ to its pre-tick value) and zero
        // last_attack_tick_ so the cooldown does not
        // think the bot just attacked.
        const State pre_state = state_;
        const int   pre_ticks = state_ticks_;
        const int   pre_last  = last_attack_tick_;
        switch (state_) {
            case State::Idle:     tick_idle    (self, opp, arena, m, c); break;
            case State::Approach: tick_approach(self, opp, arena, m, c, live_ticks); break;
            case State::Attack:   tick_attack  (self, opp, arena, m, c); break;
            case State::Retreat:  tick_retreat (self, opp, arena, m, c); break;
            case State::Recover:  tick_recover (self, opp, arena, m, c); break;
            case State::Defend:   tick_defend  (self, opp, arena, m, c); break;
        }
        ++state_ticks_;
        if (state_ == State::Attack && pre_state != State::Attack) {
            // Undo: the FSM tried to commit an attack, but
            // the grace is going to discard the intent, so
            // the bot would be stuck in Attack without
            // actually attacking. Roll back to the pre-tick
            // state and cooldown.
            state_              = pre_state;
            state_ticks_        = pre_ticks;
            last_attack_tick_   = pre_last;
        }
        // Overwrite any motion/combat intents the state
        // machine produced. During the grace the bot is
        // contractually a statue.
        m = PlayerIntent{};
        c = CombatIntent{};
        return;
    }

    // The current state handler fills the intents; per-tick transitions
    // are signalled by enter_state() inside the handler.
    switch (state_) {
        case State::Idle:     tick_idle    (self, opp, arena, m, c); break;
        case State::Approach: tick_approach(self, opp, arena, m, c, live_ticks); break;
        case State::Attack:   tick_attack  (self, opp, arena, m, c); break;
        case State::Retreat:  tick_retreat (self, opp, arena, m, c); break;
        case State::Recover:  tick_recover (self, opp, arena, m, c); break;
        case State::Defend:   tick_defend  (self, opp, arena, m, c); break;
    }
    ++state_ticks_;
}

// --------------------------------------------------------------------
// State handlers
//
// Each handler is responsible for:
//   1. Setting the intents for this tick.
//   2. Calling enter_state(NewState) at the moment the FSM should
//      transition. The transition always resets state_ticks_ to 0.
// --------------------------------------------------------------------
void AiController::tick_idle(const Fighter& self,
                             const Fighter& /*opp*/,
                             const Arena& arena,
                             PlayerIntent& /*m*/, CombatIntent& /*c*/) {
    // Off-stage interrupts Idle -> Recover (the bot is being launched).
    if (is_off_stage(self, arena)) {
        enter_state(State::Recover);
        return;
    }

    // Wait reaction_delay_ticks before committing to anything. While idle,
    // the intents are zero (do nothing). The bot may still be pushed by
    // external forces (knockback) during this window, which is the desired
    // Smash feel: a bot that just got hit shouldn't instantly counterattack.
    if (state_ticks_ >= difficulty_.reaction_delay_ticks) {
        // High damage -> Retreat, not Approach.
        if (self.damage_percent() >= difficulty_.defensive_threshold_percent) {
            enter_state(State::Retreat);
        } else {
            enter_state(State::Approach);
        }
    }
}

void AiController::tick_approach(const Fighter& self,
                                 const Fighter& opp,
                                 const Arena& arena,
                                 PlayerIntent& m, CombatIntent& c,
                                 int live_ticks) {
    // Off-stage -> Recover.
    if (is_off_stage(self, arena)) {
        enter_state(State::Recover);
        return;
    }
    // Damage spiked above the threshold -> Retreat.
    if (self.damage_percent() >= difficulty_.defensive_threshold_percent) {
        enter_state(State::Retreat);
        return;
    }

    // Opponent is in windup (Attacking) within ftilt range -> Defend briefly.
    // M7-AI: this used to be a 50% roll on top of the range check, so
    // the bot would still walk into obvious punished attacks roughly
    // half the time. Always enter Defend when the opponent is in
    // startup in range: backing off is strictly better than eating a
    // ftilt that we know is coming.
    if (opp.state() == Fighter::State::Attacking
        && in_ftilt_range(self, opp)) {
        enter_state(State::Defend);
        return;
    }

    // P15: post-attack cooldown. The previous behaviour let the
    // bot commit a new attack the very next frame after a swing
    // ended (50% retreat, 50% re-engage), which produced jab-
    // jab-jab spam that overwhelmed the player. The cooldown
    // is measured in absolute live-play time so it does not
    // depend on the bot's current state. last_attack_tick_
    // defaults to -1000 so the very first commit is allowed
    // even when live_ticks is 0.
    const bool in_cooldown = (live_ticks - last_attack_tick_)
                           <  combat::kAiAttackCooldownTicks;
    if (!in_cooldown) {
        const float my_cx = self.body().x + self.body().w * 0.5f;
        const float opp_cx = opp.body().x + opp.body().w * 0.5f;
        const float my_cy = self.body().y + self.body().h * 0.5f;
        const float opp_cy = opp.body().y + opp.body().h * 0.5f;
        const bool opponent_above = opp_cy < my_cy - 12.0f;
        const bool opponent_below = opp_cy > my_cy + 12.0f;
        const bool move_forward = my_cx < opp_cx
            ? self.facing() > 0 : self.facing() < 0;

        if (in_jab_range(self, opp) && self.is_grounded()) {
            if (rand_percent() < difficulty_.attack_frequency) {
                // Use the complete grounded input vocabulary, not only Jab.
                // The seeded branch choice keeps the policy reproducible.
                const int choice = rand_percent();
                // Both fighters use the same grab preference. Kaelen's old
                // 48% threshold caused nearly twice as many grab attempts as
                // Torga, reducing his use of damaging grounded options.
                constexpr int grab_threshold = 24;
                // Keep the non-grab action distribution intact for both kits.
                // Kaelen's higher grab preference used to swallow the absolute
                // 24..47 smash bands, making all three smash attacks unreachable.
                const int action_choice = choice < grab_threshold
                    ? 24
                    : 24 + ((choice - grab_threshold) * 76)
                        / (100 - grab_threshold);
                if (!opp.is_grounded() && choice < 60) {
                    // NAir is selected after a setup jump when the opponent
                    // is already airborne; avoid starting a grounded attack
                    // into a target that cannot be reached by it.
                    m.jump_pressed = true;
                    return;
                } else if (opp.armor_active()
                           || opp.state() == Fighter::State::Guard
                           || choice < grab_threshold) {
                    // Grab is a core part of both kits. Its authored AABB is
                    // short, so close the last gap before committing and do
                    // not spend the attack cooldown on an out-of-range whiff.
                    // Set facing intent on the same tick as Grab. Fighter
                    // now resolves facing before starting an Idle attack, so
                    // a target crossing behind the bot no longer causes a
                    // backwards grab whiff.
                    if (my_cx < opp_cx) m.move_right = true;
                    else if (my_cx > opp_cx) m.move_left = true;
                    if (horizontal_gap(self, opp) > ai::kGrabRangePx) {
                        if (self.fighter_id() == FighterId::TorgaStonehide
                            && horizontal_gap(self, opp) > 10.0f) {
                            m.run_held = true;
                        }
                        return;
                    }
                    c.grab_pressed = true;
                } else if (action_choice < 34) {
                    c.ftilt_pressed = true;
                    c.smash_held = true;
                } else if (action_choice < 40) {
                    c.ftilt_pressed = true;
                    c.smash_held = true;
                    m.up_held = true;
                } else if (action_choice < 46) {
                    c.ftilt_pressed = true;
                    c.smash_held = true;
                    m.fast_fall_held = true;
                } else if (action_choice < 58) {
                    c.special_pressed = true;
                    m.fast_fall_held = true;
                } else if (action_choice < 76) {
                    // Neutral Special is a charge tool for both fighters.
                    // The held state is carried into the next Attack ticks;
                    // tick_attack releases it after the character's charge cap.
                    c.special_pressed = true;
                    c.special_held = true;
                } else if (action_choice < 78) {
                    c.jab_pressed = true;
                    m.up_held = true;
                } else if (action_choice < 80) {
                    c.jab_pressed = true;
                    m.fast_fall_held = true;
                } else if (action_choice < 95) {
                    // Jump first; the airborne branch will select NAir once
                    // the fighter has left the floor and remains in range.
                    m.jump_pressed = true;
                    return;
                } else if (action_choice < 99) {
                    // Fighter-specific Side Special: Flare Dash / Boulder
                    // Charge. Re-pressing Special during Kaelen's follow-up
                    // window is handled by tick_attack().
                    c.special_pressed = true;
                    m.move_left = self.facing() < 0;
                    m.move_right = self.facing() > 0;
                } else {
                    c.jab_pressed = true;
                }

                last_attack_tick_ = live_ticks;
                enter_state(State::Attack);
                return;
            }
        } else if (in_ftilt_range(self, opp) && self.is_grounded()) {
            if (rand_percent() < difficulty_.attack_frequency) {
                if (rand_percent() < 55) {
                    c.ftilt_pressed = true;
                } else {
                    // Fighter-specific Side Special: Flare Dash / Boulder Charge.
                    c.special_pressed = true;
                    if (move_forward) {
                        m.move_left = self.facing() < 0;
                        m.move_right = self.facing() > 0;
                    } else {
                        m.move_left = self.facing() > 0;
                        m.move_right = self.facing() < 0;
                    }
                }
                last_attack_tick_ = live_ticks;
                enter_state(State::Attack);
                return;
            }
        } else if (in_nair_range(self, opp)
                   || (!self.is_grounded() && in_jab_range(self, opp))) {
            if (rand_percent() < difficulty_.attack_frequency) {
                c.nair_pressed = true;
                // No direction means a true Neutral Air. Alternate the
                // selection by deterministic match-time attack windows so
                // air choice does not consume an extra PRNG value or perturb
                // later Grab/special decisions for the same seed.
                if (((live_ticks / combat::kAiAttackCooldownTicks) & 1) != 0) {
                    if (opponent_above) m.up_held = true;
                    else if (opponent_below) m.fast_fall_held = true;
                    else if (move_forward) {
                        m.move_left = self.facing() < 0;
                        m.move_right = self.facing() > 0;
                    } else {
                        m.move_left = self.facing() > 0;
                        m.move_right = self.facing() < 0;
                    }
                }
                last_attack_tick_ = live_ticks;
                enter_state(State::Attack);
                return;
            }
        }
    }

    // Walk toward the opponent. We face them by setting motion to the
    // closer horizontal direction. If they are above us and airborne,
    // chance to jump toward them.
    const float my_cx   = self.body().x + self.body().w * 0.5f;
    const float opp_cx  = opp.body().x + opp.body().w * 0.5f;
    const float my_cy   = self.body().y + self.body().h * 0.5f;
    const float opp_cy  = opp.body().y + opp.body().h * 0.5f;

    if (my_cx < opp_cx) {
        m.move_right = true;
    } else if (my_cx > opp_cx) {
        m.move_left = true;
    }
    // Sprint only while traversing long neutral space. Release the run
    // modifier before entering authored jab/tilt ranges so stronger approach
    // speed does not carry the bot through a narrow punish window.
    if (horizontal_gap(self, opp) > 140.0f) m.run_held = true;

    // Jump aggression: if the opponent is above us and we're grounded, jump
    // some fraction of the time. If we're already in the air, we can't
    // jump (jumps are finite); skip the request and rely on the platform
    // layout to bring us back.
    if (self.is_grounded() && opp_cy < my_cy - 16.0f
        && rand_percent() < difficulty_.jump_aggression) {
        m.jump_pressed = true;
    }
}

void AiController::tick_attack(const Fighter& self,
                               const Fighter& opp,
                               const Arena& arena,
                               PlayerIntent& m, CombatIntent& c) {
    // Stay in Attack state for the full swing. While a swing is in progress
    // the Fighter ignores new combat intents, so we just stop issuing them.
    // (The CombatIntent fields stay false from the previous tick; the
    // Fighter won't see them as a new rising edge.)
    if (self.state() == Fighter::State::Attacking) {
        // Grab follow-ups are Match-level intents, not new Fighter attacks.
        // Pummel when its cooldown permits, then choose a directional throw
        // before the victim's deterministic escape timer expires.
        if (self.current_attack_id() == AttackId::Grab && self.attack_has_hit()
            && opp.is_grabbed()
            && opp.grabbed_by_player() == self.player_index()) {
            if (opp.grab_hold_ticks() > 15
                && opp.grab_pummel_cooldown_ticks() == 0) {
                c.jab_pressed = true;
            } else if (opp.grab_hold_ticks() <= 15) {
                const int throw_choice = rand_percent();
                c.ftilt_pressed = true;
                if (throw_choice < 25) {
                    m.up_held = true;
                } else if (throw_choice < 50) {
                    m.fast_fall_held = true;
                } else if (throw_choice < 75) {
                    m.move_left = self.facing() > 0;
                    m.move_right = self.facing() < 0;
                }
                // Remaining quarter intentionally selects a forward throw.
            }
            return;
        }

        // Follow the authored Jab string cancel windows, so AI and human play
        // exercise the same Jab -> Jab2 -> Jab3 path.
        if (self.current_attack_id() == AttackId::Jab
            && self.attack_frame() >= 5 && self.attack_frame() <= 8) {
            c.jab_pressed = true;
        } else if (self.current_attack_id() == AttackId::Jab2
                   && self.attack_frame() >= 6 && self.attack_frame() <= 10) {
            c.jab_pressed = true;
        }

        // Charge attacks freeze attack_frame while held. Use the actual
        // snapshot-backed hook counters or the AI would never release them.
        if (self.current_attack_id() == AttackId::NeutralSpecial) {
            if (self.fighter_id() == FighterId::KaelenAshforge
                && self.ember_burst_charging()) {
                c.special_held = self.ember_burst_charge_ticks() < 40;
                c.special_released = !c.special_held;
            } else if (self.fighter_id() == FighterId::TorgaStonehide
                       && self.stone_guard_charging()) {
                c.special_held = self.stone_guard_charge_ticks() < 60;
                c.special_released = !c.special_held;
            }
        } else if (self.fighter_id() == FighterId::KaelenAshforge
                   && self.current_attack_id() == AttackId::SideSpecial
                   && self.flare_followup_available()) {
            // Flare Dash permits one re-press during its 10-tick follow-up window.
            c.special_pressed = true;
        }
        return;  // let the swing / special finish
    }

    // Off-stage after a swing (we were launched) -> Recover.
    if (is_off_stage(self, arena)) {
        enter_state(State::Recover);
        return;
    }

    // Swing finished. If the opponent is now very close, consider retreating
    // (we just got a hit in, give them room to whiff). Otherwise go back to
    // Idle (which after reaction_delay will re-Approach).
    if (in_jab_range(self, opp) && self.is_grounded()) {
        // 50% chance to retreat after a landed-in-range swing; otherwise
        // press advantage and re-Approach.
        if (rand_percent() < 50) {
            enter_state(State::Retreat);
            return;
        }
    }
    enter_state(State::Idle);
    m.move_left = false; m.move_right = false;
}

void AiController::tick_retreat(const Fighter& self,
                                const Fighter& opp,
                                const Arena& arena,
                                PlayerIntent& m, CombatIntent& c) {
    // Off-stage interrupts everything -> Recover.
    if (is_off_stage(self, arena)) {
        enter_state(State::Recover);
        return;
    }

    // Walk away from the opponent.
    const float my_cx  = self.body().x + self.body().w * 0.5f;
    const float opp_cx = opp.body().x + opp.body().w * 0.5f;
    if (my_cx < opp_cx) {
        m.move_left = true;
    } else {
        m.move_right = true;
    }

    // If we're at the edge of the playable area, stop walking so we don't
    // SDI off the side. The cheap version: stop moving once we're more than
    // 80 px past the centre of the stage, since the main floor is the only
    // safe ground and it has ends.
    const float stage_centre = (arena.spawn_x(0) + arena.spawn_x(1)) * 0.5f;
    if ((m.move_left  && my_cx < stage_centre - 80.0f)
     || (m.move_right && my_cx > stage_centre + 80.0f)) {
        m.move_left = false;
        m.move_right = false;
    }

    // After the retreat window, re-Idle.
    if (state_ticks_ >= ai::kRetreatDurationTicks) {
        enter_state(State::Idle);
    }
    (void)c; (void)opp;  // unused
}

void AiController::tick_recover(const Fighter& self,
                                const Fighter& opp,
                                const Arena& arena,
                                PlayerIntent& m, CombatIntent& c) {
    // Aim at the nearest platform centre. recovery_priority gates the
    // jump: at 100% we always jump the first frame we're airborne; at 0%
    // we never jump and the fighter SDs. Default 80.
    if (!self.is_grounded() && state_ticks_ == 0) {
        // Already airborne the moment we entered Recover; just steer.
    }
    if (self.is_grounded()) {
        // We made it back to a platform; transition to Idle.
        enter_state(State::Idle);
        return;
    }

    // Find the nearest platform centre (x and y).
    const float my_cx = self.body().x + self.body().w * 0.5f;
    float best_dx = 0.0f, best_dy = 0.0f;
    float best_d2 = 1.0e18f;
    for (const Platform& p : arena.platforms()) {
        const float px = p.aabb.x + p.aabb.w * 0.5f;
        const float py = p.aabb.y;  // top surface
        const float dx = px - my_cx;
        const float dy = py - self.body().y;
        const float d2 = dx * dx + dy * dy;
        if (d2 < best_d2) {
            best_d2 = d2;
            best_dx = dx;
            best_dy = dy;
        }
    }
    // Steer horizontally toward the platform.
    if (best_dx > 1.0f) m.move_right = true;
    else if (best_dx < -1.0f) m.move_left = true;

    // Use the fighter-specific up special when available while airborne.
    // Fighter runtime enforces once-per-airtime rules and owns the actual hook.
    if (!self.is_grounded() && self.state() == Fighter::State::Idle) {
        m.up_held = true;
        c.special_pressed = true;
    }

    // If we're below the platform and falling, jump to clear the edge.
    // recovery_priority is the per-tick probability of issuing the jump.
    if (best_dy > 0.0f && self.velocity().y >= -0.1f
        && rand_percent() < difficulty_.recovery_priority) {
        m.jump_pressed = true;
    }
    (void)opp;  // unused
}

void AiController::tick_defend(const Fighter& self,
                               const Fighter& opp,
                               const Arena& arena,
                               PlayerIntent& m, CombatIntent& c) {
    // M7-AI: the previous version just stood still and waited out the
    // opponent's windup. That is the worst of both worlds - we give
    // up ground for free and still get clipped on the active frames.
    // New contract: back away from the opponent for the duration of
    // the windup window, and exit Defend early as soon as the
    // opponent is no longer in the Attacking state.
    if (is_off_stage(self, arena)) {
        enter_state(State::Recover);
        return;
    }

    // Keep a short minimum retreat even if the opponent's hitbox expires
    // early. This makes the defensive state visibly create space instead
    // of switching to Idle before braking can reverse existing momentum.
    if (opp.state() != Fighter::State::Attacking
        && state_ticks_ >= ai::kDefendMinimumRetreatTicks) {
        enter_state(State::Idle);
        return;
    }

    // Steer away from the opponent on the horizontal axis. Body
    // centers (not edges) so a fighter in the middle of being pushed
    // is still pushed the right way.
    const float my_cx  = self.body().x + self.body().w * 0.5f;
    const float opp_cx = opp.body().x + opp.body().w * 0.5f;
    if (my_cx < opp_cx) {
        m.move_left  = true;
    } else if (my_cx > opp_cx) {
        m.move_right = true;
    }
    m.run_held = true;

    // Cap the defend window at the configured duration so a frozen
    // opponent (e.g. invulnerable) cannot keep us retreating forever.
    if (state_ticks_ >= ai::kDefendDurationTicks) {
        (void)c;
        enter_state(State::Idle);
    }
}

} // namespace ember
