# Work Package P1: Complete Game Design and Technical Plan

| Field | Value |
|---|---|
| Purpose | Owner-delegated production-bible decision freeze and first-release scope definition. |
| Status | COMPLETE — engineering defaults confirmed; later-phase and legal/subjective choices explicitly deferred. |
| Owner | Project owner (omarbt2); technical decisions consolidated in the implementing session. |
| Depends on | 24_PRODUCTION_ROADMAP.md, P0 |
| Related | 24, 26, 27 |
| Revision date | 2026-12-03 |
| Open questions | No unresolved P1 decision. Later-phase deferrals remain tracked in 27_DECISION_LOG.md. |

Evidence tags: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, MISSING, BROKEN. Shared constants are defined only in [00_SHARED_CONSTANTS.md](../00_SHARED_CONSTANTS.md) and referenced as [SC-n].

---

## Objective

Freeze a coherent first-release production bible so implementation can proceed without contradictory assumptions. This package defines the scope and decision outcomes; it does not claim that later-phase content has already been built.

## Owner authorization

On 2026-12-03, the project owner explicitly instructed the assistant to complete P1 and P2 rather than leave them open, and delegated the remaining technical/product defaults to the recommended project direction. This written instruction is recorded as authorization for the engineering decisions and phase deferrals in [27_DECISION_LOG.md](../27_DECISION_LOG.md).

The authorization does not grant third-party artwork rights, waive actual human playtesting, or approve subjective visual direction. Those remain explicit gates in the owning phases.

## Frozen first-release scope

- Match format: 1v1, two active fighter slots [SC-2]. Four-player local contention is outside first-release scope and requires a separate owner-approved expansion decision; the current Match implementation has two slots.
- Selectable roster: four distinct fighters for the first release, eight as the long-term roster target [SC-3]. Only Kaelen and Torga are implemented today; P10 must deliver the remaining two.
- Arenas: three first-release competitive arenas; six as the long-term target [SC-4].
- Simulation: fixed 60 Hz integer ticks with a dt-free simulation entry point [SC-1]. Gameplay uses ticks; rendering and presentation stay outside simulation.
- Numeric model: Q16.16 fixed-point is the chosen simulation direction. Constrained-float evidence diverged between Linux/GCC and Windows/MSVC in the 100,000-tick probe, so float determinism must not be claimed. P2 owns the migration and proof [D-002].
- Match state: versioned, fixed-layout, trivially-copyable internal snapshots with validation before restore [D-003]. This is not yet a stable save-game or network wire format; online serialization belongs to P12.
- Input: devices are translated to SDL-free InputFrame values at the simulation boundary.
- Combat: grabs/throws and light move staleness remain part of the gameplay rules.
- AI: first-release tiers are Easy, Standard and Hard. Any later Expert tier has a 12–16 frame minimum reaction floor.
- Content: JSON-authored data with bounded C++ hooks; SDL3 streams for audio.
- Release: ranked is out of the first release; online, backend/vendor choice and transport interoperability are deferred to P12/P13.
- Monetization principle: cosmetic-only; no pay-to-win.

## Explicit deferrals (not unresolved P1 decisions)

| Decision | Disposition | Owning phase / trigger |
|---|---|---|
| Production art method and final art direction (D-004) | Prototype is not approved as production art | P5 visual comparison and owner go/no-go |
| Backend vendor and relay (D-012) | No vendor commitment or recurring-cost dependency now | P12 backend architecture/security/cost spike |
| Native/web netplay interop (D-013) | Separate transport adapters first; interop only after each is stable | P12 |
| Ranked integrity model (D-014) | Explicitly post-launch, not first release | P13 |
| Git LFS/storage (D-020) | Decide after asset sizes and quota are measured | P5 asset inventory |
| Production atlas licensing and approval (D-022) | Current prototype is not cleared for distribution; unlicensed assets must not ship | P5 provenance/license audit and owner art approval |
| Four-player simultaneous matches and ledge contention | Not part of the first-release scope; not currently scheduled | New owner-approved expansion decision and dedicated implementation phase |
| Performance budget on reference hardware | Targets remain targets, not measured results | P14 profiling |

Each disposition has a reason and a phase owner in the Decision Log. None is represented as implemented or approved prematurely.

## Consistency reconciliation

- The old kMaxFighters = 4 statement was misleading: current code defines Match::kFighterCount = 2. SC-2 now states the actual first-release 1v1 capacity; four selectable characters are a separate roster requirement.
- The first-release four-character roster is a target, not a completion claim. Two fighters are currently implemented.
- Three competitive arenas are a first-release target, not a completion claim.
- The 47-clip art target is a P5 production target, not a current verified deliverable.
- Performance numbers remain proposed until P14 measurements.
- Q16.16 is selected because the constrained-float replay matrix diverged; G2 remains blocked until P2 implements and proves the selected numeric model.
- Any prototype asset explicitly marked UNLICENSED is excluded from production distribution until cleared.

## Ordered work completed

1. Reconciled the first-release match format, roster size, arena count and later-phase capacity.
2. Assigned a disposition to every decision D-000 through D-022: confirmed or explicitly deferred with a reason and owning phase.
3. Recorded the project owner's 2026-12-03 delegation instruction as the written approval to freeze recommended engineering defaults and proceed with P2.
4. Updated the single-source constants and the Decision Log to remove contradictory assumptions.
5. Separated implementation evidence from later manual, visual, legal and release gates.

## Tests and evidence

- Automated: tools/check_rebirth_docs.py via the Production Bible consistency CI job.
- The latest source baseline's native CI evidence is recorded in the phase work packages and Actions. A documentation freeze does not supersede code or gameplay acceptance gates.
- No claim of production art clearance, four-player support, four implemented fighters, three completed arenas or measured frame-budget performance is made here.

## Acceptance checklist

- [x] Owner written direction authorizing the recommended P1 decision freeze and P2 continuation is recorded in 27_DECISION_LOG.md.
- [x] Every decision D-000..D-022 has a confirmed or explicit deferred disposition with rationale.
- [x] First-release match capacity is reconciled with the actual two-slot Match implementation.
- [x] Roster and arena targets are clearly separated from implementation completion.
- [x] No unlicensed prototype art or unmeasured performance target is presented as approved/verified.
- [x] Cross-document constants are consolidated in 00_SHARED_CONSTANTS.md.
- [ ] Production Bible consistency CI on the final P1 documentation commit.

## Exit gate

P1 is complete when the final documentation consistency check passes. The P1 freeze does not close P2/G2: fixed-point implementation, 100,000-tick cross-platform parity and the remaining P2 acceptance work are tracked separately. Create the P1 tag only after the final docs CI job is green.

## Rollback / recovery

Revert the P1 documentation commit(s); preserve previous checkpoints; never force-push.

## Next phase dependencies

P2 implementation and G2 proof.
