import { AiController } from '../ai/aiController.ts';
import { Xorshift32 } from '../ai/rng.ts';
import { Arena } from '../arenas/arena.ts';
import {
  aabbIntersects,
  type ArenaDefinition,
  type ArenaSnapshot,
} from '../arenas/types.ts';
import {
  computeKnockbackVelocity,
  getAttack,
  type AttackCatalog,
} from '../combat/attacks.ts';
import { getCharacterAttackCatalog } from '../combat/characterMovesets.ts';
import { COMBAT_CONFIG } from '../combat/config.ts';
import { Fighter } from '../fighters/fighter.ts';
import { computeMatchStateHash, type MatchStateSnapshot } from '../testing/stateHash.ts';
import { SIMULATION_CONFIG } from './config.ts';
import { MatchIntroGate } from './introGate.ts';
import {
  AttackId,
  FighterState,
  MatchPhase,
  SfxId,
  type ArenaId,
  type DifficultyName,
  type FighterId,
  type FighterInputFrame,
  type GameMode,
  type HitEvent,
  type IntroBannerState,
  type Vec2,
} from './types.ts';

export interface MatchCallbacks {
  onSfx?: (id: SfxId) => void;
}

export interface MatchOptions {
  p1Id?: FighterId;
  p2Id?: FighterId;
  difficulty?: DifficultyName;
  mode?: GameMode;
  arenaId?: ArenaId | string;
  arenaDefinition?: ArenaDefinition;
  arenaSnapshot?: ArenaSnapshot;
  attackCatalog?: AttackCatalog;
  shakeRngSeed?: number;
}

interface PendingHit {
  attackerIndex: number;
  targetIndex: number;
  groupIndex: number;
  attackId: AttackId;
  damage: number;
  knockbackVelocity: Vec2;
  hitstunFrames: number;
  shieldDamageBonus: number;
  impactX: number;
  impactY: number;
}

const DEFAULT_SHAKE_SEED = 0x54a4e001;

