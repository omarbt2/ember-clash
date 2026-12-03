# P3 Grab, Pummel and Throw Runtime Slice — 2026-11-28

| Field | Value |
|---|---|
| Purpose | Evidence record for the grounded Grab chord, held target state, pummel, directional throw, and interruption release. |
| Status | PARTIALLY VERIFIED — full SDL-linked CTest and P3 exit gate remain pending. |
| Owner | Project owner (omarbt2). |
| Revision date | 2026-11-28 |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN.

## Implemented

- Grab is a data-driven AttackId with a 6-tick startup, 3 active ticks, and 24 recovery ticks. The active hitbox is authored in assets/data/moves.json.
- InputMap maps Jab pressed while Shield is held to CombatIntent::grab_pressed. This field was appended to the end of CombatIntent to preserve existing aggregate-initializer ordering.
- Grab is grounded-only. It bypasses Guard and Torga Armor, but respects respawn invulnerability and Dodge.
- A successful grab moves the defender to Fighter::State::Grabbed, stores the grabber's player slot, and holds the target for clamp(24 + target_damage/25, 1, 40) ticks.
- The held target is frozen during the hold. Jab pummels for 2 damage on a 12-tick cooldown.
- Strong or Special selects a directional throw using the attacker's direction input. Throw damage starts at 8 and increases with hold duration, up to a capped bonus; throw applies 24 hitstun ticks.
- Timeout, a new hit on the target, KO, or interruption of the grabber releases the held fighter.
- Grab owner, remaining hold ticks, and pummel cooldown are included in Fighter Snapshot and Match state hash. Match snapshot schema is now version 9.

## Regression coverage added

tests/ember_test_move_content.cpp validates the Grab catalog entry and timing. tests/ember_test_p3_move_scenarios.cpp checks frame-exact Grab hitbox geometry. tests/ember_test_combat_resolution.cpp verifies:
- Jab+Shield starts a Grab against a defender holding Guard.
- The target enters Grabbed without taking ordinary hit damage.
- Match Snapshot restore preserves the grabber, hold and state hash.
- Jab applies a pummel.
- Strong plus forward direction throws the target into hitstun.
- If the grabber is interrupted, the target is released on the next Match tick.

## Remaining work

- Full CTest/build matrix still needs to pass.
- Full grab-vs-dodge/respawn/ledge/trap interaction matrix, pummel/throw balance, throw animations, and playtesting remain open.
- Generic projectiles/traps, counters/reflectors, scenario DSL, and the 19-entry catalog target remain open.

## Gate decision

P3 remains IN PROGRESS — PARTIALLY VERIFIED. Do not create the P3 completion tag until the full acceptance gate and platform builds pass.
