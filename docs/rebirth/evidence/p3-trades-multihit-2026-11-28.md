# P3 Trade and Multi-Hit Runtime Slice — 2026-11-28

| Field | Value |
|---|---|
| Purpose | Record the P3 simultaneous-trade, per-group hit consumption, and heat-gated keyframe implementation. |
| Status | PARTIALLY VERIFIED — SDL-linked CTest and the P3 exit gate remain pending. |
| Owner | Project owner (omarbt2). |
| Revision date | 2026-11-28 |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN.

## Source checkpoint

Branch: `work/p4-two-fighters-start-2026-11-28`

Checkpoint at this evidence update: `deff65194f88cec07c792dc2d0007fa588b873c6`

Base P3 branch: `work/p3-windows-validation-2026-11-27` at `c7886287c4541ca941a8ed9f5fa23f9ba1c77a78`.

The P3 JSON move catalog and Match keyframe resolver remain the base. No rewrite or force-push was used.

## Implemented

- Match now gathers both fighters' active hitboxes before applying contacts. A hit on player 1 can no longer erase a swing that was already active for player 2 during the same tick.
- Damage/knockback calculations for same-tick contacts use the defender's damage percentage captured at the start of hit resolution.
- Fighter tracks 256 hit groups (four 64-bit words). A group can hit at most once per swing; groups are copied into Fighter snapshots and folded into Match state hashing.
- Staleness stores the last eight successful move IDs per fighter. Repeating a move reduces its damage by 5% per occurrence, floor 60%; the swing multiplier is captured at move start, and the history/current multiplier are included in snapshots and state hashes.
- Direct active-hitbox collision is checked before hurtbox resolution. A damage gap of at least 9 gives the stronger move priority; otherwise both moves are cancelled into a 10-tick recovery lock. Non-colliding reciprocal contacts still trade.
- Distinct groups can land on separate active ticks, enabling authored multi-hit follow-throughs.
- Move keyframes accept optional `min_heat` values from 0 to 3. The parser validates the value, the hitbox evaluator filters gated keyframes, and Match passes the fighter's currently available heat.
- NAir now has a second, weaker follow-through hit group.
- Rising Phoenix has a second hit group gated by Kaelen's maximum Forge Heat (3).
- Match snapshot schema was bumped to version 4 for per-swing hit-group state, then version 5 for P4 Stone Guard, version 6 for Kaelen Ember Burst, and version 7 for staleness history. Declaration, capture, restore validation, and the snapshot regression test were updated together; see P4 evidence for the latest schema.

## Regression coverage added

- Simultaneous Jab trade with hitboxes separated but both hurtboxes contacted: both fighters take the hit and enter hitstun.
- Equal-priority Jab clank: both attacks are cancelled, neither fighter takes damage, and both receive the 10-tick recovery lock.
- High-priority Forward Smash vs Jab: the 12-point damage gap cancels Jab and lets Forward Smash connect.
- Multi-hit NAir: group 0 lands first, group 1 lands after hit-stop, and the defender receives the expected combined damage.
- P4 profile regression exercises eight successful Jab uses, the 60% staleness floor, a different move retaining 100%, and history surviving Fighter Snapshot restore.
- Data scenarios check both groups and the Phoenix heat gate.
- P4 hook test verifies the Phoenix second keyframe is absent below Heat 3 and available at Heat 3.

## Verification status

These regression cases were added to the repository's CTest discovery path. The full Linux/Windows/WebAssembly CI run for this checkpoint has been queued; no build or CTest PASS is claimed until it completes.

The earlier standalone move-content and hitbox-evaluator tests passed strict GCC/Clang builds before the latest Match integration changes. That result does not replace the pending full project build.

## Still missing for P3

- Grab, Pummel, hold, and directional throws.
- Projectile and trap entities with snapshot/restore and lifetime rules.
- Grab/throw, projectile/trap lifetime, counter/reflector resolution, rehit cooldowns within a group, and the scenario DSL. Priority/clank now has initial runtime behavior and tests; a full pairwise matrix remains open.
- Rehit cooldowns within the same group, staleness, and the scenario DSL.
- Resolution of the documented 19-move target against the currently implemented 16 AttackId entries.
- Full CTest and required platform build matrix.

## Gate decision

P3 remains IN PROGRESS — PARTIALLY VERIFIED. Do not create `rebirth-phase-P3-done` until all P3 acceptance criteria and platform builds pass.
