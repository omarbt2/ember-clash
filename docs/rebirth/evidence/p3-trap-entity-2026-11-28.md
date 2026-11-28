# P3 Trap Entity Runtime Slice — 2026-11-28

| Field | Value |
|---|---|
| Purpose | Evidence record for the first snapshottable Match trap entity and Kaelen Flame Ring integration. |
| Status | PARTIALLY VERIFIED — current CI build and the P3 phase gate remain pending. |
| Owner | Project owner (omarbt2). |
| Revision date | 2026-11-28 |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN.

## Implemented

- Match owns a fixed-size pool of four value-only TrapState entities; no dynamic ownership or pointer serialization is required.
- Trap data includes owner fighter slot, AABB, damage, base knockback, knockback scale, hitstun, remaining ticks, and per-player rehit cooldowns.
- Traps are cleared on match reset, copied into Match Snapshot v9, validated during restore, and folded into the deterministic Match state hash.
- A trap remains active when its owner is KO'd or respawns.
- Kaelen's Ember Burst spawns one Flame Ring only when its captured Forge Heat is 3, with 60 ticks of lifetime, 3 damage, and 15 ticks between repeat hits.
- The trap uses the same hitbox-vs-hurtbox collision evaluator as normal combat and resolves damage through Fighter::receive_hit, so defender armor/guard rules remain authoritative.
- Trap hit contact sets the normal hit-spark state and grants Surge to the live owner on clean hits.

## Regression coverage added

- A 3-Heat Ember Burst creates a trap with owner slot 0, 3 damage, and 60 ticks remaining.
- After the burst hit-stop and one live simulation tick, the trap remains active with 59 ticks and applies its first ring hit.
- Capturing and restoring the Match restores the trap lifetime and state hash exactly.
- Restoring the pre-release charge snapshot removes the trap.
- Ember Burst released with only 2 Forge Heat does not create a Flame Ring.

## Remaining P3 scope

Generic content-authored trap variants, arming delay, per-owner configurable limits, team-trigger rules, projectiles, grabs/throws, counters/reflectors, and broader trap lifetime/priority scenarios remain open.

## Verification

The regression tests are in the CMake-discovered CTest source set. The trap lifetime/rehit/snapshot and low-Heat non-spawn regressions are present in `ember_test_combat_resolution.cpp`. Full Linux/Windows Release + CTest and WebAssembly validation remain UNVERIFIED until the current CI run completes.
