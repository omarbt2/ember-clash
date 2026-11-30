# P3 Test Audit Integration — 2026-11-29

| Field | Value |
|---|---|
| Purpose | Record the latest P3 regression integration and verification limits |
| Revision date | 2026-11-30 |
| Branch | `work/p3-windows-validation-2026-11-27` |
| Baseline checkpoint | `c7886287c4541ca941a8ed9f5fa23f9ba1c77a78` |
| Changes | `d1cb7b3`, `e691a65` |
| Status | CODE COMMITTED — EXECUTION NOT VERIFIED IN THIS SESSION |

## Changes committed

1. Restored consistent indentation in the CMake desktop-test target block. Assertions remain explicitly enabled for MSVC and non-MSVC test builds.
2. Added the P3 move-scenario and combat-resolution harnesses to the canonical Windows audit's CTest invocation:
   `ctest --test-dir build -C Debug --output-on-failure -R "ember_test_p3_move_scenarios|ember_test_combat_resolution"`
3. The runner records and propagates the CTest exit code so a failure cannot be hidden by the older individual test scripts.

## Verification limits

- The GitHub branch contains the CMake test integration and both target source files.
- The canonical runner was fetched again after the commits and the test hook was confirmed present.
- A local clone/build could not be started in this session because the execution environment failed DNS resolution for `github.com`.
- No workflow run was returned for the latest commit. Therefore these edits are **not** reported as build- or test-passing.

## P4 status — explicitly not complete

The P4 work package remains a draft with an open acceptance gate. The checked-in fighter briefs still describe untested target values and required unique hooks. The current branch does not yet expose the complete Kaelen Forge Heat/charged-special lifecycle or Torga armor/stamina/special lifecycle, nor a verified matchup simulator and playtest record. No `rebirth-phase-P4-done` tag should be created.

Next implementation gate: add fighter identity and value-only hook state to the fighter/match snapshots, implement each fighter's four specials and lifecycle, author per-fighter move content, then add deterministic hook/move tests and a matchup simulation harness. Run the complete build/test gate before recording completion.

## Follow-up implementation — 2026-11-29 (continuation)

Two additional commits extend the code beyond the earlier test-runner wiring:

- `8751ea7`: combat contacts are captured for both fighters before either contact is applied. This removes the sequential player-index advantage that could cancel a valid simultaneous trade.
- `b4a85a1`: added a regression scenario asserting that two same-tick Jab contacts both deal damage and both fighters enter hitstun.

These changes are committed on the same work branch. They have **not** been compiled or executed in this session: the test commit has no reported status checks, and local GitHub access is unavailable through DNS. The test is an assertion in source, not evidence of a passing run.
