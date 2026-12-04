# Kaelen P5.1 A/B source workspace

This folder is reserved for editable source projects used by the P5.1 method comparison. It is intentionally not populated with fake or placeholder rig files.

## Approved target
Premium Pixel Art / High Detail, owner-approved 2026-12-04. Kaelen Ashforge's existing design remains authoritative: broad shoulder cloak, diagonal one-handed bastard sword with vented spine, forge orange / ash gray / deep indigo palette, rear-foot weight and ember details.

## Planned layout

```
art_src/kaelen/ab_spike/
  A_blender_3d/
    kaelen_3d.blend
    textures/
    actions/
    export_config.json
  B_layered_2d/
    kaelen_layers.kra
    kaelen_2d_rig.blend
    layers/
    corrective_poses/
    export_config.json
  review/
    A_contact_sheet.png
    B_contact_sheet.png
    A_hitbox_overlay.png
    B_hitbox_overlay.png
    timing-and-effort.csv
    hashes.sha256
```

## Rules
- Do not check in an empty/fake .blend or .kra file.
- Commit each source project only after it opens without missing dependencies.
- Keep third-party textures, fonts and brushes out unless their license is recorded.
- Do not commit generated production atlases here; the build/atlas output belongs under `assets/fighters/kaelen/` or the build tree according to the final packaging decision.
- Both methods must export the same nine pilot clips and the same schema-v1 `anim.json` contract.
- The final 64×64 frame cell, feet-center anchor and exact move timings are shared between A and B.
- Preserve the current procedural fallback and combat data. Never adjust hitboxes or simulation timing to fit a drawing.

## Current state
Workspace defined; editable A/B source projects, rigging, exports, measured timing and visual QA are not yet delivered. Track progress in [P5.1 evidence](../../../docs/rebirth/evidence/2026-12-04-p5-1-kaelen-ab-method-spike.md) and [GitHub issue #6](https://github.com/omarbt2/ember-clash/issues/6).