/**
 * Authoritative headless Match simulation.
 * Owns Arena, Fighters, AI controllers, intro/grace gate, simultaneous hit resolution,
 * multi-hit tracking, 4-sided blast zones, safe respawning, pause/resume, deterministic
 * KO shake RNG, and 64-bit FNV-1a stateHash().
 * Zero DOM, Canvas, or non-deterministic RNG dependencies.
 */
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

  private paused = false;
  private introGate = new MatchIntroGate();
  private shakeSeed: number;
  private shakeRng: Xorshift32;
  private customAttackCatalog: AttackCatalog | null;

  private p1Id: FighterId;
  private p2Id: FighterId;
  private difficulty: DifficultyName;
  private mode: GameMode;
  private configuredArenaId: string | null = null;
  private configuredArenaDef: ArenaDefinition | null = null;
  private configuredArenaSnap: ArenaSnapshot | null = null;

  constructor(
    p1Id: FighterId = 'cat_01',
    p2Id: FighterId = 'cat_02',
    difficulty: DifficultyName = 'standard',
    mode: GameMode = 'cpu',
    options?: Pick<
      MatchOptions,
      'arenaId' | 'arenaDefinition' | 'arenaSnapshot' | 'attackCatalog' | 'shakeRngSeed'
    >
  ) {
    this.configuredArenaId = options?.arenaId ?? null;
    this.configuredArenaDef = options?.arenaDefinition ?? null;
    this.configuredArenaSnap = options?.arenaSnapshot ?? null;
    this.arena = new Arena();
    this.reloadConfiguredArena();
    this.customAttackCatalog = options?.attackCatalog ?? null;
    this.shakeSeed = options?.shakeRngSeed ?? DEFAULT_SHAKE_SEED;
    this.shakeRng = new Xorshift32(this.shakeSeed);
    this.p1Id = p1Id;
    this.p2Id = p2Id;
    this.difficulty = difficulty;
    this.mode = mode;
    this.fighters = [
      new Fighter(0, p1Id, this.arena, this.catalogFor(p1Id)),
      new Fighter(1, p2Id, this.arena, this.catalogFor(p2Id)),
    ];
    this.configureControllers();
    this.reset();
  }

  private catalogFor(fighterId: FighterId): AttackCatalog {
    return this.customAttackCatalog ?? getCharacterAttackCatalog(fighterId);
  }

  get arenaId(): string {
    return this.arena.arenaId;
  }

  get matchStartupTicks(): number {
    return this.introGate.matchStartupTicks;
  }

  get introBannerState(): IntroBannerState {
    return this.introGate.introBannerState;
  }

  get liveTicks(): number {
    return this.introGate.liveTicks;
  }

  isPaused(): boolean {
    return this.paused;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  setAi(index: 0 | 1, controller: AiController | null): void {
    this.ai[index] = controller;
  }

  forceLiveForTest(): void {
    this.introGate.forceLive();
  }

  configure(
    p1Id: FighterId,
    p2Id: FighterId,
    difficulty: DifficultyName,
    mode: GameMode,
    arenaId?: ArenaId | string
  ): void {
    this.p1Id = p1Id;
    this.p2Id = p2Id;
    this.difficulty = difficulty;
    this.mode = mode;
    if (arenaId !== undefined) {
      this.configuredArenaId = arenaId;
      this.configuredArenaDef = null;
      this.configuredArenaSnap = null;
      this.reloadConfiguredArena();
    }
    this.configureControllers();
  }

  private reloadConfiguredArena(): void {
    if (this.configuredArenaDef) {
      this.arena.loadDefinition(this.configuredArenaDef);
    } else if (this.configuredArenaId) {
      this.arena.loadById(this.configuredArenaId);
    } else if (this.configuredArenaSnap) {
      this.arena.loadSnapshot(this.configuredArenaSnap);
    } else {
      this.arena.resetDefault();
    }
  }

  private configureControllers(): void {
    this.ai[0] = null;
    this.ai[1] = this.mode === 'cpu' ? new AiController(this.difficulty) : null;
  }

  private nextShakeOffset(mag: number): number {
    // Deterministic [-mag, +mag] using Xorshift32
    const unit = this.shakeRng.nextUint32() / 0xffffffff;
    return (unit * 2 - 1) * mag;
  }

  reset(): void {
    this.reloadConfiguredArena();
    this.fighters = [
      new Fighter(0, this.p1Id, this.arena, this.catalogFor(this.p1Id)),
      new Fighter(1, this.p2Id, this.arena, this.catalogFor(this.p2Id)),
    ];
    this.respawnTimer = [-1, -1];
    if (this.ai[0]) this.ai[0].reset();
    if (this.ai[1]) this.ai[1].reset();
    this.shakeRng.reset(this.shakeSeed);
    this.koBannerTimer = 0;
    this.phase = MatchPhase.Fighting;
    this.lastHit = { x: 0, y: 0, valid: false, attackerIndex: 0 };
    this.hitSparkAge = 0;
    this.hitStopFrames = 0;
    this.koShakeFrames = 0;
    this.koShakeOffsetX = 0;
    this.koShakeOffsetY = 0;
    this.paused = false;
    this.introGate.reset();
  }

  isIntroActive(): boolean {
    return this.introGate.isIntroActive();
  }

  toSnapshot(): MatchStateSnapshot {
    return {
      arena: this.arena.toSnapshot(),
      fighters: [this.fighters[0].toSnapshot(), this.fighters[1].toSnapshot()],
      phase: this.phase,
      koBannerTimer: this.koBannerTimer,
      matchStartupTicks: this.introGate.matchStartupTicks,
      introBannerState: this.introGate.introBannerState,
      liveTicks: this.introGate.liveTicks,
      respawnTimer: [this.respawnTimer[0], this.respawnTimer[1]],
      hitSparkAge: this.hitSparkAge,
      lastHit: { ...this.lastHit },
      hitStopFrames: this.hitStopFrames,
      koShakeFrames: this.koShakeFrames,
      koShakeOffsetX: this.koShakeOffsetX,
      koShakeOffsetY: this.koShakeOffsetY,
    };
  }

  stateHash(): bigint {
    return computeMatchStateHash(this.toSnapshot());
  }

  /**
   * Convenience headless step accepting explicit per-player input frames.
   */
  stepWithFrames(
    frames: readonly [FighterInputFrame, FighterInputFrame],
    dt: number = SIMULATION_CONFIG.fixedStepSeconds,
    callbacks?: MatchCallbacks
  ): void {
    this.update((idx) => frames[idx === 0 ? 0 : 1], dt, callbacks);
  }

  update(
    sampleHuman: (playerIndex: number) => FighterInputFrame,
    dt: number = SIMULATION_CONFIG.fixedStepSeconds,
    callbacks?: MatchCallbacks
  ): void {
    if (this.paused) {
      return;
    }

    // Post-KO screen shake decay (deterministic Xorshift32)
    if (this.koShakeFrames > 0) {
      this.koShakeFrames -= 1;
      const t = this.koShakeFrames / COMBAT_CONFIG.koShakeFrames;
      const mag = COMBAT_CONFIG.koShakeMagnitude * t;
      this.koShakeOffsetX = this.nextShakeOffset(mag);
      this.koShakeOffsetY = this.nextShakeOffset(mag);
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
    if (!this.introGate.step()) {
      if (this.hitSparkAge > 0) this.hitSparkAge -= 1;
      return;
    }

    // Hit-stop freeze frames
    if (this.hitStopFrames > 0) {
      this.hitStopFrames -= 1;
      if (this.hitSparkAge > 0) this.hitSparkAge -= 1;
      return;
    }

    // 1) 4-sided blast-zone detection (left, right, top, bottom)
    for (let i = 0; i < 2; i++) {
      const f = this.fighters[i];
      if (!f.dead && this.arena.isOutOfBlastZones(f.body) !== null) {
        f.dead = true;
        if (f.stocks > 0) {
          f.stocks -= 1;
        }
        callbacks?.onSfx?.(SfxId.Ko);
        this.koShakeFrames = Math.round(COMBAT_CONFIG.koShakeFrames * 0.7);
        if (f.stocks > 0) {
          this.respawnTimer[i] = COMBAT_CONFIG.respawnDelaySeconds;
        }
      }
    }

    // 2) Drive fighters (collect inputs cleanly before stepping)
    const inputs: [FighterInputFrame | null, FighterInputFrame | null] = [null, null];
    for (let i = 0; i < 2; i++) {
      const self = this.fighters[i];
      if (self.dead) continue;
      const aiCtrl = this.ai[i];
      if (aiCtrl) {
        const opp = this.fighters[i === 0 ? 1 : 0];
        inputs[i] = aiCtrl.decide(self, opp, this.arena, this.liveTicks);
      } else {
        inputs[i] = sampleHuman(i);
      }
    }

    for (let i = 0; i < 2; i++) {
      const self = this.fighters[i];
      const inp = inputs[i];
      if (self.dead || !inp) continue;

      const prevState = self.state;
      self.update(inp.motion, inp.combat, this.arena);

      if (self.lastJumpedType === 'first') {
        callbacks?.onSfx?.(SfxId.Jump);
      } else if (self.lastJumpedType === 'double') {
        callbacks?.onSfx?.(SfxId.DoubleJump);
      } else if (prevState !== FighterState.Dodge && self.state === FighterState.Dodge) {
        callbacks?.onSfx?.(SfxId.Dodge);
      }
    }

    // 3) Simultaneous hit resolution (two-pass so neither player index gets priority bias)
    const pendingHits: PendingHit[] = [];

    for (let a = 0; a < 2; a++) {
      const attacker = this.fighters[a];
      if (attacker.dead) continue;
      const activeBoxes = attacker.activeHitboxes();
      if (activeBoxes.length === 0) continue;

      const atk = getAttack(attacker.currentAttackId, attacker.attackCatalog);

      for (let d = 0; d < 2; d++) {
        if (d === a) continue;
        const target = this.fighters[d];
        if (target.dead) continue;

        for (const hb of activeBoxes) {
          if (aabbIntersects(hb.box, target.body)) {
            let finalDamage = hb.damage;
            let kbScale = 1.0;
            if (hb.backstabBonus) {
              const fromBehind = attacker.facing === target.facing;
              const catchingWhiff = target.isInVulnerableRecovery();
              if (fromBehind || catchingWhiff) {
                const mult = atk.backstabMultiplier ?? 1.3;
                finalDamage = Math.round(hb.damage * mult);
                kbScale = 1.12;
              }
            }

            const knockbackVelocity = computeKnockbackVelocity(
              hb,
              attacker.facing,
              target.damagePercent
            );
            knockbackVelocity.x *= kbScale;
            knockbackVelocity.y *= kbScale;

            pendingHits.push({
              attackerIndex: a,
              targetIndex: d,
              groupIndex: hb.groupIndex,
              attackId: attacker.currentAttackId,
              damage: finalDamage,
              knockbackVelocity,
              hitstunFrames: hb.hitstunFrames,
              shieldDamageBonus: hb.shieldDamageBonus ?? 0,
              impactX: hb.box.x + hb.box.w * 0.5,
              impactY: hb.box.y + hb.box.h * 0.5,
            });
            // One overlapping group per attacker-target pair per tick
            break;
          }
        }
      }
    }

    // Apply all collected hits simultaneously
    for (const hit of pendingHits) {
      const attacker = this.fighters[hit.attackerIndex];
      const target = this.fighters[hit.targetIndex];
      const result = target.resolveIncomingHit(
        hit.damage,
        hit.knockbackVelocity,
        hit.hitstunFrames,
        attacker.body.x,
        hit.shieldDamageBonus
      );
      attacker.markHitGroup(hit.groupIndex);

      if (result.outcome === 'hit') {
        this.lastHit = {
          x: hit.impactX,
          y: hit.impactY,
          valid: true,
          attackerIndex: hit.attackerIndex,
        };
        this.hitSparkAge = COMBAT_CONFIG.hitSparkFrames;
        this.hitStopFrames = COMBAT_CONFIG.hitStopFrames;
        const isLight =
          hit.attackId === AttackId.Jab ||
          hit.attackId === AttackId.DownTilt ||
          hit.attackId === AttackId.UpTilt ||
          hit.attackId === AttackId.NeutralAir;
        callbacks?.onSfx?.(isLight ? SfxId.HitLight : SfxId.HitHeavy);
      } else if (result.outcome === 'blocked') {
        this.lastHit = {
          x: hit.impactX,
          y: hit.impactY,
          valid: true,
          attackerIndex: hit.attackerIndex,
        };
        this.hitSparkAge = Math.max(3, Math.floor(COMBAT_CONFIG.hitSparkFrames * 0.6));
        this.hitStopFrames = 2;
        callbacks?.onSfx?.(SfxId.ShieldHit);
      } else if (result.outcome === 'shield_break') {
        this.lastHit = {
          x: hit.impactX,
          y: hit.impactY,
          valid: true,
          attackerIndex: hit.attackerIndex,
        };
        this.hitSparkAge = COMBAT_CONFIG.hitSparkFrames;
        this.hitStopFrames = 6;
        callbacks?.onSfx?.(SfxId.ShieldBreak);
      } else if (result.outcome === 'countered') {
        this.lastHit = {
          x: hit.impactX,
          y: hit.impactY,
          valid: true,
          attackerIndex: hit.targetIndex,
        };
        this.hitSparkAge = COMBAT_CONFIG.hitSparkFrames;
        this.hitStopFrames = 5;
        callbacks?.onSfx?.(SfxId.CounterTrigger);
      }
    }

    // 4) Respawn timer tick with safe spawn-point selection
    for (let i = 0; i < 2; i++) {
      if (this.respawnTimer[i] < 0) continue;
      this.respawnTimer[i] -= dt;
      if (this.respawnTimer[i] <= 0) {
        this.respawnTimer[i] = -1;
        const opp = this.fighters[i === 0 ? 1 : 0];
        this.fighters[i].respawn(this.arena, opp.dead ? undefined : opp.body);
        this.fighters[i].setRespawnInvulnSeconds(COMBAT_CONFIG.respawnInvulnSeconds);
      }
    }

    // 5) Match-end check
    if (this.fighters[0].stocks <= 0 || this.fighters[1].stocks <= 0) {
      this.phase = MatchPhase.MatchOver;
      this.koBannerTimer = 0;
      this.koShakeFrames = COMBAT_CONFIG.koShakeFrames;
      this.koShakeOffsetX = this.nextShakeOffset(COMBAT_CONFIG.koShakeMagnitude);
      this.koShakeOffsetY = this.nextShakeOffset(COMBAT_CONFIG.koShakeMagnitude);
      callbacks?.onSfx?.(SfxId.Ko);
    }

    if (this.hitSparkAge > 0) this.hitSparkAge -= 1;
  }
}
