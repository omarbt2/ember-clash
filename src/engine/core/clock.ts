import { SIMULATION_CONFIG } from './config.ts';

export interface FixedStepClockConfig {
  readonly targetFps: number;
  readonly fixedStepSeconds: number;
  readonly maxDeltaSeconds: number;
  readonly maxSimTicksPerFrame: number;
  /** Optional tolerance (seconds) to absorb ~60 Hz rAF VSync jitter into 1:1 ticks without long-term drift. */
  readonly vsyncSnapToleranceSeconds?: number;
}

/**
 * Deterministic fixed-timestep accumulator matching src/Core/Time.cpp
 * and the 60 Hz P17 contract (fixedStepSeconds = 1 / 60).
 */
export class FixedStepClock {
  readonly config: FixedStepClockConfig;
  private accumulator = 0;
  private lastRawDeltaSeconds = 0;
  private lastDeltaSeconds = 0;
  private lastWasClamped = false;
  private lastDroppedAccumulator = false;
  private lastClampedExcessSeconds = 0;
  private lastDroppedAccumulatorSeconds = 0;
  private lastSkippedSimTicks = 0;
  private lastVsyncSnapped = false;
  private consecutiveSingleTick60HzFrames = 0;

  constructor(config: FixedStepClockConfig = SIMULATION_CONFIG) {
    this.config = config;
  }

  get fixedStepSeconds(): number {
    return this.config.fixedStepSeconds;
  }

  get targetFps(): number {
    return this.config.targetFps;
  }

  get rawDeltaSeconds(): number {
    return this.lastRawDeltaSeconds;
  }

  get deltaSeconds(): number {
    return this.lastDeltaSeconds;
  }

  get pendingAccumulator(): number {
    return this.accumulator;
  }

  get wasLastDeltaClamped(): boolean {
    return this.lastWasClamped;
  }

  get droppedAccumulatorOnLastAdvance(): boolean {
    return this.lastDroppedAccumulator;
  }

  get clampedExcessSecondsOnLastAdvance(): number {
    return this.lastClampedExcessSeconds;
  }

  get droppedAccumulatorSecondsOnLastAdvance(): number {
    return this.lastDroppedAccumulatorSeconds;
  }

  get droppedSimulationSecondsOnLastAdvance(): number {
    return this.lastClampedExcessSeconds + this.lastDroppedAccumulatorSeconds;
  }

  get skippedSimTicksOnLastAdvance(): number {
    return this.lastSkippedSimTicks;
  }

  get vsyncSnappedOnLastAdvance(): boolean {
    return this.lastVsyncSnapped;
  }

  get interpolationAlpha(): number {
    const raw = this.accumulator / this.config.fixedStepSeconds;
    if (raw <= 0) return 0;
    if (raw >= 1) return 1;
    return raw;
  }

  /**
   * True when recent frames have been pacing smoothly at ~60 Hz (1 sim tick per frame).
   * Allows rendering at alpha = 1.0 (latest step, zero interpolation lag) on true 60 Hz displays,
   * while high-Hz displays (e.g. 120/144/240 Hz) use fractional interpolationAlpha.
   */
  get isVsyncLocked60Hz(): boolean {
    return this.consecutiveSingleTick60HzFrames >= 4;
  }

  reset(): void {
    this.accumulator = 0;
    this.lastRawDeltaSeconds = 0;
    this.lastDeltaSeconds = 0;
    this.lastWasClamped = false;
    this.lastDroppedAccumulator = false;
    this.lastClampedExcessSeconds = 0;
    this.lastDroppedAccumulatorSeconds = 0;
    this.lastSkippedSimTicks = 0;
    this.lastVsyncSnapped = false;
    this.consecutiveSingleTick60HzFrames = 0;
  }

  /**
   * Advances the accumulator by rawDeltaSeconds (clamped to [0, maxDeltaSeconds])
   * and invokes onTick once per fixed simulation step, capped at maxSimTicksPerFrame.
   * Returns the exact number of fixed ticks executed.
   */
  advance(rawDeltaSeconds: number, onTick: (fixedDt: number) => void): number {
    const safeRaw = Number.isFinite(rawDeltaSeconds) ? Math.max(0, rawDeltaSeconds) : 0;
    const clamped = Math.min(safeRaw, this.config.maxDeltaSeconds);
    this.lastRawDeltaSeconds = safeRaw;
    this.lastWasClamped = safeRaw > this.config.maxDeltaSeconds;
    this.lastClampedExcessSeconds = this.lastWasClamped
      ? safeRaw - this.config.maxDeltaSeconds
      : 0;
    this.lastDroppedAccumulator = false;
    this.lastDroppedAccumulatorSeconds = 0;
    this.lastSkippedSimTicks = 0;
    this.lastVsyncSnapped = false;
    this.lastDeltaSeconds = clamped;
    this.accumulator += clamped;

    const fixedStep = this.config.fixedStepSeconds;
    const snapTol = this.config.vsyncSnapToleranceSeconds ?? 0;

    let ticks = 0;
    while (
      this.accumulator >= fixedStep &&
      ticks < this.config.maxSimTicksPerFrame
    ) {
      onTick(fixedStep);
      this.accumulator -= fixedStep;
      ticks += 1;
    }

    // Absorb minor 60 Hz browser rAF VSync jitter (e.g. 16.3ms / 17.0ms alternating)
    // only when rawDeltaSeconds itself is near 60 Hz so 120/144 Hz sub-stepping is untouched.
    if (
      snapTol > 0 &&
      ticks === 0 &&
      Math.abs(safeRaw - fixedStep) <= snapTol &&
      this.accumulator >= fixedStep - snapTol
    ) {
      onTick(fixedStep);
      this.accumulator = Math.max(0, this.accumulator - fixedStep);
      ticks += 1;
      this.lastVsyncSnapped = true;
    }

    if (ticks >= this.config.maxSimTicksPerFrame) {
      // Ignore tiny IEEE-754 float remainder (e.g. 1/15 - 4*(1/60) ~= 1.38e-17)
      if (this.accumulator > 1e-6) {
        this.lastDroppedAccumulator = true;
        this.lastDroppedAccumulatorSeconds = this.accumulator;
      }
      this.accumulator = 0;
    }

    const totalDroppedSec =
      this.lastClampedExcessSeconds + this.lastDroppedAccumulatorSeconds;
    if (totalDroppedSec > 1e-6) {
      this.lastSkippedSimTicks = Math.floor((totalDroppedSec + 1e-9) / fixedStep);
    }

    if (ticks === 1 && Math.abs(safeRaw - fixedStep) <= Math.max(0.0025, snapTol * 2)) {
      this.consecutiveSingleTick60HzFrames = Math.min(60, this.consecutiveSingleTick60HzFrames + 1);
    } else {
      this.consecutiveSingleTick60HzFrames = 0;
    }

    return ticks;
  }
}
