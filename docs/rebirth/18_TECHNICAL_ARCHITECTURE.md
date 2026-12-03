# Technical Architecture

| Field | Value |
|---|---|
| Purpose | Engineering specification: layers, determinism, numeric decisions, snapshot. |
| Status | APPROVED TARGET / IMPLEMENTATION IN PROGRESS — P1 decisions frozen; P2 numeric migration remains open. |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 00_SHARED_CONSTANTS.md |
| Related | 03, 04, 16, 19, 20 |
| Revision date | 2026-12-03 |
| Open questions | See 27_DECISION_LOG.md |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

Stays C++20 + SDL3 + CMake + CTest (no engine change warranted; evidence: build clean, 14/14 tests, SDL-free simulation largely separable).
## 1. Layers and boundaries
`Core` (app, clock, config, logging) -> `Sim` (Physics, World/Arena, Gameplay/Fighter/Attack/Match, AI) -> `Net` (new; depends on Sim snapshot only) -> `Presentation` (Graphics, Audio, UI; read-only views of sim state). The simulation entry point now consumes `std::array<InputFrame, kFighterCount>` (`Gameplay/InputFrame.h`), a trivially-copyable, SDL-free value type. Keyboard/gamepad translation remains in `MatchInputAdapter.cpp` and `InputMap`; `Match.cpp` no longer samples SDL keycodes or includes `InputManager`. Device-specific code must stay in adapters, never in Fighter/Match simulation. Data flow: devices -> InputManager -> `InputMap` -> per-slot `InputFrame` -> Match::update(frames) -> events -> presentation.
Ownership: Match owns its bounded fighter slots, arena, projectile/trap state and controller objects; presentation reads const views. The internal Snapshot is a fixed-layout value used for capture/restore, not a persistent save or wire format.
Errors: sim returns status codes; asset loading logs and falls back; logging via a small `Log` with levels; configuration centralized in `PhysicsConfig/CombatConfig` replaced by data tables loaded and validated at startup. Save data: JSON settings/profile with version field in user dir (`SDL_GetPrefPath`).
## 2. Build
CMake + Ninja; options: `EMBER_BUILD_TESTS`; presets for Linux/Windows/Emscripten; `-Wall -Wextra` already clean; add sanitizers job.
## 3. What must be deterministic
All sim state transitions (movement, collision, combat, AI decisions, RNG, timers, hashing). Presentation (camera, particles, interpolation, audio) may use floating point.
## 4. Numeric representation — D-002 decision
**Decision: Q16.16 fixed-point is required for simulation state.** The 100,000-tick constrained-float probe at commit 3af278c ran Release/O0/O2 on Linux/GCC and Windows/MSVC. Each platform matched its own three optimization variants, but Linux and Windows differed from the first recorded tick (Linux 7a797298dd5aa79d; Windows 45b796def95da8bf). The WebAssembly Release digest also differed, and its O0 Node replay aborted before the full matrix completed. Constrained-float is therefore rejected as a cross-platform determinism model for this simulation.

Q16.16 design target: signed 32-bit fixed point, range approximately +/-32768 world units and precision 1/65536 world unit. Multiplication/division must use wider intermediates with explicitly tested rounding; overflow must saturate or fail in debug and must never wrap silently. Simulation trigonometry must use deterministic integer lookup tables or an equally specified integer-only implementation. Collision comparisons and iteration order must be deterministic. Float conversion is allowed only at presentation and external input/output boundaries.

**Implementation status: NOT COMPLETE.** Current simulation structs and movement/combat calculations still contain float/double values. D-002 is a confirmed design decision, not a completed code gate. P2 remains open until all simulation-relevant math is migrated and the exact same 100,000-tick input stream produces identical per-tick state hashes on Linux/GCC, Windows/MSVC and WebAssembly/Node for Release, O0 and O2. A final digest alone is insufficient; CI must report the first mismatching tick.

Fixed-point alone does not guarantee determinism: all integer operations need defined overflow/rounding, iteration order must be fixed, unordered containers must not affect results, and RNG seeds must match. The earlier constrained-float probe is retained as historical evidence in [D-002 probe evidence](evidence/d002-constrained-float-probe-2026-11-26.md).
## 5. State hash
The current `Match::state_hash()` folds explicitly selected fields in a defined FNV-1a byte order and hashes the exact IEEE-754 representation of floats/doubles. It is a same-build desync diagnostic, not a cross-platform determinism guarantee. After the Q16.16 migration, the authoritative simulation portion must hash fixed-point integer values in a documented little-endian order. Never hash raw struct memory or padding. Presentation-only values must not influence the simulation digest.
## 6. `MatchState` snapshot contents (POD, trivially copyable, fixed arrays)
Tick counter; match phase and timers (ticks); per active fighter slot [2 for first-release 1v1; P8 may expand to 4]: position, velocity, grounded, jumps, state, state tick, current attack id and frame, facing, damage, stocks, hitstun/ledge/invuln ticks, shield stamina, Surge meter and active ticks, dodge cooldown, buffered inputs, hook state (heat, armor stamina, stance, glide ticks, air-dash count, marks); projectiles [<=64]: all fields (owner, lifetime, pos, vel, reflect count, hp); traps [<=16]; hit-stop counter and per-fighter hit group history; status effects; RNG state (per match and per AI); AI controller state (reaction buffers, cooldowns, seeds, state ticks) - needed for resim of AI matches (local only, not online); stage state (hazards, moving parts; none at launch); last-input per slot (for prediction).
**Excluded:** hit sparks, KO shake offsets, camera, UI, audio, texture/animation frame index (derived from state tick), debug.
Versioning: header `{format_version, content_hash, sim_version}`; replay files carry the same; mismatches reject loading.
Snapshot completeness test: random mid-match save, mutate, restore, continue = identical hash after 600 ticks; adding a state field without adding it to the snapshot must fail a reflection-style size test (static_assert on `sizeof` + test).
## 7. Failure modes if platforms disagree
Detected by hash exchange every 30 ticks; online: end match as "desync", log inputs for analysis; offline replay: warn. Prevention: determinism CI job across platforms.
## 8. Open
Whether to adopt ECS (no - not warranted), threading (no - keep sim single-thread), scripting (no - hooks only).
