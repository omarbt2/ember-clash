# Work Package P3: Combat Engine

| Field | Value |
|---|---|
| Purpose | Implementation plan for P3. No implementation is done by this document. |
| Status | **CLOSED — G3 combat-engine engineering scope frozen and regression-tested.** F3 rendered hitbox alignment/readability review is transferred to P14 final release QA; it is not marked as visually accepted. See [merged P2/P3/P4 closure evidence](../evidence/2026-12-03-p2-p3-p4-engineering-closure.md). |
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

1. **JSON loader and move catalogs — VERIFIED:** 19 shared move IDs map to the baseline catalog; both P4 fighter catalogs contain all 19 moves and are content-hash-bound to Snapshot v15.
2. **Hitbox/keyframe engine — VERIFIED WITH TARGETED TESTS:** inclusive windows, facing-mirrored AABB/Circle geometry, per-swing groups/re-hit timers, heat-gated keyframes, same-tick trades and priority/clank are integrated.
3. **Grab/Pummel/Throw — VERIFIED WITH TARGETED COUNTERPLAY:** Jab+Shield starts grounded Grab; it bypasses Guard/Armor but respects Dodge/respawn invulnerability. Hold, interruption, pummel, directional throw and snapshot state are tested.
4. **Projectile/trap entities — VERIFIED WITH TARGETED MATRIX:** bounded value-owned pools, movement/lifetime/bounds cleanup, owner-death policy, piercing HP, Counter/Reflector, projectile clashes, trap arm delay/target masks/owner caps/re-hit, snapshot/restore and hash state are implemented and tested.
5. **Armor and defences — VERIFIED WITH TARGETED MATRIX:** projectile/trap/melee against Armor, projectile/trap against Guard and Dodge, Counter, Reflector, and Grab-vs-Armor cases are tested.
6. **Scenario/replay — VERIFIED:** all 19 baseline move definitions have frame-exact fixtures; priority resolver boundaries and overlap shapes are tested; CombatScenario drives authored Quake Stomp through InputMap/Match; divergent entity-inclusive branches are replayed against independent clones each tick.

The matrix is representative and risk-based, not every theoretical pairwise permutation. Visual alignment/readability and human fairness remain separate owner reviews.

## Latest implementation evidence

Runtime loader-to-Match integration: [P3 runtime integration evidence](../evidence/p3-runtime-hitbox-integration-2026-11-26.md). Latest trade/multi-hit/heat-gate slice: [P3 trade and multi-hit evidence](../evidence/p3-trades-multihit-2026-11-28.md). Grab/Pummel/Throw runtime: [P3 Grab evidence](../evidence/p3-grab-pummel-throw-2026-11-28.md).

## Expected changed areas / new files
src/Gameplay, src/Data (new), tests/, assets/data/

## Technical references
Roadmap [24](../24_PRODUCTION_ROADMAP.md), architecture [18](../18_TECHNICAL_ARCHITECTURE.md), plus phase-relevant docs in [index](../README.md).

## Estimate and risk
6-9 FT weeks; see [26](../26_RISK_REGISTER.md).

## Tests

The original G3 source/test commit `b3b7108211536bff39ae9a3147adc7d29838ec10` passed CI #47091097626. The integrated branch head `880beff6ac9ce9ccb91301bcf3e498c84c9a0832` also passed CI [#502](https://github.com/omarbt2/ember-clash/actions/runs/47159447936): Linux Release CTest 50/50, Windows Release build/regression suites, WebAssembly Release build, Production Bible consistency, Fighter Art Pipeline, and cross-platform D-002 replay parity. The F3 overlay remains a manual owner visual-review item.

Coverage includes all 19 baseline move definitions with frame-exact fixtures; priority/clank boundaries and shapes; projectile/trap lifecycle and defence cases; melee-vs-Armor; Grab-vs-Armor; re-hit timing; owner-death and piercing; and divergent entity-inclusive replay branches starting with a live Projectile and Trap. This is a representative high-risk regression matrix, not every theoretical pairwise permutation.

The live F3 overlay added at `c62ea3e595621f864ee222b37ccf46ff6aaaff89` passed [CI #47094222279](https://github.com/omarbt2/ember-clash/actions/runs/47094222279). It draws the authoritative JSON-derived hitbox geometry, hurtboxes and active entities for owner review.

## Acceptance checklist
- [x] Frame-exact move/scenario tests, priority matrix, projectile/trap lifecycle tests, snapshot/hash and divergent replay checks pass on Linux and Windows.
- [x] CI evidence recorded under `docs/rebirth/evidence/`; no unverified manual claim is marked complete.
- [x] Documentation updated for the verified implementation scope.
- [ ] **P14 deferred:** owner visual hitbox-overlay review using F3; see [overlay guide](../evidence/2026-12-03-hitbox-debug-overlay.md).

## Exit criteria / gate
**P3 ENGINEERING PHASE: CLOSED / FROZEN.** G3 implementation and its representative regression matrix are accepted. The owner F3 visual alignment/readability review is transferred to P14 and remains unaccepted; it does not reopen the frozen engineering scope. Any proven combat regression must still be fixed in a separate, CI-verified patch.

## Rollback / recovery
Feature flags per mechanic; never force-push; keep previous tags.

## Next phase dependencies
P4, P6, P7


## G3 closure record — 2026-12-03

**Engineering implementation gate: CLOSED / FROZEN.** Verified source commit: `b3b7108211536bff39ae9a3147adc7d29838ec10`. CI run [#47091097626](https://github.com/omarbt2/ember-clash/actions/runs/47091097626) passed Linux Release CTest 46/46, Windows Release CTest 46/46, WebAssembly Release, Production Bible consistency, and Fighter Art Pipeline validation.

The final added regressions cover piercing-vs-Guard and piercing-vs-Armor, owner-independent projectile behavior after owner KO, and two divergent deterministic branches restored from one snapshot containing a live projectile and live trap. Each branch is replayed independently and compared by state hash at every tick.

**No reopening for feature expansion.** A later regression must be filed as a separate defect with a failing reproducer, fixed in a follow-up patch and CI-verified; it does not erase this milestone or reset its accepted scope.

**P14 deferred release check:** visually inspect hitbox alignment/readability in a rendered build. Headless test success is not visual approval; the engineering milestone remains closed while this final presentation check stays open.


## F3 hitbox review overlay — 2026-12-03

The previous M3 outline was removed in M6 and used a legacy single-AABB path. The new development-only F3 overlay uses the same `hitboxes_at_tick()` evaluator and heat gates as the combat resolver. It draws fighter hurtboxes, active authored AABB/Circle geometry, traps and projectiles. It is render-only. Source commit `c62ea3e595621f864ee222b37ccf46ff6aaaff89`; CI run #47094222279 passed all jobs. Owner visual review is transferred to P14 and remains unaccepted.
