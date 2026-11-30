# Work Package P5: Real Art and Animation Pipeline

| Field | Value |
|---|---|
| Purpose | Scope, implementation record and acceptance plan for P5. This document does not itself prove phase completion. |
| Status | IN PROGRESS - PARTIALLY VERIFIED (two 47-clip / 123-frame prototype atlases, schema-v2 validator, and 19-entry move-catalog compatibility; no runtime integration or production art) |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 24_PRODUCTION_ROADMAP.md, P1, P4 |
| Related | 24, 26 |
| Revision date | 2026-11-30 |
| Open questions | See 27_DECISION_LOG.md |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](../00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

## Objective
Real art/animation pipeline working end-to-end.

## Entry criteria
P1 and P4 acceptance, owner approval, and a verified baseline/CI are still required for full P5 production. The current branch proceeds with an isolated, reversible art-pipeline spike while P3/P4 remain open; this does not waive the dependencies or authorize release integration.

## Scope
Art spike (09 s3) and go/no-go, atlas loader, animation system, VFX system, 2 fighters' art, S1 audio.

## Non-goals
Anything owned by a later phase; changes to approved shared constants without a Decision Log entry.

## Ordered task breakdown
1. **Prototype spike (PARTIALLY DONE):** deterministic original pixel-art atlases for Kaelen and Torga, with 47 clip entries / 123 frames per fighter. The 19-entry gameplay catalog maps Grab to its dedicated clip and Jab2/Jab3 to the shared Jab visual.
2. **D-004 method comparison (OPEN):** the procedural prototype is a pipeline exercise, not the Blender-vs-layered-2D comparison. Try both A and B before selecting production.
3. **Atlas/anim.json runtime loader (NOT STARTED):** PNG/JSON are generated and validated, but C++ Renderer still uses the procedural Sprite fallback.
4. **Bake/validate scripts (PARTIALLY DONE):** schema-v2 validator and reproducible Pillow generator exist; export/premultiplied-alpha/frame-timing checks are automated.
5. **Production clip set (NOT STARTED):** 47 clip entries exist for both; many reuse shared prototype pose styles, so this is not a finished or individually-authored production animation set.
6. **VFX set (NOT STARTED):** only static pose accents/event markers exist; no runtime particle system was added.
7. **Overlay alignment checks (NOT STARTED):** needs runtime loader, debug overlay, display capture and manual review.

## Expected changed areas / new files
src/Graphics (new SpriteSheet), tools/art, assets/, art_src/

## Technical references
Roadmap [24](../24_PRODUCTION_ROADMAP.md), architecture [18](../18_TECHNICAL_ARCHITECTURE.md), plus phase-relevant docs in [index](../README.md).

## Estimate and risk
14-26 FT weeks; see [26](../26_RISK_REGISTER.md).

## Tests
Automated: schema-v1/v2 manifest tests, PNG CRC/decode/premultiplied-alpha tests, bounds/anchor/clip/move-duration/event checks, and clean-directory generator/validator execution in CI. Manual: visual review on a display, sprite readability at 64 px, hitbox alignment across all attack clips, and Kaelen/Torga style approval. Build: Release build with 0 warnings, all CTest suites green on Linux (and Windows/WASM from P2).

## Current implementation evidence (2026-11-30)
- [x] Deterministic Kaelen/Torga prototype atlases generated (47 clip entries, 123 frames each; 384x1344 RGBA8, 2.06 MiB decoded per atlas).
- [x] Animation JSON includes fixed feet anchors and tick durations.
- [x] All 16 move-specific clips derive startup/active/recovery durations from the move catalog; Grab also links to its catalog timing, while Jab2/Jab3 reuse the Jab visual through validated aliases.
- [x] Schema-v2 validator checks PNG CRCs, RGBA8 premultiplied alpha, atlas memory, frame bounds, anchors, empty cells, event markers and move timing.
- [x] Python manifest tests and clean-directory generator validation are wired into GitHub Actions; latest run 46375937167 passed the art pipeline, Linux Release + 33/33 CTest, Windows Release + 33/33 CTest, WebAssembly Release, and docs consistency.
- [ ] Production art style approved; D-004 method A/B spike completed.
- [ ] Individually-authored/polished animations for all 47 clips per fighter; hitbox alignment <= 2 px; real atlas sprites rendered in-game.
- [ ] Runtime loader / renderer integration and display screenshots.
- [ ] License rows reviewed and approved by the owner.
- [ ] No unverified claim recorded as verified; evidence files saved under `docs/rebirth/evidence/`.

The 47 entries are structurally complete prototype data, not proof of 47 visually distinct production animations. These checked boxes cover structural/code deliverables only. They do not satisfy G5 or authorize a P5-done tag.

## Exit criteria / gate
Gate G5 evidence (screenshots needing a display). Git checkpoint: tag `rebirth-phase-P5-done` only after the exit gate passes.

## Rollback / recovery
Keep procedural sprites as fallback; never force-push; keep previous tags.

## Next phase dependencies
P7, P10
