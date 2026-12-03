# Hitbox Debug Overlay — owner review guide

| Field | Value |
|---|---|
| Purpose | Explain how the project owner can inspect the live P3 hitbox geometry using the development overlay. |
| Status | IMPLEMENTED — F3 overlay passed Linux/Windows/WASM/Docs/Art CI; owner visual review remains pending. |
| Revision date | 2026-12-03 |

**Source commit:** `c62ea3e595621f864ee222b37ccf46ff6aaaff89`  
**Verified CI:** [Run #47094222279](https://github.com/omarbt2/ember-clash/actions/runs/47094222279) — SUCCESS.

## Turn it on

1. Build and run the branch containing the F3 overlay commit.
2. Start a match and enter gameplay.
3. Press **F3** to show the overlay. Press **F3** again to hide it.
4. Capture screenshots/video while testing different attack ticks and facing directions.

The switch is render-only. It does not change collision resolution, move timing, AI, inputs or simulation state.

## Colour key

- **White outline:** fighter hurtbox — the body AABB used by the combat resolver.
- **Red/orange outline:** P1 active authored hitbox geometry.
- **Blue outline:** P2 active authored hitbox geometry.
- **Yellow outline:** active persistent traps.
- **Purple outline:** active projectiles.

AABB hitboxes are rectangles. Circle hitboxes are drawn as circles. Hitboxes are taken from the live fighter-specific JSON move definition through the same `hitboxes_at_tick()` evaluator used by combat, including facing mirroring and heat gates. This is not the retired legacy single-AABB `Fighter::active_hitbox()` path.

## Review sequence

Inspect both left-facing and right-facing execution:

1. Jab → Jab2 → Jab3 and Grab.
2. Forward/Up/Down Tilt and all Smash directions.
3. Neutral/Forward/Back/Up/Down Air.
4. All four Specials for both fighters.
5. Kaelen heat-gated attacks, Rising Phoenix follow-up and Flame Ring.
6. Torga Stone Guard, Boulder Charge, Rockfall Leap and Quake Stomp.
7. Projectile/trap spawn, travel, arming, impact and expiry.

Check hitbox size/offset, active tick start/end, left/right mirroring, circle geometry, heat requirements and multi-hit group timing. Compare the overlay against the rendered animation, not only the fighter's body.

**Important:** the overlay shows the authored active geometry for the current move tick. It is a geometry inspector, not a guarantee that a group can hit again after its hit budget/re-hit timer has been consumed. It also cannot prove human fairness, readability during VFX or balance.

## What to record

For every mismatch, record commit, platform, fighter, move ID, player slot, facing, attack tick, heat state, expected vs observed shape/position and a screenshot/video. A reproducible mismatch should be fixed by changing the move data or runtime logic and adding a regression test, not by guessing offsets.
