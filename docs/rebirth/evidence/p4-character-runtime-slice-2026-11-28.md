# P4 Character Runtime Slice — 2026-11-28

| Field | Value |
|---|---|
| Purpose | Evidence record for the first P4 character runtime slice. |
| Status | PARTIALLY VERIFIED — not the P4 exit gate. |
| Owner | Project owner (omarbt2). |
| Revision date | 2026-11-28 |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN.

Status: PARTIALLY VERIFIED. This is an implementation checkpoint, not the P4 exit gate.

## Source checkpoint

Working branch: `work/p4-two-fighters-start-2026-11-28`

Base: `c7886287c4541ca941a8ed9f5fa23f9ba1c77a78`

Latest checkpoint at writing: `deff65194f88cec07c792dc2d0007fa588b873c6`

P3's data-driven move catalog and Match active-hitbox resolver were preserved as the integration base. The P4 changes were applied on a separate branch; neither the P3 source branch nor the default branch was rewritten.

## Implemented in this slice

- Added stable fighter identities for Kaelen Ashforge and Torga Stonehide.
- Added profile data: weight 100/135 and separate walk/jump tuning.
- Wired profile movement tuning into the real Fighter simulation tick.
- Wired the target fighter's weight into knockback calculation.
- Added Kaelen Forge Heat state (0–3), hit gain, 360-tick decay, and stack consumption on specials.
- Applied the captured Heat stacks to special damage and knockback.
- Added Torga armor stamina, armor windows, damage threshold, stamina cost, break cooldown, and regeneration.
- Added grab bypass as an explicit receive-hit parameter for the later P3 grab resolver.
- Included fighter identity and hook state in Fighter snapshots and Match state hashing.
- Match snapshot schema is now version 7: P3 per-swing hit-group masks moved the schema to v4; P4 Stone Guard fields moved it to v5; Ember Burst fields moved it to v6; P3 staleness history and current-swing multiplier moved it to v7. Declaration, capture, restore validation, and the snapshot regression test were updated together.
- Reset character hook state on respawn, rematch, and KO.
- Added focused profile and hook tests to the CMake-discovered test directory.
- Added a max-Forge-Heat-only Rising Phoenix second hitbox group using the P3 `min_heat` keyframe gate.
- Implemented Torga Stone Guard as a grounded hold special: the attack clock pauses while held, armor refreshes while stamina is available, charge caps at 60 ticks, and release creates a three-tick forward shove with charge-scaled damage.
- Implemented Kaelen Ember Burst hold/charge up to 40 ticks. Release creates a three-tick radial hitbox whose damage/knockback scale with charge and whose damage also receives the captured Forge Heat multiplier.
- Included Stone Guard charging/released flags and charge ticks in Fighter snapshots and Match state hashing; restore validation rejects an invalid character/attack/hold combination.

## Targeted verification

The profile and hook logic was compiled and executed as standalone headless tests with strict warnings:

- GCC C++20: `-Wall -Wextra -Wpedantic -Werror` — PASS.
- Clang C++20: `-Wall -Wextra -Wpedantic -Werror` — PASS.
- The profile/header and hook/header source blobs used by these tests match the corresponding files on this branch.

This does NOT verify the full SDL-linked executable, the complete CTest suite, Windows, or WebAssembly. Those remain UNVERIFIED. The full CMake configure in the available environment could not fetch the pinned SDL3 dependency because DNS resolution for github.com failed.

## P3 status retained

The current P3 runtime also has per-group hit consumption, a simultaneous-trade resolver, and `min_heat` gating; see [P3 trade and multi-hit evidence](p3-trades-multihit-2026-11-28.md).

P3 remains IN PROGRESS — PARTIALLY VERIFIED. The current catalog has 16 AttackId-backed moves against the 19-move target. Grab/throws, projectile and trap entities, priority/clank/trade rules, broader scenario coverage, and full SDL-linked integration remain open.

## P4 still open

- Full unique move behavior is not complete: Kaelen's max-Heat Ember Burst flame ring, Flare Dash follow-up/trail, Ground Slam landing behavior; Torga's wall/ledge-terminated Boulder Charge, Rockfall landing slam, and Quake Stomp. Stone Guard and charged Ember Burst are now implemented but require in-game balance and playtest validation. Kaelen's Phoenix second hit is gated by maximum Forge Heat, but also requires balance and playtesting.
- Per-fighter move catalog data and frame-exact tests for every move remain open.
- Matchup simulation, AI-vs-AI balance iteration, and supervised 2-player playtests remain open.
- Character-specific animation, VFX, audio, and complete roster presentation belong to later art/animation work and are not claimed here.

## Gate decision

P4 is NOT DONE. Do not create the `rebirth-phase-P4-done` tag until the move set, matchup tool, balance checks, playtests, full CTest, and required platform builds pass. P3's exit gate is also still open.
