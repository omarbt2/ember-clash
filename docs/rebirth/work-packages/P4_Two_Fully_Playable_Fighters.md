# Work Package P4: Two Fully Playable Fighters

| Field | Value |
|---|---|
| Purpose | Implementation plan for P4. No implementation is done by this document. |
| Status | IN PROGRESS — PARTIALLY VERIFIED (profiles, Forge Heat/armor hooks, all eight unique special behaviors, and two complete 19-move fighter catalogs have runtime code with focused tests; PR-head CI #46631540205 passes 39/39 Linux and Windows tests plus WASM/docs/art; current 100-match AI result is outside the balance target at 61–34–5; exhaustive real-input reachability and supervised human playtests remain open) |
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
1. Author move data
2. Implement hooks
3. Matchup sim tool
4. Balance iterations
5. Playtests
(each task is split into subtasks in the implementing session; list them in the PR description.)

## Expected changed areas / new files
`src/Gameplay/FighterProfile.h`, `src/Gameplay/FighterHooks.h`, Fighter/Match runtime integration, Kaelen's charged Ember Burst/Flame Ring, Flare Dash follow-up/trail, heat-gated Rising Phoenix follow-up, and Ground Slam dive/landing shockwave; Torga's Stone Guard charge/release, Boulder Charge, Rockfall Leap, and Quake Stomp; focused P4 tests; `tools/matchup_sim` is implemented and registered as a CTest smoke target. `assets/data/fighters/kaelen.json` and `torga.json` each contain all 19 non-sentinel move IDs. The runtime selects the appropriate catalog by fighter identity; Snapshot v15 includes the catalog hashes. Exhaustive real gameplay-input reachability for all 19 moves per fighter remains open.

## Technical references
Roadmap [24](../24_PRODUCTION_ROADMAP.md), architecture [18](../18_TECHNICAL_ARCHITECTURE.md), plus phase-relevant docs in [index](../README.md).

## Estimate and risk
6-10 FT weeks; see [26](../26_RISK_REGISTER.md).

## Tests
Targeted source tests cover Forge Heat caps/decay/consumption; charged Ember Burst and Flame Ring lifecycle; Flare Dash follow-up/trail; Phoenix Heat-3 gate; grounded/airborne Ground Slam; Torga armor/Stone Guard, Quake Stomp, Boulder Charge wall/ledge stop, and Rockfall Leap; profile movement/weight; and P3 re-hit/trap/projectile/combat resolution. PR-head CI run #46631540205 passed Linux Release CTest 39/39, Windows Release CTest 39/39, WebAssembly Release, Production Bible consistency, and the art-pipeline job at commit `1a22d64`. Its fresh 100-match sample produced Kaelen 61 – Torga 34 – draws 5, a 64.2% Kaelen win rate among 95 decided matches, outside the 40–60% band; mean match duration was 88.7 seconds of a 90-second tick limit. This simulator version does not report explicit timeout counts or move usage. An instrumented multi-seed rerun is being added. The previous 57-41-2 sample is historical only. Source inspection shows the current HARD AI attack path issues only Jab, Forward Tilt, or Neutral Air; it does not exercise the complete per-fighter kit. A matchup result from this limited policy is not full fighter-balance proof. Both fighter-specific catalogs have focused lookup/hash tests. Real-input reachability and supervised human playtests remain open.

## Latest implementation evidence
[P4 character runtime slice — 2026-11-28](../evidence/p4-character-runtime-slice-2026-11-28.md). [P3/P4 integration audit — 2026-11-30](../evidence/2026-11-30-p3-p4-integration-audit.md). The corrected assertions, Snapshot v15 catalog reconciliation, and current CI evidence are recorded in [2026-12-01 P3/P4 CI checkpoint](../evidence/2026-12-01-p3-p4-ci-checkpoint.md).

## Acceptance checklist
- [ ] all moves reachable; 40-60% win rate band
- [ ] No unverified claim recorded as verified; evidence files saved under `docs/rebirth/evidence/`
- [ ] Docs updated if decisions changed

## Exit criteria / gate
Gate G4. Git checkpoint: tag `rebirth-phase-P4-done` only after the exit gate passes.

## Rollback / recovery
Revert data patches; never force-push; keep previous tags.

## Next phase dependencies
P5, P10
