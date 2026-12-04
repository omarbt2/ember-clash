# P5.1 — Kaelen A/B Art-Method Spike

| Field | Value |
|---|---|
| Purpose | Compare two free, editable art-production methods for the first premium pixel-art fighter before committing to roster production. |
| Status | **IN PROGRESS — ART DIRECTION APPROVED; A/B SOURCE ASSETS NOT YET BUILT OR SCORED.** |
| Revision date | 2026-12-04 |
| Branch | `work/p5-1-art-method-ab-2026-12-04` |
| Tracking | P5.1 GitHub issue #6 |
| Owner direction | Premium Pixel Art; High Detail |
| Decision | D-004 remains OPEN; no production method is selected by this record. |

## 1. Approved visual target

The owner approved **Premium Pixel Art / High Detail** on 2026-12-04.

Kaelen's existing identity is preserved:
- Balanced swordfighter; former Ashen Forge apprentice.
- Medium-height silhouette, broad shoulder cloak, diagonal one-handed bastard sword with a vented spine.
- Palette: forge orange `#E8602C`, ash gray `#4A4A52`, deep indigo `#1E1B3A`.
- Wide sword arcs, weight on the rear foot, ember smoke from the blade vents.
- Premium finish: disciplined pixel clusters, readable material separation, controlled highlights, crisp dark outline and selective ember glow. Avoid soft airbrush gradients, blurry edges, noisy texture and excessive particles.

The comparison concept sheet generated in the 2026-12-04 chat is an exploratory visual reference only. It is not a rig, animation test, shipped asset, approved source file or license clearance. The production source and tool provenance must be committed separately.

## 2. Methods under test

### A — Blender 3D to baked pixel-art sprites

- Build one editable, stylized 3D Kaelen model with a reusable armature.
- Model the cape, sword and vent details as separate controllable parts.
- Use a fixed orthographic side camera and stable lighting.
- Render transparent frames at a larger working resolution, apply a deterministic pixel-art palette/outline/downsample pass, then bake to the project's atlas format.
- Keep the `.blend` source and Blender Python bake script.

Primary risk: the result may look like a 3D render with pixelation rather than deliberately authored premium pixel art. The shader, palette and silhouette need to survive 64px display.

### B — Layered 2D rig to baked pixel-art sprites

- Draw Kaelen as independently editable parts in a layered 2D source (Krita is the preferred free drawing tool).
- Separate head/hair, torso, cloak front/back, upper/lower arms, hands, upper/lower legs, boots, sword and ember details.
- Rig the layers with a Blender armature/mesh deformation workflow; use corrective redraws for extreme poses and sword/cape intersections.
- Render through the same orthographic camera, transparent frame format, palette and atlas packer as A.
- Keep the layered source and Blender rig/bake project.

Primary risk: joint deformation, cape overlap and sword grip can look stiff or mechanically hinged. Corrective drawings must be budgeted, not hidden.

## 3. Fair comparison contract

Both methods use the same:
- Kaelen design specification and approved palette.
- Side-view orthographic camera, facing-right convention and feet-center anchor.
- Final 64×64 pixel frame cell; larger working resolution is allowed only if the final downsample is deterministic.
- Nine pilot clips: `idle`, `walk`, `run`, `jump`, `jab`, `ftilt`, `fsmash`, `hit_light`, `ko`.
- Frame timing from the existing Kaelen move data. Jab, FTilt and FSmash timing must be read from `assets/data/fighters/kaelen.json`; art may not alter startup, active, recovery, hitboxes or simulation ticks.
- Existing PNG + schema-v1 `anim.json` export contract. No new runtime schema or engine dependency is allowed for this spike.

The P5 production specification's nine clips are authoritative. This includes the six initial movement/attack clips and adds Walk, HitLight and KO to test locomotion, reaction and extreme-pose quality.

## 4. Required deliverables for each method

