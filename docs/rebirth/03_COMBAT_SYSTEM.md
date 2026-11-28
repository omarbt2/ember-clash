# Combat System

| Field | Value |
|---|---|
| Purpose | Specifies the combat engine, data model and edge cases. |
| Status | IN PROGRESS - PARTIALLY VERIFIED (move catalog, hitbox groups, deterministic trades, priority/clank, staleness, Grab/Pummel/Throw, snapshottable Flame Ring trap, and P4 character hooks are in runtime; projectiles/counters and full phase gate remain open) |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 00_SHARED_CONSTANTS.md |
| Related | 04, 05, 19 |
| Revision date | 2026-11-24 |
| Open questions | See 27_DECISION_LOG.md |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

Baseline (PARTIALLY VERIFIED): 17 `AttackId`s, schema-1 JSON move catalog wired into Match, data-driven AABB/circle hitboxes, per-swing hit groups, deterministic same-tick trades, direct hitbox priority/clank, eight-move staleness, hit-stop, shield/parry/dodge, P4 fighter identity/weight, Forge Heat, Torga armor, and charge/release character specials. Grab/Pummel/directional Throw are now partially implemented and tested; projectiles, generic traps, counters/reflectors, and two entries in the 19-move target remain incomplete. The fixed Match trap pool currently backs only Kaelen's Flame Ring.

## 1. Attack state machine
`Idle -> Startup -> Active -> Recovery -> Idle`, with cancel windows. Frame index counts ticks from 0. Active window = `[startup, startup+active)` (matches `attack_frame_is_active`). Buffering: a press during the last 6 ticks of recovery executes on first actionable tick (04).

## 2. Hitboxes and hurtboxes
Each move: list of hitbox *keyframes* `{t0, t1, shape(AABB|circle), off, size, damage, angle, base_kb, kb_scale, hitstun, group, min_heat?, fx}`. Fighter hurtbox is currently the body AABB (48x64). Implemented: one hit per group per swing, group masks are included in Fighter snapshots/state hash, and separate groups may land on later active ticks. Optional `min_heat` (0..3) gates a keyframe. Match gathers all active attacks before resolution and uses a shared pre-resolution damage snapshot, so simultaneous trades are not lost to player-index iteration. `rehit_ticks` within one group remains unimplemented.

## 3. Damage and knockback (initial)
`KB = (base_kb + kb_scale * damage_percent_after_hit / kKnockbackDamageDivisor) * (100 / weight) * SurgeKnockbackMultiplier * HeatMultiplier`. Weight is now sourced from the selected fighter profile (Kaelen 100, Torga 135). Hitstun uses the keyframe's authored value with the four-tick minimum clamp. Surge multipliers remain 1.25 damage / 1.15 knockback.

## 4. DI and hitstun
During hitstun the victim holds a direction: launch vector rotates up to 15 degrees toward the held direction (PARTIALLY VERIFIED); survival DI/ASDI details in 04.

## 5. Hit stop
3 ticks default (VERIFIED), heavy hits +2; both parties frozen, victim may DI during hit-stop (shake offset presentation only).

## 6. Armor
`armor_threshold` (damage that does not cause flinch) active on listed ticks; damage still accrues. Heavy fighters: armored frames on specific smashes only.

## 7. Shield, parry, dodge
Shield drains 2/tick, regens 3/tick (VERIFIED); damage absorbed costs 40 per % (VERIFIED); break stun 70 (VERIFIED). Parry: first 6 ticks of shield, attacker stunned 24 (VERIFIED). Dodge: 24 ticks, invuln 2..14 (VERIFIED), cooldown 40.

## 8. Grabs/throws (MISSING; P3)
Grab 6 startup, 3 active, ~24 recovery (initial). Beats shield, loses to dodge and aerial attacks. Pummel 3 dmg at 20-tick cadence, throw by direction. Grab release after `kGrabHold = f(damage)`.

