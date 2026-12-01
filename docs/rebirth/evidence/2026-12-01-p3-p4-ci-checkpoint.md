# P3/P4 integration checkpoint — 2026-12-01

| Field | Value |
|---|---|
| Purpose | Record the verified P3/P4 CI recovery, current balance evidence, and remaining phase-gate blockers. |
| Status | CI VERIFIED — P3/P4 GATES NOT CLOSED |
| Owner | Project owner (omarbt2). |
| Revision date | 2026-12-01 |

## Source and commit
- Repository: `omarbt2/ember-clash`
- PR: [#2](https://github.com/omarbt2/ember-clash/pull/2) — OPEN / DRAFT / NOT MERGED
- Commit verified by CI: `1a22d6499f150b6e6a99963342eeb784e955c332`
- Branch: `work/p3-p4-combined-2026-11-30`

## CI run #46631540205
All required jobs completed successfully:
- Linux Release build and headless tests: PASS; CTest 39/39.
- Windows Release build and tests: PASS; CTest 39/39.
- WebAssembly Release: PASS.
- Production Bible consistency: PASS.
- Fighter art pipeline validation: PASS.
- The P4 deterministic matchup step executed and uploaded artifact `ember-clash-p4-matchup-100`.

The two previous failures on `eddb2a9` were stale expectations:
- Torga Jab was asserted as 4%, but the selected Torga JSON catalog authors 3%.
- Torga Up Air was asserted as 6%, but its current JSON catalog authors 5%.
The corrected tests verify player identities and pass on both platforms.

## Initial fresh P4 matchup sample
- Command: `./build/bin/ember_matchup_sim --matches 100 --max-ticks 5400`
- Result: Kaelen 61 wins, Torga 34 wins, 5 draws.
- Decided matches: 95.
- Kaelen win rate among decided matches: 64.2%.
- Average duration: 88.7 seconds, with a configured maximum of 90 seconds.
- Result: OUTSIDE the agreed 40–60% band.

This binary did not print explicit timeout counts or per-move usage, so neither should be inferred from the average duration. This initial sample is a tuning signal, not sufficient evidence for a final balance adjustment.

## Important simulator limitation found in source
The current HARD AI's attack path issues only Jab, Forward Tilt, or Neutral Air attack intents. It does not test all fighter specials, smash attacks, grabs, throws, or defensive character hooks as a complete matchup policy. The current 100-match score therefore does not prove that the two complete fighter kits are balanced.

The simulator instrumentation was added in commit `59392c4f583efb786abc908aada8ac3b5c6f6fd4` and is being checked by CI run #46632617809. It adds independent deterministic seed families, explicit stock-finish/timeout counts, and actual attack starts grouped by fighter and AttackId. No gameplay damage values were changed.

## Phase status
- P3: IN PROGRESS — PARTIALLY VERIFIED. G3 remains open.
- P4: IN PROGRESS — PARTIALLY VERIFIED. G4 remains open; balance is outside target and real-input reachability plus supervised owner playtesting remain open.
- P5: IN PROGRESS — PARTIALLY VERIFIED. Prototype art pipeline passes, but production art, method comparison, runtime integration, VFX/audio, license approval and visual QA remain open.

No completion tags were created. PR #2 remains a draft and was not merged.
