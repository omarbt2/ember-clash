# P4 Human 1v1 Playtest — Kaelen vs Torga

| Field | Value |
|---|---|
| Purpose | Capture supervised owner-led gameplay evidence for the P4 fighter pair. |
| Status | **DEFERRED TO P14 FINAL RELEASE QA — 0 manual sessions recorded.** P4 engineering is closed; this checklist remains open and is not counted as accepted. |
| Owner | Project owner (omarbt2). |
| Revision date | 2026-12-03 |

## Test setup
- Build / commit to inspect: `b3b7108211536bff39ae9a3147adc7d29838ec10` (CI run #47091097626; Linux and Windows 46/46, WASM PASS). Use this exact source revision for the initial owner review.
- Mode: local 1v1, same device.
- Input devices: record keyboard/gamepad and the exact player-slot mapping.
- Run at 60 Hz; capture at least one complete match with sides swapped.
- Automated evidence at the build above: `ember_test_p4_fighter_reachability` passed 72/72 checks; the complete Linux and Windows CTest suites passed 46/46; AI matchup aggregate 41.01% over three 300-match seeds. One seed is at 38.1%, so review actual gameplay rather than treating the AI metric as conclusive.

## P14 deferred visual confirmation — combat hitboxes

This remains a manual owner sign-off item transferred to P14. Automated/headless tests do not prove rendered hitbox alignment or readability.

- [ ] Inspect the actual rendered hitbox geometry against the fighter hurtboxes for representative Jab, Smash, aerial, special, projectile and trap cases.
- [ ] Confirm facing/mirroring, active-window timing and multi-hit follow-up alignment are visually consistent with the authored move data.
- [ ] Record screenshots/video and any offsets or clipping discrepancies.
- [x] F3 live hitbox overlay is implemented. Press F3 during a match to toggle it; follow [Hitbox Debug Overlay guide](2026-12-03-hitbox-debug-overlay.md).

## P14 Session A — Kaelen vs Torga
- [ ] Kaelen as P1 vs Torga as P2.
- [ ] Swap sides: Torga as P1 vs Kaelen as P2.
- [ ] Walk, run, turn, short-hop, double-jump, fast-fall, landing and ledge recovery feel responsive.
- [ ] Jab/Jab2/Jab3 chain timing is understandable and interruptible.
- [ ] Tilts and smashes have readable startup, range, recovery and hit confirmation.
- [ ] All five aerials have clear spacing, landing lag and DI outcomes.
- [ ] Ember Burst charge/release, Heat cap/decay/consumption and Flame Ring are readable.
- [ ] Flare Dash follow-up and ember trail are readable and punishable.
- [ ] Rising Phoenix recovery and Heat-gated follow-up are fair.
- [ ] Ground Slam aerial dive and landing shockwave are clear and avoid unavoidable hits.
- [ ] Torga Stone Guard charge/release, armor threshold, stamina depletion and break are readable.
- [ ] Boulder Charge wall/ledge stops and punish windows are fair.
- [ ] Rockfall Leap and Quake Stomp are readable in grounded/airborne situations.
- [ ] Grab, Pummel and all four Throws have understandable counterplay.
- [ ] Shield, parry, dodge, counter and reflector behave consistently.
- [ ] Traps/projectiles, where present in the test build, obey ownership and cleanup rules.
- [ ] Knockback, hitstun, DI, edge/ledge recovery and KO fairness are acceptable.
- [ ] Neither fighter has an unavoidable loop, dominant option or unfair recovery lock.

## P14 Session B — Repeatability and readability
- [ ] Repeat the matchup with player slots and stage sides swapped.
- [ ] Repeat with the preferred controller(s) and confirm remapping.
- [ ] Verify key attacks remain readable at 720p and 1080p.
- [ ] Verify silhouettes remain recognizable during heavy VFX.
- [ ] Record any move that feels unsafe, unreactable, too weak or too strong.

## Match recording template
Copy one block per issue or observation.

| Field | Record |
|---|---|
| Session / match ID | |
| Build commit / platform | |
| Player slots and fighters | |
| Input device / bindings | |
| Stage / starting side | |
| Move under test | |
| Situation / opponent state | |
| Expected behavior | |
| Actual behavior | |
| Damage before / after | |
| Startup / active / recovery tick observation | |
| Counterplay attempted | |
| Bug, balance or readability note | |
| Screenshot / video reference | |
| Reproducible? (yes/no) | |

## Sign-off
- Manual matches completed: `0` (none recorded).
- Reviewer / owner: `PENDING`.
- Result: `BLOCKED — OWNER PLAYTEST REQUIRED`.
- P4 engineering is closed; do not mark the P14 human acceptance checklist complete until the owner records and reviews actual gameplay evidence.
