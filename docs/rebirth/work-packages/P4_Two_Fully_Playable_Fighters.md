# Work Package P4: Two Fully Playable Fighters

| Field | Value |
|---|---|
| Purpose | Implementation plan for P4. No implementation is done by this document. |
| Status | NOT IMPLEMENTED / BLOCKED ON P3 G3 EXIT GATE |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 24_PRODUCTION_ROADMAP.md, P3 |
| Related | 24, 26 |
| Revision date | 2026-11-30 |
| Open questions | See 27_DECISION_LOG.md |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](../00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

## Objective
Kaelen and Torga fully playable with unique specials.

## Entry criteria
Phases complete: P3; owner approval of this phase; baseline commit and CI green (from P2 on). Starting baseline assumption: `dev/rebirth-continue` @ `2eeceae` plus approved prior phases; re-verify by running the build and tests before starting.

## Scope
All moves from fighters/*.md for two fighters, hooks forge_heat and armor_frames, balance pass with AI-vs-AI.

## Non-goals
Anything owned by a later phase; changes to approved shared constants without a Decision Log entry.

## Ordered task breakdown
1. Establish immutable fighter identity in Fighter and Match snapshots — MISSING
2. Author complete Kaelen/Torga move content — MISSING
3. Implement Forge Heat/charge/cancel/ring and armor/stamina/guard/charge lifecycle — MISSING
4. Integrate all four unique specials per fighter with the move runtime — MISSING
5. Add deterministic per-move and hook snapshot/restore tests — MISSING
6. Add matchup simulation, seeded repeatable runs, and win-rate report — MISSING
7. Run balance iterations and capture the required two-player playtest evidence — MISSING
(each task is split into subtasks in the implementing session; list them in the PR description.)

## Expected changed areas / new files
assets/data/fighters, src/Gameplay hooks, tools/matchup_sim

## Technical references
Roadmap [24](../24_PRODUCTION_ROADMAP.md), architecture [18](../18_TECHNICAL_ARCHITECTURE.md), plus phase-relevant docs in [index](../README.md).

## Estimate and risk
6-10 FT weeks; see [26](../26_RISK_REGISTER.md).

## Tests
Automated: move tests, hook tests, matchup sim. Manual: 2 playtesters, 3 sessions. Build: Release build with 0 warnings, all CTest suites green on Linux (and Windows/WASM from P2).

## Acceptance checklist
- [ ] all moves reachable; 40-60% win rate band — NOT VERIFIED
- [ ] All hook timers/resources/charge state are included in value-only snapshots
- [ ] Matchup simulation is deterministic and produces a saved report
- [ ] No unverified claim recorded as verified; evidence files saved under `docs/rebirth/evidence/`
- [ ] Docs updated if decisions changed

## Exit criteria / gate
Gate G4. Git checkpoint: tag `rebirth-phase-P4-done` only after the exit gate passes.

## Rollback / recovery
Revert data patches; never force-push; keep previous tags.

## Next phase dependencies
P5, P10

## Status audit — 2026-11-30

P3 remains PARTIALLY VERIFIED and has not passed G3. The 2026-11-30 cross-platform CI run passed the existing 33 CTest cases on Linux and Windows, including the shared combat-resolution test; this does not verify the missing P3 mechanics. P4 therefore remains blocked and unimplemented as a complete two-fighter package.

The P5 47-clip atlas prototype is a separate pipeline spike. Its animation clip names do not prove that the fighter moves, Forge Heat, armor/stamina, specials, hooks or fighter identity are implemented in gameplay.