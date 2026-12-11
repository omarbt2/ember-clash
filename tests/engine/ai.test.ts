import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AI_DIFFICULTIES, AI_RANGES, Xorshift32 } from '../../src/engine/index.ts';

describe('AI configuration and deterministic Xorshift32 RNG invariants', () => {
  it('matches verified AiConfig.h difficulty presets and ranges verbatim', () => {
    assert.deepEqual(AI_DIFFICULTIES.easy, {
      reactionDelayTicks: 70,
      attackFrequency: 35,
      recoveryPriority: 50,
      defensiveThresholdPercent: 100,
      jumpAggression: 20,
      seed: 0xe45e,
    });
    assert.deepEqual(AI_DIFFICULTIES.standard, {
      reactionDelayTicks: 40,
      attackFrequency: 60,
      recoveryPriority: 80,
      defensiveThresholdPercent: 90,
      jumpAggression: 35,
      seed: 0xc1a5,
    });
    assert.deepEqual(AI_DIFFICULTIES.hard, {
      reactionDelayTicks: 18,
      attackFrequency: 85,
      recoveryPriority: 95,
      defensiveThresholdPercent: 70,
      jumpAggression: 55,
      seed: 0xb0b5,
    });

    assert.equal(AI_RANGES.jabRangePx, 60.0);
    assert.equal(AI_RANGES.ftiltRangePx, 90.0);
    assert.equal(AI_RANGES.nairRangePx, 70.0);
    assert.equal(AI_RANGES.retreatDurationTicks, 60);
    assert.equal(AI_RANGES.defendDurationTicks, 30);
  });

  it('maintains monotonic difficulty tier progression', () => {
    assert.ok(AI_DIFFICULTIES.hard.reactionDelayTicks < AI_DIFFICULTIES.standard.reactionDelayTicks);
    assert.ok(AI_DIFFICULTIES.standard.reactionDelayTicks < AI_DIFFICULTIES.easy.reactionDelayTicks);
    assert.ok(AI_DIFFICULTIES.easy.attackFrequency < AI_DIFFICULTIES.standard.attackFrequency);
    assert.ok(AI_DIFFICULTIES.standard.attackFrequency < AI_DIFFICULTIES.hard.attackFrequency);
    assert.ok(AI_DIFFICULTIES.easy.recoveryPriority < AI_DIFFICULTIES.standard.recoveryPriority);
    assert.ok(AI_DIFFICULTIES.standard.recoveryPriority < AI_DIFFICULTIES.hard.recoveryPriority);
  });

  it('produces bit-identical deterministic sequences for identical seeds and diverges for distinct seeds', () => {
    const a = new Xorshift32(AI_DIFFICULTIES.standard.seed);
    const b = new Xorshift32(AI_DIFFICULTIES.standard.seed);
    const c = new Xorshift32(AI_DIFFICULTIES.hard.seed);

    const seqA: number[] = [];
    const seqB: number[] = [];
    const seqC: number[] = [];
    for (let i = 0; i < 256; i++) {
      const va = a.nextUint32();
      const vb = b.nextUint32();
      const vc = c.nextUint32();
      seqA.push(va);
      seqB.push(vb);
      seqC.push(vc);
      assert.ok(va >= 0 && va <= 0xffffffff);
    }

    assert.deepEqual(seqA, seqB);
    assert.notDeepEqual(seqA, seqC);

    // Reset must reproduce the exact same opening sequence
    a.reset(AI_DIFFICULTIES.standard.seed);
    assert.equal(a.nextUint32(), seqA[0]);
    assert.equal(a.nextUint32(), seqA[1]);
  });

  it('keeps nextPercent() strictly within [0, 99]', () => {
    const rng = new Xorshift32(AI_DIFFICULTIES.easy.seed);
    for (let i = 0; i < 500; i++) {
      const pct = rng.nextPercent();
      assert.ok(Number.isInteger(pct) && pct >= 0 && pct <= 99);
    }
  });
});
