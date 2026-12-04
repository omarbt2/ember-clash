# Art Direction

| Field | Value |
|---|---|
| Purpose | Visual language guide for characters, arenas, VFX and UI. |
| Status | PREMIUM PIXEL ART / HIGH DETAIL APPROVED BY OWNER (2026-12-04); detailed fighter concepts and production assets remain pending review |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 00_SHARED_CONSTANTS.md |
| Related | 09, 10, 13 |
| Revision date | 2026-12-04 |
| Open questions | See 27_DECISION_LOG.md |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

Visual references (written descriptions only; no images created or collected): the look of a hand-forged poster - heavy ink outlines, warm light from below, cold shadows; layered painted backgrounds with silhouetted architecture; characters read as strong geometric shapes.

## 0. Approved production target (2026-12-04)

The owner selected **Premium Pixel Art / High Detail** for P5. This is the target style, not an approval of the current geometric prototype atlases or any generated concept as production art.

- Dense but disciplined pixel clusters; deliberate edge control and clean silhouette breaks.
- Material separation through controlled palette ramps, not blur or painterly gradients.
- High-detail focal accents on face, weapon, armor and cloth; secondary details must collapse cleanly at 64px.
- Crisp dark outlines, selective rim-light and restrained ember glow.
- Nearest-neighbour presentation; no smoothing that softens pixel edges.
- Keep each fighter's existing silhouette motif and palette from their fighter specification.
- Every animation must read at gameplay scale and must not obscure authoritative hitbox/hurtbox data.

The owner-approved style target does not decide D-004 (3D vs layered 2D), approve third-party/generated source assets, or grant release licensing. See [P5.1 A/B spike](evidence/2026-12-04-p5-1-kaelen-ab-method-spike.md).

## 1. Shape language
Fighters: one dominant geometric motif each (Kaelen diagonal, Torga block, Vesper spikes, Isolde vertical flow, Rook horizontal barrel, Maren vertical trident, Zephyr triangle, Bastian circle). Arenas: large horizontal masses and diagonal supports.

## 2. Proportions
Heads 1/5.5 of height; fighter collision box 48x64 baseline (VERIFIED); visual sprite taller than hurtbox by <= 24 px for weapons/hair. Hurtbox always drawn from data, not from the sprite.

## 3. Silhouette rule
Each fighter is distinct at 64 px height in solid black; test by a contact sheet of the roster in black.

## 4. Colour system
Roster palettes in `fighters/*.md`. Rules: one dominant hue + one accent per fighter; no fighter shares the dominant hue with the arena foreground; team tints are an outline overlay, never a fill. Ember orange #E8602C is a shared brand accent, reserved for impacts/UI highlights outside Kaelen/Isolde accents.

## 5. Lighting, shading, outline
Rim light matches arena key (warm from below on forge arenas). 3 tones + highlight. Outline 2 px at 1080p, darker tint of local colour, thicker (3 px) on fighters than on background.

## 6. Materials and weapons
Metal: hard highlight band; stone: broken-edge shading; cloth: soft two-tone; fire: additive layers. Weapons must be readable as a single shape at 64 px.

## 7. Readability
Background luminance 20-40% darker/lower contrast than fighters; hazard cues (casual) use a unique colour (magenta-white flash) not used elsewhere; hit effects do not cover the face/torso for more than 6 ticks.

## 8. UI visual language
Dark charcoal panels, ember gradient edges, bold condensed typeface (open-licensed, e.g. SIL OFL), 8 px grid, consistent iconography; no stock gradient buttons.
