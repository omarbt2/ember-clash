# Art and Asset Pipeline

| Field | Value |
|---|---|
| Purpose | Compares production methods, defines the decision framework, a one-fighter spike, formats and validation. |
| Status | P5.1 A/B METHOD SPIKE IN PROGRESS — PREMIUM PIXEL ART / HIGH DETAIL TARGET APPROVED 2026-12-04 |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 00_SHARED_CONSTANTS.md |
| Related | 08, 10, 28 |
| Revision date | 2026-12-04 |
| Open questions | See 27_DECISION_LOG.md |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

## 1. Tool inventory and cost constraints (2026-12-04)
The P5.1 comparison is restricted to free tools and editable source files. Blender is the common free/open-source rigging and baking host for both methods; Krita is the preferred free layered-paint tool for method B. Tool installation and versions on the owner's Windows PC are NOT VERIFIED by this repository session and must be recorded before timing the spike. Do not introduce paid subscriptions, Spine, paid asset packs or paid render services without explicit approval. Existing Python + Pillow validation/bake tooling remains the deterministic atlas packaging layer.

## 2. Methods compared
| Criterion | A. Blender 3D -> baked sprites | B. Layered 2D rig -> baked | C. Hand-drawn frame-by-frame |
|---|---|---|---|
| Skill needed | modeling, rigging, animation, Blender Python | 2D art, rigging (Spine/DragonBones/Blender 2D) | strong animation drawing |
| Time per extra fighter | lowest after rig (reuse) | medium | highest (47 clips x ~10 frames) |
| Visual quality | consistent lighting, "3D look" needs outline/ink shaders to feel painted | hand-drawn look; risk of rig stiffness | best potential |
| Consistency across roster | high | medium | depends on artist |
| Reusability of animation | high (retarget shared rig) | medium | none |
| Animation flexibility/iteration | high (edit pose, rebake) | high | low (redraw) |
| Technical integration | atlas + JSON via script | runtime or bake | atlas + JSON |
| Hardware | mid PC, CPU/GPU for baking (minutes/clip) | low | low |
| Licensing | Blender software is GPL; asset provenance and rights must still be recorded | Krita/Blender are free tools; each source image and contributor must still be recorded | source drawings must be original or separately cleared |
| Long-term maintenance | source .blend + scripts | rig files | PSD/Krita layers |
| Main risk | style may look generic/3D | AI-generated art is hard to cut into parts | cost |
**Decision framework:** score each method 1-5 on: visual target match (30%), time/cost per fighter (25%), consistency (15%), iteration speed (15%), and owner skills/maintainability (15%). Method choice is OPEN (D-004); neither method is preselected.

## 3. One-fighter A/B spike (P5.1 — in progress)
Subject: Kaelen Ashforge. Compare A: Blender 3D model/armature baked to pixel art, against B: separately painted 2D layers rigged with a Blender armature/mesh workflow and baked through the same export path. Both methods must produce:
1. Concept sheet and palette using the approved Premium Pixel Art / High Detail target.
2. Editable native source (A: `.blend` model/armature; B: layered Krita source plus `.blend` rig).
3. Nine clips: Idle, Walk, Run, Jump, Jab, FTilt, FSmash, Hit-light, KO.
4. PNG atlas + schema-v1 `anim.json` consumed by the existing AnimationCatalog/Renderer path; do not build a replacement SpriteSheet runtime.
5. In-game F3 hitbox/hurtbox overlays for Jab, FTilt and FSmash active frames.
6. Per-clip authoring/bake time, source/output sizes, correction count, deterministic export hashes and a five-person readability test (or record the smaller sample and limitation if five independent participants are unavailable).
Pass criteria: both methods are fairly comparable; final frame cell 64x64, atlas <=4096x4096, hitbox alignment <=2px, 64px silhouette/readability, source files editable, attack clip timing exactly matches current move data, and no paid tool dependency. A weighted score uses 30% target match, 25% time/cost, 15% consistency, 15% iteration speed, 15% owner maintainability. Do not score an incomplete method. D-004 stays OPEN until both sets are reviewed and the owner selects one. See [P5.1 evidence](evidence/2026-12-04-p5-1-kaelen-ab-method-spike.md).

## 4. Formats and layout
```
art_src/<fighter>/        concept/, model/ or rig/, anim/ (Git LFS: .blend, .psd, .kra, .png > 1 MB)
assets/fighters/<id>/     atlas_0.png, anim.json, palette.json
assets/arenas/<id>/       layers/*.png, arena.json
assets/audio/ , assets/ui/ , assets/LICENSES.md
tools/art/                bake.py (Blender), pack_atlas.py (Pillow), validate_assets.py
```
Runtime: PNG RGBA premultiplied alpha, current verified prototype uses 64x64 frame cells; production spike keeps the same 64x64 final cell until a measured reason justifies a schema-compatible size change. Anchor at feet-center, facing right (mirrored at runtime). `anim.json`: clip -> frames[{rect, duration_ticks, anchor, events}].
Mirroring: asymmetric designs (Rook weapon hand, Kaelen cape) must be mirror-safe or provide `mirror_safe:false` with a baked left-facing set (doubles those clips); decision per fighter at concept stage.
Frame timing: sprite frame durations are in ticks and the sum for attack clips equals startup+active+recovery from move data (validator enforces).
Hitbox alignment: hitboxes are authored in move data, previewed over sprites by a debug overlay; baking script exports bone positions per frame for reference.

## 5. Validation script requirements (`validate_assets.py`)
atlas size and VRAM estimate, no empty cells, anchor within cell, every required clip present (47), clip durations match move data, license entry exists for each file, PNG premultiplied check.

## 6. Git LFS
Track `art_src/**` large binaries and `assets/**/*.png` > 1 MB. CI fetches LFS only for release builds. Fallback: external storage with hash manifest if LFS bandwidth is an issue.

## 7. Licensing
Every asset has a record in 28; AI-generated concepts only if the generator's terms allow commercial use and are logged with prompts and tool/version; no third-party IP.
