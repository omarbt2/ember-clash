import {
  attackFrameIsActive,
  attackTotalFrames,
  BASELINE_ATTACKS,
  getActiveHitGroups,
  getAttack,
  type AttackCatalog,
} from '../combat/attacks.ts';
import {
  getCharacterCombatProfile,
  type CharacterCombatProfile,
} from '../combat/characterMovesets.ts';
import { COMBAT_CONFIG, DEFENSE_CONFIG } from '../combat/config.ts';
import {
  AttackId,
  FighterState,
  type Aabb,
  type CombatIntent,
  type DodgeKind,
  type FighterId,
  type PlayerIntent,
  type Vec2,
} from '../core/types.ts';
import { MOVEMENT_CONFIG, PHYSICS_CONFIG } from '../physics/config.ts';
import type { IArenaCollision } from '../arenas/types.ts';
import {
  FIGHTER_BODY_HEIGHT,
  FIGHTER_BODY_WIDTH,
  type ActiveHitbox,
  type FighterSnapshot,
} from './types.ts';

function moveToward(current: number, target: number, maxDelta: number): number {
  if (current < target) return Math.min(current + maxDelta, target);
  if (current > target) return Math.max(current - maxDelta, target);
  return target;
}

function rotateVec2(v: Vec2, radians: number): Vec2 {
  const c = Math.cos(radians);
  const s = Math.sin(radians);
  return {
    x: v.x * c - v.y * s,
    y: v.x * s + v.y * c,
  };
}

export interface IncomingHitResult {
  readonly outcome: 'hit' | 'blocked' | 'shield_break' | 'countered' | 'invulnerable';
  readonly counterDamage?: number;
  readonly shieldHpRemaining?: number;
}

const MAX_ATTACK_SLOTS = 24;

/**
 * Authoritative headless Fighter simulation.
 * Owns movement physics, full 17-move character combat state, defensive options
 * (shield, shield break, spot dodge, roll, air dodge, counter stance),
 * cooldowns, cancel chains, movement impulses, and deterministic animation/VFX cues.
 * Zero DOM, Canvas, spriteBank, or Math.random() dependencies.
 */
export class Fighter {
  readonly playerIndex: number;
  fighterId: FighterId;
  attackCatalog: AttackCatalog;
  combatProfile: CharacterCombatProfile;

  body: Aabb = { x: 0, y: 0, w: FIGHTER_BODY_WIDTH, h: FIGHTER_BODY_HEIGHT };
  prevBody: Aabb = { x: 0, y: 0, w: FIGHTER_BODY_WIDTH, h: FIGHTER_BODY_HEIGHT };
  velocity: Vec2 = { x: 0, y: 0 };
  grounded = true;
  onOneWayPlatform = false;
  jumpsRemaining = 2;
  dead = false;
  damagePercent = 0;
  stocks: number = COMBAT_CONFIG.startingStocks;
  facing: 1 | -1 = 1;

  state: FighterState = FighterState.Idle;
  currentAttackId: AttackId = AttackId.None;
  attackFrame = 0;
  attackHasHit = false;
  hitGroupsHit = 0;
  hitstunFrames = 0;
  invulnFrames = 0;

  // Phase 1 movement, platform, landing & tech timers
  coyoteFrames = 0;
  jumpBufferFrames = 0;
  attackBufferFrames = 0;
  bufferedAttackId: AttackId = AttackId.None;
  dropThroughFrames = 0;
  landingLagFrames = 0;
  knockdownFrames = 0;
  techFrames = 0;
  techBufferFrames = 0;
  isTumbling = false;
  runHoldFrames = 0;
  lastMoveDir: -1 | 0 | 1 = 0;
  jumpAgeFrames = 0;
  shortHopApplied = false;
  wasFastFallHeldOnGround = false;
  groundedTicks = 0;

  // Phase 3 defensive, special cooldown, counter & air-dodge state
  shieldHp: number = DEFENSE_CONFIG.maxShieldHp;
  shieldStunFrames = 0;
  shieldBreakFrames = 0;
  dodgeFrames = 0;
  dodgeDuration = 0;
  dodgeKind: DodgeKind = 'none';
  dodgeDir: -1 | 0 | 1 = 0;
  airDodgeUsed = false;
  helpless = false;
  counterTriggeredDamage = 0;
  private attackCooldowns = new Int16Array(MAX_ATTACK_SLOTS);
  private customAttackDamageOverride = 0;
  private customAttackKbOverride = 0;

  // Latest directional intent sampled (used for launch-frame DI angle shift)
  private lastMotionIntent: PlayerIntent = {
    moveLeft: false,
    moveRight: false,
    jumpPressed: false,
    fastFallHeld: false,
  };

  // Read-only deterministic animation/cue counters consumed by src/web/ renderer
  animTick = 0;
  hitFlashFrames = 0;
  landSquashFrames = 0;
  jumpBurstFrames = 0;
  counterFlashFrames = 0;
  lastJumpedType: 'none' | 'first' | 'double' = 'none';
  lastLandedTech = false;

  constructor(
    playerIndex: number,
    fighterId: FighterId,
    arena: IArenaCollision,
    attackCatalog: AttackCatalog = BASELINE_ATTACKS
  ) {
    this.playerIndex = playerIndex;
    this.fighterId = fighterId;
    this.attackCatalog = attackCatalog;
    this.combatProfile = getCharacterCombatProfile(fighterId);
    this.stocks = COMBAT_CONFIG.startingStocks;
    this.respawn(arena);
  }

