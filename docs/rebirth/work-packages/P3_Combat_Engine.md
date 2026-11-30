# Work Package P3: Combat Engine

| Field | Value |
|---|---|
| Purpose | Implementation plan for P3. No implementation is done by this document. |
| Status | IN PROGRESS — PARTIALLY VERIFIED (19 mapped move IDs, hitbox groups, same-tick trades, basic priority/clank, staleness, Grab/Pummel/Throw, bounded projectile runtime with counter/reflector interactions, and Kaelen's Flame Ring have code and focused tests; generic trap authoring, exhaustive interaction coverage, and combined-branch validation remain open) |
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
1. JSON loader + validators — IMPLEMENTED IN SOURCE: schema-1 parser/validator and the 19-entry `assets/data/moves.json` catalog exist. All 19 non-sentinel `AttackId` values map to catalog IDs (`jab2`, `jab3`, and `grab` included). Per-fighter move overrides are still a P4 gap; the current catalog is shared.
2. Hitbox keyframe engine — IMPLEMENTED WITH TARGETED COVERAGE: inclusive windows, facing-mirrored AABB/circle geometry, per-swing hit groups, heat-gated keyframes, and same-tick trade resolution are wired into Match. Group masks and combat state are snapshotted/hashed. Same-group rehit timing, exhaustive pairwise priority/clank coverage, and replay branching across every combat entity remain open. The combined P3/P4 branch still needs a post-fix Release + CTest run.
3. Grab/throw states — IMPLEMENTED WITH TARGETED COVERAGE: Jab+Shield starts grounded Grab; it bypasses Guard/Armor but respects dodge/respawn invulnerability. The bounded hold supports Jab pummel and directional Strong/Special throw; interruption/timeout releases the target. Grabber/target state is in Fighter Snapshot and Match state hash. Full interaction and balance matrix remains open.
4. Projectile and trap entities in snapshot — PARTIALLY IMPLEMENTED: Match has a bounded 24-slot projectile pool and a four-slot trap pool. Projectile motion, lifetime/out-of-bounds cleanup, per-player rehit timers, owner-death policy, piercing HP, projectile clashes, Counter/Reflector interactions, snapshot validation/restore, and state hashing are implemented. The only authored trap is Kaelen's max-Heat Flame Ring; generic JSON-authored trap types, arming delay, ownership/team rules, and configurable placement limits remain open.
5. Armor, counter, reflector — PARTIALLY IMPLEMENTED: Torga's threshold/stamina/break/regeneration hook is implemented and snapshot-backed. Melee Counter and projectile Counter/Reflector paths have runtime code and targeted scenarios. Armor/counter/reflector tuning, authored per-fighter windows, and the full interaction matrix remain open.
6. Scenario and per-move tests — PARTIALLY VERIFIED: 16 representative frame-exact move scenarios are present, with separate coverage for the Jab string, Grab/Pummel/Throw, fighter specials, projectile interactions, trades/clank/priority, heat gates, and staleness. A reusable scenario DSL and exhaustive 19-move interaction matrix are not present.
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
Automated: schema/parser and hitbox-evaluator tests; 19-entry asset catalog mapping; 16 frame-exact move fixtures; Jab chain; simultaneous trades; clank/priority examples; multi-hit groups; heat-gated keyframes; staleness/snapshot; Grab/pummel/throw; projectile hit/counter/reflect/clash; and Flame Ring lifetime/snapshot. Open: generic trap authoring, same-group rehit, full priority matrix, reusable scenario DSL, and entity-inclusive replay branching. P3 branch CI run #151 passed 33/33 on Linux and Windows plus WebAssembly, but that run predates the current P4 integration head; combined-branch Release + CTest remains unverified after the include fix.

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
