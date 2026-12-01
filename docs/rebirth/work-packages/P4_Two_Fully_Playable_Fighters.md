# Work Package P4: Two Fully Playable Fighters

| Field | Value |
|---|---|
| Purpose | Implementation plan for P4. No implementation is done by this document. |
| Status | IN PROGRESS — PARTIALLY VERIFIED (all eight unique special behaviors and both 19-move fighter catalogs are implemented; PR-head CI #46633687198 passes 40/40 Linux and Windows CTest, WASM/docs/art; new real-input matrix passes 72/72 checks across both fighters and both player slots; 300-match AI sample is outside the 40–60% target at 188–104–8 with 283/300 timeouts; owner human playtesting remains blocked) |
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
`src/Gameplay/FighterProfile.h`, `src/Gameplay/FighterHooks.h`, Fighter/Match runtime integration, Kaelen's charged Ember Burst/Flame Ring, Flare Dash follow-up/trail, heat-gated Rising Phoenix follow-up, and Ground Slam dive/landing shockwave; Torga's Stone Guard charge/release, Boulder Charge, Rockfall Leap, and Quake Stomp; focused P4 tests; `tools/matchup_sim` is implemented and registered as a CTest smoke target. `assets/data/fighters/kaelen.json` and `torga.json` each contain all 19 non-sentinel move IDs. The runtime selects the appropriate catalog by fighter identity; Snapshot v15 includes the catalog hashes. Automated real gameplay-input reachability now passes for all 19 moves per fighter in both P1 and P2 slots (72 checks in `ember_test_p4_fighter_reachability`); human playability/readability review remains separate and open.

## Technical references
Roadmap [24](../24_PRODUCTION_ROADMAP.md), architecture [18](../18_TECHNICAL_ARCHITECTURE.md), plus phase-relevant docs in [index](../README.md).

## Estimate and risk
6-10 FT weeks; see [26](../26_RISK_REGISTER.md).

## Tests
Targeted source tests cover Forge Heat caps/decay/consumption; charged Ember Burst and Flame Ring lifecycle; Flare Dash follow-up/trail; Phoenix Heat-3 gate; grounded/airborne Ground Slam; Torga armor/Stone Guard, Quake Stomp, Boulder Charge wall/ledge stop, and Rockfall Leap; profile movement/weight; and P3 re-hit/trap/projectile/combat resolution. PR-head CI run #46633687198 at `3bcc565` passed Linux Release CTest 40/40, Windows Release CTest 40/40, WebAssembly Release, Production Bible consistency, and art-pipeline validation. The new `ember_test_p4_fighter_reachability` test proves every one of the 19 catalog moves is selected through InputManager/InputMap/Match for Kaelen and Torga in P1 and P2 slots, including Jab -> Jab2 -> Jab3; 72/72 checks passed on Linux and Windows.

The three fresh deterministic 100-match batches produced:
| Seed | Kaelen | Torga | Draws | Kaelen rate (decided) | Stock finishes | Timeouts |
|---:|---:|---:|---:|---:|---:|---:|
| 123456789 | 56 | 41 | 3 | 57.7% | 6 | 94 |
| 987654321 | 66 | 33 | 1 | 66.7% | 5 | 95 |
| 20261201 | 66 | 30 | 4 | 68.8% | 6 | 94 |
| **Total** | **188** | **104** | **8** | **64.4%** | **17** | **283** |

The aggregate remains outside the 40–60% target (292 decided matches) and 94.3% of matches time out. Actual attack-start telemetry shows only Jab, Forward Tilt and Neutral Air were used: Kaelen 12,623 / 1,780 / 33; Torga 16,241 / 1,814 / 66 respectively. The current HARD AI policy does not exercise smashes, grabs, throws, or the fighter-specific special kit, so this score is a limited-policy signal, not a valid full-kit balance verdict. Do not change damage values on this evidence alone. The instrumented report is in CI artifact `ember-clash-p4-matchup-3x100` from run #46633687198.

Automated move reachability is now closed for the current keyboard input path. Supervised local 1v1 playtesting is still blocked pending owner participation; use the checklist in [2026-12-01 P4 human playtest sheet](../evidence/2026-12-01-p4-human-playtest-checklist.md).

## Latest implementation evidence
[P4 character runtime slice — 2026-11-28](../evidence/p4-character-runtime-slice-2026-11-28.md). [P3/P4 integration audit — 2026-11-30](../evidence/2026-11-30-p3-p4-integration-audit.md). The corrected assertions, Snapshot v15 catalog reconciliation, multi-platform CI evidence and current balance telemetry are recorded in [2026-12-01 P3/P4 CI checkpoint](../evidence/2026-12-01-p3-p4-ci-checkpoint.md). Manual 1v1 acceptance is tracked separately in the [P4 human playtest sheet](../evidence/2026-12-01-p4-human-playtest-checklist.md).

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
