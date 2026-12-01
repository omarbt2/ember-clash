# Work Package P4: Two Fully Playable Fighters

| Field | Value |
|---|---|
| Purpose | Implementation plan for P4. No implementation is done by this document. |
| Status | IN PROGRESS — PARTIALLY VERIFIED (both 19-move fighter catalogs and all eight fighter-specific special behaviors are implemented; keyboard reachability is 72/72 for both fighters/player slots; latest verified pre-follow-up AI batch is 108–191–1 across 300 matches with 26 timeouts and remains outside the 40–60% target; AI Grab follow-ups/anti-armor response/Neutral Air selection have been implemented and await current CI; owner human playtesting remains blocked) |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 24_PRODUCTION_ROADMAP.md, P3 |
| Related | 24, 26 |
| Revision date | 2026-12-01 |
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

The latest verified deterministic AI-vs-AI baseline consists of three independent 100-match HARD-vs-HARD batches generated at commit `0fcb0a8`, before the newest Grab follow-up and Neutral Air policy changes:

| Seed | Kaelen | Torga | Draws | Kaelen win rate (decided) | Finished | Timeouts |
|---:|---:|---:|---:|---:|---:|---:|
| 123456789 | 36 | 64 | 0 | 36.0% | 93 | 7 |
| 987654321 | 33 | 66 | 1 | 33.3% | 88 | 12 |
| 20261201 | 39 | 61 | 0 | 39.0% | 93 | 7 |
| **Total** | **108** | **191** | **1** | **36.1%** | **274** | **26** |

The aggregate is outside the target band: Kaelen wins 108/299 decided matches (36.1%); Torga wins 63.9%. Only 26/300 matches time out (8.7%). The latest telemetry shows both AIs use Forward/Up/Down Tilt, all three Smash directions, most aerial directions, Neutral/Side/Up/Down Special, Grab and the Jab2/Jab3 chain. Neutral Air was not observed in these batches; Forward/Back Air starts were rare. The instrumented report is artifact `ember-clash-p4-matchup-3x100` from CI run [#46643674987](https://github.com/omarbt2/ember-clash/actions/runs/46643674987).

The current branch adds tactical Grab against armor/guard, automated Pummel/Throw follow-ups for both AIs, and explicit Neutral Air selection. New assertions require both AIs to pummel, throw, and execute Neutral Air. Those assertions and the updated policy await CI run [#46652061737](https://github.com/omarbt2/ember-clash/actions/runs/46652061737); the 0fcb0a8 matchup sample is not the final score for that newer policy. Do not tune damage solely from this AI metric.

Automated move reachability is now closed for the current keyboard input path. Supervised local 1v1 playtesting is still blocked pending owner participation; use the checklist in [2026-12-01 P4 human playtest sheet](../evidence/2026-12-01-p4-human-playtest-checklist.md).

## Latest implementation evidence
[P4 character runtime slice — 2026-11-28](../evidence/p4-character-runtime-slice-2026-11-28.md). [P3/P4 integration audit — 2026-11-30](../evidence/2026-11-30-p3-p4-integration-audit.md). The corrected assertions, Snapshot v15 catalog reconciliation, multi-platform CI evidence and current balance telemetry are recorded in [2026-12-01 P3/P4 CI checkpoint](../evidence/2026-12-01-p3-p4-ci-checkpoint.md). Manual 1v1 acceptance is tracked separately in the [P4 human playtest sheet](../evidence/2026-12-01-p4-human-playtest-checklist.md).

## Acceptance checklist
- [x] all 19 moves keyboard-reachable in both player slots (72/72 checks)
- [ ] AI-vs-AI balance target 40–60% on multiple independent seeds after full-kit usage
- [ ] owner-supervised local 1v1 playtest and human fairness approval
- [ ] No unverified claim recorded as verified; evidence files saved under `docs/rebirth/evidence/`
- [ ] Docs updated if decisions changed

## Exit criteria / gate
Gate G4. Git checkpoint: tag `rebirth-phase-P4-done` only after the exit gate passes.

## Rollback / recovery
Revert data patches; never force-push; keep previous tags.

## Next phase dependencies
P5, P10
