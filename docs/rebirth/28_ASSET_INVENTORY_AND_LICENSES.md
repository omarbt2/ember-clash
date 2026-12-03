# Asset Inventory and Licenses

| Field | Value |
|---|---|
| Purpose | Tracking system for all assets, including the reproducible 2026-11-30 fighter art spike generator and its CI artifact. |
| Status | DRAFT - pending owner review |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 00_SHARED_CONSTANTS.md |
| Related | 09, 11 |
| Revision date | 2026-11-30 |
| Open questions | See 27_DECISION_LOG.md |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

## 1. Record fields
`id` (e.g. `FGT-KAE-ATLAS-001`), description, type (sprite/atlas/audio/music/font/ui/data), associated fighter/arena, source (concept path, tool+version, prompt log), license (own / CC0 / CC-BY / commercial licence ref), author, file path, status (planned/in-progress/done), validation status, integration status. Stored as `assets/INVENTORY.csv`; `LICENSES.md` summarizes third-party items; CI blocks release builds when a shipped file lacks a row.
## 2. Current inventory (audited 2026-11-30)
| Category | State |
|---|---|
| Existing runtime sprites | procedural C++ Sprite fallback; still used by the renderer |
| Generated art spike | Generator creates one RGBA atlas per fighter (Kaelen, Torga), 47 clip entries / 123 frames each; 31 base/defense/reaction clips plus 16 move clips. The 19-entry gameplay catalog links Grab to its dedicated clip and Jab2/Jab3 to the shared Jab visual; PNG outputs are CI artifacts or local outputs, not committed source assets |
| Animation metadata | one generated `anim.json` per fighter; attack timings checked against `assets/data/moves.json`; not yet committed as production assets |
| Production art | 47 clip entries exist as low-fidelity prototypes for the 19-entry gameplay catalog; Jab2/Jab3 share the Jab visual. Individually-authored animation quality, runtime integration and visual acceptance are still missing |
| Audio / arena / UI art | not covered by this spike |
| Third-party | SDL3 (zlib licence) fetched at build time |
| Fonts | none selected; choose SIL OFL |

The generated PNG art is explicitly marked `UNLICENSED - owner approval required`. It is not cleared for redistribution or release until the owner reviews and approves its rights/status. The release validator additionally requires `license.approved: true`; only the owner/legal reviewer may authorize that flag after evidence is recorded.
## 3. Rules
No asset ships without source+license; generated prototypes remain blocked from release until the owner approves their rights/status; AI-generated assets require tool terms allowing commercial use and a logged prompt; no third-party IP; temporary assets marked `temp` and blocked from release builds.
