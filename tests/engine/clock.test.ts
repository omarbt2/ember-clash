import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FixedStepClock, SIMULATION_CONFIG } from '../../src/engine/index.ts';

describe('Fixed 60 Hz simulation timing invariants (P17 contract)', () => {
  it('pins targetFps to 60 Hz and fixedStepSeconds to 1 / 60', () => {
    const clock = new FixedStepClock();
    assert.equal(SIMULATION_CONFIG.targetFps, 60);
    assert.equal(clock.targetFps, 60);
    assert.ok(Math.abs(clock.fixedStepSeconds - 1 / 60) < 1e-12);
    assert.ok(Math.abs(SIMULATION_CONFIG.maxDeltaSeconds - 1 / 15) < 1e-12);
    assert.equal(SIMULATION_CONFIG.maxSimTicksPerFrame, 4);
    assert.ok(SIMULATION_CONFIG.matchZoom > 1.0);
  });

  it('accumulates sub-frame deltas and steps exactly once per 1/60s', () => {
    const clock = new FixedStepClock();
    const dts: number[] = [];

    const first = clock.advance(1 / 120, (dt) => dts.push(dt));
    assert.equal(first, 0);
    assert.equal(dts.length, 0);

    const second = clock.advance(1 / 120, (dt) => dts.push(dt));
    assert.equal(second, 1);
    assert.equal(dts.length, 1);
    assert.ok(Math.abs(dts[0] - 1 / 60) < 1e-12);
  });

  it('clamps large delta spikes to maxDeltaSeconds and caps ticks per frame', () => {
    const clock = new FixedStepClock();
    let ticks = 0;

    // 1.0s stall -> clamped to 1/15s -> at most 4 ticks, leftover accumulator cleared
    const ran = clock.advance(1.0, () => {
      ticks += 1;
    });
    assert.equal(ran, ticks);
    assert.ok(ran >= 3 && ran <= SIMULATION_CONFIG.maxSimTicksPerFrame);
    assert.ok(Math.abs(clock.deltaSeconds - SIMULATION_CONFIG.maxDeltaSeconds) < 1e-12);
    if (ran === SIMULATION_CONFIG.maxSimTicksPerFrame) {
      assert.equal(clock.pendingAccumulator, 0);
    }
  });

  it('handles negative, NaN, and Infinity deltas safely without throwing', () => {
    const clock = new FixedStepClock();
    let ticks = 0;

    assert.equal(clock.advance(-0.5, () => ticks++), 0);
    assert.equal(clock.deltaSeconds, 0);
    assert.equal(clock.advance(Number.NaN, () => ticks++), 0);
    assert.equal(Number.isFinite(clock.deltaSeconds), true);
    assert.equal(clock.advance(Number.POSITIVE_INFINITY, () => ticks++), 0);
    assert.equal(ticks, 0);
  });
});
