import { COMBAT_CONFIG } from '../combat/config.ts';
import {
  FighterState,
  type CombatIntent,
  type DifficultyName,
  type FighterInputFrame,
  type PlayerIntent,
} from '../core/types.ts';
import type { Arena } from '../arenas/arena.ts';
import type { Fighter } from '../fighters/fighter.ts';
import { AI_DIFFICULTIES, AI_RANGES, type AiDifficultyConfig } from './config.ts';
import { Xorshift32 } from './rng.ts';
import { AiState } from './types.ts';

/**
 * Authoritative headless AI Controller.
 * Uses deterministic Xorshift32 RNG, respects P15 startup grace and cooldowns,
 * obeys exact human movement/combat rules, navigates one-way platforms, and
 * fixes the C++ AiController.cpp inverted recovery-jump bug.
 */
export class AiController {
  private difficulty: AiDifficultyConfig;
  private rng: Xorshift32;
  private _state: AiState = AiState.Idle;
  private stateTicks = 0;
  private lastAttackTick = -1000;
  private skipGrace = false;

  constructor(difficulty: DifficultyName | AiDifficultyConfig = 'standard') {
    this.difficulty =
      typeof difficulty === 'string' ? { ...AI_DIFFICULTIES[difficulty] } : { ...difficulty };
    this.rng = new Xorshift32(this.difficulty.seed);
  }

  get state(): AiState {
    return this._state;
  }

  get config(): Readonly<AiDifficultyConfig> {
    return this.difficulty;
  }

  setDifficulty(difficulty: DifficultyName | AiDifficultyConfig): void {
    this.difficulty =
      typeof difficulty === 'string' ? { ...AI_DIFFICULTIES[difficulty] } : { ...difficulty };
    this.reset();
  }

  setSkipGraceForTest(skip: boolean): void {
    this.skipGrace = skip;
  }

  reset(): void {
    this.rng.reset(this.difficulty.seed);
    this._state = AiState.Idle;
    this.stateTicks = 0;
    this.lastAttackTick = -1000;
  }

  private randPercent(): number {
    return this.rng.nextPercent();
  }

  private enterState(next: AiState): void {
    this._state = next;
    this.stateTicks = 0;
  }

  private static bodyCenterDistance(a: Fighter, b: Fighter): number {
    const ax = a.body.x + a.body.w * 0.5;
    const ay = a.body.y + a.body.h * 0.5;
    const bx = b.body.x + b.body.w * 0.5;
    const by = b.body.y + b.body.h * 0.5;
    return Math.hypot(ax - bx, ay - by);
  }

  private static horizontalGap(a: Fighter, b: Fighter): number {
    if (a.body.x + a.body.w < b.body.x) {
      return b.body.x - (a.body.x + a.body.w);
    }
    if (b.body.x + b.body.w < a.body.x) {
      return a.body.x - (b.body.x + b.body.w);
    }
    return 0;
  }

  private static verticalOverlapClose(a: Fighter, b: Fighter): boolean {
    const ay = a.body.y + a.body.h * 0.5;
    const by = b.body.y + b.body.h * 0.5;
    return Math.abs(ay - by) <= 48;
  }

  private static inJabRange(self: Fighter, opp: Fighter): boolean {
    // Jab hitbox sits at local x=[12..44] on a 48px body, so it connects on close overlap
    return (
      AiController.horizontalGap(self, opp) <= 0 &&
      AiController.verticalOverlapClose(self, opp)
    );
  }

  private static inFtiltRange(self: Fighter, opp: Fighter): boolean {
    // ForwardTilt hitbox extends 18px past the 48px body edge (local x=[24..66])
    return (
      AiController.horizontalGap(self, opp) <= Math.min(AI_RANGES.ftiltRangePx, 16) &&
      AiController.verticalOverlapClose(self, opp)
    );
  }

  private static inNairRange(self: Fighter, opp: Fighter): boolean {
    if (!self.grounded) {
      return AiController.bodyCenterDistance(self, opp) <= Math.min(AI_RANGES.nairRangePx, 58);
    }
    return false;
  }

