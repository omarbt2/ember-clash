# P3 + P4 Integration Audit — 2026-11-30

| Field | Value |
|---|---|
| Purpose | Reconcile the current P3 combat implementation and P4 fighter runtime against the actual source, tests, branches, and CI evidence. |
| Status | AUDIT COMPLETE — P3/P4 GATES NOT CLOSED |
| Owner | Project owner (omarbt2) |
| Audit branch | `work/p3-p4-combined-2026-11-30` |
| Current checkpoint | `8a4ea35b61afa1467a8c3b3b7db328fe5c627441` and follow-up integration commits |
| Revision date | 2026-11-30 |

Evidence labels: VERIFIED IN SOURCE, TEST PRESENT, CI VERIFIED, UNVERIFIED, OPEN.

## 1. Branch and CI facts

- P3 reference branch: `work/p3-windows-validation-2026-11-27`, checkpoint `a92731d40067ee1ffb77259488d224034ac54081`.
- P4 integration branch: `work/p4-two-fighters-start-2026-11-28`.
- Pull request #1 remains **DRAFT / OPEN / NOT MERGED / NOT MERGEABLE**. Do not treat the PR as an approved phase gate.
- The branches have diverged from their shared base. The P4 branch must be reconciled with the latest P3 branch before a merge; do not merge or cherry-pick the branch wholesale without conflict review.

### CI evidence

**P3 reference branch — CI verified:** GitHub Actions run #151 (`46377889424`) on P3 checkpoint `a92731d40067ee1ffb77259488d224034ac54081` completed successfully on 2026-11-30. Linux Release/headless CTest passed **33/33**; Windows Release CTest passed **33/33**; WebAssembly Release, production-document validation, and fighter-art pipeline validation also passed.

This run validates the P3 reference branch at that checkpoint. It does **not** validate the later P4 integration branch or the P4-only combat-resolution scenarios.

**Initial integration CI failures and fixes:** Run #120 failed Linux/Windows compilation because `tests/ember_test_combat_resolution.cpp` omitted `Gameplay/InputMap.h`; the include was added. A later CTest run exposed a wrong Reflector test binding (movement-right `D` instead of ForwardTilt); the test now uses `InputMap::bindings(0)`. The subsequent Windows run exposed a SegFault in the oversized combat test after adding snapshot coverage; the full re-hit regression was extracted into the focused `ember_test_p3_rehit_groups` executable without removing assertions.

**Latest confirmed CI before the new v14 trap work:** run `46474377250` passed **37/37 CTest** on Linux and Windows, plus WebAssembly, docs, and art-pipeline jobs. The v14 trap lifecycle updates below are in a fresh CI run and must not be treated as green until that run completes.

## 2. P3 implementation inventory

### Present in the P4 integration source

- The shared schema-1 JSON catalog contains 19 move definitions: Jab/Jab2/Jab3, Grab, the ground and aerial attacks, and four specials. The 19 non-sentinel `AttackId` values have corresponding catalog mappings.
- Match resolves data-authored AABB/circle hitboxes, multi-hit groups, heat-gated keyframes, same-tick trades, and basic hitbox priority/clank.
- Eight-entry move staleness, including the 60% floor and snapshot/hash state.
- Grab/Pummel/directional Throw runtime, held-target state, interruption/timeout release, and snapshot/hash state.
- Bounded 24-slot projectile pool with fixed-tick movement, lifetime/out-of-bounds cleanup, per-player rehit timers, owner-death policy, piercing HP, projectile clashes, and snapshot/restore/hash state.
- Counter and Reflector paths for melee/projectile interactions. Counter punishes the attacker; Reflector redirects projectiles and transfers ownership with a bounded reflect count.
- Bounded four-slot trap pool with an optional JSON `trap` recipe and shared `Match::spawn_trap` API. The first move-authored consumer is Kaelen's max-Heat Ember Burst Flame Ring; Flare Dash's short ember trail uses the same lifecycle.

### P3 still open