  respawn(arena: IArenaCollision, opponentBody?: Aabb): void {
    const sx = opponentBody
      ? arena.selectSafeSpawnX(this.playerIndex, opponentBody)
      : arena.spawnX(this.playerIndex);
    const sy = arena.spawnYFor ? arena.spawnYFor(this.playerIndex) : arena.spawnY;
    this.body = {
      x: sx,
      y: sy - FIGHTER_BODY_HEIGHT,
      w: FIGHTER_BODY_WIDTH,
      h: FIGHTER_BODY_HEIGHT,
    };
    this.prevBody = { ...this.body };
    this.velocity = { x: 0, y: 0 };
    this.grounded = true;
    this.onOneWayPlatform = false;
    this.jumpsRemaining = 2;
    this.dead = false;
    this.damagePercent = 0;
    this.facing = this.playerIndex === 0 ? 1 : -1;
    this.state = FighterState.Idle;
    this.currentAttackId = AttackId.None;
    this.attackFrame = 0;
    this.attackHasHit = false;
    this.hitGroupsHit = 0;
    this.hitstunFrames = 0;
    this.invulnFrames = 0;

    this.coyoteFrames = MOVEMENT_CONFIG.coyoteTimeFrames;
    this.jumpBufferFrames = 0;
    this.attackBufferFrames = 0;
    this.bufferedAttackId = AttackId.None;
    this.dropThroughFrames = 0;
    this.landingLagFrames = 0;
    this.knockdownFrames = 0;
    this.techFrames = 0;
    this.techBufferFrames = 0;
    this.isTumbling = false;
    this.runHoldFrames = 0;
    this.lastMoveDir = 0;
    this.jumpAgeFrames = 0;
    this.shortHopApplied = false;
    this.wasFastFallHeldOnGround = false;
    this.groundedTicks = 1;

    this.shieldHp = DEFENSE_CONFIG.maxShieldHp;
    this.shieldStunFrames = 0;
    this.shieldBreakFrames = 0;
    this.dodgeFrames = 0;
    this.dodgeDuration = 0;
    this.dodgeKind = 'none';
    this.dodgeDir = 0;
    this.airDodgeUsed = false;
    this.helpless = false;
    this.counterTriggeredDamage = 0;
    this.attackCooldowns.fill(0);
    this.customAttackDamageOverride = 0;
    this.customAttackKbOverride = 0;

    this.hitFlashFrames = 0;
    this.landSquashFrames = 0;
    this.jumpBurstFrames = 0;
    this.counterFlashFrames = 0;
    this.lastJumpedType = 'none';
    this.lastLandedTech = false;

    if (this.stocks === 0) {
      this.stocks = COMBAT_CONFIG.startingStocks;
    }
  }

  setRespawnInvulnSeconds(seconds: number): void {
    if (seconds <= 0) {
      this.invulnFrames = 0;
      return;
    }
    this.invulnFrames = Math.round(seconds * 60);
  }

  resetForRematch(arena: IArenaCollision): void {
    this.stocks = COMBAT_CONFIG.startingStocks;
    this.respawn(arena);
  }

  getAttackCooldown(attackId: AttackId): number {
    if (attackId <= 0 || attackId >= MAX_ATTACK_SLOTS) return 0;
    return this.attackCooldowns[attackId];
  }

  hasHitGroup(groupIndex: number): boolean {
    return (this.hitGroupsHit & (1 << groupIndex)) !== 0;
  }

  markHitGroup(groupIndex: number): void {
    this.hitGroupsHit |= 1 << groupIndex;
    const atk = getAttack(this.currentAttackId, this.attackCatalog);
    if (!atk.hitGroups || atk.hitGroups.length <= 1) {
      this.attackHasHit = true;
    } else if (
      atk.hitGroups.every((g) => (this.hitGroupsHit & (1 << g.groupIndex)) !== 0)
    ) {
      this.attackHasHit = true;
    }
  }

  isAttackInvulnerable(): boolean {
    if (this.state !== FighterState.Attacking) return false;
    const atk = getAttack(this.currentAttackId, this.attackCatalog);
    if (!atk.invulnWindow) return false;
    return (
      this.attackFrame >= atk.invulnWindow.startFrame &&
      this.attackFrame <= atk.invulnWindow.endFrame
    );
  }

  hasSuperArmor(): boolean {
    if (this.state !== FighterState.Attacking) return false;
    const atk = getAttack(this.currentAttackId, this.attackCatalog);
    if (!atk.superArmorWindow) return false;
    return (
      this.attackFrame >= atk.superArmorWindow.startFrame &&
      this.attackFrame <= atk.superArmorWindow.endFrame
    );
  }

  isDodgeInvulnerable(): boolean {
    if (this.state !== FighterState.Dodge) return false;
    if (this.dodgeKind === 'spot') {
      return (
        this.dodgeFrames >= DEFENSE_CONFIG.spotDodgeInvulnStart &&
        this.dodgeFrames <= DEFENSE_CONFIG.spotDodgeInvulnEnd
      );
    }
    if (this.dodgeKind === 'roll') {
      return (
        this.dodgeFrames >= DEFENSE_CONFIG.rollInvulnStart &&
        this.dodgeFrames <= DEFENSE_CONFIG.rollInvulnEnd
      );
    }
    if (this.dodgeKind === 'air') {
      return (
        this.dodgeFrames >= DEFENSE_CONFIG.airDodgeInvulnStart &&
        this.dodgeFrames <= DEFENSE_CONFIG.airDodgeInvulnEnd
      );
    }
    return false;
  }

  isCounterActive(): boolean {
    if (this.state !== FighterState.Attacking) return false;
    const atk = getAttack(this.currentAttackId, this.attackCatalog);
    if (!atk.counterWindow) return false;
    return (
      this.attackFrame >= atk.counterWindow.startFrame &&
      this.attackFrame <= atk.counterWindow.endFrame
    );
  }

  isInVulnerableRecovery(): boolean {
    if (this.state === FighterState.Landing || this.state === FighterState.ShieldBreak) {
      return true;
    }
    if (this.state === FighterState.Dodge && !this.isDodgeInvulnerable()) {
      return true;
    }
    if (this.state === FighterState.Attacking) {
      const atk = getAttack(this.currentAttackId, this.attackCatalog);
      return this.attackFrame >= atk.startupFrames + atk.activeFrames;
    }
    return false;
  }

  private clearAttack(): void {
    this.currentAttackId = AttackId.None;
    this.attackFrame = 0;
    this.attackHasHit = false;
    this.hitGroupsHit = 0;
    this.customAttackDamageOverride = 0;
    this.customAttackKbOverride = 0;
  }

  private isMoveAvailable(attackId: AttackId): boolean {
    if (attackId === AttackId.None) return false;
    if (this.helpless) return false;
    if (this.getAttackCooldown(attackId) > 0) return false;
    const atk = getAttack(attackId, this.attackCatalog);
    if (atk.requiresGround && !this.grounded) return false;
    if (atk.requiresAir && this.grounded) return false;
    return true;
  }

