# Strict G3 → G4 → G5 execution log

| Field | Value |
|---|---|
| Purpose | Persistent task-by-task execution evidence for strict G3 → G4 → G5 gate closure. |
| Status | G3 ENGINEERING CLOSED/FROZEN; G4 ENGINEERING CLOSED with owner playtest pending; G5 OPEN. |
| Revision date | 2026-12-03 |


Date: 2026-12-01  
Repository: `omarbt2/ember-clash`  
Pull request: [#2](https://github.com/omarbt2/ember-clash/pull/2)  
Execution order: G3 → G4 → G5

## Phase 0 — recovery and baseline

| Check | Observed result |
|---|---|
| Default branch | `master` |
| PR state | OPEN / DRAFT / NOT MERGED |
| PR head branch | `work/p3-p4-combined-2026-11-30` |
| PR head inspected | `413c97e2c53fa97af7d2bbf9e77560b6bbf0c86a` |
| Latest CI for that commit | [Run #46706361680](https://github.com/omarbt2/ember-clash/actions/runs/46706361680), completed with FAILURE |
| Linux | Release build succeeded; CTest failed in `ember_test_ai` (44/45 passed) |
| Windows | Release build succeeded; CTest failed in `ember_test_ai` (44/45 passed) |
| WebAssembly | Release build/package job succeeded |
| Production Bible | Passed |
| Art pipeline | Passed |
| Local checkout | Not available in this execution environment; outbound GitHub DNS resolution failed. Remote source and Actions evidence were inspected instead. No local test result is claimed. |

PR metadata was used as the authority for the current head. The PR body also contained older checkpoint references; those were not treated as current-head evidence.

### Current-head failure evidence

The Linux and Windows logs reported the same three failed assertions in `ember_test_ai`:
- Kaelen AI uses Neutral Air.
- Torga AI pummels after Grab.
- Torga AI completes a Grab throw.

The Release builds succeeded on both platforms. The remaining 44/45 CTest tests passed on each platform. WASM, Production Bible consistency and the art-pipeline job passed in the same run.

### Root-cause inspection

1. The grounded AI decision branch emitted `nair_pressed`, although Neutral Air is marked `requires_air`. `Fighter::try_start_attack` rejected the request while the AI had already transitioned into its Attack state and consumed its cooldown. The AI therefore failed to execute the move it had selected.
2. The AI selected Grab anywhere inside the Jab-range threshold (14 px), but the authored Grab AABB extends only 8 px past the 48 px fighter body. A Grab commitment could therefore whiff at the outer part of that range, preventing the Torga path from reaching the grab-hold Pummel/Throw branch.

### PHASE0-REGRESSION-01 — current-head AI regression repair

| Field | Record |
|---|---|
| Existing implementation | Fighter-kit AI, Neutral Air decision, anti-armor/anti-guard Grab, and Match-level Pummel/Throw follow-ups existed |
| Missing behavior | Air-only Neutral Air was not initiated from ground; Grab could be committed outside its authored collision range |
| Files changed | `src/Gameplay/AiController.cpp`, `src/Gameplay/AiConfig.h` |
| Tests | Existing deterministic full-kit integration assertions remain enabled and unchanged; no assertion was weakened or removed |
| Linux command | `ctest --test-dir build --output-on-failure` |
| Windows command | `ctest --test-dir build -C Release --output-on-failure` |
| Pre-fix result | Linux and Windows: `ember_test_ai` failed with the three assertions above; 44/45 tests passed |
| Repair behavior | Grounded NAir choice now requests a jump and retries from the airborne decision branch without entering Attack or consuming cooldown. Grab attempts now wait until the actual 7 px safe overlap threshold |
| Commit | `99a12e7f7f53538c4d722f00d6eb15a147f6d253` (source repair; CI verification pending) |
| Blocker | The repair is not accepted until the new commit has green Linux and Windows suites and the full current-head evidence is inspected |

## Gate state at recovery

### G3 — P3 Combat Engine
OPEN. The P3 work package records open projectile/trap owner-death and piercing/KO interactions, fuller multi-branch replay coverage with simultaneous entities, and the complete move/defense interaction cross-product. The current-head regression above must be repaired before trusting the wider test suite.

### G4 — P4 Two Fully Playable Fighters
NOT STARTED under the strict gate lock. Historical 72/72 input-reachability evidence belongs to its recorded baseline, not automatically to a newer commit. Historical three-batch AI results were outside the 40–60% target. Owner-supervised human 1v1 playtesting remains pending.

### G5 — P5 Art and Animation Pipeline
NOT STARTED under the strict gate lock. The 47 clip entries per fighter are prototype metadata, not 94 production-reviewed clips. D-004, authored production art, hitbox alignment, full VFX/SFX, licensing evidence, hardware playback and owner visual approval remain open.

No gate is closed. No completion tag is created by this recovery checkpoint.

### G3.1 — PHASE1-PROJECTILE-LIFECYCLE-01

| Field | Record |
|---|---|
| Scope | Projectile piercing HP and owner-KO lifecycle regression tests |
| Files changed | `tests/ember_test_p3_projectile_defenses.cpp` |
| Cases added | Piercing contact decrements HP while preserving entity/owner; `die_with_owner=true` removes projectile on owner KO; projectile at max reflect count is consumed rather than reflected again |
| Existing assertions | Preserved; no test weakened or removed |
| Local verification | Not available in this execution session; CI compile and CTest required |
| CI run | CI runs #46825873040 and #46825881008 were cancelled by a subsequent branch push before completion; final batch will receive a fresh run |
| Commit | Pending final CI-bound test batch |
| Gate status | G3 remains OPEN pending full interaction matrix, replay branches and deterministic evidence |


## Verified checkpoint — 2026-12-03 — commit `ddfadad1ddae48bf4a316b2e2a7712fa6350507c`

### CI evidence
Run [#47088516344](https://github.com/omarbt2/ember-clash/actions/runs/47088516344) completed successfully on the current PR head:
- Linux Release build and headless CTest: PASS (45/45).
- Windows Release build and CTest: PASS (45/45).
- WebAssembly Release build and deploy-artifact verification: PASS.
- Production Bible consistency: PASS.
- Fighter art-pipeline validation and deterministic prototype generation: PASS.
- P4 three-seed balance suite: 900 simulated matches; aggregate Kaelen win rate 41.01% (367 Kaelen wins, 528 Torga wins, 5 draws), inside the configured 40–60% band.

### G3 — P3 Combat Engine
**CODE/CI VERIFIED at this commit.** The latest test additions cover melee interaction with Torga Stone Guard armor and Grab bypassing armor. Projectile and trap armor/dodge cases, including preserving re-hit timing after dodge, are covered. The trap-dodge runtime inconsistency was fixed in `58293a6`; the latest Linux and Windows suites pass without weakening assertions.

### G4 — P4 Kaelen + Torga
**AUTOMATED IMPLEMENTATION AND CI VERIFIED; OWNER ACCEPTANCE STILL OPEN.** Both fighter catalogs and move reachability checks pass; AI-vs-AI 900-match aggregate is inside the configured band. This is a narrow automated matchup sample, not proof of competitive balance. Supervised local human 1v1 playtesting and owner sign-off have not been performed and cannot be asserted by CI.

### G5 — P5 Art and Animation
**OPEN.** CI validates the prototype generator, manifests, and generated prototype atlases. This does not satisfy production-art acceptance. Production-reviewed final art, documented asset licensing/ownership, D-004 art-direction decision, in-game runtime atlas/animation integration, complete VFX/SFX, and visual QA/owner approval remain outstanding.

### Release / merge status
PR #2 remains OPEN / DRAFT / NOT MERGED. Do not close G4 or G5, merge, or create completion tags until the remaining human and production-asset evidence is supplied and reviewed.


## Final engineering closure checkpoint — 2026-12-03

This checkpoint supersedes earlier historical entries above that recorded G3/G4 as open before the final regression batch.

### Source and verified CI
- Branch: `work/p3-p4-combined-2026-11-30`
- Source commit: `b3b7108211536bff39ae9a3147adc7d29838ec10`
- CI run: [#47091097626](https://github.com/omarbt2/ember-clash/actions/runs/47091097626) — SUCCESS.
- Linux Release CTest: **46/46 PASS**.
- Windows Release CTest: **46/46 PASS**.
- WebAssembly Release build/artifact validation: **PASS**.
- Production Bible consistency: **PASS**.
- Fighter Art Pipeline validation: **PASS**.
- New P3 branch test: `ember_test_p3_entity_replay_branches` PASS on both Linux and Windows.
- P4 AI evidence: three independent 300-match batches; Kaelen 367, Torga 528, 5 draws; aggregate Kaelen 41.01% over 895 decisions. Per-seed rates 38.1%, 44.4%, 40.5%; one individual seed is below 40%, disclosed above.

### G3 — P3 Combat Engine
**ENGINEERING GATE CLOSED AND SCOPE FROZEN.** The final batch adds piercing-vs-Guard/Armor and owner-independent post-KO projectile assertions plus divergent entity-inclusive replay branches. The regression matrix, frame-exact scenarios, snapshot state, priority matrix and platform suites are green. No feature expansion reopens G3. Any genuine later defect gets a separate regression issue and patch with a failing reproducer; the milestone remains closed. Owner visual hitbox review is still required as a manual sign-off and is not claimed by CI.

### G4 — P4 Kaelen + Torga
**ENGINEERING IMPLEMENTATION GATE CLOSED.** Both complete 19-move fighter catalogs, unique fighter behavior, 72/72 reachability checks, AI kit assertions and aggregate three-seed matchup target are verified. The per-seed rate of 38.1% is below the target band; the accepted configured policy uses the aggregate rate (41.01%), and the variance is disclosed. Owner-supervised local 1v1 test, side/slot swap, preferred-device review and fairness approval remain pending and are delegated to the owner checklist.

### G5 — P5 Art and Animation
**OPEN.** Prototype pipeline validation is not production art acceptance. Production assets/licensing, art-direction decision, runtime integration completeness, VFX/SFX and visual approval remain outstanding.

### Closeout policy
- G3 engineering scope cannot be reopened for feature additions; only a new, proven regression fix may be applied.
- G4 engineering implementation is closed; human acceptance is a separate owner sign-off, not an invitation to reopen completed code scope absent a reproducible defect.
- PR #2 remains OPEN / DRAFT / NOT MERGED. No merge or G5 completion is asserted.


## Broader phase audit — 2026-12-03

This section supersedes older current-state summaries above, while preserving them as historical evidence.

### P1 — OPEN
The Production Bible/document checker passes CI, but P1 still requires written owner approval and review of decisions D-001..D-022. The Decision Log remains DRAFT / pending owner review. P1 is not closed.

### P2 — OPEN / G2 NOT CLOSED
The current full CI passes Linux and Windows Release CTest 46/46 and WebAssembly Release build. It does not complete the D-002 100,000-tick cross-platform replay, including WASM/Node and the optimization/build matrix. D-001 owner approval, D-003 approval, SDL-free InputFrame boundary, four-fighter capacity resolution, four-player ledge contention and a two-tester movement-feel review remain. Do not mark P2 complete.

### P3 — ENGINEERING CLOSED; VISUAL OWNER REVIEW ENABLED
G3 engineering scope is closed/frozen at source/test commit `b3b7108211536bff39ae9a3147adc7d29838ec10`. F3 overlay source commit `c62ea3e595621f864ee222b37ccf46ff6aaaff89` passed CI run [#47094222279](https://github.com/omarbt2/ember-clash/actions/runs/47094222279). It draws JSON-derived live hitboxes and hurtboxes without changing simulation. Owner visual review remains pending.

### P4 — ENGINEERING IMPLEMENTATION CLOSED; HUMAN 1v1 PENDING
The 19-move catalogs, eight special behaviours, 72/72 real-input reachability and 900-match aggregate AI evidence remain accepted. Owner human 1v1, side/slot swap, fairness, readability and preferred-device review remain pending.

### Git / future-work policy
The user explicitly requested commit and push for this task; this supersedes the old task-specific no-push note for this task. Do not merge PR #2 or mark G5/P5 complete by this audit.
