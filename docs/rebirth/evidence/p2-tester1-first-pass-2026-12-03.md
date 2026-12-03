| Purpose | First partial manual P2 movement acceptance results from Tester 1, with source-audit notes kept separate from observed findings. |
| Status | PARTIAL — TESTER 1 ISSUES RECORDED; NOT ACCEPTED; TESTER 2 AND REPRODUCTION DETAILS PENDING. |
| Revision date | 2026-12-03 |

# P2 movement acceptance — Tester 1 first pass

## Session metadata

- Record received: 2026-12-03
- Actual test date/time: NOT RECORDED
- Tested build commit: NOT RECORDED
- Platform / OS: NOT RECORDED
- CPU / GPU / display: NOT RECORDED
- Input device and model: NOT RECORDED
- Arena: NOT RECORDED
- Tester: Tester 1
- Tester 2: NOT RECORDED
- Notes supplied: none

## Tester 1 results

| Area | Result | Observation / reproduction |
|---|---|---|
| Ground movement | PASS | No notes supplied |
| Jump / Short Hop | PASS | No notes supplied; short-hop implementation requires source-level verification |
| Double Jump | ISSUE | Reproduction not supplied |
| Jump Buffer / Coyote Time | NOT TESTED | Not tested |
| Air Control / DI | ISSUE | Reproduction not supplied; these are separate behaviors and must be tested separately |
| Fast Fall / Dash | ISSUE | Reproduction not supplied; these are separate behaviors and must be tested separately |
| One-way Drop-through | ISSUE | Reproduction not supplied |
| Landing / Tech | PASS | No notes supplied |
| Ledge Behavior | ISSUE | Reproduction not supplied |
| Blast Zone | ISSUE | Reproduction not supplied |
| Keyboard / Controller | ISSUE | Device, controls tested, and expected player slot not supplied |

## Repository source audit (separate from the manual observations)

Audit revision: `b61bcd85274d68679471630df85b79e6769c8e7a`. The tester's build commit was not recorded, so these findings must not be assumed to describe the exact binary they played.

1. **Short hop:** the current `PlayerIntent` carries `jump_pressed`, but no jump-held / jump-released state. `step_motion` applies a fixed first-jump velocity. The current input-to-simulation path therefore has no visible variable-jump-height mechanism. Reconcile this with the reported PASS before accepting the short-hop case.
2. **Run / dash mapping:** `Motion::step_motion` supports `run_held`, but `InputMap::sample` does not assign it and the current `KeyBindings` exposes no run binding. This is a real keyboard input-path gap for the run-speed modifier.
3. **Gamepad combat input:** `MatchInputAdapter.cpp` samples only `InputMap` keyboard intents. `Gamepad.h` explicitly describes fighter-control wiring as future work; the live Gamepad layer currently exposes menu/navigation and haptics, not fighter movement/combat input. A controller gameplay test cannot pass on this revision.
4. **Local two-keyboard 1v1:** P2's saved key profile exists, but the current adapter samples it for both slots while `Match::update` still lets AI-owned slots override their supplied input. The docs also identify local-human P2 as not wired. A second human must not be assumed playable on this build.
5. **DI:** directional influence is applied only while airborne in `Hitstun`. Ordinary jump steering is air control, not DI. These must be recorded as two separate tests. DI needs a controlled hit/knockback setup.
6. **One-way drop-through:** the implementation requires the fighter to be standing on a one-way platform and press jump while holding down together (default P1: `W + S`). The main floor is not one-way; test on an elevated one-way platform.
7. **Ledge recovery:** only platforms marked `ledge_grabbable` qualify. The current arenas mark the main stage platform as grabbable, not the elevated one-way platforms. The fighter must be falling near the main-stage lip, within the 24 px grab reach, and facing inward.
8. **Blast zone:** the training arena uses limits at x=-170, x=1450, y=-180, and y=920 (logical render size 1280×720). The fighter is not KO'd merely by crossing the visible screen edge; the whole body must pass the configured boundary, and Match checks the condition at the next simulation tick.

## Triage status

- The seven ISSUE selections are recorded as tester-reported issues, not yet confirmed reproducible defects.
- No fixes are claimed from this report.
- The source-audit gaps above are actionable findings and should be fixed or explicitly re-scoped before the affected acceptance cases are marked PASS.
- Capture an exact tested commit, machine / OS, controller model, selected fighter slot, arena, and step-by-step reproduction for every ISSUE.
- Tester 2 must complete the same cases independently. The two-tester sign-off remains incomplete.
- Do not create the P2 phase-done tag from this partial record.