  private resolveRequestedAttack(ci: CombatIntent, mi: PlayerIntent): AttackId {
    if (ci.moveOverride) {
      return ci.moveOverride;
    }

    const moveDir: -1 | 0 | 1 =
      mi.moveRight && !mi.moveLeft ? 1 : mi.moveLeft && !mi.moveRight ? -1 : 0;
    const up = Boolean(ci.upHeld || ci.upPressed);
    const down = Boolean(ci.downHeld || mi.fastFallHeld);

    // 1) Specials (ground or air)
    if (ci.specialPressed) {
      if (up) return AttackId.UpSpecial;
      if (down) return AttackId.DownSpecial;
      if (moveDir !== 0) return AttackId.SideSpecial;
      return AttackId.NeutralSpecial;
    }

    // 2) Smash attacks (grounded heavy finishers)
    if (ci.smashPressed) {
      if (!this.grounded) {
        if (up) return AttackId.UpAir;
        if (down) return AttackId.DownAir;
        if (moveDir === 0) return AttackId.NeutralAir;
        return moveDir === this.facing ? AttackId.ForwardAir : AttackId.BackAir;
      }
      if (up) return AttackId.UpSmash;
      if (down) return AttackId.DownSmash;
      return AttackId.ForwardSmash;
    }

    // 3) Explicit legacy Air button (`L` / `nairPressed`) with directional air support
    if (ci.nairPressed) {
      if (this.grounded) return AttackId.None;
      if (up) return AttackId.UpAir;
      if (down) return AttackId.DownAir;
      if (moveDir !== 0) {
        return moveDir === this.facing ? AttackId.ForwardAir : AttackId.BackAir;
      }
      return AttackId.NeutralAir;
    }

    // 4) Explicit legacy Forward Tilt button (`K` / `ftiltPressed`) with air + tilt fallback
    if (ci.ftiltPressed) {
      if (!this.grounded) {
        if (up) return AttackId.UpAir;
        if (down) return AttackId.DownAir;
        if (moveDir !== 0 && moveDir !== this.facing) return AttackId.BackAir;
        return AttackId.ForwardAir;
      }
      if (up) return AttackId.UpTilt;
      if (down) return AttackId.DownTilt;
      return AttackId.ForwardTilt;
    }

    // 5) Standard Attack button (`J` / `jabPressed` or `attackPressed`)
    if (ci.jabPressed || ci.attackPressed) {
      if (!this.grounded) {
        if (up) return AttackId.UpAir;
        if (down) return AttackId.DownAir;
        if (moveDir !== 0) {
          return moveDir === this.facing ? AttackId.ForwardAir : AttackId.BackAir;
        }
        return AttackId.NeutralAir;
      }
      if (up) return AttackId.UpTilt;
      if (down) return AttackId.DownTilt;
      const isRunning =
        Boolean(mi.runHeld) ||
        this.runHoldFrames >= MOVEMENT_CONFIG.runRampTicks ||
        Math.abs(this.velocity.x) > PHYSICS_CONFIG.walkSpeed + 0.5;
      if (moveDir !== 0 && isRunning) return AttackId.DashAttack;
      if (moveDir !== 0 && ci.attackPressed && !ci.jabPressed) return AttackId.ForwardTilt;
      return AttackId.Jab;
    }

    return AttackId.None;
  }

  private tryStartAttackById(requested: AttackId, moveDir: -1 | 0 | 1 = 0): boolean {
    if (!this.isMoveAvailable(requested)) return false;

    const atk = getAttack(requested, this.attackCatalog);
    if (atk.facingBehavior === 'flip_to_input' && moveDir !== 0) {
      this.facing = moveDir;
    } else if (atk.facingBehavior === 'reverse') {
      this.facing = this.facing === 1 ? -1 : 1;
    } else if (
      this.state === FighterState.Idle &&
      moveDir !== 0 &&
      atk.category !== 'aerial'
    ) {
      this.facing = moveDir;
    }

    this.currentAttackId = requested;
    this.attackFrame = 0;
    this.attackHasHit = false;
    this.hitGroupsHit = 0;
    this.attackBufferFrames = 0;
    this.bufferedAttackId = AttackId.None;
    this.customAttackDamageOverride = 0;
    this.customAttackKbOverride = 0;
    if (atk.cooldownFrames && atk.cooldownFrames > 0 && requested < MAX_ATTACK_SLOTS) {
      this.attackCooldowns[requested] = atk.cooldownFrames;
    }
    this.state = FighterState.Attacking;
    return true;
  }

  private tryCancelAttack(requested: AttackId, moveDir: -1 | 0 | 1): boolean {
    if (requested === AttackId.None || this.state !== FighterState.Attacking) return false;
    const current = getAttack(this.currentAttackId, this.attackCatalog);
    if (!current.cancelRules || current.cancelRules.length === 0) return false;

    const connected = this.attackHasHit || this.hitGroupsHit !== 0;
    for (const rule of current.cancelRules) {
      if (!rule.allowedTargets.includes(requested)) continue;
      if (this.attackFrame < rule.windowStartFrame) continue;
      if (rule.windowEndFrame !== undefined && this.attackFrame > rule.windowEndFrame) continue;
      if (rule.trigger === 'onHit' && !connected) continue;
      if (this.tryStartAttackById(requested, moveDir)) {
        return true;
      }
    }
    return false;
  }

  private advanceAttack(): void {
    this.attackFrame += 1;
    const atk = getAttack(this.currentAttackId, this.attackCatalog);
    if (this.attackFrame >= attackTotalFrames(atk)) {
      if (atk.grantsHelplessOnEnd && !this.grounded) {
        this.helpless = true;
        this.jumpsRemaining = 0;
      }
      this.state = FighterState.Idle;
      this.clearAttack();
    }
  }

  private tryStartDodge(
    moveDir: -1 | 0 | 1,
    fastFallHeld: boolean
  ): boolean {
    if (this.helpless) return false;
    if (this.grounded) {
      this.state = FighterState.Dodge;
      this.dodgeFrames = 0;
      if (moveDir !== 0) {
        this.dodgeKind = 'roll';
        this.dodgeDir = moveDir;
        this.facing = moveDir;
        this.dodgeDuration = DEFENSE_CONFIG.rollDurationFrames;
        this.velocity.x = moveDir * DEFENSE_CONFIG.rollSpeed;
      } else {
        this.dodgeKind = 'spot';
        this.dodgeDir = 0;
        this.dodgeDuration = DEFENSE_CONFIG.spotDodgeDurationFrames;
        this.velocity.x *= 0.25;
      }
      return true;
    }

    if (!this.airDodgeUsed) {
      this.state = FighterState.Dodge;
      this.dodgeFrames = 0;
      this.dodgeKind = 'air';
      this.dodgeDir = moveDir;
      this.dodgeDuration = DEFENSE_CONFIG.airDodgeDurationFrames;
      this.airDodgeUsed = true;
      const aimY = fastFallHeld ? 0.65 : moveDir === 0 ? -0.35 : -0.15;
      const mag = Math.hypot(moveDir, aimY) || 1;
      this.velocity.x = (moveDir / mag) * DEFENSE_CONFIG.airDodgeSpeed;
      this.velocity.y = (aimY / mag) * DEFENSE_CONFIG.airDodgeSpeed;
      return true;
    }
    return false;
  }

