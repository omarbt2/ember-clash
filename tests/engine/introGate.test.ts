import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { COMBAT_CONFIG, MatchIntroGate } from '../../src/engine/index.ts';

describe('Match introduction and AI grace-period invariants (P15 contract)', () => {
  it('starts in READY... (state 0) and gates simulation for the full intro window', () => {
    const gate = new MatchIntroGate();
    assert.equal(gate.isIntroActive(), true);
    assert.equal(gate.introBannerState, 0);
    assert.equal(gate.matchStartupTicks, 0);
    assert.equal(gate.liveTicks, 0);

    // Tick 1 -> still READY...
    assert.equal(gate.step(), false);
    assert.equal(gate.isIntroActive(), true);
    assert.equal(gate.introBannerState, 0);
    assert.equal(gate.matchStartupTicks, 1);
    assert.equal(gate.liveTicks, 0);
  });

  it('transitions READY... -> FIGHT! at 60 ticks and clears intro at 120 ticks', () => {
    const gate = new MatchIntroGate();

    for (let i = 0; i < COMBAT_CONFIG.introBannerReadyFrames; i++) {
      assert.equal(gate.step(), false);
    }
    assert.equal(gate.isIntroActive(), true);
    assert.equal(gate.introBannerState, 1);
    assert.equal(gate.matchStartupTicks, COMBAT_CONFIG.introBannerReadyFrames);

    for (let i = 0; i < COMBAT_CONFIG.introBannerFightFrames; i++) {
      assert.equal(gate.step(), false);
    }
    assert.equal(gate.isIntroActive(), false);
    assert.equal(gate.introBannerState, 2);
    assert.equal(
      gate.matchStartupTicks,
      COMBAT_CONFIG.introBannerReadyFrames + COMBAT_CONFIG.introBannerFightFrames
    );
    assert.equal(gate.liveTicks, 0);

    // Very next tick begins live play and increments liveTicks
    assert.equal(gate.step(), true);
    assert.equal(gate.liveTicks, 1);
  });

  it('enforces the 90-tick AI startup grace window after intro completion', () => {
    const gate = new MatchIntroGate();
    gate.forceLive();
    assert.equal(gate.isIntroActive(), false);
    assert.equal(gate.liveTicks, 0);
    assert.equal(gate.isAiGraceActive(), true);

    for (let i = 0; i < COMBAT_CONFIG.aiStartupGraceTicks - 1; i++) {
      assert.equal(gate.step(), true);
      assert.equal(gate.isAiGraceActive(), true);
    }
    assert.equal(gate.liveTicks, COMBAT_CONFIG.aiStartupGraceTicks - 1);

    // Tick 90 ends AI startup grace
    assert.equal(gate.step(), true);
    assert.equal(gate.liveTicks, COMBAT_CONFIG.aiStartupGraceTicks);
    assert.equal(gate.isAiGraceActive(), false);

    // Reset restores initial READY... state cleanly
    gate.reset();
    assert.equal(gate.isIntroActive(), true);
    assert.equal(gate.introBannerState, 0);
    assert.equal(gate.matchStartupTicks, 0);
    assert.equal(gate.liveTicks, 0);
  });
});
