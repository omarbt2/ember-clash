# Work Package P3: Combat Engine

| Field | Value |
|---|---|
| Purpose | Implementation plan for P3. No implementation is done by this document. |
| Status | IN PROGRESS - PARTIALLY VERIFIED (schema-1 catalog, per-group hits, heat gates, deterministic trades, priority/clank, staleness, snapshottable Flame Ring, and Grab/Pummel/Throw implemented with targeted tests; projectiles/counters and P3 gate remain open) |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 24_PRODUCTION_ROADMAP.md, P2 |
| Related | 24, 26 |
| Revision date | 2026-11-24 |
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
1. JSON loader + validators — PARTIALLY VERIFIED: schema-1 parser/validator and 16-move starter catalog exist; Match now loads the catalog and maps the currently implemented `AttackId` roster. The stated 19-move target does not match the current 17-entry `AttackId` table (Grab was added; two target entries remain unresolved).
2. Hitbox keyframe engine — PARTIALLY VERIFIED: inclusive windows, facing-mirrored geometry, AABB and true circle-vs-AABB are wired into Match fixed-tick hit resolution. Per-swing hit groups are tracked and snapshotted; optional `min_heat` gates are evaluated against the fighter's captured special heat. Match gathers both active attacks before applying hits so simultaneous trades are not erased by fighter iteration order. Full SDL-linked CTest remains pending CI.
3. Grab/throw states — PARTIALLY VERIFIED: Jab+Shield starts a grounded Grab that beats Guard/Armor but loses to dodge/invulnerability; the target is held for a bounded damage-scaled timer, Jab pummels on a 12-tick cooldown, Strong/Special chooses a directional throw, and interruption/timeout releases the target. Grab state is in Fighter Snapshot and Match state hash.
4. Projectile and trap entities in snapshot — PARTIALLY IMPLEMENTED: bounded Match trap pool (4 slots), lifetime/rehit ticks, hit resolution, snapshot/restore and state hash are wired for Kaelen's max-Heat Ember Ring; generic authored traps and projectile entities remain open
5. Armor — PARTIALLY IMPLEMENTED by P4 Torga hook; direct hitbox clank and 9-point priority implemented; eight-move staleness implemented; counters/reflectors remain MISSING
6. Scenario DSL and per-move tests — PARTIALLY VERIFIED; 16 move scenarios, deterministic trades/clank/priority, heat-gated Phoenix and staleness tests are present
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
Automated: strict schema/parser and hitbox-evaluator tests, starter-catalog validation, frame-exact scenarios, deterministic simultaneous-trade test, multi-hit groups, heat-gated keyframes, direct hitbox clank/priority, staleness floor/snapshot coverage, Ember Ring spawn/lifetime/rehit/snapshot tests, and Grab guard-bypass/pummel/throw/interruption/Snapshot coverage. Generic trap content, projectiles, full priority matrix, and scenario DSL remain open. Full Release + CTest and Windows/WASM are pending CI.

## Acceptance checklist
- [ ] 03 s16 satisfied
- [ ] No unverified claim recorded as verified; evidence files saved under `docs/rebirth/evidence/`
- [ ] Docs updated if decisions changed

## Exit criteria / gate
Gate G3. Git checkpoint: tag `rebirth-phase-P3-done` only after the exit gate passes.

## Rollback / recovery
Feature flags per mechanic; never force-push; keep previous tags.

## Next phase dependencies
P4, P6, P7
