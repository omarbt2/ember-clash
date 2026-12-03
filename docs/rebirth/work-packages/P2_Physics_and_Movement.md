# Work Package P2: Physics and Movement

| Field | Value |
|---|---|
| Purpose | Fixed-step simulation, movement rules, platform-independent input, snapshots and deterministic replay. |
| Status | ENGINEERING COMPLETE — OWNER MOVEMENT-FEEL ACCEPTANCE PENDING. Branch head `880beff` passes CI #502: Linux 50/50, Windows Release build and regression suites PASS, WebAssembly Release PASS, and D-002 parity PASS across 9 traces (100,000 ticks each). Manual acceptance is not complete; keep P2 OPEN and do not create the phase-done tag. |
| Owner | Project owner (omarbt2); engineering implementation in the P1/P2 continuation. |
| Depends on | P1 decision freeze, 24_PRODUCTION_ROADMAP.md |
| Related | 04, 18, 26, 27 |
| Revision date | 2026-12-03 |
| Open questions | Tester 1's partial manual issues are recorded in [p2-tester1-first-pass-2026-12-03.md](../evidence/p2-tester1-first-pass-2026-12-03.md); new observations and dispositions are recorded in [live playtest triage](../evidence/2026-12-03-live-playtest-triage.md). Engineering gaps for run mapping, short-hop and gamepad-to-Match input are implemented and pass native regression tests. Tester 2 and reproducible movement-feel sign-off remain pending. D-002 is closed using verified constrained-binary64 evidence. Four-player contention is deferred to P8. |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](../00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

## Objective

Build a 60 Hz, dt-free simulation with the complete first-release 1v1 movement set; keep device-specific input outside the simulation; make match state snapshot/restore testable; and prove the selected numeric model with repeatable replay evidence.

## P2 design decisions

- D-001 is CONFIRMED: 60 Hz fixed ticks, dt-free simulation, integer gameplay timers. KO tick is the start boundary; a 30-tick respawn wait counts the following 30 complete ticks.
- D-002 is RESOLVED with deterministic constrained binary64: strict floating-point compiler settings, canonical integer-degree trig lookup, vector-based DI clamping without runtime `atan2`/`remainder`, and canonical LF content fingerprints. The earlier Q16.16 decision is superseded because the full nine-trace matrix now matches every tick across Linux/GCC, Windows/MSVC and WebAssembly/Node. Reopen Q16.16 only if a new supported target or expanded replay corpus breaks parity.
- D-003 is CONFIRMED for internal state: keep a versioned, fixed-layout, trivially-copyable snapshot and validate it before restore. This is not a save-file or network protocol.
- First-release match capacity is two active fighter slots (1v1) [SC-2]. Four-player ledge contention is deferred to P8.

## Implemented scope

The source tree contains the following P2 foundations:

1. **Clock and timers:** shared 60 Hz fixed-step accumulator for desktop/web, dt-free simulation update APIs, latched input edges, and integer-tick respawn, invulnerability and KO-banner timers.
2. **Movement:** grounded acceleration/friction, jump and short-hop behavior, two jumps, jump buffer, coyote time, run/dash, fast-fall, directional air influence and landing tech.
3. **Stage collision:** four-sided blast zones, bounded collision substeps to prevent tunnelling, one-way elevated platforms and drop-through support.
4. **Ledge recovery:** grabbable main-stage ledges, inward-facing eligibility, hang/climb/jump/drop, one successful grab per airtime and a bounded invulnerability window.
5. **Input boundary:** InputFrame is a trivially-copyable, SDL-free value containing movement/combat intents. Match::update(InputFrame[]) is the simulation entry point; MatchInputAdapter translates keyboard/gamepad input outside Match.
6. **State and replay:** fixed-layout Fighter and Match snapshots include simulation-relevant fighter, AI, trap, projectile and training-recorder state. Restore validation happens before live-state replacement; same-build restore/replay tests compare the restored next-tick hashes.
7. **Replay diagnostics:** a 100,000-tick randomized input harness records a state hash after every tick on Linux, Windows and WebAssembly/Node, with Release/O0/O2 variants planned in CI.

This list describes source implementation, not proof that every platform or every acceptance gate has passed.

## G2 verification evidence

