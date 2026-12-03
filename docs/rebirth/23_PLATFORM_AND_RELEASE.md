# Platform and Release

| Field | Value |
|---|---|
| Purpose | Target platforms, current build evidence and release requirements. |
| Status | TARGETS DEFINED / RELEASE NOT READY — development builds exist; release gates remain. |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 00_SHARED_CONSTANTS.md |
| Related | 22, 25 |
| Revision date | 2026-12-03 |
| Open questions | See 27_DECISION_LOG.md |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

First-release platform targets: Windows x64 and Linux x64 native builds, plus a WebAssembly demo. Current verification: Linux and Windows Release builds/CTest have passed on CI; the Windows workflow packages a playable development ZIP containing EmberClash.exe, SDL runtime DLLs and required assets; WebAssembly compilation is separately checked. The latest D-002 replay gate has not passed, so none of these artifacts is a release candidate.

First-release product scope: two active fighter slots for local 1v1, keyboard/gamepad input, logical 1280x720 letterbox scaling, fullscreen support, settings/save in SDL_GetPrefPath, log rotation and local crash logs. A local 1v1 two-human setup is scheduled for P8. Installers, Linux AppImage, hosted WebAssembly demo, store preparation, 10–20 person closed playtests and release-candidate tags remain P14 tasks.
Optional: macOS, Steam Deck verification, controller glyph packs and achievements.