  private static needsRecovery(self: Fighter, arena: Arena): boolean {
    const pos = arena.classifyStagePosition(self.body, self.jumpsRemaining);
    return !self.grounded && pos.offStage;
  }

  decide(self: Fighter, opp: Fighter, arena: Arena, liveTicks: number): FighterInputFrame {
    const motion: PlayerIntent = {
      moveLeft: false,
      moveRight: false,
      jumpPressed: false,
      jumpHeld: false,
      fastFallHeld: false,
      downPressed: false,
      techPressed: false,
    };
    const combat: CombatIntent = {
      jabPressed: false,
      ftiltPressed: false,
      nairPressed: false,
    };

    // P15 post-FIGHT startup grace
    if (!this.skipGrace && liveTicks >= 0 && liveTicks < COMBAT_CONFIG.aiStartupGraceTicks) {
      const preState = this._state;
      const preTicks = this.stateTicks;
      const preLast = this.lastAttackTick;
      this.tickCurrentState(self, opp, arena, liveTicks, motion, combat);
      this.stateTicks += 1;
      if (this._state === AiState.Attack && preState !== AiState.Attack) {
        this._state = preState;
        this.stateTicks = preTicks;
        this.lastAttackTick = preLast;
      }
      return {
        motion: {
          moveLeft: false,
          moveRight: false,
          jumpPressed: false,
          jumpHeld: false,
          fastFallHeld: false,
          downPressed: false,
          techPressed: false,
        },
        combat: { jabPressed: false, ftiltPressed: false, nairPressed: false },
      };
    }

    // Attempt survival DI & ground tech when launched/tumbling (scaled by difficulty)
    if (self.state === FighterState.Hitstun) {
      const main = arena.mainFloor;
      if (main) {
        const stageCx = main.aabb.x + main.aabb.w * 0.5;
        const myCx = self.body.x + self.body.w * 0.5;
        if (myCx < stageCx) motion.moveRight = true;
        else if (myCx > stageCx) motion.moveLeft = true;
        motion.jumpHeld = true;
      }
      if (self.velocity.y > 2 && this.randPercent() < this.difficulty.recoveryPriority) {
        motion.techPressed = true;
      }
      this.stateTicks += 1;
      return { motion, combat };
    }

    this.tickCurrentState(self, opp, arena, liveTicks, motion, combat);
    this.stateTicks += 1;
    return { motion, combat };
  }

  private tickCurrentState(
    self: Fighter,
    opp: Fighter,
    arena: Arena,
    liveTicks: number,
    m: PlayerIntent,
    c: CombatIntent
  ): void {
    switch (this._state) {
      case AiState.Idle:
        this.tickIdle(self, arena);
        break;
      case AiState.Approach:
        this.tickApproach(self, opp, arena, liveTicks, m, c);
        break;
      case AiState.Attack:
        this.tickAttack(self, opp, arena, m);
        break;
      case AiState.Retreat:
        this.tickRetreat(self, opp, arena, m);
        break;
      case AiState.Recover:
        this.tickRecover(self, arena, m);
        break;
      case AiState.Defend:
        this.tickDefend(self, opp, arena, m);
        break;
    }
  }

  private tickIdle(self: Fighter, arena: Arena): void {
    if (AiController.needsRecovery(self, arena)) {
      this.enterState(AiState.Recover);
      return;
    }
    if (this.stateTicks >= this.difficulty.reactionDelayTicks) {
      if (self.damagePercent >= this.difficulty.defensiveThresholdPercent) {
        this.enterState(AiState.Retreat);
      } else {
        this.enterState(AiState.Approach);
      }
    }
  }

