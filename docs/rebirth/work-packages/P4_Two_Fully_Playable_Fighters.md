# Work Package P4: Two Fully Playable Fighters

| Field | Value |
|---|---|
| Purpose | Implementation plan for P4. No implementation is done by this document. |
| Status | **CLOSED — G4 fighter implementation and move-reachability scope.** Advanced AI matchup calibration is transferred to P6; owner-supervised 1v1 fairness/readability acceptance is transferred to P14. Neither deferred item is marked as passed. See [merged P2/P3/P4 closure evidence](../evidence/2026-12-03-p2-p3-p4-engineering-closure.md). |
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
All moves from fighters/*.md for two fighters, hooks forge_heat and armor_frames, baseline AI policy and real-input move reachability. Advanced AI-vs-AI matchup calibration is owned by P6.

## Non-goals
Anything owned by a later phase; changes to approved shared constants without a Decision Log entry.

## Ordered task breakdown
1. Author move data
2. Implement hooks
3. Matchup sim tool
4. Advanced matchup calibration — transferred to P6
5. Supervised human playtest — transferred to P14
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

Automated move reachability is closed for the keyboard path (72/72 checks across both fighters and player slots). Assigned gamepad-slot routing and P1/P2 input isolation have targeted regression coverage; full physical-controller move-by-move validation remains deferred to P8/P14. Owner-supervised local 1v1 fairness/readability review is transferred to P14; use the checklist in [2026-12-01 P4 human playtest sheet](../evidence/2026-12-01-p4-human-playtest-checklist.md).

## Latest implementation evidence
[P4 character runtime slice — 2026-11-28](../evidence/p4-character-runtime-slice-2026-11-28.md). [P3/P4 integration audit — 2026-11-30](../evidence/2026-11-30-p3-p4-integration-audit.md). The corrected assertions, Snapshot v15 catalog reconciliation, multi-platform CI evidence and current balance telemetry are recorded in [2026-12-01 P3/P4 CI checkpoint](../evidence/2026-12-01-p3-p4-ci-checkpoint.md). Manual 1v1 acceptance is tracked separately in the [P4 human playtest sheet](../evidence/2026-12-01-p4-human-playtest-checklist.md).

## Acceptance checklist
- [x] all 19 moves keyboard-reachable in both player slots (72/72 checks)
- [ ] **P6 deferred:** three independent 300-match AI balance batches currently outside target (latest diagnostic: 28.17% Kaelen win rate); calibrate and rerun.
- [ ] **P14 deferred:** owner-supervised local 1v1 playtest, player-slot/stage-side swap, counterplay/readability review and human fairness approval.
- [ ] **P14 deferred:** owner visual inspection of hitbox/animation alignment using F3.
- [x] Automated evidence saved under `docs/rebirth/evidence/`; no manual result is claimed.
- [x] Docs updated to the latest verified source and CI run.

## Exit criteria / gate
**P4 ENGINEERING PHASE: CLOSED.** Both fighter catalogs, unique runtime hooks, 72/72 move-reachability checks and baseline AI policy assertions are implemented. Advanced AI balance is transferred to P6; owner local 1v1 and visual acceptance are transferred to P14. Neither is inferred from automated tests.

## Rollback / recovery
Revert data patches; never force-push; keep previous tags.

## Next phase dependencies
P5, P10


## G4 engineering closure record — 2026-12-03

**Implementation gate: CLOSED.** Both fighter catalogs, all eight fighter-specific special behaviors, all-move reachability (72/72), AI Pummel/Throw/Neutral Air policy assertions, profile/movement differences, and the 900-match full-kit AI aggregate passed at source commit `b3b7108211536bff39ae9a3147adc7d29838ec10`.

A newer diagnostic run [#47221554976](https://github.com/omarbt2/ember-clash/actions/runs/47221554976) supersedes the earlier #502 aggregate: Kaelen 253, Torga 645, draws 2; Kaelen win rate **28.17% over 898 decided matches**, outside the 40–60% target. The earlier 40.33% result is historical and is not current acceptance evidence. Advanced matchup calibration is transferred to P6 and tracked in [issue #4](https://github.com/omarbt2/ember-clash/issues/4).

**P14 deferred owner verification:** complete the [P4 Human 1v1 Playtest](../evidence/2026-12-01-p4-human-playtest-checklist.md) on the release candidate, including sides/slots swapped and preferred input devices. This is not recorded as complete. The P4 engineering implementation is not reopened for feature expansion; genuine gameplay defects remain separate regression fixes.


## Current visual-review build — 2026-12-03

F3 overlay source commit `c62ea3e595621f864ee222b37ccf46ff6aaaff89` passed [CI #47094222279](https://github.com/omarbt2/ember-clash/actions/runs/47094222279). P14 owns the owner human 1v1 and visual review; P4 engineering remains closed.
