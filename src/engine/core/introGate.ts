import { COMBAT_CONFIG } from '../combat/config.ts';
import type { IntroBannerState } from './types.ts';

export interface IntroGateConfig {
  readonly readyFrames: number;
  readonly fightFrames: number;
  readonly aiStartupGraceTicks: number;
}

export const DEFAULT_INTRO_GATE_CONFIG: IntroGateConfig = {
  readyFrames: COMBAT_CONFIG.introBannerReadyFrames,
  fightFrames: COMBAT_CONFIG.introBannerFightFrames,
  aiStartupGraceTicks: COMBAT_CONFIG.aiStartupGraceTicks,
};

/**
 * Pure P15 intro banner and AI startup grace state machine.
 * Mirrors Match::update intro gating in src/Gameplay/Match.cpp and src/web/match.ts:
 *   - startupTicks < readyFrames (60)            -> state 0 ("READY...")
 *   - readyFrames <= startupTicks < ready+fight  -> state 1 ("FIGHT!")
 *   - startupTicks >= ready+fight (120)          -> state 2 (live play begins next tick)
 *   - liveTicks in [0, aiStartupGraceTicks)      -> AI grace active (90 ticks)
 */
export class MatchIntroGate {
  readonly config: IntroGateConfig;
  matchStartupTicks = 0;
  introBannerState: IntroBannerState = 0;
  liveTicks = 0;

  constructor(config: IntroGateConfig = DEFAULT_INTRO_GATE_CONFIG) {
    this.config = config;
  }

  reset(): void {
    this.matchStartupTicks = 0;
    this.introBannerState = 0;
    this.liveTicks = 0;
  }

  forceLive(): void {
    this.matchStartupTicks = this.config.readyFrames + this.config.fightFrames;
    this.introBannerState = 2;
  }

  isIntroActive(): boolean {
    return this.introBannerState !== 2;
  }

  isAiGraceActive(liveTicks: number = this.liveTicks): boolean {
    return liveTicks >= 0 && liveTicks < this.config.aiStartupGraceTicks;
  }

  /**
   * Advances one simulation tick.
   * Returns true if the match is live on this tick (simulation should run),
   * or false if the intro banner is still gating simulation.
   */
  step(): boolean {
    if (this.introBannerState !== 2) {
      this.matchStartupTicks += 1;
      if (this.matchStartupTicks < this.config.readyFrames) {
        this.introBannerState = 0;
      } else if (this.matchStartupTicks < this.config.readyFrames + this.config.fightFrames) {
        this.introBannerState = 1;
      } else {
        this.introBannerState = 2;
      }
      return false;
    }

    this.liveTicks += 1;
    return true;
  }
}