  private tickApproach(
    self: Fighter,
    opp: Fighter,
    arena: Arena,
    liveTicks: number,
    m: PlayerIntent,
    c: CombatIntent
  ): void {
    if (AiController.needsRecovery(self, arena)) {
      this.enterState(AiState.Recover);
      return;
    }
    if (self.damagePercent >= this.difficulty.defensiveThresholdPercent) {
      this.enterState(AiState.Retreat);
      return;
    }
    if (opp.state === FighterState.Attacking && AiController.inFtiltRange(self, opp)) {
      this.enterState(AiState.Defend);
      return;
    }

    const inCooldown = liveTicks - this.lastAttackTick < COMBAT_CONFIG.aiAttackCooldownTicks;
    if (!inCooldown && !opp.dead) {
      if (AiController.inJabRange(self, opp) && self.grounded) {
        if (this.randPercent() < this.difficulty.attackFrequency) {
          c.jabPressed = true;
          this.lastAttackTick = liveTicks;
          this.enterState(AiState.Attack);
          return;
        }
      } else if (AiController.inFtiltRange(self, opp) && self.grounded) {
        if (this.randPercent() < this.difficulty.attackFrequency) {
          c.ftiltPressed = true;
          this.lastAttackTick = liveTicks;
          this.enterState(AiState.Attack);
          return;
        }
      } else if (AiController.inNairRange(self, opp)) {
        if (this.randPercent() < this.difficulty.attackFrequency) {
          c.nairPressed = true;
          this.lastAttackTick = liveTicks;
          this.enterState(AiState.Attack);
          return;
        }
      }
    }

    // Do not chase dead/off-stage opponents off the cliff edge blindly
    const main = arena.mainFloor;
    const myCx = self.body.x + self.body.w * 0.5;
    const oppCx = opp.body.x + opp.body.w * 0.5;
    const myFeetY = self.body.y + self.body.h;
    const oppFeetY = opp.body.y + opp.body.h;

    let targetX = opp.dead && main ? main.aabb.x + main.aabb.w * 0.5 : oppCx;
    if (main) {
      // Keep approach target safely within the main stage margins so AI avoids self-destructing
      const safeMin = main.aabb.x + 28;
      const safeMax = main.aabb.x + main.aabb.w - 28;
      targetX = Math.max(safeMin, Math.min(safeMax, targetX));
    }

    if (myCx < targetX - 6) m.moveRight = true;
    else if (myCx > targetX + 6) m.moveLeft = true;

    // Platform navigation:
    // 1) If standing on an elevated one-way platform and opponent is below, intentionally drop through
    if (self.grounded && self.onOneWayPlatform && oppFeetY > myFeetY + 40) {
      m.downPressed = true;
      return;
    }

    // 2) If opponent is significantly higher (e.g., on an elevated platform), jump up to contest
    if (self.grounded && oppFeetY < myFeetY - 40) {
      if (Math.abs(myCx - oppCx) < 260 && this.randPercent() < Math.max(45, this.difficulty.jumpAggression)) {
        m.jumpPressed = true;
        m.jumpHeld = true;
      }
    } else if (!self.grounded && self.jumpsRemaining > 0 && oppFeetY < myFeetY - 60 && self.velocity.y >= 0) {
      if (this.randPercent() < this.difficulty.jumpAggression) {
        m.jumpPressed = true;
        m.jumpHeld = true;
      }
    }
  }

  private tickAttack(self: Fighter, opp: Fighter, arena: Arena, m: PlayerIntent): void {
    if (self.state === FighterState.Attacking) return;
    if (AiController.needsRecovery(self, arena)) {
      this.enterState(AiState.Recover);
      return;
    }
    if (AiController.inJabRange(self, opp) && self.grounded) {
      if (this.randPercent() < 50) {
        this.enterState(AiState.Retreat);
        return;
      }
    }
    this.enterState(AiState.Idle);
    m.moveLeft = false;
    m.moveRight = false;
  }

  private tickRetreat(self: Fighter, opp: Fighter, arena: Arena, m: PlayerIntent): void {
    if (AiController.needsRecovery(self, arena)) {
      this.enterState(AiState.Recover);
      return;
    }
    const myCx = self.body.x + self.body.w * 0.5;
    const oppCx = opp.body.x + opp.body.w * 0.5;
    if (myCx < oppCx) m.moveLeft = true;
    else m.moveRight = true;

    // Guard against retreating off the stage ledge
    const main = arena.mainFloor;
    if (main) {
      const safeLeft = main.aabb.x + 64;
      const safeRight = main.aabb.x + main.aabb.w - 64;
      if ((m.moveLeft && myCx <= safeLeft) || (m.moveRight && myCx >= safeRight)) {
        m.moveLeft = false;
        m.moveRight = false;
      }
    }

    if (this.stateTicks >= AI_RANGES.retreatDurationTicks) {
      this.enterState(AiState.Idle);
    }
  }