## 9. Projectiles (MISSING; P3)
Entity `{owner, fighter_slot, spawn_tick, lifetime_ticks, pos, vel, shape, group, reflect_count, destroyable_hp}`. Ownership = spawning fighter slot; lifetime capped (<= 300 ticks); max live projectiles per fighter and per match (16/64 budgets, 20). Projectile vs projectile: higher priority destroys lower; equal cancels both. Reflector flips owner (reflect_count++ to cap 2). Projectile persists when owner dies unless `die_with_owner`.

## 10. Traps (PARTIALLY IMPLEMENTED)
Match owns a fixed four-slot, value-only trap pool. Active trap state contains owner slot, AABB bounds, damage/knockback, lifetime, and per-player rehit ticks; it is included in Match Snapshot v8, restore validation, and state hash. Kaelen's 3-Heat Ember Burst spawns a 60-tick Flame Ring with 15-tick rehit cooldown, and traps persist after their owner is KO'd. Generic JSON-authored trap types, arming delay, owner/team policies, placement limit configuration, and broader lifetime tests remain open.

## 11. Counters and reflectors
MISSING in P3. Target design: counter window = N ticks; qualifying hits are negated and trigger a retaliation; counters lose to grabs. Reflector active ticks are authored in fighter data.

## 12. Priority and clanking
Initial rules are implemented for two simultaneous fighters: directly overlapping active hitboxes with a damage difference >= 9 cancel the weaker swing while the stronger swing continues; otherwise both swings are cancelled into a 10-tick recovery using the current Hitstun lock state. Reciprocal contacts whose hitboxes do not collide can trade. The Hitstun reuse is functional but a dedicated Clank animation/state remains a presentation follow-up.

## 13. Invulnerability
Sources: respawn (90 ticks VERIFIED as 1.5 s), dodge, specific move frames, ledge. Invulnerable defenders still show hit effect "whiff"; grabs ignore intangible only if listed.

## 14. Combo windows and staleness
Combos are not guaranteed: hitstun and DI make true combos rare at higher %. Implemented staleness: a successfully connecting move is appended once per swing to an eight-entry per-fighter history; each previous occurrence reduces the next use's damage by 5%, with a 60% floor. The multiplier is captured when the swing starts, so all hit groups in a multi-hit move use the same value. History and the in-progress multiplier are included in Fighter snapshots and Match state hash.

## 15. Data representation
Moves are intended to be stored as JSON (design target: 19). The schema-1 loader and starter catalog cover 17 moves currently mapped from `AttackId` (including Grab); the stated 19-move target still requires a documented roster decision for two more entries. Match consumes the catalog at runtime. Keyframes support AABB/circle shapes, groups, and optional `min_heat` requirements. Example (Jab, illustrative initial targets):
```json
{ "id":"jab","category":"ground","startup":4,"active":3,"recovery":9,
  "cancel":{"to":["jab2"],"from":7,"to_tick":13},
  "hitboxes":[{"t0":4,"t1":6,"shape":"aabb","off":[30,18],"size":[34,22],
    "damage":3,"angle":361,"base_kb":20,"kb_scale":6,"hitstun":9,"group":0,"min_heat":0,"fx":"spark_light"}] }
```
C++ hooks: `onStart`, `onActive(tick)`, `onHit`, `onEnd` registered by name for unique behavior (05).

## 16. Tests
Per move: frame-exact scenario (press at tick 0 -> hitbox appears at tick startup; ends at startup+active; actionable at total). Current coverage includes 17 catalog move entries, Grab hitbox geometry and parsing, heat-gated hitboxes, NAir multi-hit groups, same-tick trades, Jab clank, FSmash priority, eight-move staleness floor/snapshot restore, and Match-level Grab guard bypass, pummel, throw, interruption release, and Snapshot restore. Full priority matrix, projectiles, generic traps, and deterministic multi-branch replay remain open.
