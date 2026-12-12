import { getAttack } from '../combat/attacks.ts';
import { COMBAT_CONFIG } from '../combat/config.ts';
import {
  AttackId,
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
 * Authoritative headless AI Controller (Phase 3 character-aware combat).
 * Uses deterministic Xorshift32 RNG, respects P15 startup grace and move cooldowns,
 * uses full character movesets (tilts, aerials, smashes, specials), defensive options
 * (shield, dodge, character counters), and multi-stage UpSpecial/double-jump recovery.
 */
export class AiController {
  private difficulty: AiDifficultyConfig;
  private rng: Xorshift32;
  private _state: AiState = AiState.Idle;
  private stateTicks = 0;
  private lastAttackTick = -1000;
  private skipGrace = false;
  private defendChoice: 'retreat' | 'shield' | 'dodge' | 'counter' = 'retreat';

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
    this.defendChoice = 'retreat';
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

  private static verticalDelta(self: Fighter, opp: Fighter): number {
    const ay = self.body.y + self.body.h * 0.5;
    const by = opp.body.y + opp.body.h * 0.5;
    return by - ay; // positive = opponent below self, negative = opponent above self
  }

  private static verticalOverlapClose(a: Fighter, b: Fighter): boolean {
    return Math.abs(AiController.verticalDelta(a, b)) <= 48;
  }

  private static inJabRange(self: Fighter, opp: Fighter): boolean {
    return (
      AiController.horizontalGap(self, opp) <= 4 &&
      AiController.verticalOverlapClose(self, opp)
    );
  }

  private static inFtiltRange(self: Fighter, opp: Fighter): boolean {
    const ftilt = getAttack(AttackId.ForwardTilt, self.attackCatalog);
    const reachPastBody = Math.max(16, ftilt.hitbox.x + ftilt.hitbox.w - self.body.w);
    return (
      AiController.horizontalGap(self, opp) <= reachPastBody &&
      AiController.verticalOverlapClose(self, opp)
    );
  }

  private static inSpecialApproachRange(self: Fighter, opp: Fighter): boolean {
    const gap = AiController.horizontalGap(self, opp);
    return gap >= 24 && gap <= 125 && Math.abs(AiController.verticalDelta(self, opp)) <= 44;
  }

  private static inNairRange(self: Fighter, opp: Fighter): boolean {
    if (!self.grounded) {
      return AiController.bodyCenterDistance(self, opp) <= Math.min(AI_RANGES.nairRangePx, 64);
    }
    return false;
  }

  private static needsRecovery(self: Fighter, arena: Arena): boolean {
    const pos = arena.classifyStagePosition(self.body, self.jumpsRemaining);
    return !self.grounded && pos.offStage;
  }

  private canUseMove(self: Fighter, moveId: AttackId): boolean {
    if (self.helpless || self.getAttackCooldown(moveId) > 0) return false;
    const atk = getAttack(moveId, self.attackCatalog);
    if (atk.requiresGround && !self.grounded) return false;
    if (atk.requiresAir && self.grounded) return false;
    return true;
  }

  private issueMove(c: CombatIntent, m: PlayerIntent, self: Fighter, opp: Fighter, moveId: AttackId): void {
    const myCx = self.body.x + self.body.w * 0.5;
    const oppCx = opp.body.x + opp.body.w * 0.5;
    if (moveId !== AttackId.BackAir) {
      if (oppCx > myCx + 4) m.moveRight = true;
      else if (oppCx < myCx - 4) m.moveLeft = true;
    }
    c.moveOverride = moveId;
    if (moveId === AttackId.Jab) c.jabPressed = true;
    else if (moveId === AttackId.ForwardTilt) c.ftiltPressed = true;
    else if (moveId === AttackId.NeutralAir) c.nairPressed = true;
  }

  private getEffectiveAttackCooldownTicks(): number {
    if (this.difficulty.reactionDelayTicks <= 20) return 14;
    if (this.difficulty.reactionDelayTicks <= 45) return 22;
    return COMBAT_CONFIG.aiAttackCooldownTicks;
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
      upHeld: false,
      upPressed: false,
      downHeld: false,
      attackPressed: false,
      specialPressed: false,
      smashPressed: false,
      shieldHeld: false,
      dodgePressed: false,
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
        combat: {
          jabPressed: false,
          ftiltPressed: false,
          nairPressed: false,
          shieldHeld: false,
          dodgePressed: false,
        },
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
        this.tickAttack(self, opp, arena, m, c);
        break;
      case AiState.Retreat:
        this.tickRetreat(self, opp, arena, m);
        break;
      case AiState.Recover:
        this.tickRecover(self, arena, m, c);
        break;
      case AiState.Defend:
        this.tickDefend(self, opp, arena, m, c);
        break;
    }
  }

  private tickIdle(self: Fighter, arena: Arena): void {
    if (AiController.needsRecovery(self, arena)) {
      this.enterState(AiState.Recover);
      return;
    }
    if (this.stateTicks >= this.difficulty.reactionDelayTicks) {
      if (self.damagePercent >= this.difficulty.defensiveThresholdPercent && this.randPercent() < 45) {
        this.enterState(AiState.Retreat);
      } else {
        this.enterState(AiState.Approach);
      }
    }
  }

  private chooseGroundedAttack(self: Fighter, opp: Fighter): AttackId {
    const gap = AiController.horizontalGap(self, opp);
    const dy = AiController.verticalDelta(self, opp);
    const oppHighPct = opp.damagePercent >= 78;
    const oppVulnerable = opp.isInVulnerableRecovery() || opp.state === FighterState.ShieldBreak;
    const oppShielding = opp.state === FighterState.Shielding;
    const roll = this.randPercent();

    // Anti-air when opponent is directly above on ground/low jump
    if (dy < -24 && dy > -88 && gap <= 26 && this.canUseMove(self, AttackId.UpTilt)) {
      if (oppHighPct && roll < 45 && this.canUseMove(self, AttackId.UpSmash)) {
        return AttackId.UpSmash;
      }
      return AttackId.UpTilt;
    }

    // Shield pressure (Ivory Tempest NeutralSpecial shines here)
    if (oppShielding && gap <= 32) {
      if (self.fighterId === 'cat_02' && this.canUseMove(self, AttackId.NeutralSpecial) && roll < 65) {
        return AttackId.NeutralSpecial;
      }
      if (this.canUseMove(self, AttackId.DownSmash) && roll < 30) {
        return AttackId.DownSmash;
      }
    }

    // Punish whiff / ShieldBreak / high-% kill confirm
    if ((oppVulnerable || oppHighPct) && gap <= 34) {
      if (self.fighterId === 'cat_03' && this.canUseMove(self, AttackId.NeutralSpecial) && roll < 26) {
        return AttackId.NeutralSpecial;
      }
      if (roll < 64 && this.canUseMove(self, AttackId.ForwardSmash)) {
        return AttackId.ForwardSmash;
      }
      if (gap <= 18 && roll < 82 && this.canUseMove(self, AttackId.DownSmash)) {
        return AttackId.DownSmash;
      }
    }

    // Character-flavored close & mid-ground offense
    if (AiController.inJabRange(self, opp)) {
      if (roll < 14 && this.canUseMove(self, AttackId.DownSmash)) {
        return AttackId.DownSmash;
      }
      if (self.fighterId === 'cat_01') {
        if (roll < 42) return AttackId.Jab;
        if (roll < 66 && this.canUseMove(self, AttackId.DownTilt)) return AttackId.DownTilt;
        if (roll < 84 && this.canUseMove(self, AttackId.NeutralSpecial)) return AttackId.NeutralSpecial;
        return AttackId.ForwardTilt;
      }
      if (self.fighterId === 'cat_03') {
        if (roll < 36 && this.canUseMove(self, AttackId.DownTilt)) return AttackId.DownTilt;
        if (roll < 64) return AttackId.Jab;
        if (roll < 80 && this.canUseMove(self, AttackId.DownSpecial)) return AttackId.DownSpecial;
        return AttackId.ForwardTilt;
      }
      // cat_02
      if (roll < 42) return AttackId.Jab;
      if (roll < 68 && this.canUseMove(self, AttackId.DownTilt)) return AttackId.DownTilt;
      return AttackId.ForwardTilt;
    }

    if (AiController.inFtiltRange(self, opp)) {
      if (roll < 16 && this.canUseMove(self, AttackId.ForwardSmash)) {
        return AttackId.ForwardSmash;
      }
      if (self.fighterId === 'cat_02' && roll < 30 && this.canUseMove(self, AttackId.NeutralSpecial)) {
        return AttackId.NeutralSpecial;
      }
      if (roll < 36 && this.canUseMove(self, AttackId.DownTilt)) return AttackId.DownTilt;
      return AttackId.ForwardTilt;
    }

    if (AiController.inSpecialApproachRange(self, opp)) {
      if (self.fighterId === 'cat_01' && roll < 45 && this.canUseMove(self, AttackId.SideSpecial)) {
        return AttackId.SideSpecial;
      }
      if (self.fighterId === 'cat_03') {
        if (roll < 38 && this.canUseMove(self, AttackId.SideSpecial)) return AttackId.SideSpecial;
        if (roll < 68 && this.canUseMove(self, AttackId.NeutralSpecial)) return AttackId.NeutralSpecial;
      }
      if (self.fighterId === 'cat_02' && roll < 35 && this.canUseMove(self, AttackId.SideSpecial)) {
        return AttackId.SideSpecial;
      }
      if (this.canUseMove(self, AttackId.DashAttack)) return AttackId.DashAttack;
    }

    return AttackId.None;
  }

  private chooseAerialAttack(self: Fighter, opp: Fighter): AttackId {
    if (self.grounded || self.helpless) return AttackId.None;
    const dy = AiController.verticalDelta(self, opp);
    const myCx = self.body.x + self.body.w * 0.5;
    const oppCx = opp.body.x + opp.body.w * 0.5;
    const dx = oppCx - myCx;
    const inFront = Math.sign(dx) === self.facing || Math.abs(dx) < 8;
    const roll = this.randPercent();

    if (dy < -24 && this.canUseMove(self, AttackId.UpAir)) {
      return AttackId.UpAir;
    }
    if (dy > 26 && Math.abs(dx) < 34 && this.canUseMove(self, AttackId.DownAir)) {
      return AttackId.DownAir;
    }
    if (!inFront && Math.abs(dx) <= 68 && this.canUseMove(self, AttackId.BackAir)) {
      return AttackId.BackAir;
    }
    if (inFront && Math.abs(dx) <= 72 && roll < 58 && this.canUseMove(self, AttackId.ForwardAir)) {
      return AttackId.ForwardAir;
    }
    if (AiController.inNairRange(self, opp) && this.canUseMove(self, AttackId.NeutralAir)) {
      return AttackId.NeutralAir;
    }
    return AttackId.None;
  }

  private selectDefendPlan(self: Fighter, opp: Fighter): void {
    const roll = this.randPercent();
    const isHard = this.difficulty.reactionDelayTicks <= 20;
    const isEasy = this.difficulty.reactionDelayTicks >= 60;

    if (isEasy) {
      this.defendChoice = roll < 75 ? 'retreat' : 'shield';
      return;
    }

    if (self.fighterId === 'cat_02' && this.canUseMove(self, AttackId.DownSpecial)) {
      if (roll < (isHard ? 26 : 14)) {
        this.defendChoice = 'counter';
        return;
      }
    }

    const gap = AiController.horizontalGap(self, opp);
    if (self.grounded && self.shieldHp > 18 && gap <= 42) {
      if (roll < (isHard ? 52 : 36)) {
        this.defendChoice = 'shield';
        return;
      }
      if (roll < (isHard ? 82 : 62)) {
        this.defendChoice = 'dodge';
        return;
      }
    }
    this.defendChoice = 'retreat';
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
    if (self.damagePercent >= this.difficulty.defensiveThresholdPercent && this.randPercent() < 28) {
      this.enterState(AiState.Retreat);
      return;
    }
    if (
      opp.state === FighterState.Attacking &&
      AiController.inFtiltRange(self, opp) &&
      this.randPercent() < (this.difficulty.reactionDelayTicks <= 20 ? 68 : 42)
    ) {
      this.selectDefendPlan(self, opp);
      this.enterState(AiState.Defend);
      return;
    }

    const cooldown = this.getEffectiveAttackCooldownTicks();
    const inCooldown = liveTicks - this.lastAttackTick < cooldown;
    if (!inCooldown && !opp.dead && !self.helpless) {
      if (self.grounded) {
        const chosen = this.chooseGroundedAttack(self, opp);
        if (chosen !== AttackId.None && this.randPercent() < this.difficulty.attackFrequency) {
          this.issueMove(c, m, self, opp, chosen);
          this.lastAttackTick = liveTicks;
          this.enterState(AiState.Attack);
          return;
        }
      } else if (AiController.bodyCenterDistance(self, opp) <= 92) {
        const aerial = this.chooseAerialAttack(self, opp);
        if (aerial !== AttackId.None && this.randPercent() < this.difficulty.attackFrequency) {
          this.issueMove(c, m, self, opp, aerial);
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
      const safeMin = main.aabb.x + 28;
      const safeMax = main.aabb.x + main.aabb.w - 28;
      targetX = Math.max(safeMin, Math.min(safeMax, targetX));
    }

    if (myCx < targetX - 6) m.moveRight = true;
    else if (myCx > targetX + 6) m.moveLeft = true;

    // Platform navigation:
    if (self.grounded && self.onOneWayPlatform && oppFeetY > myFeetY + 40) {
      m.downPressed = true;
      return;
    }

    const gap = AiController.horizontalGap(self, opp);
    if (self.grounded && oppFeetY < myFeetY - 36) {
      if (Math.abs(myCx - oppCx) < 260 && this.randPercent() < Math.max(45, this.difficulty.jumpAggression)) {
        m.jumpPressed = true;
        m.jumpHeld = true;
      }
    } else if (
      self.grounded &&
      !opp.dead &&
      gap >= 44 &&
      gap <= 110 &&
      Math.abs(oppFeetY - myFeetY) <= 32 &&
      this.randPercent() < Math.round(this.difficulty.jumpAggression * 0.25)
    ) {
      // Occasional short-hop aerial approach
      m.jumpPressed = true;
      m.jumpHeld = false;
    } else if (!self.grounded && self.jumpsRemaining > 0 && oppFeetY < myFeetY - 60 && self.velocity.y >= 0) {
      if (this.randPercent() < this.difficulty.jumpAggression) {
        m.jumpPressed = true;
        m.jumpHeld = true;
      }
    }
  }

  private tickAttack(
    self: Fighter,
    opp: Fighter,
    arena: Arena,
    m: PlayerIntent,
    c: CombatIntent
  ): void {
    // CAT_01 combo cancel chain on hit!
    if (self.state === FighterState.Attacking) {
      if (
        self.fighterId === 'cat_01' &&
        self.attackHasHit &&
        self.currentAttackId === AttackId.Jab &&
        self.attackFrame >= 4 &&
        this.difficulty.reactionDelayTicks <= 45 &&
        this.randPercent() < 65
      ) {
        const followUp =
          AiController.verticalDelta(self, opp) < -18 ? AttackId.UpTilt : AttackId.ForwardTilt;
        this.issueMove(c, m, self, opp, followUp);
      }
      return;
    }

    if (AiController.needsRecovery(self, arena)) {
      this.enterState(AiState.Recover);
      return;
    }
    if (AiController.inJabRange(self, opp) && self.grounded) {
      if (this.randPercent() < 45) {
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

  private tickRecover(self: Fighter, arena: Arena, m: PlayerIntent, c: CombatIntent): void {
    if (self.grounded) {
      this.enterState(AiState.Idle);
      return;
    }

    const pos = arena.classifyStagePosition(self.body, self.jumpsRemaining);
    const main = arena.mainFloor;
    if (!main) return;

    const myCx = self.body.x + self.body.w * 0.5;
    const myFeetY = self.body.y + self.body.h;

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

    if (myCx < targetX - 4) {
      m.moveRight = true;
    } else if (myCx > targetX + 4) {
      m.moveLeft = true;
    }

    m.fastFallHeld = false;
    if (self.velocity.y < 0) {
      m.jumpHeld = true;
    }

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
    } else if (
      !self.helpless &&
      self.jumpsRemaining === 0 &&
      myFeetY > targetTopY - 8 &&
      myFeetY < targetTopY + 185 &&
      this.canUseMove(self, AttackId.UpSpecial)
    ) {
      // Use UpSpecial recovery burst once air jumps are exhausted (within recoverable band)
      if (this.randPercent() < Math.max(92, this.difficulty.recoveryPriority)) {
        c.specialPressed = true;
        c.upHeld = true;
      }
    }

    if (pos.aboveStage && !pos.offStage && myFeetY < main.aabb.y - 10) {
      this.enterState(AiState.Approach);
    }
  }

  private tickDefend(
    self: Fighter,
    opp: Fighter,
    arena: Arena,
    m: PlayerIntent,
    c: CombatIntent
  ): void {
    if (AiController.needsRecovery(self, arena)) {
      this.enterState(AiState.Recover);
      return;
    }
    if (opp.state !== FighterState.Attacking && self.state !== FighterState.ShieldStun) {
      this.enterState(AiState.Idle);
      return;
    }

    if (this.defendChoice === 'counter' && self.fighterId === 'cat_02' && this.canUseMove(self, AttackId.DownSpecial)) {
      c.moveOverride = AttackId.DownSpecial;
      this.enterState(AiState.Attack);
      return;
    }

    if (this.defendChoice === 'dodge' && this.stateTicks === 0 && self.grounded) {
      const myCx = self.body.x + self.body.w * 0.5;
      const oppCx = opp.body.x + opp.body.w * 0.5;
      if (myCx < oppCx) m.moveLeft = true;
      else m.moveRight = true;
      c.dodgePressed = true;
      return;
    }

    if (this.defendChoice === 'shield' && self.grounded && self.shieldHp > 14) {
      c.shieldHeld = true;
      if (this.stateTicks >= Math.min(20, AI_RANGES.defendDurationTicks)) {
        this.enterState(AiState.Idle);
      }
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
