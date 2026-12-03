# Work Package P4: Two Fully Playable Fighters

| Field | Value |
|---|---|
| Purpose | Implementation plan for P4. No implementation is done by this document. |
| Status | G4 ENGINEERING CLOSED — fighter runtime, move reachability, full-kit AI assertions and 900-match multi-seed aggregate verified on 2026-12-03; owner-supervised 1v1 acceptance remains pending. |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 24_PRODUCTION_ROADMAP.md, P3 |
| Related | 24, 26 |
| Revision date | 2026-12-03 |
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
Targeted source tests cover Forge Heat caps/decay/consumption; charged Ember Burst and Flame Ring lifecycle; Flare Dash follow-up/trail; Phoenix Heat-3 gate; grounded/airborne Ground Slam; Torga armor/Stone Guard, Quake Stomp, Boulder Charge wall/ledge stop, and Rockfall Leap; profile movement/weight; and P3 re-hit/trap/projectile/combat resolution. At source commit `b3b7108211536bff39ae9a3147adc7d29838ec10`, CI run [#47091097626](https://github.com/omarbt2/ember-clash/actions/runs/47091097626) passed Linux Release CTest 46/46, Windows Release CTest 46/46, WebAssembly Release, Production Bible consistency, and art-pipeline validation. `ember_test_p4_fighter_reachability` verifies all 19 catalog moves through InputManager/InputMap/Match for Kaelen and Torga in P1 and P2 slots, including Jab -> Jab2 -> Jab3 (72/72 checks).

Latest full-kit HARD-vs-HARD balance evidence is CI artifact `ember-clash-p4-matchup-3x300` from run [#47091097626](https://github.com/omarbt2/ember-clash/actions/runs/47091097626). Three independent seeds ran 300 matches each:

| Seed | Kaelen | Torga | Draws | Kaelen rate (decided) | Timeouts | Per-seed result |
|---:|---:|---:|---:|---:|---:|---|
| 123456789 | 114 | 185 | 1 | 38.1% | 26 | Outside 40–60% |
| 987654321 | 132 | 165 | 3 | 44.4% | 28 | In band |
| 20261201 | 121 | 178 | 1 | 40.5% | 37 | In band |
| **Total** | **367** | **528** | **5** | **41.01%** | **91** | **Aggregate in band** |

The configured acceptance policy is an aggregate 40–60% win rate over the three independent batches: 367 / 895 decided matches = **41.01%**. The first seed individually lands below 40%; that is disclosed rather than hidden. All 19 move IDs are reachable for both fighters and both player slots (72/72 checks), and the telemetry shows broad full-kit usage including specials, Smash attacks, Grab and Jab2/Jab3. This is automated matchup evidence, not a guarantee of human competitive balance.

Automated move reachability is now closed for the current keyboard input path. Supervised local 1v1 playtesting is still blocked pending owner participation; use the checklist in [2026-12-01 P4 human playtest sheet](../evidence/2026-12-01-p4-human-playtest-checklist.md).

## Latest implementation evidence
[P4 character runtime slice — 2026-11-28](../evidence/p4-character-runtime-slice-2026-11-28.md). [P3/P4 integration audit — 2026-11-30](../evidence/2026-11-30-p3-p4-integration-audit.md). The corrected assertions, Snapshot v15 catalog reconciliation, multi-platform CI evidence and current balance telemetry are recorded in [2026-12-01 P3/P4 CI checkpoint](../evidence/2026-12-01-p3-p4-ci-checkpoint.md). Manual 1v1 acceptance is tracked separately in the [P4 human playtest sheet](../evidence/2026-12-01-p4-human-playtest-checklist.md).

## Acceptance checklist
- [x] all 19 moves keyboard-reachable in both player slots (72/72 checks)
- [x] Three independent 300-match full-kit AI batches; aggregate 40–60% acceptance band passed (41.01%; per-seed variance disclosed).
- [ ] Owner-supervised local 1v1 playtest, player-slot/stage-side swap, counterplay/readability review and human fairness approval.
- [ ] Owner visually inspects hitbox/animation alignment using F3.
- [x] Automated evidence saved under `docs/rebirth/evidence/`; no manual result is claimed.
- [x] Docs updated to the latest verified source and CI run.

## Exit criteria / gate
Gate G4 engineering implementation: CLOSED at source commit `b3b7108211536bff39ae9a3147adc7d29838ec10`; the current integrated branch head `880beff6ac9ce9ccb91301bcf3e498c84c9a0832` passed CI #502. Human acceptance remains owner-controlled and is recorded in `docs/rebirth/evidence/2026-12-01-p4-human-playtest-checklist.md`; it must be completed by running the game, not inferred from CI.

## Rollback / recovery
Revert data patches; never force-push; keep previous tags.

## Next phase dependencies
P5, P10


## G4 engineering closure record — 2026-12-03

**Implementation gate: CLOSED.** Both fighter catalogs, all eight fighter-specific special behaviors, all-move reachability (72/72), AI Pummel/Throw/Neutral Air policy assertions, profile/movement differences, and the 900-match full-kit AI aggregate passed at source commit `b3b7108211536bff39ae9a3147adc7d29838ec10`.

Latest CI #502 aggregate AI result: Kaelen 363, Torga 537, draws 0; Kaelen wins 40.33% of 900 decided matches (aggregate target 40–60% passes). Seed results: 44.3%, 38.3%, and 38.3%; two seeds remain below the target band and must be reviewed during human playtesting. This deterministic AI sample is a tuning aid, not a substitute for local human 1v1 fairness testing.

**Owner verification still pending:** complete the checklist in [P4 Human 1v1 Playtest](../evidence/2026-12-01-p4-human-playtest-checklist.md) on the current CI-verified build, including sides/slots swapped and preferred input device. The engineering implementation is not to be reopened for feature expansion; genuine gameplay defects are separate regression fixes.


## Current visual-review build — 2026-12-03

F3 overlay source commit `c62ea3e595621f864ee222b37ccf46ff6aaaff89` passed [CI #47094222279](https://github.com/omarbt2/ember-clash/actions/runs/47094222279). Use this build for the owner human 1v1 and visual review. P4 engineering remains closed; human acceptance is still pending.
