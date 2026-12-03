# Combat System

| Field | Value |
|---|---|
| Purpose | Specifies the combat engine, data model and edge cases. |
| Status | G3 ENGINEERING CLOSED — 19-move content, frame-exact scenarios, projectile/trap lifecycle, defensive interactions and entity-inclusive replay branches pass Linux/Windows CI; owner visual hitbox review is separate sign-off. |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 00_SHARED_CONSTANTS.md |
| Related | 04, 05, 19 |
| Revision date | 2026-12-03 |
| Open questions | See 27_DECISION_LOG.md |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

Baseline (PARTIALLY VERIFIED): 19 non-sentinel `AttackId` values map to the 19 schema-1 JSON definitions. Runtime includes data-driven AABB/circle hitboxes, per-swing groups with optional content-authored re-hit cooldowns, same-tick trades, basic priority/clank, eight-move staleness, hit-stop, shield/parry/dodge, Grab/Pummel/directional Throw, a bounded projectile pool, melee/projectile Counter, projectile Reflector/clashes, and P4 fighter hooks. The four-slot Match trap pool now supports optional JSON-authored trap recipes and a shared spawn/lifecycle API; Kaelen's max-Heat Flame Ring is the first authored consumer. Torga's Quake Stomp now authors a projectile recipe in its fighter JSON catalog; the shared parser and Match spawn path are wired and CI-tested. A reusable CombatScenario DSL is used by the projectile/replay test. A shape-aware two-fighter damage-priority resolver is covered at the exact 8/9-point boundary. The accepted engineering matrix covers projectile Counter/Reflector/Guard/Armor/Dodge/KO/piercing/clash/ownership paths, trap Guard/Armor/Dodge/owner-KO/rehit paths, melee Armor and Grab bypass, plus multi-entity deterministic replay. This is a representative risk-based matrix rather than every theoretical pairwise permutation.

## 1. Attack state machine
`Idle -> Startup -> Active -> Recovery -> Idle`, with cancel windows. Frame index counts ticks from 0. Active window = `[startup, startup+active)` (matches `attack_frame_is_active`). Buffering: a press during the last 6 ticks of recovery executes on first actionable tick (04).

## 2. Hitboxes and hurtboxes
Each move: list of hitbox *keyframes* `{t0, t1, shape(AABB|circle), off, size, damage, angle, base_kb, kb_scale, hitstun, group, min_heat?, fx, rehit_ticks?}`. Fighter hurtbox is currently the body AABB (48x64). Implemented: one hit per group per swing by default; a positive `rehit_ticks` permits the group to connect again after a bounded fixed-tick cooldown (0 = once per swing). Timers are stored in Fighter Snapshot and Match state hash. Every keyframe in a group must use the same cooldown. Optional `min_heat` (0..3) gates a keyframe. Match gathers both attacks before resolution, preserving same-tick trades.

## 3. Damage and knockback (initial)
`KB = (base_kb + kb_scale * damage_percent_after_hit / kKnockbackDamageDivisor) * (100 / weight) * SurgeKnockbackMultiplier * HeatMultiplier`. Weight is now sourced from the selected fighter profile (Kaelen 100, Torga 135). Hitstun uses the keyframe's authored value with the four-tick minimum clamp. Surge multipliers remain 1.25 damage / 1.15 knockback.

## 4. DI and hitstun
During hitstun the victim holds a direction: launch vector rotates up to 15 degrees toward the held direction (PARTIALLY VERIFIED); survival DI/ASDI details in 04.

## 5. Hit stop
3 ticks default (VERIFIED), heavy hits +2; both parties frozen, victim may DI during hit-stop (shake offset presentation only).

## 6. Armor
PARTIALLY IMPLEMENTED: Torga's fighter hook applies a damage threshold while armor frames are active, spends stamina on absorbed hits, breaks into cooldown at zero stamina, and regenerates stamina over time. The state is snapshot-backed and has focused hook coverage. Per-fighter authored armor schedules and the full grab/projectile/armor interaction matrix remain open.

## 7. Shield, parry, dodge
Shield drains 2/tick, regens 3/tick (VERIFIED); damage absorbed costs 40 per % (VERIFIED); break stun 70 (VERIFIED). Parry: first 6 ticks of shield, attacker stunned 24 (VERIFIED). Dodge: 24 ticks, invuln 2..14 (VERIFIED), cooldown 40.

## 8. Grabs/throws (IMPLEMENTED; FULL MATRIX OPEN)
Jab+Shield starts a grounded Grab with a 6-tick startup, 3 active ticks, and 24 recovery. It bypasses Guard and Torga Armor while respecting dodge and respawn invulnerability. A successful grab holds the target for a bounded damage-scaled duration; Jab pummels on a 12-tick cooldown; Strong/Special selects a directional throw. Timeout, interruption, KO, or a new hit releases the target. Grab state is included in Fighter Snapshot and Match state hash. Focused runtime tests exist; ledge/trap/airborne edge cases and balance remain open.

## 9. Projectiles (PARTIALLY IMPLEMENTED)
Match owns a bounded 24-slot, value-only projectile pool. A projectile stores owner slot, AABB, velocity, damage/knockback, hitstun, priority, HP, remaining lifetime, reflect count, owner-death policy, piercing flag, and per-player rehit timers. Projectiles advance in fixed ticks, expire by lifetime or blast-zone exit, resolve against Guard/Armor/Counter/Reflector, can transfer ownership and reverse direction on reflection, and clash by priority/HP. Projectile state is included in Match Snapshot v15, restore validation, and state hash. Optional JSON `projectile` recipes now author spawn tick, heat gate, geometry, velocity, combat payload, lifetime, priority, HP, owner-death policy and piercing. Torga's Quake Stomp is the first consumer; an end-to-end test drives the P2 input route, verifies the hit, and branches a snapshot containing both a live projectile and trap. Exhaustive projectile-vs-trap/armor/counter/reflector/piercing/owner-death interactions remain open.