  private tickRecover(self: Fighter, arena: Arena, m: PlayerIntent): void {
    if (self.grounded) {
      this.enterState(AiState.Idle);
      return;
    }

    const pos = arena.classifyStagePosition(self.body, self.jumpsRemaining);
    const main = arena.mainFloor;
    if (!main) return;

    const myCx = self.body.x + self.body.w * 0.5;
    const myFeetY = self.body.y + self.body.h;

    // Aim cleanly inside the nearest recoverable stage surface (inset from ledge so fighter lands on top)
    let targetX = main.aabb.x + main.aabb.w * 0.5;
    let targetTopY = main.aabb.y;

    if (pos.leftOfStage) {
      targetX = main.aabb.x + 44;
    } else if (pos.rightOfStage) {
      targetX = main.aabb.x + main.aabb.w - 44;
    } else if (pos.nearestPlatform) {
      targetX = Math.max(
        pos.nearestPlatform.aabb.x + 24,
        Math.min(pos.nearestPlatform.aabb.x + pos.nearestPlatform.aabb.w - 24, myCx)
      );
      targetTopY = pos.nearestPlatform.aabb.y;
    }

    // Horizontal steering strictly toward safe stage interior
    if (myCx < targetX - 4) {
      m.moveRight = true;
    } else if (myCx > targetX + 4) {
      m.moveLeft = true;
    }

    // Never fast-fall while recovering off-stage
    m.fastFallHeld = false;

    // Hold jump during ascent to get full jump height (never accidentally short-hop recovery!)
    if (self.velocity.y < 0) {
      m.jumpHeld = true;
    }

    // Fixed recovery jump condition (resolves C++ AiController.cpp inverted dy bug):
    // Jump when BELOW or descending toward the target platform surface and still possessing jumps.
    // Note: In screen coordinates, Y increases downward, so myFeetY > targetTopY means BELOW the platform.
    const belowOrNearLedge = myFeetY >= targetTopY - 24;
    const descendingOrStalled = self.velocity.y >= 0.5;
    const desperatelyLow = myFeetY > targetTopY + 12 && self.velocity.y >= -1.0;

    if (
      self.jumpsRemaining > 0 &&
      ((belowOrNearLedge && descendingOrStalled) || desperatelyLow)
    ) {
      if (this.randPercent() < this.difficulty.recoveryPriority || desperatelyLow) {
        m.jumpPressed = true;
        m.jumpHeld = true;
      }
    }

    // If back safely above stage interior and descending cleanly toward main floor, resume combat
    if (pos.aboveStage && !pos.offStage && myFeetY < main.aabb.y - 10) {
      this.enterState(AiState.Approach);
    }
  }

  private tickDefend(self: Fighter, opp: Fighter, arena: Arena, m: PlayerIntent): void {
    if (AiController.needsRecovery(self, arena)) {
      this.enterState(AiState.Recover);
      return;
    }
    if (opp.state !== FighterState.Attacking) {
      this.enterState(AiState.Idle);
      return;
    }

    const myCx = self.body.x + self.body.w * 0.5;
    const oppCx = opp.body.x + opp.body.w * 0.5;
    if (myCx < oppCx) m.moveLeft = true;
    else if (myCx > oppCx) m.moveRight = true;

    const main = arena.mainFloor;
    if (main) {
      if (
        (m.moveLeft && myCx <= main.aabb.x + 56) ||
        (m.moveRight && myCx >= main.aabb.x + main.aabb.w - 56)
      ) {
        m.moveLeft = false;
        m.moveRight = false;
      }
    }

    if (this.stateTicks >= AI_RANGES.defendDurationTicks) {
      this.enterState(AiState.Idle);
    }
  }
}
