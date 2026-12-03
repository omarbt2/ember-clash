# CI and Build Matrix

| Field | Value |
|---|---|
| Purpose | Active GitHub Actions build, test, documentation and artifact matrix. |
| Status | CONFIGURED AND RUNNING — latest D-002 parity gate is not yet accepted. |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 00_SHARED_CONSTANTS.md |
| Related | 21, 23 |
| Revision date | 2026-12-03 |
| Open questions | See 27_DECISION_LOG.md |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

| Job | Runner | Steps | Artifacts |
|---|---|---|---|
| Linux Release | ubuntu-24.04 | configure/build/CTest with dummy SDL drivers; build D-002 Release/O0/O2 trace variants | Windows-independent Linux D-002 trace ZIP, logs |
| Windows Release | windows-latest | configure/build/CTest; D-002 Release/O0/O2 trace variants; package runtime DLLs and assets | Windows x64 playable ZIP and D-002 trace ZIP |
| WebAssembly Release | ubuntu-24.04 + Emscripten SDK | build browser target; execute D-002 Release/O0/O2 replay variants under Node | WASM build and D-002 trace ZIP when all variants run |
| D-002 parity | ubuntu-24.04 | compare all 100,000 per-tick hashes across 3 platforms x 3 optimization variants | parity report / first mismatch |
| Production Bible | ubuntu-24.04 | tools/check_rebirth_docs.py | documentation validation |
| Fighter art pipeline | ubuntu-24.04 | regenerate and validate art spike/catalog | art spike artifact and report |
Dependency handling: SDL3 is pinned to release-3.2.10 and SDL_image is pinned in the active build configuration. Native Linux and Windows Release CTest passed 46/46 in CI #47091097626. The current D-002 probe runs three 100,000-tick variants per platform; its constrained-float state hashes differ cross-platform, and the WebAssembly O0 Node replay aborted before parity comparison. This is an observed failure, not a green determinism gate. WebAssembly compilation and documentation/art validation are separate jobs. The Windows job packages a development ZIP; this does not make the project a release candidate.
