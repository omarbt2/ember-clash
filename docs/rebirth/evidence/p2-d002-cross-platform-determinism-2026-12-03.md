| Purpose | Verified CI evidence for P2 D-002 cross-platform deterministic replay. |
| Status | VERIFIED — 9/9 Release/O0/O2 traces pass 100,000 ticks with zero per-tick mismatches. |
| Revision date | 2026-12-03 |

# P2 D-002 cross-platform determinism evidence — 2026-12-03

## Result

**PASS — 9/9 replay traces, 100,000 ticks each, zero per-tick mismatches.**

CI run: https://github.com/omarbt2/ember-clash/actions/runs/47124371425

Verified code commit: `9554748347ae4db9888d86f4c6ab5c90d432ffde`

## Platform and optimization matrix

| Platform/compiler/runtime | Release | O0 | O2 |
|---|---:|---:|---:|
| Linux / GCC | PASS | PASS | PASS |
| Windows / MSVC | PASS | PASS | PASS |
| WebAssembly / Node | PASS | PASS | PASS |

Each trace contains exactly 100,000 `D002_TICK_HASH` records. The CI parity job compared every tick against Linux/GCC/O0 and reported:

`D002_CROSS_PLATFORM=PASS TICKS=100000 TRACES=9 PLATFORMS=3 OPTIMIZATIONS=3`

Independent artifact comparison also found no mismatch in any of the 900,000 recorded tick hashes.

Shared final state hash: `428c40054b203a7a`

Shared replay digest: `70defd8f023a13b2`

## CI jobs

- Linux Release build and headless tests — job `144316634715`, 46/46 CTest pass.
- Windows Release build and tests — job `144316634155`, 46/46 CTest pass.
- WebAssembly Release build — job `144316634753`, build and all three Node replay variants pass.
- D-002 parity comparison — job `144320276088`, success.
- Production Bible consistency — success.
- Fighter art pipeline validation — success.

## Root cause and corrective implementation

The old traces diverged after simulation entered knockback/DI. Runtime libm angle functions produced last-bit differences across toolchains.

The corrective implementation:
1. Adds `src/Core/DeterministicMath.h`, a canonical integer-degree sine lookup reflected across quadrants.
2. Uses that lookup for melee hitbox, trap and projectile launch vectors.
3. Replaces DI's `atan2`/angle/remainder clamp with a dot/cross vector-cone test and the configured fixed rotation vector.
4. Preserves strict floating-point compiler settings: MSVC `/fp:strict`; GCC/Clang `-ffp-contract=off`.
5. Normalizes JSON content line endings before computing the content fingerprint, so CRLF and LF files produce the same semantic hash.

The prior D-002 Q16.16 decision was based on the old constrained-float divergence. Since the replacement constrained-binary64 implementation now passes the full acceptance matrix, the Q16.16 migration is superseded for the current supported target matrix. Reopen it only if new supported targets or expanded replay coverage demonstrate a mismatch.

## Remaining P2 acceptance

Automated G2/D-002 is closed. This evidence does **not** claim that a human movement-feel session occurred. P2 remains ENGINEERING COMPLETE / OWNER PLAYTEST PENDING until two real testers complete and sign the separate movement-feel record.
