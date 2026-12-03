# Work Package P2: Physics and Movement

| Field | Value |
|---|---|
| Purpose | Fixed-step simulation, movement rules, platform-independent input, snapshots and deterministic replay. |
| Status | OPEN — movement implementation is substantial; G2 is blocked by cross-platform numeric divergence and the remaining human feel validation. |
| Owner | Project owner (omarbt2); engineering implementation in the P1/P2 continuation. |
| Depends on | P1 decision freeze, 24_PRODUCTION_ROADMAP.md |
| Related | 04, 18, 26, 27 |
| Revision date | 2026-12-03 |
| Open questions | D-002 fixed-point implementation/parity and two-tester movement feel evidence. Four-player contention is explicitly deferred to P8, not an unresolved P2 requirement. |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](../00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

## Objective

Build a 60 Hz, dt-free simulation with the complete first-release 1v1 movement set; keep device-specific input outside the simulation; make match state snapshot/restore testable; and prove the selected numeric model with repeatable replay evidence.

## P2 design decisions

- D-001 is CONFIRMED: 60 Hz fixed ticks, dt-free simulation, integer gameplay timers. KO tick is the start boundary; a 30-tick respawn wait counts the following 30 complete ticks.
- D-002 is CONFIRMED as a design choice: migrate simulation math to Q16.16. The constrained-float matrix did not match between Linux/GCC and Windows/MSVC even though each platform matched its own Release/O0/O2 builds.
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

- The earlier full SDL3-backed CI run [#47091097626](https://github.com/omarbt2/ember-clash/actions/runs/47091097626) passed Linux Release CTest 46/46, Windows Release CTest 46/46 and the WebAssembly Release build/artifact check.
- At commit 3af278c (2026-12-03), the Linux and Windows D-002 jobs each completed three 100,000-tick variants (Release/O0/O2). Each platform was internally consistent across its three optimization variants:
  - Linux/GCC digest: 808fca5757afd63a.
  - Windows/MSVC digest: 3daae0fb0a3d0147.
- Those platform digests differ. The per-tick traces differ at tick 1 (Linux 7a797298dd5aa79d; Windows 45b796def95da8bf). Therefore constrained-float is **not** certified cross-platform.
- The WebAssembly Release replay produced 637cfdbb4a01c9df, but the O0 Node replay aborted before the O0/O2 matrix completed. The cross-platform comparison job was consequently skipped.
- A follow-up diagnostic change buffers the per-tick trace into one output write and records a pre-simulation initial-state hash. Its new CI run must complete before the trace-output change can be accepted. This is diagnostic instrumentation only; it does not fix the numeric divergence.

**G2 is not closed.** The design decision is Q16.16; the actual migration and matching per-tick replay proof are still required. No tag is permitted until the fixed-point implementation and the complete platform/optimization matrix pass.

## Remaining engineering work

1. Introduce a Q16.16 simulation scalar with defined rounding, overflow and saturation behavior; keep conversions to float at presentation/input boundaries only.
2. Migrate every simulation-relevant position, velocity, collision, movement, knockback, DI and AI distance calculation away from platform-dependent floating-point math. Replace simulation trigonometry with deterministic integer lookup tables or an equivalently specified integer implementation.
3. Remove floating-point fields from the authoritative simulation state/hash where they can be represented by fixed-point values. Preserve a defined little-endian hash encoding; never hash raw struct memory or padding.
4. Add boundary/property tests for fixed-point multiply/divide, negative rounding, saturation, overflow and coordinate conversions. Add differential tests for movement, collision and combat at edge values.
5. Run the exact same deterministic 100,000-tick input sequence on Linux/GCC, Windows/MSVC and WebAssembly/Node using Release/O0/O2. Compare every tick, not only the final digest. Record the first mismatch and fail CI on any mismatch.
6. Keep full native Release build and all CTest suites green; verify the WebAssembly replay and artifact build as well.
7. Complete the two-tester movement-feel session described below and record the date, build commit, hardware, tester observations and any accepted tuning changes.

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
- [ ] Q16.16 migration covers all simulation-relevant numeric operations.
- [ ] Linux/Windows/WebAssembly per-tick replay parity passes for Release/O0/O2.
- [ ] Current replay diagnostics complete successfully on all three platforms.
- [ ] Two-tester movement-feel session is performed and recorded.

## Exit gate

G2 is accepted only when every unchecked engineering item above is complete, all required builds/tests pass on the three platforms, the per-tick deterministic replay matrix is identical, and the movement-feel session is recorded. Until then P2 remains OPEN and must not receive the rebirth-phase-P2-done tag.

## Rollback / recovery

Keep the last verified commit and all replay traces. Revert the fixed-point migration in isolated commits if a regression occurs; never force-push or delete the failing trace/evidence. Every numerical change must carry a focused reproducing test.

## Next phase dependencies

P3 combat is already implemented on the current continuation branch, but a final release sequence must preserve the P2 determinism gate before online/rollback work in P12.