- Editable native source project with all linked textures/layers and no missing external dependencies.
- A contact sheet for all nine clips, with startup/active/recovery frames clearly identified on the three attack clips.
- PNG atlas and matching `anim.json`.
- Deterministic export command/script and a source-to-output hash record.
- Per-clip hands-on authoring time, bake time, export size and number of corrective edits.
- 64px silhouette/readability captures and hitbox-overlay captures for Jab, FTilt and FSmash.
- A short note on what was difficult, what was reusable, and how a second fighter would be produced.

## 5. Weighted scorecard

Score each category from 1 (poor) to 5 (excellent). Do not score a method until its source project and nine-clip exports are reviewable.

| Criterion | Weight | Evidence |
|---|---:|---|
| Match to Premium Pixel Art / High Detail target | 30% | 64px and enlarged captures; material/edge/palette review |
| Time and cost per fighter | 25% | measured hours, bake time, free-tool confirmation |
| Consistency across clips and future fighters | 15% | nine-clip contact sheet, silhouette/anchor stability |
| Iteration speed | 15% | timed change request followed by deterministic rebake |
| Ease of owner maintenance | 15% | editability, understandable source structure, no paid dependency |

Weighted total = `sum(score × weight) / 100`. Record evidence and confidence beside every score. No guessed scores.

## 6. Technical acceptance

- Each output atlas is within 4096×4096 and the existing 16 MiB decoded-image budget.
- Each animation frame is non-empty, has a valid rectangle and feet anchor, and is readable at 64px.
- Attack clip total durations exactly match startup + active + recovery in the current Kaelen move catalog.
- F3 hitbox overlay remains driven by combat data. Target visual-to-hitbox alignment deviation is <=2px at final 64px scale on attack-active frames; record any intentional weapon-only visual extension separately.
- Pixel edges use nearest-neighbour sampling; no runtime filtering or fractional camera movement is introduced by art assets.
- Native source files, bake script, atlas and metadata are reproducible from a clean directory.
- Existing procedural fallback remains available throughout the experiment.

## 7. Current baseline findings

Verified from the integrated source:
- `AnimationCatalog` already parses schema-v1 metadata, validates frame bounds/anchors/timing/events and resolves move aliases.
- `Renderer::load_fighter_atlas` loads the PNG, checks fighter identity and texture dimensions, and uses nearest-neighbour scaling.
- `Renderer::draw_fighter_animation` draws a selected atlas frame anchored to the fighter body and queues authored events.
- `App` loads Kaelen/Torga atlases from the packaged asset path and logs a procedural fallback if loading fails.
- CMake generates the current geometric prototype atlases into the build tree and packages them for native/WebAssembly.
- The current procedural generator remains prototype art. It is not the A or B production source and must not be mistaken for the comparison result.

## 7.1 Structural comparison tool

Added `tools/art/compare_kaelen_ab.py` and regression tests. The comparator checks both exports against the existing Kaelen move catalog, validates the nine pilot clip set, 64x64 frame bounds, timing, anchors, loop/FPS contract and records source/export hashes. It does not score visuals or claim either workflow is complete. The Fighter Art CI job now discovers all `tools/tests/test_*.py` tests.

## 8. Not yet verified / blockers

- No Blender/Krita installation or version has been verified on the owner's PC in this task.
- No A or B editable Kaelen rig exists yet.
- No nine-clip A/B atlas, hitbox overlay, measured time log or weighted score exists yet.
- No human readability panel has been run.
- Current prototype atlas license is still `UNLICENSED - owner approval required`; no release license is granted by this spike.
- No production method is selected. D-004 remains OPEN until owner review after evidence is complete.

## 9. Exit decision

Select A or B only after both methods meet the same technical contract and have measured evidence. If one method fails, fix it once within a recorded timebox; do not silently change its scope or compare a finished method against an unfinished one. If neither meets the visual target, revise the art pipeline or consider a third method without altering the runtime.

**P5.1 remains OPEN. P5/G5 remains OPEN. No production art, license or phase completion is claimed.**
