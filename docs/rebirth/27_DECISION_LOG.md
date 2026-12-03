# Decision Log

| Field | Value |
|---|---|
| Purpose | Single source of truth for confirmed decisions and explicit later-phase deferrals. |
| Status | P1 DECISION FREEZE — owner-delegated engineering defaults recorded 2026-12-03. |
| Owner | Project owner (omarbt2); technical recommendations consolidated in the implementing session. |
| Depends on | 00_SHARED_CONSTANTS.md |
| Related | 00_PLAN_REVIEW_CORRECTIONS.md |
| Revision date | 2026-12-03 |
| Open questions | Only the explicitly deferred later-phase and owner-validation items below. |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](00_SHARED_CONSTANTS.md) and referenced as [SC-n].

## Owner direction and scope of this freeze — 2026-12-03

The project owner instructed the assistant to complete P1 and P2 and to resolve the remaining work rather than leave the phases open. This authorizes the recommended engineering defaults and the scope decisions recorded below. It does **not** grant rights to third-party artwork, replace real human playtesting, or certify untested behavior. Decisions assigned to P5, P8 or P12 are explicitly deferred to those phases and are not blockers for the P1 design freeze.

| ID | Title | Status | Context | Decision / recommendation | Reasoning / consequences | Evidence / later gate | Owner approval |
|---|---|---|---|---|---|---|---|
| D-000 | Keep C++20 + SDL3 + CMake | CONFIRMED | Existing codebase | Keep the current stack | Avoid a disruptive engine rewrite; project build is already on this stack | Native Release CI and CTest | Owner direction |
| D-001 | Integer-tick time model, no dt in simulation | CONFIRMED | C1 | 60 Hz fixed simulation ticks; rendering uses an accumulator; gameplay timers are integer ticks | A tick is the only simulation time unit; respawn occurs after 30 complete ticks following the KO tick | Fixed-step/input/replay tests; manual feel review remains in P2 | Owner direction |
| D-002 | Fixed-point Q16.16 vs constrained float | CONFIRMED — Q16.16 REQUIRED | C10 | Adopt Q16.16 for simulation math; do not certify constrained-float as cross-platform deterministic | The 100,000-tick matrix at commit 3af278c produced different Linux/GCC and Windows/MSVC state hashes from tick 1, while each platform was internally consistent across Release/O0/O2. Fixed-point migration is required before closing G2 | P2 must implement and pass 100,000-tick per-tick parity on Linux, Windows and WebAssembly | Owner-delegated technical choice |
| D-003 | State snapshot POD design | CONFIRMED — INTERNAL SNAPSHOT CONTRACT | 18 | Keep fixed-layout, versioned, trivially-copyable snapshots for live match state; restore must validate before mutation | This is the intended internal rollback/replay boundary; it is not yet a stable save-file or network wire format | Snapshot/restore tests; cross-platform certification depends on D-002; wire serialization belongs to P12 | Owner direction |
| D-004 | Art production method | DEFERRED TO P5 | 09 | Compare the original-art workflow against the prototype spike in P5; do not label the current spike as production art | Art quality, consistency and labor need a real review with captures | P5 go/no-go, visual review and asset ownership audit | Deferred by phase scope |
| D-005 | Roster names/concepts | CONFIRMED — PROVISIONAL | Owner-provided concepts | Keep the current character concepts and names unless the owner changes them | Avoid renaming/restarting existing fighter work | Revisit only if the owner requests changes | Owner direction |
| D-006 | First-release roster = 4 selectable fighters | CONFIRMED | C7 | Target four selectable characters for the first release; this is roster size, not simultaneous player count | Keep roster scope separate from the 1v1 match-capacity decision | P10 roster completion; only Kaelen and Torga are currently implemented | Owner direction |
| D-007 | First-release arenas = 3 competitive arenas | CONFIRMED | C7 | Target three complete competitive arenas for first release | Six arenas remain the long-term target | P7 completion and arena playtest | Owner direction |
| D-008 | Grabs/throws included | CONFIRMED | C14 | Keep grab, pummel and throw as core combat mechanics | They add a counterplay route against passive shield use | P3 automated interaction tests; human balance review remains with P4 | Owner direction |
| D-009 | AI reaction bands | CONFIRMED | C2 | Easy/Standard/Hard are the first-release tiers; any Expert tier must respect a 12–16 frame minimum reaction floor | Do not ship an unfair zero-reaction Expert preset; current code exposes Easy/Standard/Hard | P6 tuning and human difficulty playtest | Owner direction |
| D-010 | Data-driven JSON content + C++ hooks | CONFIRMED | 19 | Keep authored fighter/move data in validated JSON and use bounded C++ hooks for unique mechanics | Preserves iteration speed while keeping gameplay behavior auditable | Content schema and move validation tests | Owner direction |
| D-011 | Staleness mechanic | CONFIRMED — LIGHT | 03 | Keep the light move-staleness multiplier; do not make it a dominant damage system | Reduces repeated-move spam without overwhelming core fundamentals | P3 tests; continue balance validation in P4 | Owner direction |
| D-012 | Backend vendor and relay | DEFERRED TO P12 | 17 | Do not bind the project to Supabase or a paid relay now; compare self-hosted/free-compatible options when online work begins | No backend is needed for the current offline build; avoid premature recurring cost and vendor lock-in | P12 architecture spike, security and cost review | Deferred by phase scope |
| D-013 | Native vs web netplay interoperability | DEFERRED TO P12 | 16 | Start with separate native and browser transport adapters; attempt interoperability only after each transport is stable | Avoid coupling P2 simulation correctness to transport negotiation | P12 protocol/interop prototype | Deferred by phase scope |
| D-014 | Ranked after first release | CONFIRMED — DEFERRED POST-LAUNCH | C3 | No ranked mode in first release | Ranking requires anti-cheat, integrity and operational support beyond the first release | P13, after P12 online play | Owner direction |
| D-015 | CI on GitHub Actions | CONFIRMED | 22 | Keep GitHub Actions as the required CI system | Repository is hosted on GitHub and the current pipeline already uses it | Current workflow checks and artifacts | Owner direction |
| D-016 | Release scope staging | CONFIRMED | C5 | Deliver the staged first-release scope before expanding to the full long-term roadmap | Makes the project achievable and keeps each gate measurable | Roadmap P0–P14 | Owner direction |
| D-017 | Audio runtime | CONFIRMED — SDL3 AUDIO | 11 | Use SDL3 audio streams; do not add SDL_mixer or miniaudio in the current release | Minimizes dependencies and keeps the runtime aligned with SDL3 | Audio smoke test and platform review remain in P14 | Owner direction |
| D-018 | Monetization: cosmetics only | CONFIRMED PRINCIPLE | Owner direction | No pay-to-win advantages; monetization, if any, is cosmetic only | Competitive integrity | Any future store review | Owner direction |
| D-019 | No push to GitHub in one earlier task | DEFERRED — HISTORICAL INSTRUCTION | Earlier task-specific request | That instruction applied to its named task only; later owner requests authorized commits and pushes | It is not a permanent repository policy | Follow the latest explicit owner instruction for each task | Superseded by later owner direction |
| D-020 | Git LFS for art | DEFERRED TO P5 | 09 | Decide LFS only after production asset sizes, repository growth and quota are measured | Do not add storage complexity or recurring cost before the art pipeline is known | P5 asset inventory and storage/quota check | Deferred by phase scope |
| D-021 | SDL_image PNG atlas runtime | CONFIRMED — TECHNICAL PIPELINE | P5 runtime spike | Pin SDL_image 3.2.6 with PNG-only stb backend; keep generated atlases in the build tree | Matches the SDL3 3.2.x stack; avoids extra platform codec packages; procedural fallback remains available | Linux/Windows/WebAssembly build and art-pipeline CI; production art approval remains separate | Owner direction |
| D-022 | Production atlas licensing and art method | DEFERRED TO P5 — NOT CLEARED FOR RELEASE | D-004 / asset inventory | Do not ship any asset marked UNLICENSED as production content; choose the production art method only after provenance and license review | The current prototype inventory explicitly says UNLICENSED; this cannot be converted into a license grant by an engineering decision | P5 owner review, asset-by-asset provenance/license record, approved art direction and visual captures | Deferred; owner/legal review required |

## P1 decision-freeze result

All decisions D-000 through D-022 now have a defined disposition: CONFIRMED, CONFIRMED WITH A LATER-PHASE GATE, or explicitly DEFERRED with an owning phase and reason. No deferred decision is represented as implemented or production-approved. The remaining engineering work for D-002 is tracked in P2 and prevents G2 closure until fixed-point parity is proven.
