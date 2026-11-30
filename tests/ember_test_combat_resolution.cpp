#include "Gameplay/Match.h"
#include "Gameplay/CombatConfig.h"
#include "Gameplay/InputMap.h"
#include "Input/InputManager.h"

#include <SDL3/SDL.h>

#include <cassert>
#include <memory>

using namespace ember;

namespace {
void prepare_two_humans(Match& match, InputManager& input) {
    match.set_ai(1, nullptr);
    match.force_live_state_for_test();
    input.clear_for_test();
    // Keep both fighters grounded and put P2 inside P1's Jab reach.
    match.fighter(0).body().x = 220.0f;
    match.fighter(1).body().x = 250.0f;
    match.fighter(1).body().y = match.fighter(0).body().y;
}

void tick(Match& match, InputManager& input) {
    match.update(input);
    input.begin_frame_for_test();
}
}

int main() {
    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        match.fighter(0).mark_hit_group(17, 3);
        assert(match.fighter(0).has_hit_group(17));
        const Match::Snapshot checkpoint = match.capture_state();
        const std::uint64_t checkpoint_hash = match.state_hash();
        assert(checkpoint.version == 13);
        assert(checkpoint.fighters[0].hit_group_rehit_ticks[17] == 3);
        assert(match.restore_state(checkpoint));
        assert(match.state_hash() == checkpoint_hash);
        assert(match.fighter(0).has_hit_group(17));

        tick(match, input);
        assert(match.fighter(0).has_hit_group(17));
        tick(match, input);
        assert(match.fighter(0).has_hit_group(17));
        tick(match, input);
        assert(!match.fighter(0).has_hit_group(17));

        match.fighter(0).mark_hit_group(17, 2);
        assert(match.fighter(0).has_hit_group(17));
        tick(match, input);
        assert(match.fighter(0).has_hit_group(17));
        tick(match, input);
        assert(!match.fighter(0).has_hit_group(17));
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);
        match.fighter(1).body().x = 600.0f;

        // Jab 1 -> Jab 2 -> Jab 3 is driven by JSON cancel windows. A
        // follow-up starts at frame zero; it does not inherit the previous
        // move's frame or consume one tick during the transition.
        input.set_held_for_test(SDLK_J, true);
        tick(match, input);
        input.poll_key_for_test(SDLK_J, false);
        for (int i = 0; i < 5; ++i) tick(match, input);
        assert(match.fighter(0).current_attack_id() == AttackId::Jab);
        assert(match.fighter(0).attack_frame() == 5);

        input.set_held_for_test(SDLK_J, true);
        tick(match, input);
        assert(match.fighter(0).current_attack_id() == AttackId::Jab2);
        assert(match.fighter(0).attack_frame() == 0);

        input.poll_key_for_test(SDLK_J, false);
        tick(match, input);
        for (int i = 0; i < 5; ++i) tick(match, input);
        assert(match.fighter(0).current_attack_id() == AttackId::Jab2);
        assert(match.fighter(0).attack_frame() == 6);

        input.set_held_for_test(SDLK_J, true);
        tick(match, input);
        assert(match.fighter(0).current_attack_id() == AttackId::Jab3);
        assert(match.fighter(0).attack_frame() == 0);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        // Jab must reach beyond the attacker's body. A ten-pixel body-edge
        // gap is deliberate: the fighters do not overlap, but the extended
        // Jab hitbox should connect during its authored active window.
        const float p1_right = match.fighter(0).body().x + match.fighter(0).body().w;
        match.fighter(1).body().x = p1_right + 10.0f;
        input.set_held_for_test(SDLK_J, true);
        tick(match, input);
        for (int i = 0; i < 12; ++i) tick(match, input);
        assert(match.fighter(1).damage_percent() == 3);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        input.set_held_for_test(SDLK_J, true);
        tick(match, input);
        for (int i = 0; i < 18; ++i) tick(match, input);

        // Jab has a two-frame active window. A single swing must not deal
        // damage once per active frame (or again during hit-stop recovery).
        assert(match.fighter(1).damage_percent() == 3);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        input.set_held_for_test(SDLK_J, true);
        input.set_held_for_test(SDLK_KP_5, true); // P2 shield/parry
        tick(match, input);
        for (int i = 0; i < 10; ++i) tick(match, input);

        // P2's early guard parries the Jab: no damage, and the attacker is
        // punished with the configured parry stun rather than bypassing guard.
        assert(match.fighter(1).damage_percent() == 0);
        assert(match.fighter(0).state() == Fighter::State::Hitstun);
        assert(match.fighter(0).hitstun_frames() > 0);
        assert(match.last_hit_position_for_test().valid);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);
        // Place P2 so both jab hitboxes reach the opposing hurtbox while
        // their own active boxes stop two pixels apart (no clank).
        match.fighter(1).body().x = 230.0f;

        // Both jabs are active on the same simulation tick and overlap.
        // Resolving one fighter first must not erase the opponent's already
        // active swing: this is a simultaneous trade, not a player-0 win.
        input.set_held_for_test(SDLK_J, true);
        input.set_held_for_test(SDLK_KP_1, true);
        tick(match, input);
        for (int i = 0; i < 12; ++i) tick(match, input);

        assert(match.fighter(0).damage_percent() == 3);
        assert(match.fighter(1).damage_percent() == 3);
        assert(match.fighter(0).state() == Fighter::State::Hitstun);
        assert(match.fighter(1).state() == Fighter::State::Hitstun);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        // The jab hitboxes overlap directly. Equal-priority attacks clank:
        // neither deals damage and both fighters enter the 10-tick recovery.
        input.set_held_for_test(SDLK_J, true);
        input.set_held_for_test(SDLK_KP_1, true);
        tick(match, input);
        for (int i = 0; i < 3; ++i) tick(match, input);

        assert(match.fighter(0).damage_percent() == 0);
        assert(match.fighter(1).damage_percent() == 0);
        assert(match.fighter(0).state() == Fighter::State::Hitstun);
        assert(match.fighter(1).state() == Fighter::State::Hitstun);
        assert(match.fighter(0).hitstun_frames() == combat::kClankRecoveryTicks);
        assert(match.fighter(1).hitstun_frames() == combat::kClankRecoveryTicks);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        // Torga starts Boulder Charge with only four pixels of platform
        // support left. On the next motion tick it leaves the platform,
        // cancels the charge and hands control to normal ledge recovery.
        const auto& platform = match.arena().platforms().front().aabb;
        Fighter& torga = match.fighter(1);
        // Start on safe ground first. Starting at the lip would let the
        // first dash integration tick leave support before we can inspect
        // the newly-started attack state.
        torga.set_grounded_for_test(true);
        torga.velocity() = Vec2{0.0, 0.0};
        input.set_held_for_test(SDLK_KP_4, true);
        input.set_held_for_test(SDLK_LEFT, true);
        tick(match, input);
        assert(torga.current_attack_id() == AttackId::SideSpecial);

        // Move the already-started dash to four pixels of remaining support.
        // The next 6px motion step crosses the lip and must cancel the move.
        torga.body().x = platform.x - torga.body().w + 4.0f;
        torga.body().y = platform.y - torga.body().h;
        torga.set_grounded_for_test(true);
        torga.velocity() = Vec2{-6.0, 0.0};
        tick(match, input);
        assert(torga.current_attack_id() != AttackId::SideSpecial);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        // Boulder Charge must also stop on solid geometry, not only at a
        // platform lip. Move Torga to the outside face of an elevated shelf
        // and give the next fixed tick enough velocity to contact that wall.
        Fighter& torga = match.fighter(1);
        Fighter& opponent = match.fighter(0);
        const Aabb& platform = match.arena().platforms().front().aabb;
        opponent.body().x = 80.0f;
        torga.set_grounded_for_test(true);
        torga.velocity() = Vec2{0.0, 0.0};
        input.set_held_for_test(SDLK_KP_4, true);
        input.set_held_for_test(SDLK_RIGHT, true);
        tick(match, input);
        assert(torga.current_attack_id() == AttackId::SideSpecial);

        torga.body().x = platform.x - torga.body().w - 4.0f;
        torga.body().y = platform.y - torga.body().h + 10.0f;
        torga.set_grounded_for_test(true);
        torga.velocity() = Vec2{6.0, 0.0};
        tick(match, input);

        assert(torga.current_attack_id() != AttackId::SideSpecial);
        assert(std::abs(torga.velocity().x) < 1e-9);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        // P2 starts a 16-damage Forward Smash first. P1 times a 4-damage
        // Jab into its active window. The 12-point priority gap cancels the
        // weaker swing while the stronger attack still connects.
        input.set_held_for_test(SDLK_KP_2, true);
        input.set_held_for_test(SDLK_KP_0, true);
        tick(match, input);
        for (int i = 0; i < 13; ++i) tick(match, input);

        input.set_held_for_test(SDLK_J, true);
        tick(match, input);
        for (int i = 0; i < 3; ++i) tick(match, input);

        assert(match.fighter(0).damage_percent() == 16);
        assert(match.fighter(1).damage_percent() == 0);
        assert(match.fighter(0).state() == Fighter::State::Hitstun);
        assert(match.fighter(1).state() == Fighter::State::Attacking);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        // P2 is Torga. Holding Neutral Special charges Stone Guard, keeps
        // armor active, and freezes the move clock. Releasing the key emits
        // one forward shove whose damage scales with charge duration.
        input.set_held_for_test(SDLK_KP_4, true);
        tick(match, input);
        assert(match.fighter(1).fighter_id() == FighterId::TorgaStonehide);
        assert(match.fighter(1).stone_guard_charging());
        for (int i = 0; i < 20; ++i) tick(match, input);

        assert(match.fighter(1).stone_guard_charging());
        assert(match.fighter(1).stone_guard_charge_ticks() == 20);
        assert(match.fighter(1).armor_active());
        assert(match.fighter(0).damage_percent() == 0);

        const Match::Snapshot charging_snapshot = match.capture_state();
        input.poll_key_for_test(SDLK_KP_4, false);
        tick(match, input);
        assert(!match.fighter(1).stone_guard_charging());
        assert(match.fighter(1).stone_guard_released());
        assert(match.fighter(0).damage_percent() == 8); // 6 + 20/10
        assert(!match.fighter(1).armor_active());

        // Restoring a mid-charge checkpoint restores charge time and hold
        // state, rather than accidentally resuming as a released shove.
        assert(match.restore_state(charging_snapshot));
        assert(match.fighter(1).stone_guard_charging());
        assert(match.fighter(1).stone_guard_charge_ticks() == 20);
        assert(match.fighter(1).armor_active());
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);
        match.fighter(0).set_forge_heat_for_test(3);

        // Kaelen consumes three Forge Heat stacks when Ember Burst starts.
        // The held special pauses its attack clock; release creates a charged
        // radial hitbox and applies the 30% Heat damage multiplier.
        input.set_held_for_test(SDLK_U, true);
        tick(match, input);
        assert(match.fighter(0).ember_burst_charging());
        assert(match.fighter(0).forge_heat() == 0);
        assert(match.fighter(0).special_heat_snapshot() == 3);
        for (int i = 0; i < 16; ++i) tick(match, input);

        assert(match.fighter(0).ember_burst_charge_ticks() == 16);
        assert(match.fighter(1).damage_percent() == 0);
        const Match::Snapshot charge_checkpoint = match.capture_state();

        input.poll_key_for_test(SDLK_U, false);
        tick(match, input);
        assert(!match.fighter(0).ember_burst_charging());
        assert(match.fighter(0).ember_burst_released());
        assert(match.fighter(1).damage_percent() == 13); // (8 + 16/8) * 1.3
        assert(match.fighter(0).special_heat_snapshot() == 3);
        assert(match.fighter(0).ember_ring_spawned());

        // Maximum Heat leaves a persistent 60-tick trap. The trap is an
        // authoritative Match entity, survives snapshots, and applies its
        // own damage on the next live tick after the burst hit-stop.
        const Match::Snapshot ring_checkpoint = match.capture_state();
        assert(ring_checkpoint.traps[0].active);
        assert(ring_checkpoint.traps[0].owner_index == 0);
        assert(ring_checkpoint.traps[0].damage == 3);
        assert(ring_checkpoint.traps[0].ticks_remaining == 60);
        const std::uint64_t ring_hash = match.state_hash();

        for (int i = 0; i < combat::kHitStopFrames + 1; ++i) tick(match, input);
        const Match::Snapshot aged_ring = match.capture_state();
        assert(aged_ring.traps[0].active);
        assert(aged_ring.traps[0].ticks_remaining == 59);
        assert(match.fighter(1).damage_percent() == 16);

        assert(match.restore_state(ring_checkpoint));
        assert(match.state_hash() == ring_hash);
        assert(match.capture_state().traps[0].ticks_remaining == 60);

        assert(match.restore_state(charge_checkpoint));
        assert(match.fighter(0).ember_burst_charging());
        assert(match.fighter(0).ember_burst_charge_ticks() == 16);
        assert(match.fighter(1).damage_percent() == 0);
        assert(!match.capture_state().traps[0].active);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        // Grounded Ground Slam produces a wide upward shockwave on group 1.
        input.set_held_for_test(SDLK_S, true);
        input.set_held_for_test(SDLK_U, true);
        tick(match, input);
        for (int i = 0; i < 20; ++i) tick(match, input);
        assert(match.fighter(0).current_attack_id() == AttackId::DownSpecial
               || match.fighter(0).state() == Fighter::State::Idle);
        assert(match.fighter(0).has_hit_group(1));
        assert(match.fighter(1).damage_percent() == 11);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        // Begin the same move airborne. The fighter falls through the dive
        // phase and creates the group-1 ground shockwave once it lands.
        match.fighter(0).body().y -= 120.0f;
        match.fighter(0).set_grounded_for_test(false);
        match.fighter(0).velocity() = Vec2{0.0, 4.0};
        input.set_held_for_test(SDLK_S, true);
        input.set_held_for_test(SDLK_U, true);
        tick(match, input);
        for (int i = 0; i < 30; ++i) tick(match, input);
        assert(match.fighter(0).is_grounded());
        assert(match.fighter(0).has_hit_group(1));
        assert(match.fighter(1).damage_percent() == 11);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        // P2 Torga uses Down + Special for Quake Stomp. Put P1 under the
        // ground wave and verify the grounded, full-strength shockwave.
        const float torga_x = match.fighter(1).body().x;
        match.fighter(0).body().x = torga_x + 8.0f;
        input.set_held_for_test(SDLK_KP_4, true);
        input.set_held_for_test(SDLK_DOWN, true);
        tick(match, input);
        for (int i = 0; i < 19; ++i) tick(match, input);

        assert(match.fighter(1).current_attack_id() == AttackId::DownSpecial
               || match.fighter(1).state() == Fighter::State::Idle
               || match.fighter(1).state() == Fighter::State::Hitstun);
        assert(match.fighter(0).damage_percent() == 11);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        // P2 faces left. Boulder Charge should close the gap and connect
        // with its custom heavy shoulder hitbox rather than generic Flare Dash.
        match.fighter(0).body().x = 186.0f;
        match.fighter(1).body().x = 250.0f;
        input.set_held_for_test(SDLK_KP_4, true);
        input.set_held_for_test(SDLK_LEFT, true);
        tick(match, input);
        for (int i = 0; i < 12; ++i) tick(match, input);

        assert(match.fighter(0).damage_percent() == 12);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        // Torga's Rockfall Leap is intentionally shorter than Kaelen's
        // Phoenix recovery, then produces a downward impact on descent.
        match.fighter(0).body().x = match.fighter(1).body().x + 4.0f;
        input.set_held_for_test(SDLK_KP_4, true);
        input.set_held_for_test(SDLK_KP_8, true);
        tick(match, input);
        for (int i = 0; i < 28; ++i) tick(match, input);

        assert(match.fighter(0).damage_percent() == 5
               || match.fighter(0).damage_percent() == 10);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);
        match.fighter(0).set_grounded_for_test(false);

        // Neutral Air has two authored hit groups. Group 0 lands first;
        // after hit-stop, group 1 remains eligible and lands once as the
        // follow-through instead of being suppressed by a move-wide hit flag.
        input.set_held_for_test(SDLK_L, true);
        tick(match, input);
        for (int i = 0; i < 18; ++i) tick(match, input);

        assert(match.fighter(1).damage_percent() == 10);
        assert(match.fighter(0).has_hit_group(0));
        assert(match.fighter(0).has_hit_group(1));
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);
        match.fighter(0).set_surge_meter_for_test(combat::kSurgeMeterMax);
        input.set_held_for_test(SDLK_Y, true); // activate P1 Surge
        input.set_held_for_test(SDLK_J, true); // and start Jab in the same tick
        tick(match, input);
        assert(match.fighter(0).surge_active());
        for (int i = 0; i < 18; ++i) tick(match, input);
        assert(match.fighter(1).damage_percent() == 4); // round(3 * 1.25)
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);
        match.fighter(0).set_forge_heat_for_test(2);

        // Charged Ember Burst without three Forge Heat stacks must not
        // create the persistent Flame Ring trap.
        input.set_held_for_test(SDLK_U, true);
        tick(match, input);
        for (int i = 0; i < 8; ++i) tick(match, input);
        input.poll_key_for_test(SDLK_U, false);
        tick(match, input);
        const Match::Snapshot snapshot = match.capture_state();
        for (const Match::TrapState& trap : snapshot.traps)
            assert(!trap.active);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        // The first Flare Dash uses the normal group 0 move data. Releasing
        // and re-pressing Special inside the 10-tick cancel window enables
        // the separate group 1 slash for three active ticks.
        Fighter& kaelen = match.fighter(0);
        Fighter& torga = match.fighter(1);
        torga.body().x = kaelen.body().x + 260.0f;

        input.set_held_for_test(SDLK_D, true);
        input.set_held_for_test(SDLK_U, true);
        tick(match, input);
        assert(kaelen.current_attack_id() == AttackId::SideSpecial);
        assert(kaelen.flare_followup_available());

        for (int i = 0; i < 3; ++i) tick(match, input);
        input.poll_key_for_test(SDLK_U, false);
        tick(match, input);
        assert(kaelen.flare_followup_available());

        input.set_held_for_test(SDLK_U, true);
        tick(match, input);
        assert(!kaelen.flare_followup_available());
        assert(kaelen.flare_followup_active_ticks() == 3);

        const Match::Snapshot followup_snapshot = match.capture_state();
        assert(followup_snapshot.traps[0].active);
        assert(followup_snapshot.traps[0].owner_index == 0);
        assert(followup_snapshot.traps[0].damage == 2);
        assert(followup_snapshot.traps[0].ticks_remaining == 18);
        const std::uint64_t followup_hash = match.state_hash();
        assert(followup_snapshot.version == 13);
        tick(match, input);
        assert(match.fighter(0).flare_followup_active_ticks() == 2);
        assert(match.restore_state(followup_snapshot));
        assert(match.state_hash() == followup_hash);

        // Match restore replaces its Fighter objects. Reacquire references
        // rather than using references to the pre-restore instances.
        Fighter& restored_kaelen = match.fighter(0);
        Fighter& restored_torga = match.fighter(1);
        assert(restored_kaelen.flare_followup_active_ticks() == 3);

        // Group 0 is outside its box while group 1's wider follow-up overlaps.
        restored_torga.body().x = restored_kaelen.body().x + 72.0f;
        restored_torga.body().y = restored_kaelen.body().y + 14.0f;
        restored_torga.velocity() = Vec2{0.0, 0.0};
        restored_torga.set_grounded_for_test(true);
        tick(match, input);

        assert(restored_kaelen.has_hit_group(1));
        assert(!restored_kaelen.has_hit_group(0));
        assert(restored_torga.damage_percent() == 5);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        // No re-press means the cancel window expires and never activates
        // the follow-up slash.
        input.set_held_for_test(SDLK_D, true);
        input.set_held_for_test(SDLK_U, true);
        tick(match, input);
        input.poll_key_for_test(SDLK_U, false);
        tick(match, input);
        for (int i = 0; i < 10; ++i) tick(match, input);
        assert(!match.fighter(0).flare_followup_available());
        assert(match.fighter(0).flare_followup_active_ticks() == 0);
        const Match::Snapshot no_followup_snapshot = match.capture_state();
        for (const Match::TrapState& trap : no_followup_snapshot.traps)
            assert(!trap.active);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        // Jab + Shield starts Grab and bypasses P2's active guard. The target
        // is frozen in Grabbed state and the attacker can pummel or throw.
        input.set_held_for_test(SDLK_J, true);
        input.set_held_for_test(SDLK_O, true);
        input.set_held_for_test(SDLK_KP_5, true);
        tick(match, input);
        for (int i = 0; i < 12; ++i) tick(match, input);

        assert(match.fighter(0).current_attack_id() == AttackId::Grab);
        assert(match.fighter(0).attack_has_hit());
        assert(match.fighter(1).is_grabbed());
        assert(match.fighter(1).grabbed_by_player() == 0);
        assert(match.fighter(1).damage_percent() == 0);

        // The entire hold/owner/timer state is deterministic across a Match
        // Snapshot restore, including the paused Grab attack on the attacker.
        const Match::Snapshot grabbed_snapshot = match.capture_state();
        const std::uint64_t grabbed_hash = match.state_hash();
        assert(grabbed_snapshot.version == 13);
        assert(match.restore_state(grabbed_snapshot));
        assert(match.state_hash() == grabbed_hash);
        assert(match.fighter(1).is_grabbed());
        assert(match.fighter(1).grabbed_by_player() == 0);

        // Release the grab chord, then press Jab for a pummel.
        input.poll_key_for_test(SDLK_J, false);
        input.poll_key_for_test(SDLK_O, false);
        input.poll_key_for_test(SDLK_KP_5, false);
        tick(match, input);
        input.set_held_for_test(SDLK_J, true);
        tick(match, input);
        assert(match.fighter(1).is_grabbed());
        assert(match.fighter(1).damage_percent() == combat::kGrabPummelDamage);

        // Strong + forward direction performs a throw and releases the
        // target into hitstun. The attacker exits the paused Grab state.
        input.poll_key_for_test(SDLK_J, false);
        tick(match, input);
        input.set_held_for_test(SDLK_K, true);
        input.set_held_for_test(SDLK_D, true);
        tick(match, input);
        assert(!match.fighter(1).is_grabbed());
        assert(match.fighter(1).damage_percent() > combat::kGrabPummelDamage);
        assert(match.fighter(1).state() == Fighter::State::Hitstun);
        assert(match.fighter(0).current_attack_id() == AttackId::None);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);
        input.set_held_for_test(SDLK_J, true);
        input.set_held_for_test(SDLK_O, true);
        tick(match, input);
        for (int i = 0; i < 12; ++i) tick(match, input);
        assert(match.fighter(1).is_grabbed());

        // If the grabber is interrupted by hitstun before the throw, the
        // held fighter is released immediately on the next Match tick.
        match.fighter(0).stun_for(8);
        tick(match, input);
        assert(match.fighter(0).state() == Fighter::State::Hitstun);
        assert(!match.fighter(1).is_grabbed());
        assert(match.fighter(1).grabbed_by_player() == -1);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        // P1 uses Special+Shield just before P2's Jab connects. The counter
        // negates the Jab and stuns the attacker without damaging P1.
        input.set_held_for_test(SDLK_U, true);
        input.set_held_for_test(SDLK_O, true);
        input.set_held_for_test(SDLK_KP_1, true);
        tick(match, input);
        assert(match.fighter(0).counter_active());
        const Match::Snapshot counter_snapshot = match.capture_state();
        const std::uint64_t counter_hash = match.state_hash();
        assert(match.restore_state(counter_snapshot));
        assert(match.state_hash() == counter_hash);
        assert(match.fighter(0).counter_active());
        for (int i = 0; i < 4; ++i) tick(match, input);
        assert(match.fighter(0).damage_percent() == 0);
        assert(match.fighter(1).state() == Fighter::State::Hitstun);
        assert(!match.fighter(0).counter_active());
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        // P1 uses the active Forward Tilt + Shield bindings to activate
        // Reflector; do not confuse the D movement key with Forward Tilt.
        const KeyBindings& p1_keys = InputMap::bindings(0);
        input.set_held_for_test(p1_keys.ftilt, true);
        input.set_held_for_test(p1_keys.shield, true);
        tick(match, input);
        assert(match.fighter(0).reflector_active());
        assert(match.fighter(0).current_attack_id() == AttackId::None);
        assert(match.fighter(0).state() == Fighter::State::Idle);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);
        const Aabb& target = match.fighter(0).body();
        const int slot = match.spawn_projectile(
            1, Aabb{272.0f, target.y + 20.0f, 12.0f, 12.0f},
            Vec2{-8.0, 0.0}, 7, 180, 6, 5, 14, 120);
        assert(slot >= 0);
        tick(match, input);
        assert(match.fighter(0).damage_percent() == 7);
        const Match::Snapshot hit_snapshot = match.capture_state();
        assert(!hit_snapshot.projectiles[static_cast<std::size_t>(slot)].active);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);
        const Aabb& target = match.fighter(0).body();
        const int slot = match.spawn_projectile(
            1, Aabb{272.0f, target.y + 20.0f, 12.0f, 12.0f},
            Vec2{-8.0, 0.0}, 7, 180, 6, 5, 14, 120);
        assert(slot >= 0);

        // Counter catches an incoming projectile and punishes its owner.
        input.set_held_for_test(SDLK_U, true);
        input.set_held_for_test(SDLK_O, true);
        tick(match, input);
        assert(match.fighter(0).damage_percent() == 0);
        assert(match.fighter(1).state() == Fighter::State::Hitstun);
        assert(!match.capture_state().projectiles[static_cast<std::size_t>(slot)].active);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);

        // Use the live P1 bindings rather than hard-coded keycodes, and
        // assert the production InputMap actually emits the reflector chord.
        const KeyBindings& p1_keys = InputMap::bindings(0);
        input.set_held_for_test(p1_keys.ftilt, true);
        input.set_held_for_test(p1_keys.shield, true);
        const InputMap::Sample reflector_input = InputMap::sample(input, 0);
        assert(reflector_input.combat.reflector_pressed);
        assert(!reflector_input.combat.ftilt_pressed);
        tick(match, input);
        assert(match.fighter(0).reflector_active());
        input.poll_key_for_test(p1_keys.ftilt, false);
        input.poll_key_for_test(p1_keys.shield, false);
        const Aabb& target = match.fighter(0).body();
        const int slot = match.spawn_projectile(
            1, Aabb{272.0f, target.y + 20.0f, 12.0f, 12.0f},
            Vec2{-8.0, 0.0}, 7, 180, 6, 5, 14, 120);
        assert(slot >= 0);
        tick(match, input);

        const Match::Snapshot reflected = match.capture_state();
        assert(reflected.version == 13);
        assert(reflected.projectiles[static_cast<std::size_t>(slot)].active);
        assert(reflected.projectiles[static_cast<std::size_t>(slot)].owner_index == 0);
        assert(reflected.projectiles[static_cast<std::size_t>(slot)].reflect_count == 1);
        assert(reflected.projectiles[static_cast<std::size_t>(slot)].velocity.x > 0.0);
        const std::uint64_t reflected_hash = match.state_hash();

        tick(match, input);
        assert(match.fighter(1).damage_percent() == 7);
        assert(!match.capture_state().projectiles[static_cast<std::size_t>(slot)].active);

        assert(match.restore_state(reflected));
        assert(match.state_hash() == reflected_hash);
        assert(match.capture_state().projectiles[static_cast<std::size_t>(slot)].owner_index == 0);
    }

    {
        Match match;
        InputManager input;
        prepare_two_humans(match, input);
        const int p1 = match.spawn_projectile(
            0, Aabb{254.0f, 100.0f, 12.0f, 12.0f},
            Vec2{2.0, 0.0}, 4, 0, 4, 2, 8, 120, 1);
        const int p2 = match.spawn_projectile(
            1, Aabb{266.0f, 100.0f, 12.0f, 12.0f},
            Vec2{-2.0, 0.0}, 4, 180, 4, 2, 8, 120, 1);
        assert(p1 >= 0 && p2 >= 0);
        tick(match, input);
        const Match::Snapshot clashes = match.capture_state();
        assert(!clashes.projectiles[static_cast<std::size_t>(p1)].active);
        assert(!clashes.projectiles[static_cast<std::size_t>(p2)].active);
    }

    {
        Arena arena;
        Fighter fighter(0, arena);
        fighter.set_invuln_frames_for_test(2);
        const auto ignored = fighter.receive_hit(10, Vec2{1.0, -1.0}, 12, 1);
        assert(ignored == Fighter::HitOutcome::Ignored);
        assert(fighter.damage_percent() == 0);
    }
    return 0;
}
