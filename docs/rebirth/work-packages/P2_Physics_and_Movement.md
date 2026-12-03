# Work Package P2: Physics and Movement

| Field | Value |
|---|---|
| Purpose | Fixed-step simulation, movement rules, platform-independent input, snapshots and deterministic replay. |
| Status | ENGINEERING COMPLETE — G2/D-002 CLOSED; owner two-tester movement-feel acceptance remains pending. Do not create the phase-done tag until that manual record is completed. |
| Owner | Project owner (omarbt2); engineering implementation in the P1/P2 continuation. |
| Depends on | P1 decision freeze, 24_PRODUCTION_ROADMAP.md |
| Related | 04, 18, 26, 27 |
| Revision date | 2026-12-03 |
| Open questions | Only the two-tester movement-feel acceptance record remains. D-002 is closed using the verified constrained-binary64 implementation; Q16.16 was superseded by cross-platform evidence. Four-player contention is explicitly deferred to P8. |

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

- Latest verified code commit: `9554748347ae4db9888d86f4c6ab5c90d432ffde`.
- CI run [#47124371425](https://github.com/omarbt2/ember-clash/actions/runs/47124371425) completed successfully:
  - Linux Release build and regression suites: 46/46.
  - Windows Release build and regression suites: 46/46.
  - WebAssembly Release build and Node replay variants: PASS.
  - Production Bible consistency: PASS.
  - Fighter art pipeline validation: PASS.
  - D-002 cross-platform parity: `D002_CROSS_PLATFORM=PASS TICKS=100000 TRACES=9 PLATFORMS=3 OPTIMIZATIONS=3`.
- All nine traces (Linux/GCC, Windows/MSVC, WebAssembly/Node × Release/O0/O2) contain exactly 100,000 tick hashes. Independent comparison of every tick across all nine artifacts found zero mismatches. Shared final state hash: `428c40054b203a7a`; shared replay digest: `70defd8f023a13b2`.
- The initial Windows tick-146 and WebAssembly tick-158 divergences are gone. The fix uses a canonical 0–90 degree sine lookup reflected across quadrants, vector dot/cross DI clamping, strict FP compilation already enforced by CMake, and canonical line-ending content hashing.
- Full run and artifact details are recorded in [p2-d002-cross-platform-determinism-2026-12-03.md](../evidence/p2-d002-cross-platform-determinism-2026-12-03.md).
- D-002's earlier Q16.16 requirement is superseded by this verified deterministic constrained-float implementation. This avoids a broad numeric-type migration while meeting the cross-platform replay acceptance criterion. The decision and evidence are updated in [27_DECISION_LOG.md](../27_DECISION_LOG.md).

**G2 is CLOSED.** The automated numeric/determinism gate is verified on all three target platforms and all three optimization configurations. P2 engineering is complete; only the real two-tester movement-feel acceptance session remains before the owner may mark the whole phase complete and create its phase-done tag.

## Remaining engineering work

1. Complete the two-tester movement-feel session using [p2-two-tester-movement-feel-session-template.md](../evidence/p2-two-tester-movement-feel-session-template.md).
2. Record the exact tested commit, OS/hardware, controller/keyboard type, tester observations, any reproducible inconsistency and accepted/rejected tuning proposals.
3. If the session finds a real defect, create a focused reproduction and fix it without weakening the nine-trace D-002 gate; rerun the full CI matrix after any simulation change.

No Q16.16 migration is currently required: D-002's replacement implementation has passed the complete per-tick platform/optimization matrix. Revisit this decision if another supported compiler/architecture or an expanded replay corpus exposes a divergence.

## Explicit P2 non-goals / deferred work

- Four-player simultaneous matches and four-player ledge contention are outside first-release scope. Any future expansion requires an owner-approved scope decision. P2's frozen first-release model has two active fighter slots.
- Network rollback protocol, save-game serialization and cross-version replay-file compatibility belong to P12/P14. The current snapshot is an internal simulation value.
- Moving platforms and wall jumps remain outside the first-release movement rules unless a later decision changes scope.

## Human movement-feel session (still required)

The session has not been performed or documented. It must include two testers and cover ground acceleration/friction, jump/short-hop height, air control/DI, fast-fall, dash, drop-through, landing tech, ledge recovery and edge/blast-zone behavior. Capture the commit, platform/hardware, controller/keyboard type, any observed inconsistency and specific tuning proposals. Automated CTest cannot substitute for this subjective acceptance evidence.

## Acceptance checklist

- [x] 60 Hz fixed-step accumulator and dt-free simulation update path implemented.
- [x] Respawn deadline convention is defined and regression-tested.
- [x] First-release two-slot 1v1 input scope is reconciled with the code.
- [x] SDL-free InputFrame simulation boundary implemented.
- [x] Movement, collision, DI, tech, ledge and snapshot/restore foundations implemented with focused tests.
- [x] Native Linux/Windows Release test baseline has passed 46/46 CTest suites on the earlier verified CI run.
- [x] D-002 deterministic numeric path passes all nine Release/O0/O2 traces across Linux/Windows/WebAssembly for 100,000 ticks each, compared at every tick.
- [x] Current replay diagnostics complete successfully on all three platforms.
- [x] Native Linux and Windows Release builds and all 46 CTest suites pass; WebAssembly Release build and Node replay variants pass.
- [ ] Two-tester movement-feel session is performed and recorded.

## Exit gate

G2 is accepted and CLOSED after the nine-trace per-tick parity proof and native/WASM verification above. P2 may receive the rebirth-phase-P2-done tag only after the two-tester movement-feel session is performed and recorded. Until that real-world acceptance evidence exists, phase status remains ENGINEERING COMPLETE / OWNER PLAYTEST PENDING.

## Rollback / recovery

Keep the last verified commit and all replay traces. Revert the fixed-point migration in isolated commits if a regression occurs; never force-push or delete the failing trace/evidence. Every numerical change must carry a focused reproducing test.

## Next phase dependencies

P3 combat is already implemented on the current continuation branch, but a final release sequence must preserve the P2 determinism gate before online/rollback work in P12.
