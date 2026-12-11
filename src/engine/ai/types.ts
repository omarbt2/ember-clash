import type { FighterInputFrame } from '../core/types.ts';
import type { ArenaSnapshot } from '../arenas/types.ts';
import type { FighterSnapshot } from '../fighters/types.ts';

export enum AiState {
  Idle = 0,
  Approach = 1,
  Attack = 2,
  Retreat = 3,
  Recover = 4,
  Defend = 5,
}

export interface IAiController {
  readonly state: AiState;
  reset(): void;
  decide(
    self: FighterSnapshot,
    opp: FighterSnapshot,
    arena: ArenaSnapshot,
    liveTicks: number
  ): FighterInputFrame;
}
