import { AiController } from './ai';
import { aabbIntersects, Arena } from './arena';
import { getAttack } from './attacks';
import { COMBAT } from './config';
import { Fighter } from './fighter';
import {
  AttackId,
  CombatIntent,
  DifficultyName,
  FighterId,
  GameMode,
  HitEvent,
  MatchPhase,
  PlayerIntent,
  SfxId,
} from './types';

export interface MatchCallbacks {
  onSfx?: (id: SfxId) => void;
}

export class Match {
  readonly arena: Arena;
  fighters: [Fighter, Fighter];
  ai: [AiController | null, AiController | null] = [null, null];

  phase: MatchPhase = MatchPhase.Fighting;
  koBannerTimer = 0;
  respawnTimer: [number, number] = [-1, -1];
  lastHit: HitEvent = { x: 0, y: 0, valid: false, attackerIndex: 0 };
  hitSparkAge = 0;
  hitStopFrames = 0;
  koShakeFrames = 0;
  koShakeOffsetX = 0;
  koShakeOffsetY = 0;

  matchStartupTicks = 0;
  introBannerState: 0 | 1 | 2 = 0;
  liveTicks = 0;

  private p1Id: FighterId;
  private p2Id: FighterId;
  private difficulty: DifficultyName;
  private mode: GameMode;

  constructor(
    p1Id: FighterId = 'cat_01',
    p2Id: FighterId = 'cat_02',
    difficulty: DifficultyName = 'standard',
    mode: GameMode = 'cpu'
  ) {
    this.arena = new Arena();
    this.p1Id = p1Id;
    this.p2Id = p2Id;
    this.difficulty = difficulty;
    this.mode = mode;
    this.fighters = [
      new Fighter(0, p1Id, this.arena),
      new Fighter(1, p2Id, this.arena),
    ];
    this.configureControllers();
    this.reset();
  }

  configure(
    p1Id: FighterId,
    p2Id: FighterId,
    difficulty: DifficultyName,
    mode: GameMode
  ): void {
    this.p1Id = p1Id;
    this.p2Id = p2Id;
    this.difficulty = difficulty;
    this.mode = mode;
    this.configureControllers();
  }

  private configureControllers(): void {
    this.ai[0] = null;
    this.ai[1] = this.mode === 'cpu' ? new AiController(this.difficulty) : null;
  }

  reset(): void {
    this.arena.resetDefault();
    this.fighters = [
      new Fighter(0, this.p1Id, this.arena),
      new Fighter(1, this.p2Id, this.arena),
    ];
    this.respawnTimer = [-1, -1];
    if (this.ai[0]) this.ai[0].reset();
    if (this.ai[1]) this.ai[1].reset();
    this.koBannerTimer = 0;
    this.phase = MatchPhase.Fighting;
    this.lastHit = { x: 0, y: 0, valid: false, attackerIndex: 0 };
    this.hitSparkAge = 0;
    this.hitStopFrames = 0;
    this.koShakeFrames = 0;
    this.koShakeOffsetX = 0;
    this.koShakeOffsetY = 0;
    this.matchStartupTicks = 0;
    this.introBannerState = 0;
    this.liveTicks = 0;
  }

  isIntroActive(): boolean {
    return this.introBannerState !== 2;
  }