  update(motionIntent: PlayerIntent, combatIntent: CombatIntent, arena: IArenaCollision): void {
    this.lastJumpedType = 'none';
    this.lastLandedTech = false;
    this.lastMotionIntent = motionIntent;

    if (this.dead) return;

    this.prevBody = { ...this.body };
    this.animTick += 1;

    if (this.invulnFrames > 0) this.invulnFrames -= 1;
    if (this.hitFlashFrames > 0) this.hitFlashFrames -= 1;
    if (this.landSquashFrames > 0) this.landSquashFrames -= 1;
    if (this.jumpBurstFrames > 0) this.jumpBurstFrames -= 1;
    if (this.dropThroughFrames > 0) this.dropThroughFrames -= 1;
    if (this.counterFlashFrames > 0) this.counterFlashFrames -= 1;

    for (let i = 1; i < MAX_ATTACK_SLOTS; i++) {
      if (this.attackCooldowns[i] > 0) {
        this.attackCooldowns[i] -= 1;
      }
    }

    // Input buffers (jump buffer: 6f, ground tech buffer: 10f)
    if (motionIntent.jumpPressed) {
      this.jumpBufferFrames = MOVEMENT_CONFIG.jumpBufferFrames;
    } else if (this.jumpBufferFrames > 0) {
      this.jumpBufferFrames -= 1;
    }

    const wantsTech =
      Boolean(motionIntent.techPressed) ||
      ((this.state === FighterState.Hitstun || this.isTumbling) &&
        (motionIntent.jumpPressed || Boolean(motionIntent.downPressed)));
    if (wantsTech) {
      this.techBufferFrames = MOVEMENT_CONFIG.techWindowFrames;
    } else if (this.techBufferFrames > 0) {
      this.techBufferFrames -= 1;
    }

    // Coyote time & aerial resource maintenance
    if (this.grounded) {
      this.coyoteFrames = MOVEMENT_CONFIG.coyoteTimeFrames;
      this.jumpsRemaining = 2;
      this.airDodgeUsed = false;
      this.helpless = false;
      this.groundedTicks += 1;
    } else {
      if (this.coyoteFrames > 0) this.coyoteFrames -= 1;
      this.groundedTicks = 0;
      this.wasFastFallHeldOnGround = false;
    }

    const moveDir: -1 | 0 | 1 =
      motionIntent.moveRight && !motionIntent.moveLeft
        ? 1
        : motionIntent.moveLeft && !motionIntent.moveRight
          ? -1
          : 0;

    // Attack input buffer (4-frame span so inputs near end of landing/recovery aren't dropped)
    const freshAttackRequest = this.resolveRequestedAttack(combatIntent, motionIntent);
    if (freshAttackRequest !== AttackId.None) {
      this.bufferedAttackId = freshAttackRequest;
      this.attackBufferFrames = 4;
    } else if (this.attackBufferFrames > 0) {
      this.attackBufferFrames -= 1;
      if (this.attackBufferFrames === 0) {
        this.bufferedAttackId = AttackId.None;
      }
    }

    // State timer transitions
    if (this.state === FighterState.Hitstun) {
      this.hitstunFrames -= 1;
      if (this.hitstunFrames <= 0) {
        this.hitstunFrames = 0;
        this.state = FighterState.Idle;
      }
    } else if (this.state === FighterState.Landing) {
      this.landingLagFrames -= 1;
      if (this.landingLagFrames <= 0) {
        this.landingLagFrames = 0;
        this.state = FighterState.Idle;
      }
    } else if (this.state === FighterState.Knockdown) {
      this.knockdownFrames -= 1;
      if (this.knockdownFrames <= 0) {
        this.knockdownFrames = 0;
        this.state = FighterState.Idle;
        this.invulnFrames = Math.max(
          this.invulnFrames,
          MOVEMENT_CONFIG.knockdownGetupInvulnFrames
        );
      }
    } else if (this.state === FighterState.TechRoll) {
      this.techFrames -= 1;
      if (this.techFrames <= 0) {
        this.techFrames = 0;
        this.state = FighterState.Idle;
        this.velocity.x *= 0.35;
      }
    } else if (this.state === FighterState.ShieldStun) {
      this.shieldStunFrames -= 1;
      if (this.shieldStunFrames <= 0) {
        this.shieldStunFrames = 0;
        this.state =
          combatIntent.shieldHeld && this.grounded && this.shieldHp > 0
            ? FighterState.Shielding
            : FighterState.Idle;
      }
    } else if (this.state === FighterState.ShieldBreak) {
      this.shieldBreakFrames -= 1;
      if (this.shieldBreakFrames <= 0) {
        this.shieldBreakFrames = 0;
        this.shieldHp = DEFENSE_CONFIG.maxShieldHp * 0.65;
        this.state = FighterState.Idle;
      }
    } else if (this.state === FighterState.Dodge) {
      this.dodgeFrames += 1;
      if (this.dodgeFrames >= this.dodgeDuration) {
        this.dodgeFrames = 0;
        this.dodgeKind = 'none';
        this.dodgeDir = 0;
        this.state = FighterState.Idle;
        this.velocity.x *= 0.4;
      }
    } else if (this.state === FighterState.Attacking) {
      const cancelled =
        freshAttackRequest !== AttackId.None &&
        this.tryCancelAttack(freshAttackRequest, moveDir);
      if (!cancelled) {
        this.advanceAttack();
      }
    }

    // Regenerate shield when not actively shielding or shield-stunned
    if (
      this.state !== FighterState.Shielding &&
      this.state !== FighterState.ShieldStun &&
      this.state !== FighterState.ShieldBreak
    ) {
      this.shieldHp = Math.min(
        DEFENSE_CONFIG.maxShieldHp,
        this.shieldHp + DEFENSE_CONFIG.shieldRegenPerFrame
      );
    }

    // Shielding state management (can jump-cancel or roll/spot-dodge out of shield)
    if (this.state === FighterState.Shielding) {
      if (!this.grounded) {
        this.state = FighterState.Idle;
      } else if (motionIntent.jumpPressed) {
        this.state = FighterState.Idle;
      } else if (combatIntent.dodgePressed || (combatIntent.shieldHeld && moveDir !== 0)) {
        this.tryStartDodge(moveDir, motionIntent.fastFallHeld);
      } else if (!combatIntent.shieldHeld) {
        this.state = FighterState.Landing;
        this.landingLagFrames = DEFENSE_CONFIG.shieldReleaseLagFrames;
      } else {
        this.shieldHp -= DEFENSE_CONFIG.shieldDecayPerFrame;
        if (this.shieldHp <= 0) {
          this.triggerShieldBreak();
        }
      }
    }

    // Update facing BEFORE starting an action so same-frame turnaround attacks face correctly
    if (this.state === FighterState.Idle && moveDir !== 0) {
      this.facing = moveDir;
    }

    // Action initiation when Idle
    if (this.state === FighterState.Idle && !this.helpless) {
      if (combatIntent.dodgePressed) {
        this.tryStartDodge(moveDir, motionIntent.fastFallHeld);
      } else if (combatIntent.shieldHeld && this.grounded && this.shieldHp > 1) {
        this.state = FighterState.Shielding;
        this.runHoldFrames = 0;
      } else {
        if (!this.tryStartAttackById(freshAttackRequest, moveDir) && this.attackBufferFrames > 0) {
          this.tryStartAttackById(this.bufferedAttackId, moveDir);
        }
      }
    }

    const wasGrounded = this.grounded;
    const preCollisionState = this.state;

    // Movement & physics update per state
    if (this.state === FighterState.Idle) {
      this.stepIdlePhysics(motionIntent, moveDir);
    } else if (this.state === FighterState.Hitstun) {
      this.stepHitstunPhysics(motionIntent, moveDir);
    } else if (this.state === FighterState.Attacking) {
      this.stepAttackPhysics(motionIntent, moveDir);
    } else if (this.state === FighterState.Landing) {
      this.velocity.x = moveToward(this.velocity.x, 0, MOVEMENT_CONFIG.groundFriction);
      this.applyGravity(false);
    } else if (this.state === FighterState.Knockdown) {
      this.velocity.x = moveToward(this.velocity.x, 0, MOVEMENT_CONFIG.groundFriction * 0.65);
      this.applyGravity(false);
    } else if (this.state === FighterState.TechRoll) {
      this.velocity.x *= 0.92;
      this.applyGravity(false);
    } else if (this.state === FighterState.Shielding) {
      this.velocity.x = moveToward(this.velocity.x, 0, MOVEMENT_CONFIG.groundFriction * 1.2);
      this.applyGravity(false);
    } else if (this.state === FighterState.ShieldStun) {
      this.velocity.x = moveToward(this.velocity.x, 0, MOVEMENT_CONFIG.groundFriction * 0.85);
      this.applyGravity(false);
    } else if (this.state === FighterState.ShieldBreak) {
      this.velocity.x = moveToward(this.velocity.x, 0, MOVEMENT_CONFIG.groundFriction * 0.4);
      this.applyGravity(false);
    } else if (this.state === FighterState.Dodge) {
      this.stepDodgePhysics();
    }

    const preCollisionVy = this.velocity.y;

    // Integrate position
    this.body.x += this.velocity.x;
    this.body.y += this.velocity.y;

    // Resolve platform collisions
    const col = arena.resolveCollision(
      this.body,
      this.velocity,
      this.prevBody,
      this.dropThroughFrames
    );
    this.grounded = col.grounded;
    this.onOneWayPlatform = col.onOneWayPlatform;

    if (this.grounded) {
      this.wasFastFallHeldOnGround = motionIntent.fastFallHeld;
    }

    // Handle landing transitions (!wasGrounded -> grounded)
    if (!wasGrounded && this.grounded) {
      this.handleLanding(preCollisionState, preCollisionVy, moveDir);
    }
  }

