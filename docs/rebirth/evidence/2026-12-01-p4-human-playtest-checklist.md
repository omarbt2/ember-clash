# P4 Human 1v1 Playtest — Kaelen vs Torga

| Field | Value |
|---|---|
| Purpose | Capture supervised owner-led gameplay evidence for the P4 fighter pair. |
| Status | BLOCKED — OWNER PLAYTEST REQUIRED; 0 manual sessions recorded. |
| Owner | Project owner (omarbt2). |
| Revision date | 2026-12-01 |

## Test setup
- Build / commit: `0fcb0a8b9ddb3dfc0a66acf06f71cd01465c5458` (latest fully green platform baseline); re-run using the current PR HEAD after CI passes.
- Mode: local 1v1, same device.
- Input devices: record keyboard/gamepad and the exact player-slot mapping.
- Run at 60 Hz; capture at least one complete match with sides swapped.
- Automated evidence: `ember_test_p4_fighter_reachability` passed 72/72 keyboard input checks on Linux and Windows CI at baseline `0fcb0a8`. The newer AI Grab/Pummel/Throw/Neutral Air assertions are pending CI run #46652061737. This does not replace any checklist item below.

## Session A — Kaelen vs Torga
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

## Session B — Repeatability and readability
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
- Do not mark G4 complete until the owner records and reviews actual gameplay evidence.