  update(
    sampleHuman: (playerIndex: number) => { motion: PlayerIntent; combat: CombatIntent },
    dt: number,
    callbacks?: MatchCallbacks
  ): void {
    this.arena.tickVisuals();

    // Post-KO screen shake decay
    if (this.koShakeFrames > 0) {
      this.koShakeFrames -= 1;
      const t = this.koShakeFrames / COMBAT.koShakeFrames;
      const mag = COMBAT.koShakeMagnitude * t;
      this.koShakeOffsetX = (Math.random() * 2 - 1) * mag;
      this.koShakeOffsetY = (Math.random() * 2 - 1) * mag;
    } else {
      this.koShakeOffsetX = 0;
      this.koShakeOffsetY = 0;
    }

    if (this.phase === MatchPhase.MatchOver) {
      this.koBannerTimer += dt;
      if (this.hitSparkAge > 0) this.hitSparkAge -= 1;
      return;
    }

    // P15 Intro banner gate: READY... -> FIGHT! -> Live
    if (this.introBannerState !== 2) {
      this.matchStartupTicks += 1;
      if (this.matchStartupTicks < COMBAT.introBannerReadyFrames) {
        this.introBannerState = 0;
      } else if (
        this.matchStartupTicks <
        COMBAT.introBannerReadyFrames + COMBAT.introBannerFightFrames
      ) {
        this.introBannerState = 1;
      } else {
        this.introBannerState = 2;
      }
      if (this.hitSparkAge > 0) this.hitSparkAge -= 1;
      return;
    }

    this.liveTicks += 1;

    // Hit-stop freeze frames
    if (this.hitStopFrames > 0) {
      this.hitStopFrames -= 1;
      if (this.hitSparkAge > 0) this.hitSparkAge -= 1;
      return;
    }

    // 1) Death-zone detection (vertical blast zone + far horizontal blast zones)
    for (let i = 0; i < 2; i++) {
      const f = this.fighters[i];
      const outOfBounds =
        f.body.y > this.arena.deathZoneY ||
        f.body.x < -280 ||
        f.body.x > 1280 + 280;
      if (!f.dead && outOfBounds) {
        f.dead = true;
        if (f.stocks > 0) {
          f.stocks -= 1;
        }
        callbacks?.onSfx?.(SfxId.Ko);
        // Trigger KO shake on stock loss too (full strength on match end)
        this.koShakeFrames = Math.round(COMBAT.koShakeFrames * 0.7);
        if (f.stocks > 0) {
          this.respawnTimer[i] = COMBAT.respawnDelaySeconds;
        }
      }
    }

    // 2) Drive fighters
    for (let i = 0; i < 2; i++) {
      const self = this.fighters[i];
      if (self.dead) continue;

      let motion: PlayerIntent;
      let combat: CombatIntent;
      const aiCtrl = this.ai[i];
      if (aiCtrl) {
        const opp = this.fighters[i === 0 ? 1 : 0];
        const decision = aiCtrl.decide(self, opp, this.arena, this.liveTicks);
        motion = decision.motion;
        combat = decision.combat;
      } else {
        const sampled = sampleHuman(i);
        motion = sampled.motion;
        combat = sampled.combat;
      }

      self.update(motion, combat, this.arena);

      if (self.lastJumpedType === 'first') {
        callbacks?.onSfx?.(SfxId.Jump);
      } else if (self.lastJumpedType === 'double') {
        callbacks?.onSfx?.(SfxId.DoubleJump);
      }
    }

    // 3) Resolve hits
    for (let a = 0; a < 2; a++) {
      const attacker = this.fighters[a];
      const hb = attacker.activeHitbox();
      if (!hb) continue;

      for (let d = 0; d < 2; d++) {
        if (d === a) continue;
        const target = this.fighters[d];
        if (target.dead) continue;
        if (aabbIntersects(hb, target.body)) {
          const atk = getAttack(attacker.currentAttackId);
          const kb =
            atk.baseKnockback * (1.0 + target.damagePercent / COMBAT.knockbackDamageDivisor);
          const sx = atk.knockbackAngleX * attacker.facing;
          const sy = atk.knockbackAngleY;
          const mag = Math.hypot(sx, sy);
          const nx = mag > 1e-6 ? sx / mag : sx;
          const ny = mag > 1e-6 ? sy / mag : sy;

          const wasInvuln = target.invulnFrames > 0;
          target.applyHit(atk.damage, { x: nx * kb, y: ny * kb }, atk.hitstunFrames);
          attacker.attackHasHit = true;

          if (!wasInvuln && !target.dead) {
            this.lastHit = {
              x: hb.x + hb.w * 0.5,
              y: hb.y + hb.h * 0.5,
              valid: true,
              attackerIndex: a,
            };
            this.hitSparkAge = COMBAT.hitSparkFrames;
            this.hitStopFrames = COMBAT.hitStopFrames;
            callbacks?.onSfx?.(
              atk.id === AttackId.Jab ? SfxId.HitLight : SfxId.HitHeavy
            );
          }
        }
      }
    }

    // 4) Respawn timer tick
    for (let i = 0; i < 2; i++) {
      if (this.respawnTimer[i] < 0) continue;
      this.respawnTimer[i] -= dt;
      if (this.respawnTimer[i] <= 0) {
        this.respawnTimer[i] = -1;
        this.fighters[i].respawn(this.arena);
        this.fighters[i].setRespawnInvulnSeconds(COMBAT.respawnInvulnSeconds);
      }
    }

    // 5) Match-end check
    if (this.fighters[0].stocks <= 0 || this.fighters[1].stocks <= 0) {
      this.phase = MatchPhase.MatchOver;
      this.koBannerTimer = 0;
      this.koShakeFrames = COMBAT.koShakeFrames;
      this.koShakeOffsetX = (Math.random() * 2 - 1) * COMBAT.koShakeMagnitude;
      this.koShakeOffsetY = (Math.random() * 2 - 1) * COMBAT.koShakeMagnitude;
      callbacks?.onSfx?.(SfxId.Ko);
    }

    if (this.hitSparkAge > 0) this.hitSparkAge -= 1;
  }
}
