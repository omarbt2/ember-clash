# Live playtest triage — 2026-12-03

| Field | Value |
|---|---|
| Purpose | Triage of the owner's first live observations on the Windows x64 playable build. |
| Observed build | `30888d5eeb26a27a2ecc12ed5a340adf6306f09a` |
| Baseline CI | [Run #47150069267](https://github.com/omarbt2/ember-clash/actions/runs/47150069267): Linux 49/49, Windows 49/49, WebAssembly PASS, D-002 9/9 traces x 100,000 ticks. |
| Status | TRIAGED — P9 gamepad menu repeat fix `731a10d` verified by CI #502 on Linux, Windows and WebAssembly; P2 manual acceptance remains open; presentation items are deferred to owning phases. |
| Revision date | 2026-12-03 |

## Observed reports and disposition

| # | Player observation | Assessment | Owning phase | Decision |
|---:|---|---|---|---|
| 1 | D-pad / analog menu movement skips several rows and can wrap unexpectedly. | Confirmed source defect: Menu::navigate used held gamepad direction as a per-frame navigation event. The candidate now samples one pulse per tap, applies analog hysteresis, and repeats only after a 20-frame delay at 7-frame intervals. | P9 — Modes and Full UI | **Implemented in `731a10d`.** Dedicated `ember_test_menu_navigation` covers analog tap, D-pad tap, held-repeat delay and settings left/right. Verified by CI #502 on Linux, Windows and WebAssembly. |
| 2 | Drop-through is not behaving like the expected familiar control. | Not yet reproducible from the spoken report. Current gamepad mapping is Down + Jump (D-pad/stick down + A/South); test it on an elevated one-way platform, not the main floor. | P2 — Physics and Movement | **Do not defer.** Retest exact mapping. If the mechanic fails, fix P2. If it works but another mapping is preferred, record a P9 controls/remapping decision. |
| 3 | Ground/air movement feels poor or does not feel coordinated with the stage. | Valid acceptance concern, but it does not identify whether acceleration, braking, air steering, DI, fast-fall or collision is wrong. Automated tests are green; feel is not accepted. | P2 — Physics and Movement; camera/stage presentation split to P7 | **Keep P2 open.** Run measured feel tests with both testers. Tune only against named symptoms; do not make blind global speed changes. |
| 4 | CPU opponent appears stuck at the island edge / does not fall or recover naturally. | Gameplay defect report; exact arena, side, state and duration are missing. AI off-stage recovery exists, but this may involve ledge-hang policy or edge navigation. | P6 — Advanced AI and Training; pull into P4 owner acceptance if it blocks a fair match. | **Do not mark acceptable.** Reproduce and fix before AI acceptance. Schedule in P6 only if it does not block the P4 owner playtest. |
| 5 | Character art is primitive and too small. | Expected prototype limitation: current art spike is not approved production art. | P5 — Real Art and Animation Pipeline; scale/readability also reviewed with P7 camera | **Defer.** P5 owns production scale, readability and final art QA. |
| 6 | Animation and motion presentation look poor. | Presentation issue, not evidence of broken simulation timing by itself. If an animation event affects hit timing, file a separate P3/P5 defect. | P5 — Real Art and Animation Pipeline | **Defer** production animation polish to P5. |
| 7 | Training Ring feels poorly designed. | Split between arena layout/camera/readability and training-mode UI/tools. | P7 — Three Complete Arenas; P6 — AI and Training tools | **Defer** arena redesign to P7 and training overlays/tools to P6. |

## Immediate action in this candidate

1. P9 menu navigation repeat fix (`731a10d`) is verified by CI #502, including the dedicated regression test and Linux, Windows and WebAssembly jobs.
2. Keep P2 OPEN. The prior automated results (49/49 native tests and D-002 parity) are verified but cannot substitute for two-tester manual movement-feel acceptance.
3. Keep AI edge-stall in the P6 defect queue; promote it to a P4 blocker if it makes CPU opponent unable to participate in the owner playtest.
4. Defer production sprite/animation polish and Training Ring art/layout to P5/P7.

## Acceptance guardrails

- No manual PASS is inferred from CI.
- No P2 phase-done tag until current drop-through/movement reports are retested and both testers sign off.
- No AI acceptance while a reproducible ledge/edge stall remains.
- The gamepad menu fix is a focused P9 correction and must not alter gameplay InputMap or simulation determinism.