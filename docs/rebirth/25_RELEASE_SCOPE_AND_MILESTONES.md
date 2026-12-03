# Release Scope and Milestones

| Field | Value |
|---|---|
| Purpose | Frozen first-release scope and the staged delivery hierarchy. |
| Status | P1 FROZEN — first-release scope aligned with 00_SHARED_CONSTANTS.md and 27_DECISION_LOG.md. |
| Owner | Project owner (omarbt2); technical defaults recorded in the 2026-12-03 decision freeze. |
| Depends on | 00_SHARED_CONSTANTS.md, 27_DECISION_LOG.md |
| Related | 24, 16 |
| Revision date | 2026-12-03 |
| Open questions | Only the explicit P5/P12/P13/P14 deferrals recorded in 27_DECISION_LOG.md. |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

## 1. Milestones

| Milestone | Content | Phases |
|---|---|---|
| Technical prototype | Recovered baseline with two fighter slots and one shared character prototype | P0 |
| Combat prototype | Fixed-tick movement and combat engine | P2–P3 |
| First playable vertical slice | Kaelen and Torga playable, one arena, AI vs human, local 1v1 | P4–P5, P7 first arena |
| Local multiplayer alpha | Two humans on one device in local 1v1; keyboard/gamepad device assignment and setup flow | P8 |
| Content-complete beta | Four selectable fighters, three arenas, Easy/Standard/Hard AI, Training, Versus AI, Local 1v1, Arcade, complete UI and audio | P6, P7, P9, P10 wave A |
| Release candidate | Polish, performance measurements, platform packaging and release QA | P14 |
| First public release | Scope in section 2 | P14 |
| Post-launch / future expansion | Fighters 5–8, arenas 4–6, online 1v1 and ranked after validation; any 4-player FFA/2v2 expansion requires a separate owner-approved scope decision | P10–P13 plus a new scope decision |

## 2. Minimum polished first release (Must)

- Four selectable fighters: Kaelen, Torga, Vesper and Isolde. Current implementation has only Kaelen and Torga; P10 must complete the roster.
- Three complete competitive arenas; P7 must deliver the three arenas.
- Three AI difficulty tiers: Easy, Standard and Hard. Expert is not a first-release requirement.
- Training, Versus AI, local 1v1 and Arcade.
- Real, production-reviewed art, animation and audio; prototypes marked UNLICENSED are not distributable production assets.
- Complete menus, match setup, settings, input rebinding and accessibility basics.
- Windows x64 and Linux x64 builds; a WebAssembly demo target. Platform acceptance and release packaging are validated in P14.
- Save data and crash-safe local configuration.
- Deterministic fixed-tick simulation. D-002 selects Q16.16; P2 must complete the fixed-point migration and cross-platform parity proof before this requirement is accepted.

Explicit exclusions: online play, ranked, local FFA, team 2v2, four-player simultaneous matches and an Expert AI tier are not Must items for the first release. Any such expansion requires its owning post-launch phase and an updated Decision Log.

## 3. MoSCoW

| Level | Items |
|---|---|
| Must | Four selectable fighters; three arenas; fixed-tick deterministic 1v1 simulation; three AI tiers; Training; Versus AI; local 1v1; Arcade; production-cleared art/audio; settings; Windows/Linux builds; crash-free regression suite |
| Should | Local replays; profile statistics; WebAssembly full-game build; controller remapping and accessibility refinements |
| Could | Survival; cosmetics; additional polish and optional modes |
| Post-launch | Online unranked 1v1 (P12), ranked (P13), spectators, reconnect, FFA/2v2 and any simultaneous 4-player mode after a separate scope decision |

## 4. Online / ranked decision

Ranked is delayed until local combat quality is proven in public play, the simulation is deterministic across platforms, and a result-validation model of at least type C+D (16 section 7) is built and tested. Unranked online 1v1 is the first online step (P12). No network mode is a first-release promise.
