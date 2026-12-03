#include "Core/Settings.h"
#include "Gameplay/InputMap.h"
#include "Gameplay/Match.h"
#include "Input/InputManager.h"
#include <cassert>
using namespace ember;
namespace {
void configure(Match& match) {
    Settings defaults; defaults.reset_to_defaults();
    InputMap::apply_p1_from_ints(defaults.p1_bindings.data(), defaults.p1_bindings.size());
    InputMap::apply_p2_from_ints(defaults.p2_bindings.data(), defaults.p2_bindings.size());
    match.set_ai(0, nullptr); match.set_ai(1, nullptr);
    assert(match.set_fighter_id(0, FighterId::KaelenAshforge));
    assert(match.set_fighter_id(1, FighterId::TorgaStonehide));
    match.force_live_state_for_test();
    const float y = match.fighter(1).body().y;
    match.fighter(0).body().x = 180.0f; match.fighter(1).body().x = 340.0f;
    match.fighter(0).body().y = y; match.fighter(1).body().y = y;
    match.fighter(0).set_grounded_for_test(true); match.fighter(1).set_grounded_for_test(true);
    match.fighter(0).velocity() = Vec2{0,0}; match.fighter(1).velocity() = Vec2{0,0};
}
void tick(Match& match, InputManager& input, int count=1) {
    for (int i=0;i<count;++i) { match.update(input); input.begin_frame_for_test(); }
}
int spawn(Match& m, int owner=0, int priority=5, int hp=1, bool piercing=false) {
    return m.spawn_projectile(owner,
        Aabb{320.0f,m.fighter(1).body().y+20.0f,24.0f,16.0f},
        Vec2{5.0,0.0},4,30,5,5,12,80,priority,hp,false,piercing);
}
const Match::ProjectileState* active(const Match::Snapshot& s) {
    for (const auto& p:s.projectiles) if (p.active) return &p;
    return nullptr;
}
}
int main() {
    const KeyBindings p2=InputMap::bindings(1);
    // Counter consumes the projectile and stuns its owner.
    {
        Match m; InputManager in; configure(m);
        in.set_held_for_test(p2.special,true); in.set_held_for_test(p2.shield,true);
        tick(m,in); assert(m.fighter(1).counter_active());
        assert(spawn(m)==0); tick(m,in);
        assert(active(m.capture_state())==nullptr);
        assert(m.fighter(1).damage_percent()==0);
        assert(m.fighter(0).state()==Fighter::State::Hitstun);
    }
    // Reflector transfers ownership and returns the projectile to its source.
    {
        Match m; InputManager in; configure(m);
        in.set_held_for_test(p2.ftilt,true); in.set_held_for_test(p2.shield,true);
        tick(m,in); assert(m.fighter(1).reflector_active());
        in.set_held_for_test(p2.ftilt,false); in.set_held_for_test(p2.shield,false);
        assert(spawn(m)==0); tick(m,in);
        const auto reflected_state=m.capture_state();
        const auto* p=active(reflected_state);
        assert(p && p->owner_index==1 && p->reflect_count==1 && p->velocity.x<0.0);
        assert(m.fighter(1).damage_percent()==0);
        bool hit=false;
        for(int i=0;i<60;++i) { tick(m,in); if(m.fighter(0).damage_percent()>=4){hit=true;break;} }
        assert(hit && m.fighter(0).damage_percent()==4 && m.fighter(1).damage_percent()==0);
    }
    // Guard blocks projectile damage while consuming shield.
    {
        Match m; InputManager in; configure(m);
        in.set_held_for_test(p2.shield,true); tick(m,in);
        assert(m.fighter(1).state()==Fighter::State::Guard);
        const int before=m.fighter(1).capture_state().shield;
        assert(spawn(m)==0); tick(m,in);
        assert(m.fighter(1).damage_percent()==0);
        assert(m.fighter(1).capture_state().shield<before);
        assert(active(m.capture_state())==nullptr);
    }
    // Traps also route through Guard and retain their own re-hit/lifetime state.
    {
        Match m; InputManager in; configure(m);
        in.set_held_for_test(p2.shield,true); tick(m,in);
        const int before=m.fighter(1).capture_state().shield;
        assert(m.spawn_trap(0,m.fighter(1).body(),4,90,5,2,12,40,0,5,1,2,false)==0);
        tick(m,in); const auto s=m.capture_state();
        assert(m.fighter(1).damage_percent()==0);
        assert(m.fighter(1).capture_state().shield<before);
        assert(s.traps[0].active && s.traps[0].rehit_ticks[1]==5);
    }
    // Higher-priority projectile survives a crossing clash; lower HP is spent.
    {
        Match m; InputManager in; configure(m);
        const float y=m.fighter(1).body().y+20.0f;
        assert(m.spawn_projectile(0,Aabb{250,y,24,16},Vec2{5,0},3,30,4,4,8,40,10,1,false,false)==0);
        assert(m.spawn_projectile(1,Aabb{265,y,24,16},Vec2{-5,0},3,150,4,4,8,40,2,1,false,false)==1);
        tick(m,in); const auto s=m.capture_state();
        assert(s.projectiles[0].active && !s.projectiles[1].active);
    }
    // Piercing projectiles spend one HP on contact but remain authoritative
    // until their remaining HP reaches zero.
    {
        Match m; InputManager in; configure(m);
        assert(spawn(m,0,5,2,true)==0);
        auto initial=m.capture_state();
        assert(initial.projectiles[0].piercing && initial.projectiles[0].hp==2);
        tick(m,in);
        auto after=m.capture_state();
        assert(m.fighter(1).damage_percent()==4);
        assert(after.projectiles[0].active);
        assert(after.projectiles[0].hp==1);
        assert(after.projectiles[0].owner_index==0);
        assert(after.projectiles[0].rehit_ticks[1]>0);
    }
    // die_with_owner removes a projectile on the owner's KO tick before it
    // can damage the opponent.
    {
        Match m; InputManager in; configure(m);
        assert(m.spawn_projectile(0,
            Aabb{320.0f,m.fighter(1).body().y+20.0f,24.0f,16.0f},
            Vec2{5.0,0.0},4,30,5,5,12,80,5,1,true,false)==0);
        m.fighter(0).set_dead_for_test(true);
        tick(m,in);
        assert(active(m.capture_state())==nullptr);
        assert(m.fighter(1).damage_percent()==0);
    }

    // The reflector cap is inclusive: a projectile at the configured maximum
    // reflection count is consumed, not reflected a third time.
    {
        Match m; InputManager in; configure(m);
        in.set_held_for_test(p2.ftilt,true);
        in.set_held_for_test(p2.shield,true);
        tick(m,in);
        assert(m.fighter(1).reflector_active());
        in.set_held_for_test(p2.ftilt,false);
        in.set_held_for_test(p2.shield,false);
        assert(m.spawn_projectile(0,
            Aabb{320.0f,m.fighter(1).body().y+20.0f,24.0f,16.0f},
            Vec2{5.0,0.0},4,30,5,5,12,80,5,1,false,false)==0);
        auto checkpoint=m.capture_state();
        checkpoint.projectiles[0].reflect_count=combat::kMaxProjectileReflects;
        assert(m.restore_state(checkpoint));
        tick(m,in);
        assert(active(m.capture_state())==nullptr);
        assert(m.fighter(1).damage_percent()==0);
    }


    // Projectile contact must pass through the shared Fighter armor resolver.
    // Torga's Stone Guard absorbs hitstun/knockback but still takes damage;
    // the non-piercing projectile is consumed exactly once.
    {
        Match m; InputManager in; configure(m);
        in.set_held_for_test(p2.special,true);
        tick(m,in);
        assert(m.fighter(1).stone_guard_charging());
        assert(m.fighter(1).armor_active());
        assert(spawn(m)==0);
        tick(m,in);
        assert(m.fighter(1).damage_percent()==4);
        assert(m.fighter(1).state()!=Fighter::State::Hitstun);
        assert(!m.fighter(1).stone_guard_released());
        assert(active(m.capture_state())==nullptr);
    }

    // Persistent traps use the same armor contract as projectiles and melee:
    // damage is recorded, but Stone Guard prevents hitstun/launch. The trap
    // remains alive and records its per-target re-hit timer.
    {
        Match m; InputManager in; configure(m);
        in.set_held_for_test(p2.special,true);
        tick(m,in);
        assert(m.fighter(1).armor_active());
        assert(m.spawn_trap(0,m.fighter(1).body(),4,90,5,2,12,
                            40,0,5,1,2,false)==0);
        tick(m,in);
        const auto s=m.capture_state();
        assert(m.fighter(1).damage_percent()==4);
        assert(m.fighter(1).state()!=Fighter::State::Hitstun);
        assert(s.traps[0].active);
        assert(s.traps[0].rehit_ticks[1]==5);
    }


    // Dodge is an invulnerability outcome, not a successful contact. A
    // projectile must remain live and must not start its re-hit timer.
    {
        Match m; InputManager in; configure(m);
        in.set_held_for_test(p2.dodge,true);
        tick(m,in);
        assert(m.fighter(1).state()==Fighter::State::Dodge);
        m.fighter(1).set_dodge_state_for_test(combat::kDodgeInvulnStart, 20, 0);
        assert(m.fighter(1).dodge_invulnerable());
        assert(spawn(m)==0);
        tick(m,in);
        const auto s=m.capture_state();
        assert(m.fighter(1).damage_percent()==0);
        assert(s.projectiles[0].active);
        assert(s.projectiles[0].rehit_ticks[1]==0);
    }

    // Traps share Fighter::receive_hit dodge semantics. Unlike a successful
    // hit, a dodge does not consume the trap's per-target re-hit interval.
    {
        Match m; InputManager in; configure(m);
        in.set_held_for_test(p2.dodge,true);
        tick(m,in);
        assert(m.fighter(1).state()==Fighter::State::Dodge);
        m.fighter(1).set_dodge_state_for_test(combat::kDodgeInvulnStart, 20, 0);
        assert(m.fighter(1).dodge_invulnerable());
        assert(m.spawn_trap(0,m.fighter(1).body(),4,90,5,2,12,
                            40,0,5,1,2,false)==0);
        tick(m,in);
        const auto s=m.capture_state();
        assert(m.fighter(1).damage_percent()==0);
        assert(s.traps[0].active);
        assert(s.traps[0].rehit_ticks[1]==0);
    }


    // Melee hitboxes share the same armor resolver as projectiles and traps.
    // Torga keeps Stone Guard charged while Kaelen's Jab connects: damage is
    // recorded, but armor prevents hitstun and launch.
    {
        Match m; InputManager in; configure(m);
        const KeyBindings p1=InputMap::bindings(0);
        m.fighter(0).body().x=285.0f;
        m.fighter(1).body().x=340.0f;
        in.set_held_for_test(p2.special,true);
        tick(m,in);
        assert(m.fighter(1).armor_active());
        in.set_held_for_test(p1.jab,true);
        tick(m,in,14);
        assert(m.fighter(1).damage_percent()==3);
        assert(m.fighter(1).state()!=Fighter::State::Hitstun);
        assert(m.fighter(1).armor_active());
    }

    // Grab is intentionally the armor counter: it bypasses Stone Guard,
    // interrupts the charge, and enters the authoritative held-target state.
    {
        Match m; InputManager in; configure(m);
        const KeyBindings p1=InputMap::bindings(0);
        m.fighter(0).body().x=285.0f;
        m.fighter(1).body().x=340.0f;
        in.set_held_for_test(p2.special,true);
        tick(m,in);
        assert(m.fighter(1).armor_active());
        in.set_held_for_test(p1.jab,true);
        in.set_held_for_test(p1.shield,true);
        tick(m,in,14);
        assert(m.fighter(0).current_attack_id()==AttackId::Grab);
        assert(m.fighter(0).attack_has_hit());
        assert(m.fighter(1).is_grabbed());
        assert(m.fighter(1).grabbed_by_player()==0);
        assert(m.fighter(1).damage_percent()==0);
    }

    // Piercing projectiles spend one HP on guarded contact without applying damage.
    // The entity and target-specific re-hit timer must remain authoritative.
    {
        Match m; InputManager in; configure(m);
        in.set_held_for_test(p2.shield,true);
        tick(m,in);
        assert(m.fighter(1).state()==Fighter::State::Guard);
        const int shield_before=m.fighter(1).capture_state().shield;
        assert(spawn(m,0,5,2,true)==0);
        tick(m,in);
        const auto s=m.capture_state();
        const auto* p=active(s);
        assert(m.fighter(1).damage_percent()==0);
        assert(m.fighter(1).capture_state().shield<shield_before);
        assert(p && p->hp==1 && p->piercing);
        assert(p->rehit_ticks[1]>0);
    }

    // Piercing projectiles also preserve HP/lifetime after Stone Guard armor.
    // Armor records damage but suppresses hitstun; the projectile loses one HP.
    {
        Match m; InputManager in; configure(m);
        in.set_held_for_test(p2.special,true);
        tick(m,in);
        assert(m.fighter(1).armor_active());
        assert(spawn(m,0,5,2,true)==0);
        tick(m,in);
        const auto s=m.capture_state();
        const auto* p=active(s);
        assert(m.fighter(1).damage_percent()==4);
        assert(m.fighter(1).state()!=Fighter::State::Hitstun);
        assert(p && p->hp==1 && p->piercing);
        assert(p->rehit_ticks[1]>0);
    }

    // An independently-owned projectile survives its owner's KO and still
    // resolves against a live target when die_with_owner is false.
    {
        Match m; InputManager in; configure(m);
        assert(spawn(m,0,5,1,false)==0);
        m.fighter(0).set_dead_for_test(true);
        tick(m,in);
        assert(m.fighter(1).damage_percent()==4);
        assert(active(m.capture_state())==nullptr);
    }

    return 0;
}