  private stepIdlePhysics(motionIntent: PlayerIntent, moveDir: -1 | 0 | 1): void {
    // 1) Intentional one-way platform drop-through (never triggers accidentally on landing)
    const freshDownTap =
      Boolean(motionIntent.downPressed) ||
      (motionIntent.fastFallHeld && !this.wasFastFallHeldOnGround && this.groundedTicks >= 1);

    if (
      this.grounded &&
      this.onOneWayPlatform &&
      freshDownTap &&
      this.jumpBufferFrames === 0
    ) {
      this.dropThroughFrames = MOVEMENT_CONFIG.dropThroughFrames;
      this.grounded = false;
      this.onOneWayPlatform = false;
      this.coyoteFrames = 0;
      this.groundedTicks = 0;
      this.body.y += 2;
      this.velocity.y = Math.max(this.velocity.y, 1.5);
    }

    // 2) Horizontal locomotion
    if (this.grounded) {
      if (moveDir !== 0) {
        if (moveDir === this.lastMoveDir) {
          this.runHoldFrames += 1;
        } else {
          this.runHoldFrames = 1;
        }
        const isRunning =
          Boolean(motionIntent.runHeld) || this.runHoldFrames >= MOVEMENT_CONFIG.runRampTicks;
        const maxSpeed = isRunning ? MOVEMENT_CONFIG.groundRunSpeed : PHYSICS_CONFIG.walkSpeed;
        const targetVx = moveDir * maxSpeed;

        const turningAround =
          this.velocity.x !== 0 && Math.sign(this.velocity.x) !== moveDir;
        const accel = turningAround
          ? MOVEMENT_CONFIG.turnaroundTraction
          : isRunning
            ? MOVEMENT_CONFIG.groundRunAccel
            : MOVEMENT_CONFIG.groundAccel;

        this.velocity.x = moveToward(this.velocity.x, targetVx, accel);
        if (!turningAround && Math.abs(this.velocity.x) > maxSpeed) {
          this.velocity.x = Math.sign(this.velocity.x) * maxSpeed;
        }
      } else {
        this.runHoldFrames = 0;
        this.velocity.x = moveToward(this.velocity.x, 0, MOVEMENT_CONFIG.groundFriction);
      }
      this.lastMoveDir = moveDir;
    } else {
      this.runHoldFrames = 0;
      if (moveDir !== 0) {
        const targetVx = moveDir * MOVEMENT_CONFIG.airMaxSpeed;
        if (
          Math.sign(this.velocity.x) === moveDir &&
          Math.abs(this.velocity.x) > MOVEMENT_CONFIG.airMaxSpeed
        ) {
          this.velocity.x = moveToward(this.velocity.x, targetVx, MOVEMENT_CONFIG.airDrag);
        } else {
          this.velocity.x = moveToward(this.velocity.x, targetVx, MOVEMENT_CONFIG.airAccel);
        }
      } else {
        this.velocity.x = moveToward(this.velocity.x, 0, MOVEMENT_CONFIG.airDrag);
      }
      this.lastMoveDir = moveDir;
    }

    // 3) Jump execution (suppressed while helpless after UpSpecial)
    if (!this.helpless) {
      const canFirstJump = this.grounded || this.coyoteFrames > 0;
      if (this.jumpBufferFrames > 0 && canFirstJump) {
        this.velocity.y = PHYSICS_CONFIG.firstJumpVelocity;
        this.grounded = false;
        this.onOneWayPlatform = false;
        this.coyoteFrames = 0;
        this.jumpBufferFrames = 0;
        this.jumpsRemaining = 1;
        this.jumpAgeFrames = 0;
        this.shortHopApplied = false;
        this.isTumbling = false;
        this.lastJumpedType = 'first';
        this.jumpBurstFrames = 8;
      } else if (motionIntent.jumpPressed && !canFirstJump && this.jumpsRemaining > 0) {
        this.velocity.y = PHYSICS_CONFIG.doubleJumpVelocity;
        this.jumpsRemaining -= 1;
        this.jumpBufferFrames = 0;
        this.jumpAgeFrames = 0;
        this.shortHopApplied = true;
        this.isTumbling = false;
        this.lastJumpedType = 'double';
        this.jumpBurstFrames = 8;
      }
    }

    // 4) Short-hop release check during early ascent of first jump
    if (!this.grounded && !this.shortHopApplied) {
      this.jumpAgeFrames += 1;
      if (
        this.jumpAgeFrames <= MOVEMENT_CONFIG.shortHopWindowFrames &&
        motionIntent.jumpHeld === false &&
        this.velocity.y < MOVEMENT_CONFIG.shortHopVelocity
      ) {
        this.velocity.y = MOVEMENT_CONFIG.shortHopVelocity;
        this.shortHopApplied = true;
      }
    }

    // 5) Gravity & fast-fall
    this.applyGravity(motionIntent.fastFallHeld && !this.helpless);
  }

