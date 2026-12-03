# Work Package P5: Real Art and Animation Pipeline

| Field | Value |
|---|---|
| Purpose | Scope, implementation record and acceptance plan for P5. This document does not itself prove phase completion. |
| Status | IN PROGRESS — PARTIALLY VERIFIED (SDL_image 3.2.6 PNG atlas loading, schema-v1 animation metadata, move alias resolution and fighter-state clip selection are integrated; build-generated atlases are packaged for native and WebAssembly; fixed-tick animation events now route to HitLight SFX and a lightweight SDL impact burst; production art, D-004, license approval, hitbox-alignment review and display QA remain open) |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 24_PRODUCTION_ROADMAP.md, P1, P4 |
| Related | 24, 26 |
| Revision date | 2026-12-01 |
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
1. **Prototype spike (PARTIALLY DONE):** deterministic original pixel-art atlases for Kaelen and Torga, with 47 clip entries / 123 frames per fighter (384×1344 RGBA8). These remain geometric/pixel-art prototypes with repeated poses, not individually-authored production animations.
2. **D-004 method comparison (OPEN):** the procedural prototype is a pipeline exercise, not the Blender-vs-layered-2D comparison. The owner must review both A and B (or approve a third option) before production art is commissioned or generated at scale.
3. **Atlas/anim.json runtime loader (IMPLEMENTED / PLATFORM BUILD VERIFIED at `0fcb0a8`):** SDL_image 3.2.6 loads PNG atlases; schema-v1 `AnimationCatalog` validates bounds/anchors/timing/events and move aliases; Renderer verifies fighter identity and PNG dimensions; Fighter state selects idle/run/jump/fall/guard/parry/dodge/tech/ledge/grab/hitstun/attack clips. Missing assets and color-blind palette mode retain the procedural Sprite fallback. CI #46643674987 passed Linux/Windows 43/43 CTest and WebAssembly build/package.
4. **Bake/validate scripts (PARTIALLY DONE):** schema-v2 validator and reproducible Pillow generator remain deterministic. CMake generates prototype atlases into the build tree; generated binary PNGs are not committed. CI installs pinned Pillow 11.3.0 on Linux/Windows/WebAssembly.
5. **Production clip set (NOT STARTED):** 47 clip entries exist for both; many reuse shared prototype pose styles. Manual pose readability and hitbox alignment have not been approved.
6. **VFX/audio event bridge (PARTIALLY IMPLEMENTED; current CI pending):** a per-player/per-simulation-tick event queue emits `hit_active_start`, `sfx_attack` and `vfx_impact` once per fixed tick. App maps `sfx_attack` to the existing procedural `HitLight` sound and `vfx_impact` to a lightweight four-point SDL burst. The combat engine's JSON hitboxes remain authoritative; `hit_active_start` is a visual-timeline marker only. `ember_test_p5_animation_events` tests tick deduplication/two-player delivery; `ember_test_p5_animation_catalog` verifies generated event markers. CI run #46652061737 is pending.
7. **Visual/hitbox/license QA (NOT STARTED):** requires display captures, 720p/1080p readability review, frame-anchor/hitbox overlays, owner art-style approval and an approved license row for every shipped asset.
## Expected changed areas / new files
src/Graphics (new SpriteSheet), tools/art, assets/, art_src/

## Technical references
Roadmap [24](../24_PRODUCTION_ROADMAP.md), architecture [18](../18_TECHNICAL_ARCHITECTURE.md), plus phase-relevant docs in [index](../README.md).

## Estimate and risk
14-26 FT weeks; see [26](../26_RISK_REGISTER.md).

## Tests
Automated: schema-v1/v2 manifest tests, PNG CRC/decode/premultiplied-alpha tests, bounds/anchor/clip/move-duration/event checks, and clean-directory generator/validator execution in CI. Manual: visual review on a display, sprite readability at 64 px, hitbox alignment across all attack clips, and Kaelen/Torga style approval. Build: Release build with 0 warnings, all CTest suites green on Linux (and Windows/WASM from P2).

## Current implementation evidence (2026-12-01)
- [x] Deterministic Kaelen/Torga prototype atlases generated (47 clip entries, 123 frames each; 384×1344 RGBA8).
- [x] Animation JSON includes fixed feet anchors, tick durations, move aliases and authored frame events.
- [x] Schema-v2 validator checks PNG CRCs, RGBA8 premultiplied alpha, atlas memory, frame bounds, anchors, empty cells, event markers and move timing.
- [x] SDL_image 3.2.6 is pinned for PNG loading; runtime verifies atlas metadata identity and PNG dimensions.
- [x] Fighter-state clip selection is wired to actual gameplay state and move IDs; Jab2/Jab3 resolve through validated shared Jab aliases.
- [x] Build-tree generation/package flow is integrated for native and WebAssembly; CI run [#46643674987](https://github.com/omarbt2/ember-clash/actions/runs/46643674987) passed Linux 43/43 CTest, Windows 43/43 CTest, WebAssembly Release, Production Bible and art-pipeline validation at `0fcb0a8`.
- [x] Procedural Sprite fallback remains available for missing atlases and color-blind palette mode.
- [ ] Fixed-tick audio/VFX event dispatch and its event-queue tests are committed on the current branch; CI run [#46652061737](https://github.com/omarbt2/ember-clash/actions/runs/46652061737) is pending.
- [ ] Production art method approved; D-004 A/B comparison completed and owner signed off.
- [ ] Individually-authored/polished animations for all 47 clips per fighter; hitbox alignment <= 2 px and manual 720p/1080p QA.
- [ ] License rows reviewed and approved by the owner. Current inventory labels both generated atlas PNGs `UNLICENSED - owner approval required`; this must not ship as a release license.
- [ ] Display captures and owner visual approval recorded in `docs/rebirth/evidence/`.

The 47 entries are structurally complete prototype data, not proof of 47 visually distinct production animations. The generated atlas source still has repeated prototype poses and has not passed display or hitbox-overlay QA. These checked boxes cover code/build deliverables only; they do not satisfy G5 or authorize a P5-done tag.

## Exit criteria / gate
Gate G5 evidence (screenshots needing a display). Git checkpoint: tag `rebirth-phase-P5-done` only after the exit gate passes.

## Rollback / recovery
Keep procedural sprites as fallback; never force-push; keep previous tags.

## Next phase dependencies
P7, P10
