# Combat System

| Field | Value |
|---|---|
| Purpose | Specifies the combat engine, data model and edge cases. |
| Status | IN PROGRESS — PARTIALLY VERIFIED (19-move catalog, hitbox groups, deterministic trades, basic priority/clank, staleness, Grab/Pummel/Throw, bounded projectile pool, Counter/Reflector, Flame Ring trap, and P4 hooks have runtime code and focused tests; generic trap authoring and full phase gates remain open) |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 00_SHARED_CONSTANTS.md |
| Related | 04, 05, 19 |
| Revision date | 2026-11-30 |
| Open questions | See 27_DECISION_LOG.md |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

Baseline (PARTIALLY VERIFIED): 19 non-sentinel `AttackId` values are mapped to the 19 schema-1 JSON definitions in `assets/data/moves.json`. Runtime includes data-driven AABB/circle hitboxes, per-swing hit groups, same-tick trades, basic direct-hitbox priority/clank, eight-move staleness, hit-stop, shield/parry/dodge, Grab/Pummel/directional Throw, a bounded projectile pool, melee/projectile Counter, projectile Reflector, projectile clashes, and the P4 fighter identity/weight/Forge Heat/Torga armor hooks. The fixed four-slot Match trap pool currently has one authored consumer: Kaelen's max-Heat Flame Ring. Generic authored traps, same-group rehit timing, full priority matrix, and entity-inclusive combat replay acceptance remain incomplete.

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
PARTIALLY IMPLEMENTED: Torga's fighter hook applies a damage threshold while armor frames are active, spends stamina on absorbed hits, breaks into cooldown at zero stamina, and regenerates stamina over time. The state is snapshot-backed and has focused hook coverage. Per-fighter authored armor schedules and the full grab/projectile/armor interaction matrix remain open.

## 7. Shield, parry, dodge
Shield drains 2/tick, regens 3/tick (VERIFIED); damage absorbed costs 40 per % (VERIFIED); break stun 70 (VERIFIED). Parry: first 6 ticks of shield, attacker stunned 24 (VERIFIED). Dodge: 24 ticks, invuln 2..14 (VERIFIED), cooldown 40.

## 8. Grabs/throws (IMPLEMENTED; FULL MATRIX OPEN)
Jab+Shield starts a grounded Grab with a 6-tick startup, 3 active ticks, and 24 recovery. It bypasses Guard and Torga Armor while respecting dodge and respawn invulnerability. A successful grab holds the target for a bounded damage-scaled duration; Jab pummels on a 12-tick cooldown; Strong/Special selects a directional throw. Timeout, interruption, KO, or a new hit releases the target. Grab state is included in Fighter Snapshot and Match state hash. Focused runtime tests exist; ledge/trap/airborne edge cases and balance remain open.

## 9. Projectiles (PARTIALLY IMPLEMENTED)
Match owns a bounded 24-slot, value-only projectile pool. A projectile stores owner slot, AABB, velocity, damage/knockback, hitstun, priority, HP, remaining lifetime, reflect count, owner-death policy, piercing flag, and per-player rehit timers. Projectiles advance in fixed ticks, expire by lifetime or blast-zone exit, resolve against Guard/Armor/Counter/Reflector, can transfer ownership and reverse direction on reflection, and clash by priority/HP. Projectile state is included in Match Snapshot v12, restore validation, and state hash. `Match::spawn_projectile` is runtime API/tested, but no fighter move currently authors a projectile from the shared JSON catalog; authored projectile attacks and a full lifecycle/priority matrix remain open.

## 10. Traps (PARTIALLY IMPLEMENTED)
Match owns a fixed four-slot, value-only trap pool. Active trap state contains owner slot, AABB bounds, damage/knockback, lifetime, and per-player rehit ticks; it is included in Match Snapshot v12, restore validation, and state hash. Kaelen's 3-Heat Ember Burst spawns a 60-tick Flame Ring with a 15-tick rehit cooldown, and traps persist after their owner is KO'd. Generic JSON-authored trap types, arming delay, owner/team policies, placement-limit configuration, and broader lifetime tests remain open.

## 11. Counters and reflectors (PARTIALLY IMPLEMENTED)
Counter activates through Special+Shield, negates a qualifying melee/projectile hit, and stuns the attacker while granting Surge to the defender; Grab bypasses Counter. Reflector activates through ForwardTilt+Shield and redirects incoming projectiles by reversing velocity and transferring projectile ownership, with a bounded reflect count. Active windows/cooldowns and state are runtime-backed and snapshot-tested. Per-fighter authored timing and full interaction/balance coverage remain open.

## 12. Priority and clanking
Initial rules are implemented for two simultaneous fighters: directly overlapping active hitboxes with a damage difference >= 9 cancel the weaker swing while the stronger swing continues; otherwise both swings are cancelled into a 10-tick recovery using the current Hitstun lock state. Reciprocal contacts whose hitboxes do not collide can trade. The Hitstun reuse is functional but a dedicated Clank animation/state remains a presentation follow-up.

## 13. Invulnerability
Sources: respawn (90 ticks VERIFIED as 1.5 s), dodge, specific move frames, ledge. Invulnerable defenders still show hit effect "whiff"; grabs ignore intangible only if listed.

## 14. Combo windows and staleness
Combos are not guaranteed: hitstun and DI make true combos rare at higher %. Implemented staleness: a successfully connecting move is appended once per swing to an eight-entry per-fighter history; each previous occurrence reduces the next use's damage by 5%, with a 60% floor. The multiplier is captured when the swing starts, so all hit groups in a multi-hit move use the same value. History and the in-progress multiplier are included in Fighter snapshots and Match state hash.

## 15. Data representation
Moves are stored as JSON. The current schema-1 catalog contains 19 entries, and all 19 non-sentinel `AttackId` values map to those IDs (`jab2`, `jab3`, and `grab` included). Match loads the shared catalog at runtime. Keyframes support AABB/circle shapes, groups, and optional `min_heat` requirements. Standard move tuning is shared between the two P4 fighters today; per-fighter catalog overrides remain a P4 gap. Example (Jab, illustrative initial targets):
```json
{ "id":"jab","category":"ground","startup":4,"active":3,"recovery":9,
  "cancel":{"to":["jab2"],"from":7,"to_tick":13},
  "hitboxes":[{"t0":4,"t1":6,"shape":"aabb","off":[30,18],"size":[34,22],
    "damage":3,"angle":361,"base_kb":20,"kb_scale":6,"hitstun":9,"group":0,"min_heat":0,"fx":"spark_light"}] }
```
C++ hooks: `onStart`, `onActive(tick)`, `onHit`, `onEnd` registered by name for unique behavior (05).

## 16. Tests
Per move: frame-exact scenario (press at tick 0 -> hitbox appears at startup; ends at startup+active; actionable at total). Current coverage includes 16 representative standard move fixtures plus separate Jab2/Jab3 cancel-chain and Grab runtime tests; fighter-specific scenarios cover charged Ember Burst/Flame Ring, Flare Dash follow-up, Ground Slam, Phoenix heat gating, Stone Guard, Boulder Charge, Rockfall Leap, and Quake Stomp. Combat-resolution tests also cover projectile hit/counter/reflect/clash and reflection ownership transfer. Full priority matrix, generic trap authoring, same-group rehit, and entity-inclusive multi-branch replay remain open.