  private stepHitstunPhysics(motionIntent: PlayerIntent, moveDir: -1 | 0 | 1): void {
    // Directional Influence (DI) during hitstun/launch
    if (moveDir !== 0) {
      this.velocity.x += moveDir * MOVEMENT_CONFIG.diAccelX;
    }
    if (motionIntent.jumpHeld) {
      this.velocity.y -= MOVEMENT_CONFIG.diAccelY;
    } else if (motionIntent.fastFallHeld) {
      this.velocity.y += MOVEMENT_CONFIG.diAccelY;
    }

    if (this.grounded) {
      this.velocity.x *= MOVEMENT_CONFIG.hitstunGroundDrag;
    }

    this.applyGravity(false);
  }

  private stepAttackPhysics(motionIntent: PlayerIntent, moveDir: -1 | 0 | 1): void {
    const atk = getAttack(this.currentAttackId, this.attackCatalog);
    let suppressGravity = false;

    if (atk.impulses && atk.impulses.length > 0) {
      for (const imp of atk.impulses) {
        if (imp.frame === this.attackFrame) {
          if (imp.vx !== undefined) {
            this.velocity.x = imp.vx * this.facing;
          }
          if (imp.vy !== undefined) {
            this.velocity.y = imp.vy;
            if (imp.vy < -0.5) {
              this.grounded = false;
              this.onOneWayPlatform = false;
              this.coyoteFrames = 0;
            }
          }
          if (imp.addVx !== undefined) {
            this.velocity.x += imp.addVx * this.facing;
          }
          if (imp.addVy !== undefined) {
            this.velocity.y += imp.addVy;
          }
          if (imp.overrideAirGravity) {
            suppressGravity = true;
          }
        }
      }
    }

    if (this.grounded) {
      this.velocity.x *= MOVEMENT_CONFIG.attackGroundDrag;
    } else if (moveDir !== 0) {
      const driftMax = MOVEMENT_CONFIG.airMaxSpeed * this.combatProfile.airDriftMultiplier;
      const targetVx = moveDir * driftMax;
      this.velocity.x = moveToward(
        this.velocity.x,
        targetVx,
        MOVEMENT_CONFIG.airAccel * 0.55 * this.combatProfile.airDriftMultiplier
      );
    }
    if (!suppressGravity) {
      this.applyGravity(motionIntent.fastFallHeld);
    }
  }

  private stepDodgePhysics(): void {
    if (this.dodgeKind === 'roll') {
      if (this.dodgeFrames > DEFENSE_CONFIG.rollInvulnEnd) {
        this.velocity.x = moveToward(this.velocity.x, 0, MOVEMENT_CONFIG.groundFriction * 1.15);
      } else {
        this.velocity.x *= 0.96;
      }
      this.applyGravity(false);
    } else if (this.dodgeKind === 'spot') {
      this.velocity.x = moveToward(this.velocity.x, 0, MOVEMENT_CONFIG.groundFriction * 1.4);
      this.applyGravity(false);
    } else {
      // Air dodge loses momentum past invuln span and resumes gravity
      if (this.dodgeFrames > DEFENSE_CONFIG.airDodgeInvulnEnd) {
        this.velocity.x *= 0.9;
        this.applyGravity(false);
      } else {
        this.velocity.x *= 0.94;
        this.velocity.y *= 0.92;
      }
    }
  }

  private triggerShieldBreak(): void {
    this.shieldHp = 0;
    this.state = FighterState.ShieldBreak;
    this.shieldBreakFrames = DEFENSE_CONFIG.shieldBreakStunFrames;
    this.velocity.y = DEFENSE_CONFIG.shieldBreakPopVy;
    this.grounded = false;
    this.onOneWayPlatform = false;
    this.coyoteFrames = 0;
  }

