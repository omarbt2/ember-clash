# Shared Constants (single source of truth)

| Field | Value |
|---|---|
| Purpose | The only place where cross-document numbers and names are defined. Every other document references these IDs. |
| Status | P1 FROZEN — first-release engineering scope approved by owner delegation on 2026-12-03. |
| Owner | Project owner (omarbt2); technical defaults consolidated in the implementing session. |
| Depends on | - |
| Related | all |
| Revision date | 2026-12-03 |
| Open questions | P5 artwork, P8 local multiplayer expansion, P12 online and P14 measured performance; see 27_DECISION_LOG.md. |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only here and referenced as [SC-n].

---

Changing a value here requires updating \`tools/check_rebirth_docs.py\` expectations and a Decision Log entry.

| ID | Constant | Value | Status |
|---|---|---|---|
| SC-1 | Simulation rate | 60 ticks/s; 1 tick = 1/60 s; gameplay timers are integer ticks; KO respawn waits 30 complete ticks after the KO tick | CONFIRMED; fixed-step accumulator and dt-free simulation APIs are implemented; regression test covers respawn deadline |
| SC-2 | Active fighters per match (first-release scope) | 2 active slots for 1v1; four-player local contention is deferred to P8. There is no four-slot implementation in the current Match class. | CONFIRMED; matches current \`Match::kFighterCount = 2\` |
| SC-3 | Selectable roster target / first-release roster | 8 fighters long-term / 4 selectable fighters first release | CONFIRMED target; current implemented roster is Kaelen and Torga only; P10 must deliver the remaining two before first-release roster completion |
| SC-4 | Arena target / first-release arenas | 6 long-term / 3 first-release competitive arenas | CONFIRMED target; P7 delivery gate |
| SC-5 | AI difficulty tiers | EASY, STANDARD, HARD for first release; EXPERT is a future tier and must use a minimum 12–16 frame reaction floor if introduced | CONFIRMED scope; current code has Easy/Standard/Hard |
| SC-6 | Input actions | 13: move_left, move_right, jump, fast_fall, up, jab, ftilt, nair, special, smash, shield, dodge, surge | VERIFIED in \`InputMap.h\`; simulation consumes SDL-free \`InputFrame\` values |
| SC-7 | Animation clips per fighter | 47 (list in 10_ANIMATION_AND_VFX.md) | PROPOSED content target; subject to P5 production and license review |
| SC-8 | Logical render size | 1280x720 (\`kRenderWidth\` x \`kRenderHeight\`; letterboxed) | VERIFIED in \`Config.h\` |
| SC-9 | Default stocks | 3 (\`kStartingStocks\`) | VERIFIED |
| SC-10 | Phase IDs | P0-P14 as in 24_PRODUCTION_ROADMAP.md | CONFIRMED structure |
| SC-11 | Release targets | Windows x64, Linux x64, WebAssembly | CONFIRMED targets; native build/test evidence exists on Linux and Windows; WebAssembly build/replay parity must pass before its release target is certified |
| SC-12 | Content file format | JSON, schema in 19_DATA_AND_CONTENT_SCHEMA.md; validated data plus bounded C++ hooks | CONFIRMED; move catalog loader/schema tests and P3 move content checks |
| SC-13 | Reference hardware (target) | 4-core 2018-era CPU (e.g. i5-8400 class), integrated GPU (Intel UHD 630 class), 8 GB RAM | PROPOSED performance target; no reference-machine measurements yet |
| SC-14 | Frame budget | 16.67 ms total; sim tick <= 1.5 ms at future expansion capacity; render <= 8 ms | PROPOSED targets, unmeasured; benchmark in P14, and P8 must profile four-player before enabling it |
| SC-15 | Rollback window (online) | max 8 frames, input delay 2 frames default | DEFERRED to P12; no online rollback release promise yet |
| SC-16 | Ranked eligibility | Ranked online is NOT in the first release; see 16 and 25 | CONFIRMED; ranked is post-launch P13 |

## Scope notes

- "Four selectable fighters" (SC-3) is roster size. It does not mean four simultaneous fighters.
- First release is 1v1. Current engine has two active fighter slots. Local two-human setup and broader mode/UI work are scheduled in P8/P9; four-player contention remains deferred until P8 scope is explicitly accepted and implemented.
- Only Kaelen and Torga are implemented today. The four-fighter first-release roster and three-arena target are requirements, not claims of completion.
- Cross-platform determinism is not certified by this constants freeze. D-002 selects Q16.16 because the constrained-float matrix diverged; P2/G2 stays open until that migration and its parity tests pass.
- The unlicensed prototype art inventory is not cleared for distribution. P5 must record original authorship or a valid license before production use.
