# Art asset pipeline (P5 spike)

The runtime loads the generated fighter PNG atlases through SDL_image and the schema-v1 AnimationCatalog; Fighter selects clips and falls back to the procedural C++ sprite if an atlas is unavailable. The repository also contains a deterministic generator for a **non-production geometric pixel-art spike**
for Kaelen and Torga. Running it creates the two atlas PNGs and animation JSON
under `assets/fighters/`; CI also publishes the generated files as the
`ember-clash-p5-art-spike` workflow artifact.

- 384x1344 transparent RGBA atlases, 64x64 cells, 123 frames per fighter (2.06 MiB decoded RGBA per atlas).
- Forty-seven animation clips per fighter: 31 base/defense/reaction clips and 16 move clips generated from the project's move catalog. The PNGs are generated at build/CI time rather than checked in as binary assets. The silhouettes/poses are still prototype-level shared visual styles, not final unique animation artwork.
- Attack clip timings are checked against `assets/data/moves.json`:
  Jab 11 ticks, Forward Tilt 25 ticks and Forward Smash 46 ticks.
- Animation JSON stores frame rectangles, durations, feet anchors and
  hit-active/SFX/VFX event markers.

## Reproduce the spike

Requires Python 3.10+ and Pillow:

```sh
python3 -m pip install Pillow
python3 tools/art/generate_pixel_art_spike.py
python3 tools/validate_art_assets.py assets/manifest.json
python3 -m unittest discover -s tools/tests -p 'test_validate_art_assets*.py' -v
```

Manifest schema v2 links each atlas PNG to its animation JSON and move catalog.
The validator checks PNG chunk CRCs, RGBA8 decoding, premultiplied alpha,
4096x4096 / 16 MiB limits, frame bounds, non-empty frames, anchors, clip
requirements, attack durations and event markers. Schema v1 remains supported.

`--release` enables the stricter 47-clip and license approval gate. A release manifest must include `license.approved: true` after real owner/legal review; a non-empty license label alone is not enough:

```sh
python3 tools/validate_art_assets.py assets/manifest.json --release
```

That command is expected to fail for these prototype assets because the license field is deliberately marked `UNLICENSED - owner approval required` and has no `approved: true` authorization. The 47 clip names are structurally present, but do not represent 47 individually polished animations. Do not change the license marker or approval flag without explicit owner/legal review.

## P5.1 A/B export contract check

Once both editable Kaelen source workflows have been baked to separate export folders, compare their runtime metadata with:

```sh
python3 tools/art/compare_kaelen_ab.py \
  --method-a art_src/kaelen/ab_spike/A_blender_3d/export \
  --method-b art_src/kaelen/ab_spike/B_layered_2d/export \
  --moves assets/data/fighters/kaelen.json \
  --output art_src/kaelen/ab_spike/review/structural-report.json
```

The comparator requires the same nine pilot clips, 64x64 cells, frame anchors, FPS/loop settings and exact attack durations from the current Kaelen move data. It records atlas/metadata sizes and SHA-256 hashes. It deliberately does **not** score visual quality, approve licenses or select D-004. Unit tests run in the Fighter Art CI job.

## Current limits

These atlases are generated geometric pixel-art prototypes, not finished fighter art. The 47 clip entries reuse shared pose styles for several actions and still need unique authored animation, visual cleanup and hitbox alignment review. The C++ atlas loader and animation drawing path are integrated; however, the generated images themselves remain prototype quality. No A/B production method decision has been made (D-004 remains OPEN). P5.1 now compares Blender 3D-to-sprites with a layered 2D rig-to-sprites workflow on Kaelen under the owner-approved Premium Pixel Art / High Detail target. See [P5.1 spike evidence](../docs/rebirth/evidence/2026-12-04-p5-1-kaelen-ab-method-spike.md). The spike is
a pipeline/data-format deliverable, not a P5 completion claim.