  private applyGravity(fastFallHeld: boolean): void {
    let g = PHYSICS_CONFIG.gravity;
    if (fastFallHeld && this.velocity.y > 0) {
      g *= PHYSICS_CONFIG.fastFallMultiplier;
    }
    this.velocity.y += g;
    if (this.velocity.y > PHYSICS_CONFIG.terminalVelocity) {
      this.velocity.y = PHYSICS_CONFIG.terminalVelocity;
    }
  }

  private handleLanding(
    preCollisionState: FighterState,
    preCollisionVy: number,
    moveDir: -1 | 0 | 1
  ): void {
    this.landSquashFrames = 6;
    this.jumpsRemaining = 2;
    this.coyoteFrames = MOVEMENT_CONFIG.coyoteTimeFrames;
    this.dropThroughFrames = 0;
    this.airDodgeUsed = false;
    this.helpless = false;

    // 1) Landing from Hitstun or tumble -> Tech or Knockdown
    if (
      (preCollisionState === FighterState.Hitstun || this.isTumbling) &&
      (preCollisionVy >= MOVEMENT_CONFIG.knockdownImpactThreshold || this.hitstunFrames > 0)
    ) {
      this.clearAttack();
      this.hitstunFrames = 0;
      this.isTumbling = false;

      if (this.techBufferFrames > 0) {
        this.state = FighterState.TechRoll;
        this.techFrames = MOVEMENT_CONFIG.techRollDurationFrames;
        this.invulnFrames = Math.max(
          this.invulnFrames,
          MOVEMENT_CONFIG.techRollInvulnFrames
        );
        this.techBufferFrames = 0;
        this.lastLandedTech = true;
        this.velocity.x = moveDir !== 0 ? moveDir * MOVEMENT_CONFIG.techRollSpeed : 0;
      } else {
        this.state = FighterState.Knockdown;
        this.knockdownFrames = MOVEMENT_CONFIG.knockdownDurationFrames;
        this.velocity.x *= 0.55;
      }
      return;
    }

    this.isTumbling = false;

    // Clear buffered air-only moves on landing
    if (
      this.bufferedAttackId === AttackId.NeutralAir ||
      this.bufferedAttackId === AttackId.ForwardAir ||
      this.bufferedAttackId === AttackId.BackAir ||
      this.bufferedAttackId === AttackId.UpAir ||
      this.bufferedAttackId === AttackId.DownAir
    ) {
      this.bufferedAttackId = AttackId.None;
      this.attackBufferFrames = 0;
    }

    // 2) Landing during an air dodge -> air-dodge landing lag
    if (preCollisionState === FighterState.Dodge && this.dodgeKind === 'air') {
      this.dodgeFrames = 0;
      this.dodgeKind = 'none';
      this.dodgeDir = 0;
      this.state = FighterState.Landing;
      this.landingLagFrames = DEFENSE_CONFIG.airDodgeLandingLagFrames;
      return;
    }

    // 3) Landing during an attack -> cancel into move-specific or default aerial landing lag
    if (preCollisionState === FighterState.Attacking) {
      const prevAtk = getAttack(this.currentAttackId, this.attackCatalog);
      // Ground-compatible specials (like Counter or NeutralSpecial) don't auto-cancel on small hops unless aerial
      if (prevAtk.category === 'aerial' || prevAtk.grantsHelplessOnEnd) {
        const lag = prevAtk.landingLagFrames ?? MOVEMENT_CONFIG.aerialLandingLagFrames;
        this.clearAttack();
        this.state = FighterState.Landing;
        this.landingLagFrames = lag;
        return;
      }
    }

    // 4) Hard fall landing lag (unless player buffered an immediate jump!)
    if (
      preCollisionState === FighterState.Idle &&
      preCollisionVy >= MOVEMENT_CONFIG.hardLandingVelocityThreshold &&
      this.jumpBufferFrames === 0
    ) {
      this.state = FighterState.Landing;
      this.landingLagFrames = MOVEMENT_CONFIG.normalLandingLagFrames;
    }
  }

  /**
   * Direct hit application (used by direct tests & after defense checks pass).
   */
  applyHit(damage: number, knockbackVelocity: Vec2, hitstun: number): boolean {
    if (this.dead) return false;
    if (this.invulnFrames > 0 || this.isAttackInvulnerable() || this.isDodgeInvulnerable()) {
      return false;
    }

    // Super armor absorbs knockback and interruption while still receiving chip damage
    if (this.hasSuperArmor()) {
      this.damagePercent = Math.min(
        COMBAT_CONFIG.maxDamagePercent,
        this.damagePercent + Math.max(1, Math.round(damage * 0.7))
      );
      this.hitFlashFrames = 3;
      return true;
    }

    this.damagePercent = Math.min(COMBAT_CONFIG.maxDamagePercent, this.damagePercent + damage);

    const scale = this.combatProfile.weightKnockbackScale;
    let launchVel: Vec2 = {
      x: knockbackVelocity.x * scale,
      y: knockbackVelocity.y * scale,
    };

    const diX =
      (this.lastMotionIntent.moveRight ? 1 : 0) - (this.lastMotionIntent.moveLeft ? 1 : 0);
    const diY =
      (this.lastMotionIntent.fastFallHeld ? 1 : 0) - (this.lastMotionIntent.jumpHeld ? 1 : 0);
    const kbMag = Math.hypot(launchVel.x, launchVel.y);
    if ((diX !== 0 || diY !== 0) && kbMag > 1e-6) {
      const diMag = Math.hypot(diX, diY);
      const nx = launchVel.x / kbMag;
      const ny = launchVel.y / kbMag;
      const cross = nx * (diY / diMag) - ny * (diX / diMag);
      const angleShift = Math.max(-1, Math.min(1, cross)) * MOVEMENT_CONFIG.diLaunchAngleRadians;
      launchVel = rotateVec2(launchVel, angleShift);
    }

    this.velocity = launchVel;
    if (launchVel.y < -0.5) {
      this.grounded = false;
      this.onOneWayPlatform = false;
      this.coyoteFrames = 0;
    }
    this.hitstunFrames = Math.max(COMBAT_CONFIG.minHitstunFrames, hitstun);
    this.hitFlashFrames = 5;
    this.state = FighterState.Hitstun;
    this.isTumbling = true;
    this.helpless = false;
    this.landingLagFrames = 0;
    this.knockdownFrames = 0;
    this.techFrames = 0;
    this.shieldStunFrames = 0;
    this.shieldBreakFrames = 0;
    this.dodgeFrames = 0;
    this.dodgeKind = 'none';
    this.attackBufferFrames = 0;
    this.bufferedAttackId = AttackId.None;
    this.clearAttack();
    return true;
  }

