# Testing and QA

| Field | Value |
|---|---|
| Purpose | Quality strategy, verified baselines and evidence rules. |
| Status | ACTIVE TEST STRATEGY — platform and subjective gates remain explicit. |
| Owner | Project owner (omarbt2); drafted by Claude |
| Depends on | 00_SHARED_CONSTANTS.md |
| Related | 22, 24 |
| Revision date | 2026-11-24 |
| Open questions | See 27_DECISION_LOG.md |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

Verified native baseline: [CI #47091097626](https://github.com/omarbt2/ember-clash/actions/runs/47091097626) passed 46/46 CTest suites on Linux and 46/46 on Windows. Headless CTest does not prove visuals, audio, hardware feel or networking. The later D-002 constrained-float probe exposed cross-platform divergence; deterministic simulation is not certified until the selected Q16.16 model passes the full per-tick matrix.
| System | Acceptance | Automated | Manual | Evidence | Known limit |
|---|---|---|---|---|---|
| Movement/physics | 04 section 5 | unit + scenario + replay + cross-platform fixed-point matrix | two-tester feel session | CI traces + dated notes | subjective feel is not covered by headless CI |
| Collision | no tunnelling | fuzz | - | log | - |
| Combat timing | frame-exact | per-move scenarios | overlay review | log + screenshots (when display exists) | |
| Determinism | identical per-tick Q16.16 hashes on Linux/Windows/WebAssembly for Release/O0/O2 | 100,000-tick replay matrix | - | nine trace artifacts and parity report | constrained-float probe diverged; Q16.16 migration still pending |
| AI | 12 section 10 | match sims | play each level | win-rate table | |
| Local MP | 25 section 1 | virtual-device tests for two-player 1v1 | two-device/controller session | checklist | first release excludes four-player modes |
| Network | 16 section 9 | netsim | 2 machines | logs | needs real machines |
| Assets | validator passes | validate_assets.py | visual review | report | |
| UI flow | no dead ends | scripted menu walks | UX pass | recordings | |
| Performance | 20 | perf suite | HW run | numbers | reference HW needed |
| Crash/regression | no crash in 1000-match fuzz | fuzz job | - | | |
Rules: bugs get regression tests first; a milestone gate requires listed evidence files in `docs/rebirth/evidence/` (screenshots, logs, checklists with date/device/tester). Never claim visual, audible, or hardware verification from a headless run.
Existing evidence tools include frame-exact move scenarios, replay recorder, D-002 per-tick trace runner, matchup simulator and the hitbox overlay. Remaining additions are tracked by their owning phase; CI and headless results must never be presented as human visual/audio/hardware approval.
