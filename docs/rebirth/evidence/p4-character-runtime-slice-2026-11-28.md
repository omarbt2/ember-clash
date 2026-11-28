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

Latest checkpoint at writing: `481e1aef7215812a1f4b79a7f2c25b6636078301`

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
- Bumped Match snapshot schema from version 2 to version 3 in declaration, capture, and restore validation.
- Reset character hook state on respawn, rematch, and KO.
- Added focused profile and hook tests to the CMake-discovered test directory.

## Targeted verification

The profile and hook logic was compiled and executed as standalone headless tests with strict warnings:

- GCC C++20: `-Wall -Wextra -Wpedantic -Werror` — PASS.
- Clang C++20: `-Wall -Wextra -Wpedantic -Werror` — PASS.
- The profile/header and hook/header source blobs used by these tests match the corresponding files on this branch.

This does NOT verify the full SDL-linked executable, the complete CTest suite, Windows, or WebAssembly. Those remain UNVERIFIED. The full CMake configure in the available environment could not fetch the pinned SDL3 dependency because DNS resolution for github.com failed.

## P3 status retained

P3 remains IN PROGRESS — PARTIALLY VERIFIED. The current catalog has 16 AttackId-backed moves against the 19-move target. Grab/throws, projectile and trap entities, priority/clank/trade rules, broader scenario coverage, and full SDL-linked integration remain open.

## P4 still open

- Full unique move behavior is not complete: Kaelen's charge/ring, Flare Dash follow-up/trail, Phoenix second hit, Ground Slam landing behavior; Torga's hold/release shove, wall/ledge-terminated Boulder Charge, Rockfall landing slam, and Quake Stomp.
- Per-fighter move catalog data and frame-exact tests for every move remain open.
- Matchup simulation, AI-vs-AI balance iteration, and supervised 2-player playtests remain open.
- Character-specific animation, VFX, audio, and complete roster presentation belong to later art/animation work and are not claimed here.

## Gate decision

P4 is NOT DONE. Do not create the `rebirth-phase-P4-done` tag until the move set, matchup tool, balance checks, playtests, full CTest, and required platform builds pass. P3's exit gate is also still open.