## 10. Traps (PARTIALLY IMPLEMENTED)
Match owns a fixed four-slot, value-only trap pool included in Match Snapshot v14, restore validation, and state hash. The optional move JSON `trap` recipe is validated and spawns through `Match::spawn_trap`; supported fields include spawn tick, heat gate, geometry, damage/angle/knockback, lifetime, arm delay, re-hit interval, per-owner cap, target mask, and owner-death policy. Kaelen's 3-Heat Ember Burst now authors its 60-tick Flame Ring in `assets/data/moves.json`; Flare Dash's short trail uses the same lifecycle API. More authored trap moves and deeper interaction tests remain open.

## 11. Counters and reflectors (PARTIALLY IMPLEMENTED)
Counter activates through Special+Shield, negates a qualifying melee/projectile hit, and stuns the attacker while granting Surge to the defender; Grab bypasses Counter. Reflector activates through ForwardTilt+Shield and redirects incoming projectiles by reversing velocity and transferring projectile ownership, with a bounded reflect count. Active windows/cooldowns and state are runtime-backed and snapshot-tested. Per-fighter authored timing and full interaction/balance coverage remain open.

## 12. Priority and clanking
Initial rules are implemented for two simultaneous fighters: directly overlapping active hitboxes with a damage difference >= 9 cancel the weaker swing while the stronger swing continues; otherwise both swings are cancelled into a 10-tick recovery using the current Hitstun lock state. The pure `resolve_hitbox_clash` resolver is used by Match and has a table-driven test for equal priority, an 8-point difference, the exact 9-point boundary, either winning direction, misses, circle-circle and circle-AABB contact. Reciprocal contacts whose hitboxes do not collide can trade. The Hitstun reuse is functional but a dedicated Clank animation/state remains a presentation follow-up.

## 13. Invulnerability
Sources: respawn (90 ticks VERIFIED as 1.5 s), dodge, specific move frames, ledge. Invulnerable defenders still show hit effect "whiff"; grabs ignore intangible only if listed.

## 14. Combo windows and staleness
Combos are not guaranteed: hitstun and DI make true combos rare at higher %. Implemented staleness: a successfully connecting move is appended once per swing to an eight-entry per-fighter history; each previous occurrence reduces the next use's damage by 5%, with a 60% floor. The multiplier is captured when the swing starts, so all hit groups in a multi-hit move use the same value. History and the in-progress multiplier are included in Fighter snapshots and Match state hash.

## 15. Data representation
Moves are stored as JSON. The shared schema-1 baseline contains 19 entries, and all 19 non-sentinel `AttackId` values map to those IDs (`jab2`, `jab3`, and `grab` included). P4 adds `assets/data/fighters/kaelen.json` and `torga.json`; each current fighter catalog contains all 19 move IDs and is loaded by `FighterId`. `Match::find_move_for_slot` prefers the selected fighter catalog and falls back to the shared baseline only when an entry is absent. Match Snapshot v15 records and validates the per-fighter catalog content hashes. Keyframes support AABB/circle shapes, groups, and optional `min_heat` requirements. Example (Jab, illustrative initial targets):
```json
{ "id":"jab","category":"ground","startup":4,"active":3,"recovery":9,
  "cancel":{"to":["jab2"],"from":7,"to_tick":13},
  "hitboxes":[{"t0":4,"t1":6,"shape":"aabb","off":[30,18],"size":[34,22],
    "damage":3,"angle":361,"base_kb":20,"kb_scale":6,"hitstun":9,"group":0,"min_heat":0,"fx":"spark_light"}] }
```
C++ hooks: `onStart`, `onActive(tick)`, `onHit`, `onEnd` registered by name for unique behavior (05).

## 16. Tests
Per move: frame-exact scenario (press at tick 0 -> hitbox appears at startup; ends at startup+active; actionable at total). Coverage includes 16 representative frame-exact standard-move fixtures plus Jab2/Jab3 and Grab, fighter-special scenarios, projectile hit/counter/reflect/clash, re-hit cooldown parsing/expiry/snapshot, trap lifecycle (arm delay, target mask, owner cap, owner death), and snapshot v15. The shape-aware two-fighter priority matrix covers all resolver outcomes and overlap shapes. `CombatScenario` drives the JSON-authored Quake Stomp projectile through InputManager/InputMap/Match/Fighter, then snapshots simultaneous projectile+trap state and verifies deterministic branching by per-tick state hashes. The dedicated replay-branch regression forks two distinct live-input branches from one entity-inclusive snapshot and checks each against an independent replay clone on every tick. Additional fixtures cover projectile-vs-Guard/Armor/Counter/Reflector/Dodge/KO, piercing HP, owner-death policy, trap-vs-Guard/Armor/Dodge/owner-KO, melee-vs-Armor, and Grab armor bypass. Linux and Windows Release CTest pass 46/46 on run [#47091097626](https://github.com/omarbt2/ember-clash/actions/runs/47091097626). Owner visual hitbox alignment/readability review remains a manual sign-off item.


## G3 verified engineering closure — 2026-12-03

Source commit: `b3b7108211536bff39ae9a3147adc7d29838ec10`. CI [#47091097626](https://github.com/omarbt2/ember-clash/actions/runs/47091097626): Linux 46/46, Windows 46/46, WASM Release PASS, Production Bible PASS, Art Pipeline PASS. See `docs/rebirth/work-packages/P3_Combat_Engine.md` for the frozen engineering-scope policy. Visual overlay review is manual and remains owner sign-off.
