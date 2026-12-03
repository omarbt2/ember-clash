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

## Owner follow-up playtest — 2026-12-03 (expanded game-feel report)

The owner reports the following additional problems on the playable build:
- Movement feels heavier/slower than expected.
- After an attack, the human-controlled fighter appears to move or slide without deliberate input.
- Human attack animations and impact feedback are difficult to read; CPU attacks appear clearer than human attacks.
- Fighter sprites are too small/underdeveloped to read comfortably.
- The current arena/map and camera framing feel uncomfortable.
- Circular effects and other animations do not communicate their gameplay meaning clearly.
- Some controls, including speed-related buttons, are unclear; some screen elements appear clipped or outside the visible area.

Tracking issue: [#3 — Movement feel, attack readability, arena framing and clipped UI](https://github.com/omarbt2/ember-clash/issues/3).

### Updated disposition

| Report | Owning phase | Immediate rule |
|---|---|---|
| Heavy movement / post-attack autonomous drift | **P2 + P3** | Treat as a gameplay regression candidate now. Capture input/state/tick trace; inspect buffered input, attack lockout, knockback, friction, air control and state transitions. Do not apply blind global speed changes. |
| Human attack poses/impact unclear; AI appears clearer | **P3 + P5** | Combat feedback is not accepted until startup/active/recovery and hit-confirm are readable for both human and CPU. Verify the same authored combat/visual rules are used. |
| Characters too small / weak silhouettes | **P5**, with P7 camera-scale review | Production art is not accepted; establish target on-screen height, silhouette and attack-pose readability. |
| Arena/map feels uncomfortable | **P7**, with immediate camera/framing fixes if combat is obscured | Review camera bounds/zoom, platform contrast, visual noise and simultaneous fighter visibility. Do not defer a gameplay-obscuring camera defect. |
| Unexplained circles/effects | **P3 + P5**, explainability in **P6 Training** | Each gameplay-critical effect needs a consistent visual meaning; training mode should provide a legend/labels or a clear toggle. |
| Speed controls unclear / UI clipped | **P9** | Audit supported resolutions/window sizes; label each control, verify its behavior and prevent off-screen/clipped UI. This is not optional polish if it hides controls or information. |

### New acceptance gate

These reports are **OPEN / UNVERIFIED**, not completed by CI. The next gameplay-quality pass must:
1. Reproduce post-attack drift with a recorded input/tick/state trace and add a regression test for the identified cause.
2. Demonstrate that attack startup, active frames, hit confirmation, recovery, hitstun and knockback are visually distinguishable.
3. Confirm human and CPU attacks follow the same combat and presentation rules.
4. Confirm fighter silhouettes and active effects are readable at the target gameplay resolution.
5. Keep both fighters and relevant platforms visible with comfortable camera framing.
6. Explain every speed/control button and eliminate clipped/off-screen UI at supported resolutions.
7. Obtain owner retest on the corrected Windows build; CI cannot replace visual/game-feel acceptance.

This is a focused quality correction across existing phases, not a restart and not permission to add unrelated scope. P2/P3 engineering closure records remain historical implementation evidence, but a reproducible gameplay regression must be fixed before the affected acceptance gate can be signed off. P5/P7/P9 work must not be used to excuse current P2/P3 gameplay defects.
