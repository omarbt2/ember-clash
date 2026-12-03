# P3/P4/P5 integration checkpoint — 2026-12-01

| Field | Value |
|---|---|
| Purpose | Record the latest verified platform baseline, P3 defense coverage added, P4 AI-kit/imbalance findings, and P5 runtime integration with outstanding validation and owner blockers. |
| Status | P3/P4/P5 IN PROGRESS — phase gates not closed |
| Owner | Project owner (omarbt2). |
| Revision date | 2026-12-01 |

## Source and PR
- Repository: `omarbt2/ember-clash`
- Branch: `work/p3-p4-combined-2026-11-30`
- PR: [#2](https://github.com/omarbt2/ember-clash/pull/2) — OPEN / DRAFT / NOT MERGED
- Current branch HEAD at this checkpoint update: `6d5034e751f256730c205643515853486f88b713`
- Latest fully green baseline: `0fcb0a8b9ddb3dfc0a66acf06f71cd01465c5458`, CI run [#46643674987](https://github.com/omarbt2/ember-clash/actions/runs/46643674987) — SUCCESS.

## Verified platform baseline at 0fcb0a8
| Job | Result |
|---|---|
| Linux Release CTest | PASS, 43/43 |
| Windows Release CTest | PASS, 43/43 |
| WebAssembly Release | PASS; atlas build/packaging completed |
| Production Bible consistency | PASS |
| Fighter art pipeline | PASS |

This baseline includes SDL_image 3.2.6 atlas loading, deterministic build-tree atlases, AnimationCatalog, Jab2/Jab3 alias resolution and fighter-state animation clip selection. It does not include the later new projectile-defense suite, P5 event queue tests or P4 AI Grab follow-up/Neutral Air changes.

## P3 changes added after the green baseline
- `tests/ember_test_p3_projectile_defenses.cpp` exercises Counter, Reflector ownership transfer and return hit, Guard, trap-vs-Guard re-hit state, and opposing projectile priority.
- This regression file is committed; execution awaits CI run [#46652061737](https://github.com/omarbt2/ember-clash/actions/runs/46652061737). Do not count these cases as passed until Linux and Windows CTest logs show the test.
- Earlier verified coverage includes Quake Stomp's JSON-authored projectile travel/hit through P2 keyboard input, snapshot branching with active projectile+trap and per-tick hashes, CombatScenario DSL and exact 8/9-point priority boundary.

## P4 reachability and AI
- `ember_test_p4_fighter_reachability` passed 72/72 checks on Linux and Windows at the green baseline. It drives `InputManager -> InputMap -> Match::update -> Fighter` for all 19 catalog moves on both fighters in both player slots, including Jab -> Jab2 -> Jab3.
- Three deterministic HARD-vs-HARD batches in `ember-clash-p4-matchup-3x100` from run #46643674987:

| Seed | Kaelen | Torga | Draw | Kaelen win rate (decided) | Finished | Timeouts |
|---:|---:|---:|---:|---:|---:|---:|
| 123456789 | 36 | 64 | 0 | 36.0% | 93 | 7 |
| 987654321 | 33 | 66 | 1 | 33.3% | 88 | 12 |
| 20261201 | 39 | 61 | 0 | 39.0% | 93 | 7 |
| **Total** | **108** | **191** | **1** | **36.1%** | **274** | **26** |

- Both AIs used Smashes, Grab, Jab2/Jab3 and most directional/special moves. Neutral Air was absent from these three batches; Forward/Back Air were rare. Kaelen's 36.1% rate is outside the target, and 26/300 matches timed out. Do not tune damage from this AI metric alone.
- New code adds AI Pummel/Throw after Grab, anti-armor/anti-guard Grab selection, and Neutral Air selection; tests assert both AI players perform Pummel/Throw and use Neutral Air. This policy/test update awaits CI run #46652061737.
- Owner local 1v1 human playtest remains blocked; use [2026-12-01 P4 human playtest sheet](2026-12-01-p4-human-playtest-checklist.md).

## P5 runtime and art
- At `0fcb0a8`, the runtime loads generated PNG atlas/anim.json via SDL_image 3.2.6, validates metadata identity and texture dimensions, resolves aliases, and draws Fighter state clips. Native and WebAssembly assets are packaged; procedural sprites remain fallback.
- New branch code adds per-player/per-fixed-tick event de-duplication, maps `sfx_attack` to `HitLight`, and draws a small procedural burst for `vfx_impact`. Combat JSON hitboxes remain authoritative; `hit_active_start` is a visual timeline marker only.
- `ember_test_p5_animation_events` covers tick deduplication/two-player delivery; `ember_test_p5_animation_catalog` checks generated event markers. Both are committed after the green baseline and await CI run #46652061737.
- Asset inventory lists both PNG atlases as `UNLICENSED - owner approval required`; the atlases remain prototype art with reused poses. D-004, release licensing, hitbox overlay, display QA and owner visual sign-off remain open.

## Gate status
- P3/G3: OPEN — new defense matrix pending CI; owner-death/piercing/KO and broader replay branches remain.
- P4/G4: OPEN — new AI follow-up policy pending CI; balance outside the band; owner human playtest required.
- P5/G5: OPEN — event bridge pending CI; production art method, licenses, hitbox overlay and owner visual approval required.

No completion tags were created. PR #2 remains a draft and has not been merged.