  /**
   * Full incoming attack resolution accounting for invulnerability, Counter Stance,
   * Shield guard / Shield Break, Super Armor, and normal Hitstun.
   */
  resolveIncomingHit(
    damage: number,
    knockbackVelocity: Vec2,
    hitstun: number,
    attackerX: number,
    shieldDamageBonus = 0
  ): IncomingHitResult {
    if (this.dead) return { outcome: 'invulnerable' };
    if (this.invulnFrames > 0 || this.isAttackInvulnerable() || this.isDodgeInvulnerable()) {
      return { outcome: 'invulnerable' };
    }

    // 1) Counter Stance triggers automatic riposte!
    if (this.isCounterActive()) {
      const counterAtk = getAttack(this.currentAttackId, this.attackCatalog);
      const spec = counterAtk.counterWindow!;
      const riposteDamage = Math.max(
        spec.minDamage,
        Math.min(spec.maxDamage, Math.round(damage * spec.damageMultiplier))
      );
      this.facing = attackerX >= this.body.x ? 1 : -1;
      const riposteAtk = getAttack(spec.riposteAttackId, this.attackCatalog);
      this.currentAttackId = spec.riposteAttackId;
      this.attackFrame = Math.max(0, riposteAtk.startupFrames - 1);
      this.attackHasHit = false;
      this.hitGroupsHit = 0;
      this.customAttackDamageOverride = riposteDamage;
      this.customAttackKbOverride = Math.max(riposteAtk.baseKnockback, 10.5);
      this.counterFlashFrames = 12;
      this.invulnFrames = Math.max(this.invulnFrames, 8);
      return { outcome: 'countered', counterDamage: riposteDamage };
    }

    // 2) Active Shield absorption (including ShieldStun so multi-hit moves cannot bypass shield)
    if (this.state === FighterState.Shielding || this.state === FighterState.ShieldStun) {
      const shieldDmg = damage + shieldDamageBonus;
      this.shieldHp = Math.max(0, this.shieldHp - shieldDmg);
      const pushDir = this.body.x >= attackerX ? 1 : -1;
      this.velocity.x = pushDir * Math.max(2.5, Math.abs(knockbackVelocity.x) * DEFENSE_CONFIG.shieldPushbackScale);

      if (this.shieldHp <= 0) {
        this.triggerShieldBreak();
        return { outcome: 'shield_break', shieldHpRemaining: 0 };
      }

      this.state = FighterState.ShieldStun;
      this.shieldStunFrames = Math.round(
        DEFENSE_CONFIG.shieldStunBaseFrames + damage * DEFENSE_CONFIG.shieldStunPerDamage
      );
      return { outcome: 'blocked', shieldHpRemaining: this.shieldHp };
    }

    // 3) Standard hit (or Super Armor hit)
    const landed = this.applyHit(damage, knockbackVelocity, hitstun);
    return { outcome: landed ? 'hit' : 'invulnerable' };
  }

  /**
   * Returns all currently active, unconsumed hitboxes for this fighter's active attack.
   */
  activeHitboxes(): ActiveHitbox[] {
    if (this.state !== FighterState.Attacking) return [];
    const atk = getAttack(this.currentAttackId, this.attackCatalog);
    const groups = getActiveHitGroups(atk, this.attackFrame);
    if (groups.length === 0) return [];

    const out: ActiveHitbox[] = [];
    for (const g of groups) {
      if (this.hasHitGroup(g.groupIndex)) continue;
      if (g.hitbox.w <= 0 || g.hitbox.h <= 0) continue;
      const localX =
        this.facing > 0 ? g.hitbox.x : FIGHTER_BODY_WIDTH - g.hitbox.x - g.hitbox.w;
      out.push({
        groupIndex: g.groupIndex,
        box: {
          x: this.body.x + localX,
          y: this.body.y + g.hitbox.y,
          w: g.hitbox.w,
          h: g.hitbox.h,
        },
        damage: this.customAttackDamageOverride > 0 ? this.customAttackDamageOverride : g.damage,
        baseKnockback:
          this.customAttackKbOverride > 0 ? this.customAttackKbOverride : g.baseKnockback,
        hitstunFrames: g.hitstunFrames,
        knockbackAngleX: g.knockbackAngleX,
        knockbackAngleY: g.knockbackAngleY,
        shieldDamageBonus: g.shieldDamageBonus ?? atk.shieldDamageBonus,
        backstabBonus:
          g.backstabBonus ?? Boolean(atk.backstabMultiplier && atk.backstabMultiplier > 1),
        sweetspot: g.sweetspot,
      });
    }
    return out;
  }

  /**
   * Backward-compatible convenience accessor returning the first active hitbox or null.
   */
  activeHitbox(): Aabb | null {
    const boxes = this.activeHitboxes();
    return boxes.length > 0 ? boxes[0].box : null;
  }

  toSnapshot(): FighterSnapshot {
    return {
      playerIndex: this.playerIndex,
      fighterId: this.fighterId,
      body: { ...this.body },
      velocity: { ...this.velocity },
      grounded: this.grounded,
      dead: this.dead,
      damagePercent: this.damagePercent,
      stocks: this.stocks,
      facing: this.facing,
      jumpsRemaining: this.jumpsRemaining,
      state: this.state,
      currentAttackId: this.currentAttackId,
      attackFrame: this.attackFrame,
      attackHasHit: this.attackHasHit,
      hitGroupsHit: this.hitGroupsHit,
      hitstunFrames: this.hitstunFrames,
      invulnFrames: this.invulnFrames,
      coyoteFrames: this.coyoteFrames,
      jumpBufferFrames: this.jumpBufferFrames,
      dropThroughFrames: this.dropThroughFrames,
      landingLagFrames: this.landingLagFrames,
      knockdownFrames: this.knockdownFrames,
      techFrames: this.techFrames,
      onOneWayPlatform: this.onOneWayPlatform,
      shieldHp: Math.round(this.shieldHp * 10),
      shieldStunFrames: this.shieldStunFrames,
      shieldBreakFrames: this.shieldBreakFrames,
      dodgeFrames: this.dodgeFrames,
      dodgeKind: this.dodgeKind,
      helpless: this.helpless,
      counterActive: this.isCounterActive(),
    };
  }
}
