import { AI_DIFFICULTIES, AI_RANGES, AiDifficultyConfig, COMBAT } from './config';
import { CombatIntent, DifficultyName, FighterState, PlayerIntent } from './types';
import type { Arena } from './arena';
import type { Fighter } from './fighter';

enum AiState {
  Idle = 0,
  Approach = 1,
  Attack = 2,
  Retreat = 3,
  Recover = 4,
  Defend = 5,
}

export class AiController {
  private difficulty: AiDifficultyConfig;
  private rng: number;
  private state: AiState = AiState.Idle;
  private stateTicks = 0;
  private lastAttackTick = -1000;

  constructor(difficultyName: DifficultyName = 'standard') {
    this.difficulty = { ...AI_DIFFICULTIES[difficultyName] };
    this.rng = this.difficulty.seed >>> 0;
  }

  setDifficulty(difficultyName: DifficultyName): void {
    this.difficulty = { ...AI_DIFFICULTIES[difficultyName] };
    this.reset();
  }

  reset(): void {
    this.rng = this.difficulty.seed >>> 0;
    this.state = AiState.Idle;
    this.stateTicks = 0;
    this.lastAttackTick = -1000;
  }

  private nextRand(): number {
    let x = this.rng >>> 0;
    x ^= (x << 13) >>> 0;
    x ^= x >>> 17;
    x ^= (x << 5) >>> 0;
    this.rng = x >>> 0;
    return this.rng;
  }

  private randPercent(): number {
    return this.nextRand() % 100;
  }

  private enterState(next: AiState): void {
    this.state = next;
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

  private static inJabRange(self: Fighter, opp: Fighter): boolean {
    return AiController.horizontalGap(self, opp) <= AI_RANGES.jabRangePx;
  }

  private static inFtiltRange(self: Fighter, opp: Fighter): boolean {
    return AiController.horizontalGap(self, opp) <= AI_RANGES.ftiltRangePx;
  }

  private static inNairRange(self: Fighter, opp: Fighter): boolean {
    if (!opp.grounded && !self.grounded) {
      return AiController.bodyCenterDistance(self, opp) <= AI_RANGES.nairRangePx;
    }
    return false;
  }

  private static isOffStage(self: Fighter, arena: Arena): boolean {
    if (self.body.y > arena.deathZoneY) return true;
    const main = arena.platforms[0];
    if (!main) return false;
    const leftEdge = main.aabb.x;
    const rightEdge = main.aabb.x + main.aabb.w;
    if (!self.grounded && (self.body.x + self.body.w > rightEdge || self.body.x < leftEdge)) {
      return true;
    }
    return false;
  }

  decide(
    self: Fighter,
    opp: Fighter,
    arena: Arena,
    liveTicks: number
  ): { motion: PlayerIntent; combat: CombatIntent } {
    const motion: PlayerIntent = {
      moveLeft: false,
      moveRight: false,
      jumpPressed: false,
      fastFallHeld: false,
    };
    const combat: CombatIntent = {
      jabPressed: false,
      ftiltPressed: false,
      nairPressed: false,
    };

    // P15 post-FIGHT startup grace
    if (liveTicks >= 0 && liveTicks < COMBAT.aiStartupGraceTicks) {
      const preState = this.state;
      const preTicks = this.stateTicks;
      const preLast = this.lastAttackTick;
      this.tickCurrentState(self, opp, arena, liveTicks, motion, combat);
      this.stateTicks += 1;
      if (this.state === AiState.Attack && preState !== AiState.Attack) {
        this.state = preState;
        this.stateTicks = preTicks;
        this.lastAttackTick = preLast;
      }
      return {
        motion: { moveLeft: false, moveRight: false, jumpPressed: false, fastFallHeld: false },
        combat: { jabPressed: false, ftiltPressed: false, nairPressed: false },
      };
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
    switch (this.state) {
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
    if (AiController.isOffStage(self, arena)) {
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
    if (AiController.isOffStage(self, arena)) {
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

    const inCooldown = liveTicks - this.lastAttackTick < COMBAT.aiAttackCooldownTicks;
    if (!inCooldown) {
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

    const myCx = self.body.x + self.body.w * 0.5;
    const oppCx = opp.body.x + opp.body.w * 0.5;
    const myCy = self.body.y + self.body.h * 0.5;
    const oppCy = opp.body.y + opp.body.h * 0.5;

    if (myCx < oppCx) m.moveRight = true;
    else if (myCx > oppCx) m.moveLeft = true;

    if (self.grounded && oppCy < myCy - 16 && this.randPercent() < this.difficulty.jumpAggression) {
      m.jumpPressed = true;
    }
  }

  private tickAttack(self: Fighter, opp: Fighter, arena: Arena, m: PlayerIntent): void {
    if (self.state === FighterState.Attacking) return;
    if (AiController.isOffStage(self, arena)) {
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
    if (AiController.isOffStage(self, arena)) {
      this.enterState(AiState.Recover);
      return;
    }
    const myCx = self.body.x + self.body.w * 0.5;
    const oppCx = opp.body.x + opp.body.w * 0.5;
    if (myCx < oppCx) m.moveLeft = true;
    else m.moveRight = true;

    const stageCentre = (arena.spawnX(0) + arena.spawnX(1)) * 0.5;
    if (
      (m.moveLeft && myCx < stageCentre - 260) ||
      (m.moveRight && myCx > stageCentre + 260)
    ) {
      m.moveLeft = false;
      m.moveRight = false;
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
    const myCx = self.body.x + self.body.w * 0.5;
    let bestDx = 0;
    let bestDy = 0;
    let bestD2 = 1e18;
    for (const p of arena.platforms) {
      const px = p.aabb.x + p.aabb.w * 0.5;
      const py = p.aabb.y;
      const dx = px - myCx;
      const dy = py - self.body.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestDx = dx;
        bestDy = dy;
      }
    }
    if (bestDx > 1) m.moveRight = true;
    else if (bestDx < -1) m.moveLeft = true;

    if (bestDy < 40 && self.velocity.y >= -0.1 && this.randPercent() < this.difficulty.recoveryPriority) {
      m.jumpPressed = true;
    }
  }

  private tickDefend(self: Fighter, opp: Fighter, arena: Arena, m: PlayerIntent): void {
    if (AiController.isOffStage(self, arena)) {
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

    if (this.stateTicks >= AI_RANGES.defendDurationTicks) {
      this.enterState(AiState.Idle);
    }
  }
}