- Latest verified branch head: `880beff6ac9ce9ccb91301bcf3e498c84c9a0832` (CI #502 SUCCESS).
- CI run [#47150069267](https://github.com/omarbt2/ember-clash/actions/runs/47150069267) completed successfully:
  - Linux Release CTest: 50/50 (CI #502).
  - Windows Release build and regression suites: PASS (CI #502).
  - WebAssembly Release build: PASS.
  - Production Bible consistency and fighter art pipeline: PASS.
  - D-002 parity: `D002_CROSS_PLATFORM=PASS TICKS=100000 TRACES=9 PLATFORMS=3 OPTIMIZATIONS=3`.
- All nine traces (Linux/GCC, Windows/MSVC, WebAssembly/Node × Release/O0/O2) contain exactly 100,000 hashes. Every tick matched across all nine traces; shared final state hash: `1def963b294d7f6d`.
- Menu controller navigation was found to repeat once per render frame because `Menu::navigate()` consumed held gamepad direction predicates. A delayed-repeat/hysteresis fix and a dedicated regression test are being added as a P9 UI correction; this does not reopen P2 physics engineering.
- The initial Windows tick-146 and WebAssembly tick-158 divergences are gone. The fix uses a canonical 0–90 degree sine lookup reflected across quadrants, vector dot/cross DI clamping, strict FP compilation already enforced by CMake, and canonical line-ending content hashing.
- Full run and artifact details are recorded in [p2-d002-cross-platform-determinism-2026-12-03.md](../evidence/p2-d002-cross-platform-determinism-2026-12-03.md).
- D-002's earlier Q16.16 requirement is superseded by this verified deterministic constrained-float implementation. This avoids a broad numeric-type migration while meeting the cross-platform replay acceptance criterion. The decision and evidence are updated in [27_DECISION_LOG.md](../27_DECISION_LOG.md).

**G2 is CLOSED.** The automated numeric/determinism gate is verified on all three target platforms and all three optimization configurations. This closes D-002 only. The engineering input/movement foundations (run mapping, variable-height jump and primary gamepad-to-Match sampling) are now implemented and pass native regression tests. Tester 1's reported issues remain historical reports until reproduced on the current build; current owner feedback again raises drop-through/control feel and overall movement feel. Tester 2 remains pending. P2 must stay open until those reports are retested or fixed and both testers complete the acceptance record.

## Remaining P2 owner-acceptance work

The engineering source gaps previously listed here are implemented on the current candidate; they must not be reported as still missing. Remaining work is human acceptance and any defects reproduced by that acceptance:

1. Retest one-way drop-through on an elevated platform with the exact shipped keyboard/gamepad mapping; confirm the player can deliberately drop once and that jump input remains available.
2. Measure ground acceleration, braking, run speed, jump height, short-hop, double-jump, jump buffer and coyote time. Record exact reproduction and build SHA for every ISSUE.
3. Test neutral air steering separately from hitstun DI; do not treat them as the same mechanic.
4. Test fast-fall, ledge hang/climb/jump/drop and all four blast-zone sides.
5. Complete the second independent tester session and capture device/OS/stage/fighter metadata.

The newly observed menu-navigation overshoot is a P9 UI defect, not a P2 physics defect; it is recorded in [live playtest triage](../evidence/2026-12-03-live-playtest-triage.md) and fixed in a separate UI patch. The AI edge-stall report is assigned to P6 AI follow-up; promote it to a P4 blocker if it prevents a fair owner playtest.

No Q16.16 migration is currently required: D-002's replacement implementation has passed the complete per-tick platform/optimization matrix. Revisit this decision if another supported compiler/architecture or an expanded replay corpus exposes a divergence.

## Explicit P2 non-goals / deferred work

- Four-player simultaneous matches and four-player ledge contention are outside first-release scope. Any future expansion requires an owner-approved scope decision. P2's frozen first-release model has two active fighter slots.
- Network rollback protocol, save-game serialization and cross-version replay-file compatibility belong to P12/P14. The current snapshot is an internal simulation value.
- Moving platforms and wall jumps remain outside the first-release movement rules unless a later decision changes scope.

## Human movement-feel session (still required)

The session is rejected, not accepted. Tester 1's partial results are documented in [p2-tester1-first-pass-2026-12-03.md](../evidence/p2-tester1-first-pass-2026-12-03.md); seven areas were marked ISSUE and jump buffer/coyote time was NOT TESTED. The code gaps found in source review are addressed in this candidate patch, but this does not retroactively convert failed playtest results into passes. Tester 2 has not submitted results. Both testers must repeat ground movement, variable jump/short-hop, double jump, jump buffer, coyote time, neutral air control and hitstun DI separately, fast-fall and run/dash separately, drop-through, landing tech, ledge recovery, blast-zone edges, keyboard and primary gamepad response. Automated CTest cannot substitute for acceptance evidence.

## Acceptance checklist

- [x] 60 Hz fixed-step accumulator and dt-free simulation update path implemented.
- [x] Respawn deadline convention is defined and regression-tested.
- [x] First-release two-slot 1v1 input scope is reconciled with the code.
- [x] SDL-free InputFrame simulation boundary implemented.
- [x] Movement, collision, DI, tech, ledge and snapshot/restore foundations implemented with focused tests.
- [x] Native Linux/Windows Release CTest suites pass 49/49 on candidate 30888d5 (CI #47150069267).
- [x] D-002 deterministic numeric path passes all nine Release/O0/O2 traces across Linux/Windows/WebAssembly for 100,000 ticks each, compared at every tick.
- [x] Current replay diagnostics complete successfully on all three platforms.
- [x] Native Linux and Windows Release builds and all 49 CTest suites pass; WebAssembly Release and Node replay variants pass.
- [ ] Tester 1's new drop-through and movement-feel reports are retested on the exact current build; reproduced defects are fixed or explicitly re-scoped.
- [ ] Tester 1 completes all cases with reproducible notes and build/environment metadata.
- [ ] Tester 2 completes all cases independently.
- [ ] Both testers and owner record acceptance sign-off.

## Exit gate

G2 is accepted and CLOSED after the nine-trace per-tick parity proof and native/WASM verification above. P2 remains OPEN only for human acceptance: Tester 1 must retest the current build with reproducible metadata, Tester 2 must complete the same session independently, and the owner must sign off. CI #502 confirms the menu fix and current Linux/Windows/WASM builds; it does not resolve human movement-feel issues. P2 may receive the rebirth-phase-P2-done tag only after implementation/scope gaps are resolved, both testers complete every applicable case, and the owner records acceptance.

## Rollback / recovery

Keep the last verified commit and all replay traces. Revert the fixed-point migration in isolated commits if a regression occurs; never force-push or delete the failing trace/evidence. Every numerical change must carry a focused reproducing test.

## Next phase dependencies

P3 combat is already implemented on the current continuation branch, but a final release sequence must preserve the P2 determinism gate before online/rollback work in P12.
