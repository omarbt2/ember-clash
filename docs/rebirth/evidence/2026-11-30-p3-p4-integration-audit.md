# P3 + P4 Integration Audit — 2026-11-30

| Field | Value |
|---|---|
| Purpose | Reconcile the current P3 combat implementation and P4 fighter runtime against the actual source, tests, branches, and CI evidence. |
| Status | AUDIT COMPLETE — P3/P4 GATES NOT CLOSED |
| Owner | Project owner (omarbt2) |
| Audit branch | `work/p4-two-fighters-start-2026-11-28` |
| Code-fix checkpoint | `64fd476e436f29a12437e644261982cd3393c162` |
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

**P4 integration branch — previous CI failure:** Run #120 (`46291972771`) on pre-fix commit `cd84dc45d52b9d63c6feedd79f0d0f26d72b8603` failed the Linux and Windows builds while compiling `tests/ember_test_combat_resolution.cpp`. The test used `KeyBindings` and `InputMap` without directly including `Gameplay/InputMap.h`.

**Fix committed:** `64fd476e436f29a12437e644261982cd3393c162` adds the missing direct include. The current branch has no post-fix CI run recorded in this audit. Therefore Linux, Windows, WebAssembly, and CTest results for the patched combined branch remain **UNVERIFIED**.

## 2. P3 implementation inventory

### Present in the P4 integration source

- The shared schema-1 JSON catalog contains 19 move definitions: Jab/Jab2/Jab3, Grab, the ground and aerial attacks, and four specials. The 19 non-sentinel `AttackId` values have corresponding catalog mappings.
- Match resolves data-authored AABB/circle hitboxes, multi-hit groups, heat-gated keyframes, same-tick trades, and basic hitbox priority/clank.
- Eight-entry move staleness, including the 60% floor and snapshot/hash state.
- Grab/Pummel/directional Throw runtime, held-target state, interruption/timeout release, and snapshot/hash state.
- Bounded 24-slot projectile pool with fixed-tick movement, lifetime/out-of-bounds cleanup, per-player rehit timers, owner-death policy, piercing HP, projectile clashes, and snapshot/restore/hash state.
- Counter and Reflector paths for melee/projectile interactions. Counter punishes the attacker; Reflector redirects projectiles and transfers ownership with a bounded reflect count.
- Bounded four-slot trap pool. The current authored consumer is Kaelen's max-Heat Ember Burst Flame Ring.

### P3 still open

- Generic JSON-authored trap variants, arming delay, team/owner policy, and configurable placement limits.
- Projectile spawning authored as a move/content definition; current projectile creation is a Match runtime API and is exercised directly by tests.
- Rehit timing within one multi-hit group.
- Exhaustive pairwise priority/clank/trade/armor/counter/reflector/grab interaction matrix.
- Combat-entity replay/branching acceptance, beyond the existing snapshot/hash and P2 replay coverage.
- The full P3 gate on the current combined branch after the include fix.

The P3 package and combat-system document were corrected in this branch: old text that said projectiles, counters, reflectors, or Grab were entirely missing no longer matches the source.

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
- A dedicated Boulder Charge wall-contact fixture. The current focused fixture checks running off the platform/ledge; it does not separately prove the wall-stop path.
- A meaningful balance run. `tools/matchup_sim` exists and is registered as a CTest smoke test, but that smoke test runs only **2 matches** with a **1,200-tick cap**. It is not evidence of the required 40–60% band.
- A documented 50+ match result across swapped sides/arenas, followed by tuning if outside the target band.
- Supervised human 1v1 playtests for move reachability, counterplay, recovery, and feel.
- Full Linux/Windows Release + CTest + WebAssembly validation on the combined P4 branch after the include fix.
- P4 gate sign-off and checkpoint tag.

## 4. Exact next work

1. Reconcile the latest P3 reference branch into a dedicated integration branch. Review overlapping Match/Fighter/CMake/test changes manually; preserve the P4 work and never force-push.
2. Run the full Linux and Windows Release builds and CTest on the reconciled combined branch, plus WebAssembly and documentation validation. Fix every failure and rerun.
3. Add and validate per-fighter move data for Kaelen and Torga, or explicitly revise the P4 design scope with owner approval if shared standard moves are intentional.
4. Add a Boulder wall-stop fixture and complete the missing P3 interaction/re-hit/trap tests.
5. Run `ember_matchup_sim --matches 100 --max-ticks 5400` (or a justified larger sample), save the result, tune until the matchup meets the approved band, then repeat.
6. Complete supervised 1v1 playtests and update the evidence record.
7. Only after all criteria pass, mark P3/P4 complete and create their checkpoint tags. Until then, leave the gates open.

## 5. Final gate decision

- **P3: NOT CLOSED.** Significant runtime exists, including grabs and projectiles, but generic traps, same-group rehit, exhaustive interactions, and combined-branch validation remain open.
- **P4: NOT CLOSED.** The eight unique special behaviors have implementation paths and focused test code, but fighter-specific standard move data, actual balance evidence, human playtests, and green combined-branch CI remain open.
- **No merge and no P3/P4 completion tags were created by this audit.**
