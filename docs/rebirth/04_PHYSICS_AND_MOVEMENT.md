# Physics and Movement

| Field | Value |
|---|---|
| Purpose | Movement/physics specification, including the dt question and test scenarios. |
| Status | APPROVED FIRST-RELEASE RULESET / ENGINEERING IN PROGRESS — D-001 confirmed; D-002 Q16.16 migration remains open. |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 00_SHARED_CONSTANTS.md |
| Related | 03, 18, 21 |
| Revision date | 2026-12-03 |
| Open questions | See 27_DECISION_LOG.md |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

## 1. Implementation checkpoint (PARTIALLY VERIFIED)
Movement tuning is defined per 60 Hz tick in PhysicsConfig.h. The fixed-step desktop/web accumulator and dt-free simulation APIs are implemented; gameplay timers use integer ticks. Two jumps, jump buffer, coyote time, run/dash, fast-fall and drop-through are present. Four-sided blast zones are arena data, and platform collision uses bounded substeps (maximum 16 px per substep) to prevent tunnelling. Position/velocity and several combat/AI calculations still use floating point; D-002 has selected Q16.16, but the migration is not complete.

DI, buffered landing tech and main-stage ledge recovery are implemented with focused tests. DI is constrained to a 15-degree window and may not increase the downward component. Tech uses a shield press buffered for eight ticks. Ledge grabs require inward facing and grant 40 ticks of invulnerability once per airtime. The current first-release match has two active fighters; four-player ledge contention is outside the first-release scope and requires a separate owner-approved expansion decision. Native Linux/Windows Release build and CTest evidence is recorded in P2; movement feel remains unverified. See [P2 recovery and snapshot evidence](evidence/p2-di-tech-ledge-snapshot-2026-11-26.md) and [P2 fixed-step and collision evidence](evidence/p2-fixed-step-and-collision-recheck-2026-11-26.md).

## 2. Time model and the dt question (answers Correction C1)
- World unit = 1 px at logical 1280x720 [SC-8]. Tick = 1/60 s [SC-1].
- Decision D-001 is **CONFIRMED** in the 2026-12-03 Decision Log. Gameplay update APIs are dt-free (step_motion, Fighter::update, Match::update, AI decide); desktop and web adapters share a fixed 60 Hz accumulator; respawn, post-respawn invulnerability and KO banner timers use integer ticks (30/90/90 respectively). The renderer remains outside the simulation clock.
- **Replay evidence:** the respawn ordering defect was fixed: the KO-detection tick is the start boundary, and the 30-tick timer decrements only on the following 30 complete simulation ticks. ember_test_m5 asserts this deadline. The controlled 20-script/37,200-row replay recorded 0 event-field mismatches and a maximum position delta of 0.0001220701 px against the equivalent-rule control. A separate no-KO replay captures the side-ring-out behavior added by four-sided blast zones. These tests confirm tick semantics; they do not prove cross-platform floating-point determinism. See the evidence report.
- Input latency requirement (answers B8): input read at the start of tick N; first resulting state change is visible in tick N state at the end of tick N (<= 1 tick of sim latency). Display latency budget: render once per vsync after tick; measured separately (manual camera test); online delay (SC-15) is additive and separate.

## 3. Mechanics
| Mechanic | Inputs / state | Parameters (initial) | Behavior and edge cases | Automated test | Manual feel test |
|---|---|---|---|---|---|
| Fixed tick | - | 60 Hz, catch-up cap kMaxSimTicksPerFrame | stall > cap drops time | accumulator unit test | drag-window stall |
| Gravity/terminal | airborne | g 0.55 px/t^2 (to tune), terminal 14 px/t | fast fall = 1.6x terminal | arc tests | jump arc feel |
| Ground accel/friction | move axis | accel 1.2, friction 0.8 | direction reversal 2-tick turn | speed-vs-time table | walk feel |
| Run/dash | double-tap or hold | dash 8 px/t for 12 ticks | dash-cancel into jump | dash distance test | - |
| Jump | jump pressed | full hop height ~150 px, short hop by release in first 5 ticks | 2 jumps | apex height tolerance +-2% | arc tuning |
| Jump buffer | jump pressed in last 5 ticks before landing | 5 ticks | executes on first actionable tick | buffer test | - |
| Coyote | left ledge | 4 ticks grace | ground jump allowed | coyote test | - |
| Air control | airborne move | factor kAirControl (VERIFIED value in config) | drift cap 0.8 x walk | drift test | - |
| Fast fall | down in air after apex | 1.6x | cancels on landing | - | - |
| Landing | land after aerial | landing lag per move | lag cancel none | lag tests | - |
| Drop-through | down + jump on pass-through platform | 6-tick ignore | not on main floor | platform test | - |
| Ledge | within 24 px of a grabbable edge, falling, facing inward | grab 40-tick invuln first time per airtime | two-player 1v1 edge recovery; four-player contention is outside P2 scope | locally tested on main-stage edges; future expansion requires a separate owner-approved scope decision | - |
| Wall | optional: none at launch; blast zones only | - | deferred to post-launch (no wall jump) | - | - |
| Hitstun movement | knockback vector | decay 0.98/t, bounce on floor if KB > threshold | shield edge buffered for up to 8 ticks before landing (PROPOSED) | buffered landing-tech test | - |
| DI | direction held in airborne hitstun | rotation <= 15 deg from launch vector | cannot increase downward component toward stage | angle/groundward-input tests | - |
| Collision | AABB vs platforms | resolve X then Y, 1 px slop | tunnelling guard: max step 16 px/substep | no-tunnel fuzz test | - |
| Moving platforms | not in first release | - | deferred | - | - |
| Camera | tracks fighters midpoint | zoom 0.8-1.2, smoothing 8 ticks, clamp to stage camera bounds | presentation only, floating-point OK | - | readability pass |

## 4. Number representation
D-002 is now decided: Q16.16 fixed-point is required. The constrained-float probe on commit 3af278c was internally consistent within each native platform but diverged between Linux/GCC and Windows/MSVC from tick 1; the WebAssembly O0 Node variant aborted before parity comparison. Simulation-relevant positions, velocities, collision, knockback, DI, AI distance and trigonometric operations must move to a defined integer representation. Rounding, overflow/saturation and conversions require explicit property tests. See [18, section 4](18_TECHNICAL_ARCHITECTURE.md).

## 5. Acceptance (P2)
All first-release 1v1 mechanics above have focused tests; fixed-tick replay semantics are proven; the Q16.16 per-tick parity matrix must pass on Linux, Windows and WebAssembly for Release/O0/O2; and the dated two-tester movement-feel session must be recorded. Four-player ledge contention belongs to P8.


## Current P2 gate status — 2026-12-03

The earlier official SDL3-backed CI run [#47091097626](https://github.com/omarbt2/ember-clash/actions/runs/47091097626) passed Linux and Windows Release CTest 46/46 and the WebAssembly Release build. InputFrame is now implemented as the SDL-free simulation boundary, and the first-release capacity is explicitly two active fighters. D-001 and D-003 are recorded as confirmed design decisions. **P2/G2 remains OPEN** because constrained-float parity failed between native platforms and D-002 now requires a full Q16.16 migration; the O0 WebAssembly replay also aborted before the matrix completed. A buffered-trace diagnostic update has been pushed and awaits a complete CI rerun. The two-tester movement-feel session is not recorded. Four-player ledge contention is explicitly deferred to P8.
