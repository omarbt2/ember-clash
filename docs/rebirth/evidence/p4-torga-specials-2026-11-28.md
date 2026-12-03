# P4 Torga Special Runtime Slice — 2026-11-28

| Field | Value |
|---|---|
| Purpose | Evidence record for the first complete runtime pass of Torga's four unique specials. |
| Status | PARTIALLY VERIFIED — full build, collision edge fixtures, balance, and playtests remain pending. |
| Owner | Project owner (omarbt2). |
| Revision date | 2026-11-28 |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN.

## Implemented

- **Stone Guard:** grounded hold, attack clock pause, up to 60 ticks of charge, armor refresh while stamina is available, release shove scaled by charge.
- **Boulder Charge:** heavy horizontal dash with its own 12-damage shoulder hitbox and 8 armor ticks from the Torga hook. It cancels on a blocked horizontal move or when platform support is lost; normal ledge-grab detection remains enabled afterward.
- **Rockfall Leap:** shorter -8.5 vertical leap than Kaelen's Rising Phoenix, with a descending hitbox and stronger ground impact.
- **Quake Stomp:** broad 11-damage grounded shockwave; a narrower 4-damage airborne variant.
- All four moves use the shared AttackId input/attack clock and Match active-hitbox resolution. Character hook state for Stone Guard is snapshotted and included in Match state hash.

## Regression coverage added

Match-level combat tests now exercise:
- Stone Guard hold, stamina-backed armor, release damage, and mid-charge Snapshot restore.
- Boulder Charge damage with the default local 2P input mapping.
- Grounded Quake Stomp damage.
- Rockfall Leap descending impact.

## Remaining verification

- A dedicated test for Boulder Charge ending specifically against a wall and at a ledge is still needed.
- Attack timing, hitbox reach, recovery, and damage values require supervised playtests and AI matchup iteration.
- Full SDL-linked CTest, Windows Release, and WebAssembly matrix are not claimed PASS until CI completes.
