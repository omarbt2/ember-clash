# Work Package P3: Combat Engine

| Field | Value |
|---|---|
| Purpose | Implementation plan for P3. No implementation is done by this document. |
| Status | IN PROGRESS - PARTIALLY VERIFIED (starter move catalog + hitbox runtime + simultaneous-contact resolution; remaining G3 systems are open) |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 24_PRODUCTION_ROADMAP.md, P2 |
| Related | 24, 26 |
| Revision date | 2026-11-30 |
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
1. JSON loader + validators — PARTIALLY VERIFIED: schema-1 parser/validator and 16-move starter catalog exist; Match now loads the catalog and maps the currently implemented `AttackId` roster. The stated 19-move target does not match the current 16-entry `AttackId` table.
2. Hitbox keyframe engine — PARTIALLY VERIFIED: inclusive windows, facing-mirrored geometry, AABB and true circle-vs-AABB are wired into Match fixed-tick hit resolution. Starter-move frame scenarios and content payload/geometry tests pass on GCC and Clang; full SDL-linked combat integration CTest remains unverified due to incomplete runner SDL headers.
3. Grab/throw state machine and capture/throw resolution — MISSING on this branch
4. Projectile/trap entity lifecycle, collision, ownership, and snapshot/restore — PARTIALLY IMPLEMENTED; audit all paths
5. Armor, priority/clank, and staleness rules — NOT VERIFIED as a complete matrix
6. Scenario DSL and complete per-move/frame-boundary tests — PARTIALLY IMPLEMENTED
(each task is split into subtasks in the implementing session; list them in the PR description.)

## Latest implementation evidence

- Runtime loader-to-Match integration and content fingerprint/snapshot compatibility: [P3 runtime integration evidence](../evidence/p3-runtime-hitbox-integration-2026-11-26.md).
- Simultaneous attack contacts are captured for both fighters before any hit is applied, preventing player-index order from deleting a valid trade. Regression coverage is in `tests/ember_test_combat_resolution.cpp` and the test is included in CTest.
- Cross-platform acceptance run 46375937167 built Linux Release and Windows Release and passed 33/33 CTest cases on each. The P3 move-scenario and combat-resolution tests are included in those runs.

These test results validate the current 33-suite regression set; they do **not** close the missing grab/throw, full projectile/trap, armor/staleness, and acceptance-matrix work.

## Expected changed areas / new files
src/Gameplay, src/Data (new), tests/, assets/data/

## Technical references
Roadmap [24](../24_PRODUCTION_ROADMAP.md), architecture [18](../18_TECHNICAL_ARCHITECTURE.md), plus phase-relevant docs in [index](../README.md).

## Estimate and risk
6-9 FT weeks; see [26](../26_RISK_REGISTER.md).

## Tests
Automated: strict schema/parser and hitbox-evaluator tests on GCC and Clang, starter-catalog validation, frame-exact scenarios, priority matrix, projectile lifetime. Manual: hitbox overlay review. Build: Release build with 0 warnings, all CTest suites green on Linux (and Windows/WASM from P2).

## Acceptance checklist
- [ ] 03 s16 satisfied — OPEN
- [ ] Grab/throw, projectile/trap, armor/clank/staleness, and snapshot determinism are implemented and tested
- [ ] Linux, Windows, and Release acceptance runs are recorded with logs
- [ ] No unverified claim recorded as verified; evidence files saved under `docs/rebirth/evidence/`
- [ ] Docs updated if decisions changed

## Exit criteria / gate
Gate G3. Git checkpoint: tag `rebirth-phase-P3-done` only after the exit gate passes.

## Rollback / recovery
Feature flags per mechanic; never force-push; keep previous tags.

## Next phase dependencies
P4, P6, P7
