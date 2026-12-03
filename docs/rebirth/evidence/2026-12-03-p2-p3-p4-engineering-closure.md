# P2 / P3 / P4 Engineering Closure Record

| Field | Value |
|---|---|
| Purpose | Durable evidence record for the P2, P3 and P4 engineering milestone closure and deferred acceptance disposition. |
| Status | CLOSED — engineering scope verified and merged; human acceptance and advanced AI balance remain explicitly deferred to P6/P8/P14. |
| Revision date | 2026-12-03 |


**Date:** 2026-12-03  
**Repository:** `omarbt2/ember-clash`  
**Merged PR:** [#2 — Close P2/P3/P4 engineering gates](https://github.com/omarbt2/ember-clash/pull/2)  
**Merge commit:** `fd90f6a43159007f6264b87ac1a9c9d64582ffad`  
**Target branch:** `work/p3-windows-validation-2026-11-27`  
**Integrated source head:** `5909ad63f77b513c5dd2e178733d8192ac0e38e3`

## Closure decision

| Phase | Engineering status | Deferred acceptance |
|---|---|---|
| P2 — Physics and Movement | **CLOSED** — fixed-step simulation, movement/input foundations, snapshot/replay and G2 determinism gate | P14: independent movement-feel retest, drop-through review and owner acceptance |
| P3 — Combat Engine | **CLOSED / FROZEN** — move catalog, combat resolution, projectiles/traps, defense interactions and deterministic replay coverage | P14: rendered F3 hitbox alignment/readability review |
| P4 — Two Fully Playable Fighters | **CLOSED** — Kaelen/Torga catalogs, eight fighter-specific behaviors, 72/72 keyboard move-reachability checks and baseline AI policy assertions | P6: advanced AI matchup calibration; P14: supervised human 1v1 and visual acceptance; P8/P14: physical dual-gamepad validation |

This is an **engineering milestone closure**, not a claim that the whole game or release is complete. Deferred items remain open and are listed below.

## Verified CI evidence

- Push CI [#47223535129](https://github.com/omarbt2/ember-clash/actions/runs/47223535129): all jobs passed.
- PR merge-result CI [#47223546526](https://github.com/omarbt2/ember-clash/actions/runs/47223546526): all jobs passed.
- Linux Release CTest: **50/50 passed**.
- Windows Release CTest: **50/50 passed**.
- WebAssembly Release build: passed.
- Production Bible consistency: passed.
- Fighter art pipeline validation: passed.
- D-002 cross-platform parity: **9 traces × 100,000 ticks** across Linux/GCC, Windows/MSVC and WebAssembly/Node in Release/O0/O2. Every tick matched; all nine final hashes were `ea76ddbb02e347d5`.
- SonarCloud Quality Gate: **PASS**, 0 Security Hotspots. 241 maintainability findings remain and are tracked in [issue #5](https://github.com/omarbt2/ember-clash/issues/5).

## P4 balance — explicitly NOT accepted

The 900-match diagnostic on source commit `9d51f6154e66cb1949b8f37b067b3768c1af0b09` reported:

| Seed | Kaelen | Torga | Draws | Kaelen rate |
|---:|---:|---:|---:|---:|
| 123456789 | 82 | 218 | 0 | 27.3% |
| 987654321 | 90 | 208 | 2 | 30.2% |
| 20261201 | 81 | 219 | 0 | 27.0% |
| **Total** | **253** | **645** | **2** | **28.17%** |

This is outside the 40–60% target. Advanced matchup calibration was transferred to [P6 issue #4](https://github.com/omarbt2/ember-clash/issues/4). The CI diagnostic remains visible and non-blocking for P4; it is not suppressed or represented as a pass.

## Deferred work — still open

- [P14 gameplay and presentation acceptance — issue #3](https://github.com/omarbt2/ember-clash/issues/3): movement feel, post-attack drift reproduction, tester 2 session, F3 visual review, owner 1v1 review, art/readability, camera/UI and final hardware checks.
- [P6 AI matchup calibration — issue #4](https://github.com/omarbt2/ember-clash/issues/4): tune Kaelen/Torga and rerun independent balance batches.
- [P14 maintainability hardening — issue #5](https://github.com/omarbt2/ember-clash/issues/5): triage the 241 SonarCloud maintainability findings without broad untested refactors.
- P8/P14: physical two-controller test, device ordering, disconnect/hot-plug, independent inputs and keyboard fallback.
- P5 remains open for production art/animation. P6 remains open for advanced AI/training. P7 remains open for arenas/camera. P9 remains open for full UI/modes.

## Repository integration notes

- PR #2 is merged into `work/p3-windows-validation-2026-11-27`; it does **not** merge into `master`.
- Earlier draft PR [#1](https://github.com/omarbt2/ember-clash/pull/1) was closed as superseded; its unique P4 files are present on the integrated base branch.
- P2/P3/P4 work-package status and the production roadmap are marked **CLOSED** for engineering scope.
- This record is the durable phase-closure marker. No Git tag object was created by this operation; the available GitHub connection exposed PR/branch operations but not tag creation.
