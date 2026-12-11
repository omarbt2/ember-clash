/**
 * Deterministic 32-bit Xorshift PRNG matching src/Gameplay/AiController.cpp
 * and src/web/ai.ts. Two instances with the same non-zero seed produce
 * bit-identical sequences across runs.
 */
export class Xorshift32 {
  private state: number;

  constructor(seed: number) {
    const normalized = seed >>> 0;
    this.state = normalized === 0 ? 1 : normalized;
  }

  get currentState(): number {
    return this.state >>> 0;
  }

  reset(seed: number): void {
    const normalized = seed >>> 0;
    this.state = normalized === 0 ? 1 : normalized;
  }

  nextUint32(): number {
    let x = this.state >>> 0;
    x ^= (x << 13) >>> 0;
    x ^= x >>> 17;
    x ^= (x << 5) >>> 0;
    this.state = x >>> 0;
    return this.state;
  }

  nextPercent(): number {
    return this.nextUint32() % 100;
  }
}