- Additional authored trap moves and deeper interaction fixtures. The shared recipe/API now supports arm delay, target masks, per-owner limits, re-hit cadence, and owner-death policy.
- Projectile spawning authored as a move/content definition; current projectile creation is a Match runtime API and is exercised directly by tests.
- Additional authored trap moves and authored projectile move definitions; same-group re-hit cooldowns are now implemented and snapshot/hash-backed.
- Exhaustive pairwise priority/clank/trade/armor/counter/reflector/grab interaction matrix.
- Combat-entity replay/branching acceptance, beyond the existing snapshot/hash and P2 replay coverage.
- The full P3 gate on the current combined branch after the include fix.

The P3 package and combat-system document were corrected in this branch: old text that said projectiles, counters, reflectors, Grab, or trap authoring were entirely missing no longer matches the source.

## 3. P4 implementation inventory

### Present in source with focused scenarios

**Kaelen Ashforge**
- Forge Heat stacks, consumption, decay, and snapshot state.
- Charged Ember Burst; max-Heat Flame Ring trap.
- Flare Dash follow-up cancel window and short follow-up slash/trail.
- Rising Phoenix heat-gated follow-up hit group.
- Ground Slam aerial dive and grounded landing shockwave.

**Torga Stonehide**
- Fighter profile, weight/movement tuning, and Forge/armor hook separation.
- Stone Guard hold/release shove and armor stamina lifecycle.
- Boulder Charge movement/hitbox and ledge-stop behavior.
- Rockfall Leap descent impact.
- Quake Stomp grounded/airborne behavior.

The focused tests are present in `tests/ember_test_combat_resolution.cpp`, `tests/ember_test_p4_fighter_hooks.cpp`, and `tests/ember_test_p4_fighter_profiles.cpp`. Source/test presence is not equivalent to a passing test run on the current branch.

### P4 still open

- Per-fighter standard-move catalogs/overrides under `assets/data/fighters`. Both fighters currently use the shared `assets/data/moves.json` for the standard catalog; profiles change movement/weight, while unique specials are implemented through runtime hooks.
- A dedicated Boulder Charge wall-contact fixture now complements the ledge-stop test; it passed the prior Linux and Windows regression run.
- Supervised human 1v1 playtests. The 100-match seeded AI sample is now recorded separately and is an automated tuning aid, not proof of human balance.
- Per-fighter standard-move catalogs/overrides under `assets/data/fighters`; both fighters still share the standard `assets/data/moves.json` catalog.
- Supervised human 1v1 playtests for move reachability, counterplay, recovery, and feel.
- Full Linux/Windows Release + CTest + WebAssembly validation on the current v14 trap lifecycle commit.
- P4 gate sign-off and checkpoint tag.

## 4. Exact next work

1. Validate the v14 trap recipe/spawn lifecycle on Linux and Windows, with the full CTest set and WebAssembly/docs/art jobs green.
2. Expand the P3 priority/clank/trade/grab/counter/reflector interaction matrix and add entity-inclusive multi-branch replay tests; add projectile move definitions to the data catalog.
3. Add per-fighter standard-move catalogs/overrides under `assets/data/fighters`, or revise the design scope with owner approval if sharing the standard catalog is intentional.
4. Use the 100-match seeded AI result as a tuning baseline, then repeat after per-fighter moves are introduced.
5. Complete supervised 1v1 playtests for reachability, counterplay, recovery, and feel.
6. Only after all criteria pass, mark P3/P4 complete and create their checkpoint tags. Until then, leave the gates open.

## 5. Final gate decision

- **P3: NOT CLOSED.** Move-authored trap recipes, re-hit cooldowns, projectile entities, grabs, counters, and reflectors now have runtime paths and focused tests. Authored projectile moves, exhaustive priority/interaction coverage, reusable scenario DSL, replay branching, and final v14 platform validation remain open.
- **P4: NOT CLOSED.** Eight unique special behaviors and an AI matchup sample are implemented, but per-fighter standard move data and human 1v1 playtests remain open.
- **No merge and no P3/P4 completion tags were created by this audit.**
