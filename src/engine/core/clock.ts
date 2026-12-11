import { SIMULATION_CONFIG } from './config.ts';

export interface FixedStepClockConfig {
  readonly targetFps: number;
  readonly fixedStepSeconds: number;
  readonly maxDeltaSeconds: number;
  readonly maxSimTicksPerFrame: number;
}

/**
 * Deterministic fixed-timestep accumulator matching src/Core/Time.cpp
 * and the 60 Hz P17 contract (fixedStepSeconds = 1 / 60).
 */
export class FixedStepClock {
  readonly config: FixedStepClockConfig;
  private accumulator = 0;
  private lastDeltaSeconds = 0;

  constructor(config: FixedStepClockConfig = SIMULATION_CONFIG) {
    this.config = config;
  }

  get fixedStepSeconds(): number {
    return this.config.fixedStepSeconds;
  }

  get targetFps(): number {
    return this.config.targetFps;
  }

  get deltaSeconds(): number {
    return this.lastDeltaSeconds;
  }

  get pendingAccumulator(): number {
    return this.accumulator;
  }

  reset(): void {
    this.accumulator = 0;
    this.lastDeltaSeconds = 0;
  }

  /**
   * Advances the accumulator by rawDeltaSeconds (clamped to [0, maxDeltaSeconds])
   * and invokes onTick once per fixed simulation step, capped at maxSimTicksPerFrame.
   * Returns the exact number of fixed ticks executed.
   */
  advance(rawDeltaSeconds: number, onTick: (fixedDt: number) => void): number {
    const safeRaw = Number.isFinite(rawDeltaSeconds) ? Math.max(0, rawDeltaSeconds) : 0;
    const clamped = Math.min(safeRaw, this.config.maxDeltaSeconds);
    this.lastDeltaSeconds = clamped;
    this.accumulator += clamped;

    let ticks = 0;
    while (
      this.accumulator >= this.config.fixedStepSeconds &&
      ticks < this.config.maxSimTicksPerFrame
    ) {
      onTick(this.config.fixedStepSeconds);
      this.accumulator -= this.config.fixedStepSeconds;
      ticks += 1;
    }

    if (ticks >= this.config.maxSimTicksPerFrame) {
      this.accumulator = 0;
    }

    return ticks;
  }
}
