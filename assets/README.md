# Art asset pipeline (P5 spike)

The game still renders its procedural C++ sprite fallback. The repository now
contains a deterministic generator for a **non-production pixel-art spike**
for Kaelen and Torga. Running it creates the two atlas PNGs and animation JSON
under `assets/fighters/`; CI also publishes the generated files as the
`ember-clash-p5-art-spike` workflow artifact.

- 384x256 transparent RGBA atlases, 64x64 cells, 23 frames per fighter.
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

That command is expected to fail for these prototype assets: the license field
is deliberately marked `UNLICENSED - owner approval required`, and only 9 of
47 required clips exist. Do not change that marker to a permissive license
without explicit owner review.

## Current limits

These atlases are generated original geometric pixel-art prototypes, not
finished fighter art. They are **not loaded by the C++ renderer yet**; the
runtime continues using `Sprite::build_animation_strip`. No A/B production
method decision has been made (D-004 remains OPEN), no 47-clip set exists, and
there is no in-game hitbox overlay or visual acceptance evidence. The spike is
a pipeline/data-format deliverable, not a P5 completion claim.
