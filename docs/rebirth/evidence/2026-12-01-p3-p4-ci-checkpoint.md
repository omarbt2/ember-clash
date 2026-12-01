# P3/P4 integration checkpoint — 2026-12-01

| Field | Value |
|---|---|
| Purpose | Record verified P3/P4 CI recovery, the all-move real-input reachability result, matchup telemetry, and open phase-gate blockers. |
| Status | CI VERIFIED — P3/P4 GATES NOT CLOSED |
| Owner | Project owner (omarbt2). |
| Revision date | 2026-12-01 |

## Source and CI
- Repository: `omarbt2/ember-clash`
- PR: [#2](https://github.com/omarbt2/ember-clash/pull/2) — OPEN / DRAFT / NOT MERGED
- Commit: `3bcc565dc2b4cefb2b31641cf86725a7e6f8855c`
- Branch: `work/p3-p4-combined-2026-11-30`
- CI run: [#46633687198](https://github.com/omarbt2/ember-clash/actions/runs/46633687198) — SUCCESS

Required CI jobs all completed successfully:
- Linux Release CTest: 40/40.
- Windows Release CTest: 40/40.
- WebAssembly Release: PASS.
- Production Bible consistency: PASS.
- Fighter art-pipeline validation: PASS.

The previous two CTest failures on `eddb2a9` were stale assertions, not runtime failures:
- Torga Jab is 3% in its selected fighter JSON catalog, not 4%.
- Torga Up Air is 5% in its selected fighter JSON catalog, not 6%.
The corrected assertions pass on Linux and Windows.

## P4 real-input reachability
Added `tests/ember_test_p4_fighter_reachability.cpp`. It drives the normal keyboard path:
`InputManager -> InputMap -> Match::update -> Fighter`.
It verifies all 19 catalog moves for both Kaelen and Torga in both player slots:
- Jab, Jab2, Jab3 (including authored Jab cancel timing).
- Grab.
- Forward/Up/Down Tilt.
- Forward/Up/Down Smash.
- Neutral/Forward/Back/Up/Down Air.
- Neutral/Side/Up/Down Special.

Result: 72/72 checks pass on Linux and Windows under CTest. This establishes automated keyboard reachability, not human playability, visual readability or gamepad coverage.

## Fresh P4 matchup report
CI ran three deterministic batches of 100 matches each. All batches alternate starting slots/sides, rotate the three configured arenas, and use independent seeded AI controllers. Maximum duration is 5,400 simulation ticks (90 seconds).

| Seed | Kaelen wins | Torga wins | Draws | Kaelen win rate among decided | Stock finishes | Timeouts |
|---:|---:|---:|---:|---:|---:|---:|
| 123456789 | 56 | 41 | 3 | 57.7% | 6 | 94 |
| 987654321 | 66 | 33 | 1 | 66.7% | 5 | 95 |
| 20261201 | 66 | 30 | 4 | 68.8% | 6 | 94 |
| **Total** | **188** | **104** | **8** | **64.4%** | **17** | **283** |

- Decided matches: 292.
- Aggregate Kaelen win rate: 188 / 292 = 64.4%.
- Timeout rate: 283 / 300 = 94.3%.
- Stock-finish rate: 17 / 300 = 5.7%.
- Artifact: `ember-clash-p4-matchup-3x100`, run #46633687198.

Actual Fighter state-transition telemetry:
- Kaelen: Jab 12,623; Forward Tilt 1,780; Neutral Air 33.
- Torga: Jab 16,241; Forward Tilt 1,814; Neutral Air 66.
- No other AttackId was started by the current HARD AI policy in these batches.

The current AI attack policy only commits Jab, Forward Tilt or Neutral Air. It does not exercise smashes, grabs, throws, or the fighter-specific special kits. Therefore the aggregate is outside the target band, but it is not a valid full-kit balance verdict. The 94.3% timeout rate also means most outcomes are score-by-damage at the time limit rather than stocks. Do not tune character damage from this sample alone. Expand the AI policy/coverage and rerun before considering final balance changes.

## Manual playtest status
Automated reachability is verified. Supervised local 1v1 playtesting has not been performed in this environment and is **BLOCKED — OWNER PLAYTEST REQUIRED**. The checklist and recording template are in [2026-12-01 P4 human playtest sheet](2026-12-01-p4-human-playtest-checklist.md).

## Phase status
- P3: IN PROGRESS — PARTIALLY VERIFIED. G3 remains open.
- P4: IN PROGRESS — PARTIALLY VERIFIED. All 19 moves are automatically keyboard-reachable in both slots; full-kit AI balance validation and owner human playtesting remain open.
- P5: IN PROGRESS — PARTIALLY VERIFIED. Current prototype generator/validator CI is green, but D-004, production art, native sprite runtime, animation integration, VFX/audio, licensing and visual QA remain open.

No completion tags were created. PR #2 remains a draft and was not merged.
