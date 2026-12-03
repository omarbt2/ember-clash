# Work Package P3: Combat Engine

| Field | Value |
|---|---|
| Purpose | Implementation plan for P3. No implementation is done by this document. |
| Status | G3 ENGINEERING CLOSED — CODE + MULTI-PLATFORM CI ACCEPTED (scope frozen 2026-12-03); owner hitbox-visual review remains a separate sign-off item. |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 24_PRODUCTION_ROADMAP.md, P2 |
| Related | 24, 26 |
| Revision date | 2026-12-03 |
| Open questions | See 27_DECISION_LOG.md |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](../00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

## Objective
Extensible combat engine.

## Entry criteria
Phases complete: P2; owner approval of this phase; baseline commit and CI green (from P2 on). Starting baseline assumption: `dev/rebirth-continue` @ `2eeceae` plus approved prior phases; re-verify by running the build and tests before starting.

## Scope
Data-driven moves (19), hitbox keyframes, hooks, projectiles, traps, grabs/throws, armor, priority/clank, staleness, combat tests, hit-stop/DI.

## Non-goals
Anything owned by a later phase; changes to approved shared constants without a Decision Log entry.

## Ordered task breakdown
1. JSON loader + validators — IMPLEMENTED IN SOURCE: schema-1 parser/validator and the 19-entry `assets/data/moves.json` catalog exist. All 19 non-sentinel `AttackId` values map to catalog IDs (`jab2`, `jab3`, and `grab` included). P4 now supplies complete 19-entry fighter catalogs in `assets/data/fighters/kaelen.json` and `torga.json`. Match resolves each slot by `FighterId`, prefers that fighter's catalog, and falls back to the shared P3 baseline only for missing entries. Snapshot v15 records each selected fighter catalog hash. This closes the data-authoring gap; real-input reachability remains a separate P4 acceptance task.
2. Hitbox keyframe engine — IMPLEMENTED WITH TARGETED COVERAGE: inclusive windows, facing-mirrored AABB/circle geometry, per-swing hit groups, heat-gated keyframes, and same-tick trade resolution are wired into Match. Group masks and combat state are snapshotted/hashed. Content-authored `rehit_ticks` is now implemented (0 = one hit per swing; positive values = re-hit after a bounded fixed-tick cooldown) and included in Fighter Snapshot and Match state hash. Exhaustive pairwise priority/clank coverage and replay branching across every combat entity remain open.
3. Grab/throw states — IMPLEMENTED WITH TARGETED COVERAGE: Jab+Shield starts grounded Grab; it bypasses Guard/Armor but respects dodge/respawn invulnerability. The bounded hold supports Jab pummel and directional Strong/Special throw; interruption/timeout releases the target. Grabber/target state is in Fighter Snapshot and Match state hash. Full interaction and balance matrix remains open.
4. Projectile and trap entities in snapshot — PARTIALLY IMPLEMENTED: Match has a bounded 24-slot projectile pool and a four-slot trap pool. Projectile motion, lifetime/out-of-bounds cleanup, per-player rehit timers, owner-death policy, piercing HP, projectile clashes, Counter/Reflector interactions, snapshot validation/restore, and state hashing are implemented. The optional JSON `trap` recipe and `Match::spawn_trap` API support move-authored geometry, damage/angle/knockback, lifetime, arm delay, re-hit interval, per-owner cap, target mask, and owner-death policy. Kaelen's max-Heat Flame Ring is the first move-authored trap consumer. Torga Quake Stomp is the first JSON-authored projectile consumer through the new optional `projectile` schema and Match spawn path. An end-to-end test verifies its travel/hit and replays a snapshot containing both a live projectile and trap. A second regression suite now covers projectile Counter, Reflector ownership-transfer/return hit, Guard, trap-vs-Guard re-hit state, and projectile-vs-projectile priority. That suite is committed but its Linux/Windows execution is pending CI run #46652061737; owner-death/piercing/KO combinations and broader multi-branch replay remain open.
5. Armor, counter, reflector — PARTIALLY IMPLEMENTED: Torga's threshold/stamina/break/regeneration hook is implemented and snapshot-backed. Melee Counter and projectile Counter/Reflector paths have runtime code; the new projectile defense suite exercises Counter, Reflector, and Guard and awaits the current CI result. Armor and defensive-window tuning, owner-death/piercing interactions, and the full cross-product remain open.
6. Scenario and per-move tests — PARTIALLY VERIFIED: 16 representative frame-exact move scenarios are present, with separate coverage for the Jab string, Grab/Pummel/Throw, fighter specials, projectile interactions, trades/clank/priority, heat gates, and staleness. A reusable `tests/CombatScenario.h` DSL now provides fighter setup, positions, button holds/releases, fixed ticks, snapshot forks and per-tick replay hash checks; the authored projectile test uses it. The complete per-move interaction cross-product remains open.
(each task is split into subtasks in the implementing session; list them in the PR description.)

## Latest implementation evidence

Runtime loader-to-Match integration: [P3 runtime integration evidence](../evidence/p3-runtime-hitbox-integration-2026-11-26.md). Latest trade/multi-hit/heat-gate slice: [P3 trade and multi-hit evidence](../evidence/p3-trades-multihit-2026-11-28.md). Grab/Pummel/Throw runtime: [P3 Grab evidence](../evidence/p3-grab-pummel-throw-2026-11-28.md).

## Expected changed areas / new files
src/Gameplay, src/Data (new), tests/, assets/data/

## Technical references
Roadmap [24](../24_PRODUCTION_ROADMAP.md), architecture [18](../18_TECHNICAL_ARCHITECTURE.md), plus phase-relevant docs in [index](../README.md).

## Estimate and risk
6-9 FT weeks; see [26](../26_RISK_REGISTER.md).

## Tests

At source/test commit `b3b7108211536bff39ae9a3147adc7d29838ec10`, CI [#47091097626](https://github.com/omarbt2/ember-clash/actions/runs/47091097626) passed Linux Release CTest 46/46, Windows Release CTest 46/46, WebAssembly Release build/artifact checks, Production Bible consistency and Fighter Art Pipeline.

Coverage includes all 19 baseline move definitions with frame-exact fixtures; priority/clank boundaries and shapes; projectile/trap lifecycle and defence cases; melee-vs-Armor; Grab-vs-Armor; re-hit timing; owner-death and piercing; and divergent entity-inclusive replay branches starting with a live Projectile and Trap. This is a representative high-risk regression matrix, not every theoretical pairwise permutation.

The live F3 overlay added at `c62ea3e595621f864ee222b37ccf46ff6aaaff89` passed [CI #47094222279](https://github.com/omarbt2/ember-clash/actions/runs/47094222279). It draws the authoritative JSON-derived hitbox geometry, hurtboxes and active entities for owner review.

## Acceptance checklist
- [x] Frame-exact move/scenario tests, priority matrix, projectile/trap lifecycle tests, snapshot/hash and divergent replay checks pass on Linux and Windows.
- [x] CI evidence recorded under `docs/rebirth/evidence/`; no unverified manual claim is marked complete.
- [x] Documentation updated for the verified implementation scope.
- [ ] Owner visual hitbox-overlay review and acceptance using F3; see [overlay guide](../evidence/2026-12-03-hitbox-debug-overlay.md).

## Exit criteria / gate
Gate G3 engineering implementation: CLOSED at `b3b7108211536bff39ae9a3147adc7d29838ec10` after green Linux/Windows/WASM CI. The frozen engineering scope is not reopened for feature additions; only a proven regression may be repaired in a separate patch. Owner visual sign-off is tracked separately and remains pending.

## Rollback / recovery
Feature flags per mechanic; never force-push; keep previous tags.

## Next phase dependencies
P4, P6, P7


## G3 closure record — 2026-12-03

**Engineering implementation gate: CLOSED / FROZEN.** Verified source commit: `b3b7108211536bff39ae9a3147adc7d29838ec10`. CI run [#47091097626](https://github.com/omarbt2/ember-clash/actions/runs/47091097626) passed Linux Release CTest 46/46, Windows Release CTest 46/46, WebAssembly Release, Production Bible consistency, and Fighter Art Pipeline validation.

The final added regressions cover piercing-vs-Guard and piercing-vs-Armor, owner-independent projectile behavior after owner KO, and two divergent deterministic branches restored from one snapshot containing a live projectile and live trap. Each branch is replayed independently and compared by state hash at every tick.

**No reopening for feature expansion.** A later regression must be filed as a separate defect with a failing reproducer, fixed in a follow-up patch and CI-verified; it does not erase this milestone or reset its accepted scope.

**Owner-only remaining check:** visually inspect hitbox alignment/readability in a rendered build. Headless test success is not visual approval. This sign-off is separate from engineering closure.


## F3 hitbox review overlay — 2026-12-03

The previous M3 outline was removed in M6 and used a legacy single-AABB path. The new development-only F3 overlay uses the same `hitboxes_at_tick()` evaluator and heat gates as the combat resolver. It draws fighter hurtboxes, active authored AABB/Circle geometry, traps and projectiles. It is render-only. Source commit `c62ea3e595621f864ee222b37ccf46ff6aaaff89`; CI run #47094222279 passed all jobs. Owner visual review remains pending.
