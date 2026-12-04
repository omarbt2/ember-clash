# Work Package P5: Real Art and Animation Pipeline

| Field | Value |
|---|---|
| Purpose | Scope, implementation record and acceptance plan for P5. This document does not itself prove phase completion. |
| Status | IN PROGRESS — P5.1 A/B METHOD SPIKE STARTED. Premium Pixel Art / High Detail is owner-approved (2026-12-04). Existing PNG atlas loader, schema-v1 AnimationCatalog, Fighter clip selection, fixed-tick animation events and native/WASM packaging are integrated; production-quality art, D-004 method selection, source provenance/license approval and visual QA remain open. |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 24_PRODUCTION_ROADMAP.md, P1, P4 engineering closure; P14 human acceptance is a separate later gate |
| Related | 24, 26 |
| Revision date | 2026-12-04 |
| Open questions | See 27_DECISION_LOG.md |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](../00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

## Objective
Real art/animation pipeline working end-to-end.

## Entry criteria
P1 decision freeze and P4 engineering milestone are complete; verified cross-platform baseline/CI is available. The owner approved Premium Pixel Art / High Detail and authorized the P5.1 Kaelen A/B method spike on 2026-12-04. P14 human gameplay acceptance remains separate and is not a blocker for art-method experimentation. This authorization does not grant third-party asset rights or approve generated concept imagery for release.

## Scope
Art spike (09 s3) and go/no-go, atlas loader, animation system, VFX system, 2 fighters' art, S1 audio.

## Non-goals
Anything owned by a later phase; changes to approved shared constants without a Decision Log entry.

## Ordered task breakdown
1. **Prototype spike (PARTIALLY DONE):** deterministic original pixel-art atlases for Kaelen and Torga, with 47 clip entries / 123 frames per fighter (384×1344 RGBA8). These remain geometric/pixel-art prototypes with repeated poses, not individually-authored production animations.
2. **D-004 method comparison (IN PROGRESS):** compare A (Blender 3D → baked pixel-art sprites) with B (layered 2D rig → baked pixel-art sprites) on Kaelen. Owner-approved style target: Premium Pixel Art / High Detail. Both methods must produce the same nine pilot clips and be scored using measured evidence. D-004 remains OPEN until owner review. Tracking: [issue #6](https://github.com/omarbt2/ember-clash/issues/6) and [P5.1 evidence](../evidence/2026-12-04-p5-1-kaelen-ab-method-spike.md).
3. **Atlas/anim.json runtime loader (IMPLEMENTED / PLATFORM BUILD VERIFIED at `0fcb0a8`):** SDL_image 3.2.6 loads PNG atlases; schema-v1 `AnimationCatalog` validates bounds/anchors/timing/events and move aliases; Renderer verifies fighter identity and PNG dimensions; Fighter state selects idle/run/jump/fall/guard/parry/dodge/tech/ledge/grab/hitstun/attack clips. Missing assets and color-blind palette mode retain the procedural Sprite fallback. CI #46643674987 passed Linux/Windows 43/43 CTest and WebAssembly build/package.
4. **Bake/validate scripts (PARTIALLY DONE):** schema-v2 validator and reproducible Pillow generator remain deterministic. CMake generates prototype atlases into the build tree; generated binary PNGs are not committed. CI installs pinned Pillow 11.3.0 on Linux/Windows/WebAssembly.
5. **Production clip set (NOT STARTED):** 47 clip entries exist for both; many reuse shared prototype pose styles. Manual pose readability and hitbox alignment have not been approved.
6. **VFX/audio event bridge (IMPLEMENTED — QUALITY REVIEW OPEN):** a per-player/per-simulation-tick event queue emits `hit_active_start`, `sfx_attack` and `vfx_impact` once per fixed tick. App maps `sfx_attack` to the existing HitLight sound and `vfx_impact` to a lightweight SDL burst. Combat JSON hitboxes remain authoritative; `hit_active_start` is a visual-timeline marker only. Automated tests cover tick deduplication/two-player delivery and generated event markers. Production VFX/SFX art and mix quality remain open.
7. **Visual/hitbox/license QA (NOT STARTED):** requires display captures, 720p/1080p readability review, frame-anchor/hitbox overlays, owner art-style approval and an approved license row for every shipped asset.
## Expected changed areas / new files
src/Graphics (new SpriteSheet), tools/art, assets/, art_src/

## Technical references
Roadmap [24](../24_PRODUCTION_ROADMAP.md), architecture [18](../18_TECHNICAL_ARCHITECTURE.md), plus phase-relevant docs in [index](../README.md).

## Estimate and risk
14-26 FT weeks; see [26](../26_RISK_REGISTER.md).

## Tests
Automated: schema-v1/v2 manifest tests, PNG CRC/decode/premultiplied-alpha tests, bounds/anchor/clip/move-duration/event checks, and clean-directory generator/validator execution in CI. Manual: visual review on a display, sprite readability at 64 px, hitbox alignment across all attack clips, and Kaelen/Torga style approval. Build: Release build with 0 warnings, all CTest suites green on Linux (and Windows/WASM from P2).

## Current implementation evidence (2026-12-04)
- [x] Deterministic Kaelen/Torga prototype atlases generated (47 clip entries, 123 frames each; 384×1344 RGBA8).
- [x] Animation JSON includes fixed feet anchors, tick durations, move aliases and authored frame events.
- [x] Schema-v2 validator checks PNG CRCs, RGBA8 premultiplied alpha, atlas memory, frame bounds, anchors, empty cells, event markers and move timing.
- [x] SDL_image 3.2.6 is pinned for PNG loading; runtime verifies atlas metadata identity and PNG dimensions.
- [x] Fighter-state clip selection is wired to actual gameplay state and move IDs; Jab2/Jab3 resolve through validated shared Jab aliases.
- [x] Build-tree generation/package flow is integrated for native and WebAssembly; CI run [#46643674987](https://github.com/omarbt2/ember-clash/actions/runs/46643674987) passed Linux 43/43 CTest, Windows 43/43 CTest, WebAssembly Release, Production Bible and art-pipeline validation at `0fcb0a8`.
- [x] Procedural Sprite fallback remains available for missing atlases and color-blind palette mode.
- [x] Fixed-tick audio/VFX event dispatch and event-queue tests are integrated; visual/audio quality approval remains open.
- [ ] D-004 A/B comparison completed and owner selected a production method. P5.1 began on 2026-12-04; both editable Kaelen rigs and nine-clip outputs are still pending.
- [ ] Individually-authored/polished animations for all 47 clips per fighter; hitbox alignment <= 2 px and manual 720p/1080p QA.
- [ ] License rows reviewed and approved by the owner. Current inventory labels both generated atlas PNGs `UNLICENSED - owner approval required`; this must not ship as a release license.
- [ ] Display captures and owner visual approval recorded in `docs/rebirth/evidence/`.

Owner-approved art direction: Premium Pixel Art / High Detail. The method spike compares A and B on Kaelen only; no roster-wide production is authorized until D-004 is closed. See [P5.1 evidence](../evidence/2026-12-04-p5-1-kaelen-ab-method-spike.md).

The 47 entries are structurally complete prototype data, not proof of 47 visually distinct production animations. The generated atlas source still has repeated prototype poses and has not passed display or hitbox-overlay QA. These checked boxes cover code/build deliverables only; they do not satisfy G5 or authorize a P5-done tag.

## Exit criteria / gate
Gate G5 evidence (screenshots needing a display). Git checkpoint: tag `rebirth-phase-P5-done` only after the exit gate passes.

## Rollback / recovery
Keep procedural sprites as fallback; never force-push; keep previous tags.

## Next phase dependencies
P7, P10
