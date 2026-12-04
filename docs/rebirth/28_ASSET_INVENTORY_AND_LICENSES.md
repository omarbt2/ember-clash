# Asset Inventory and Licenses

| Field | Value |
|---|---|
| Purpose | Tracking system for all assets, including the reproducible 2026-11-30 fighter art spike generator and its CI artifact. |
| Status | DRAFT — inventory maintained; P5.1 A/B source assets pending |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 00_SHARED_CONSTANTS.md |
| Related | 09, 11 |
| Revision date | 2026-12-04 |
| Open questions | See 27_DECISION_LOG.md |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

## 1. Record fields
`id` (e.g. `FGT-KAE-ATLAS-001`), description, type (sprite/atlas/audio/music/font/ui/data), associated fighter/arena, source (concept path, tool+version, prompt log), license (own / CC0 / CC-BY / commercial licence ref), author, file path, status (planned/in-progress/done), validation status, integration status. Stored as `assets/INVENTORY.csv`; `LICENSES.md` summarizes third-party items; CI blocks release builds when a shipped file lacks a row.
## 2. Current inventory (audited 2026-11-30)
| Category | State |
|---|---|
| Existing runtime sprites | procedural C++ Sprite fallback remains available; PNG atlas loader and animation draw path are integrated in Renderer/Fighter |
| Generated art spike | Generator creates one RGBA atlas per fighter (Kaelen, Torga), 47 clip entries / 123 frames each; 31 base/defense/reaction clips plus 16 move clips. The 19-entry gameplay catalog links Grab to its dedicated clip and Jab2/Jab3 to the shared Jab visual; PNG outputs are generated in the build tree and packaged by CMake, not committed as source assets |
| Animation metadata | one generated `anim.json` per fighter; attack timings checked against `assets/data/moves.json`; loaded by AnimationCatalog at runtime, but still prototype data rather than production-authored art |
| Production art | 47 clip entries exist as low-fidelity prototypes for the 19-entry gameplay catalog; Jab2/Jab3 share the Jab visual. Individually-authored animation quality, source rigs, visual acceptance and approved license evidence are still missing |
| Audio / arena / UI art | not covered by this spike |
| Third-party | SDL3 (zlib licence) fetched at build time |
| Fonts | none selected; choose SIL OFL |

The generated PNG art is explicitly marked `UNLICENSED - owner approval required`. It is not cleared for redistribution or release until the owner reviews and approves its rights/status. The release validator additionally requires `license.approved: true`; only the owner/legal reviewer may authorize that flag after evidence is recorded.
## 2.1 P5.1 owner-approved target and pending source assets (2026-12-04)

The owner selected **Premium Pixel Art / High Detail**. This is a visual target only. P5.1 compares two Kaelen source workflows: A (Blender 3D-to-baked sprites) and B (layered 2D rig-to-baked sprites). Neither method has been selected, and neither has production source assets yet. The exploratory comparison image shown in chat is not an inventory item or production asset. Record every actual source file, tool version, prompt or contributor and rights basis before adding it to the production inventory. See [P5.1 evidence](evidence/2026-12-04-p5-1-kaelen-ab-method-spike.md).

## 3. Rules
No asset ships without source+license; generated prototypes remain blocked from release until the owner approves their rights/status; AI-generated assets require tool terms allowing commercial use and a logged prompt; no third-party IP; temporary assets marked `temp` and blocked from release builds.
