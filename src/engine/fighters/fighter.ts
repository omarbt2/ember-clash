import {
  attackTotalFrames,
  BASELINE_ATTACKS,
  getActiveHitGroups,
  getAttack,
  type AttackCatalog,
} from '../combat/attacks.ts';
import { COMBAT_CONFIG } from '../combat/config.ts';
import {
  AttackId,
  FighterState,
  type Aabb,
  type CombatIntent,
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

/**
 * Authoritative headless Fighter simulation.
 * Owns movement physics (ground accel/friction/walk-vs-run/turnaround, short/full hop,
 * 6f jump buffer, 5f coyote time, air control, DI, fast fall, one-way drop-through,
 * landing lag, knockdown, ground tech) and combat state (attacks, multi-hit tracking,
 * hitstun, interruption, invulnerability, stocks).
 * Zero DOM, Canvas, spriteBank, or Math.random() dependencies.
 */
export class Fighter {
  readonly playerIndex: number;
  fighterId: FighterId;
  attackCatalog: AttackCatalog;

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

    this.hitFlashFrames = 0;
    this.landSquashFrames = 0;
    this.jumpBurstFrames = 0;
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

  private clearAttack(): void {
    this.currentAttackId = AttackId.None;
    this.attackFrame = 0;
    this.attackHasHit = false;
    this.hitGroupsHit = 0;
  }

  private tryStartAttack(ci: CombatIntent): boolean {
    let requested = AttackId.None;
    if (ci.nairPressed) requested = AttackId.NeutralAir;
    if (ci.ftiltPressed) requested = AttackId.ForwardTilt;
    if (ci.jabPressed) requested = AttackId.Jab;
    if (requested === AttackId.None) return false;

    const atk = getAttack(requested, this.attackCatalog);
    if (atk.requiresGround && !this.grounded) return false;
    if (atk.requiresAir && this.grounded) return false;

    this.currentAttackId = requested;
    this.attackFrame = 0;
    this.attackHasHit = false;
    this.hitGroupsHit = 0;
    this.state = FighterState.Attacking;
    return true;
  }

  private advanceAttack(): void {
    this.attackFrame += 1;
    const atk = getAttack(this.currentAttackId, this.attackCatalog);
    if (this.attackFrame >= attackTotalFrames(atk)) {
      this.state = FighterState.Idle;
      this.clearAttack();
    }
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

    // Coyote time maintenance
    if (this.grounded) {
      this.coyoteFrames = MOVEMENT_CONFIG.coyoteTimeFrames;
      this.jumpsRemaining = 2;
      this.groundedTicks += 1;
    } else {
      if (this.coyoteFrames > 0) this.coyoteFrames -= 1;
      this.groundedTicks = 0;
      this.wasFastFallHeldOnGround = false;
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
    } else if (this.state === FighterState.Attacking) {
      this.advanceAttack();
    }

    // Start new attack only when actionable
    if (this.state === FighterState.Idle) {
      this.tryStartAttack(combatIntent);
    }

    const moveDir: -1 | 0 | 1 =
      motionIntent.moveRight && !motionIntent.moveLeft
        ? 1
        : motionIntent.moveLeft && !motionIntent.moveRight
          ? -1
          : 0;

    if (this.state === FighterState.Idle && moveDir !== 0) {
      this.facing = moveDir;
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
        // Preserve higher momentum if already moving faster in the same direction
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

    // 3) Jump execution (first jump via ground/coyote + buffer, or airborne double jump)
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
    this.applyGravity(motionIntent.fastFallHeld);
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

    // Gravity without player fast-fall multiplier override during hitstun
    this.applyGravity(false);
  }

  private stepAttackPhysics(motionIntent: PlayerIntent, moveDir: -1 | 0 | 1): void {
    if (this.grounded) {
      this.velocity.x *= MOVEMENT_CONFIG.attackGroundDrag;
    } else if (moveDir !== 0) {
      // Modest air drift during aerials
      const targetVx = moveDir * MOVEMENT_CONFIG.airMaxSpeed;
      this.velocity.x = moveToward(this.velocity.x, targetVx, MOVEMENT_CONFIG.airAccel * 0.5);
    }
    this.applyGravity(motionIntent.fastFallHeld);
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

    // 2) Landing during an aerial attack -> cancel into aerial landing lag
    if (preCollisionState === FighterState.Attacking) {
      this.clearAttack();
      this.state = FighterState.Landing;
      this.landingLagFrames = MOVEMENT_CONFIG.aerialLandingLagFrames;
      return;
    }

    // 3) Hard fall landing lag (unless player buffered an immediate jump!)
    if (
      preCollisionState === FighterState.Idle &&
      preCollisionVy >= MOVEMENT_CONFIG.hardLandingVelocityThreshold &&
      this.jumpBufferFrames === 0
    ) {
      this.state = FighterState.Landing;
      this.landingLagFrames = MOVEMENT_CONFIG.normalLandingLagFrames;
    }
  }

  applyHit(damage: number, knockbackVelocity: Vec2, hitstun: number): boolean {
    if (this.dead) return false;
    if (this.invulnFrames > 0) return false;

    this.damagePercent = Math.min(COMBAT_CONFIG.maxDamagePercent, this.damagePercent + damage);

    // Apply launch-frame DI angle rotation (up to +/-18 deg) based on defender's held input
    let launchVel: Vec2 = { x: knockbackVelocity.x, y: knockbackVelocity.y };
    const diX =
      (this.lastMotionIntent.moveRight ? 1 : 0) - (this.lastMotionIntent.moveLeft ? 1 : 0);
    const diY =
      (this.lastMotionIntent.fastFallHeld ? 1 : 0) - (this.lastMotionIntent.jumpHeld ? 1 : 0);
    const kbMag = Math.hypot(launchVel.x, launchVel.y);
    if ((diX !== 0 || diY !== 0) && kbMag > 1e-6) {
      const diMag = Math.hypot(diX, diY);
      const nx = launchVel.x / kbMag;
      const ny = launchVel.y / kbMag;
      // Signed cross product determines perpendicular DI deflection direction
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
    this.landingLagFrames = 0;
    this.knockdownFrames = 0;
    this.techFrames = 0;
    this.clearAttack();
    return true;
  }

  /**
   * Returns all currently active, unconsumed hitboxes for this fighter's active attack.
   * Single-hit attacks return at most 1 hitbox and become empty once hit group 0 connects.
   * Multi-hit attacks return each active hit group that has not yet connected.
   */
  activeHitboxes(): ActiveHitbox[] {
    if (this.state !== FighterState.Attacking) return [];
    const atk = getAttack(this.currentAttackId, this.attackCatalog);
    const groups = getActiveHitGroups(atk, this.attackFrame);
    if (groups.length === 0) return [];

    const out: ActiveHitbox[] = [];
    for (const g of groups) {
      if (this.hasHitGroup(g.groupIndex)) continue;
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
        damage: g.damage,
        baseKnockback: g.baseKnockback,
        hitstunFrames: g.hitstunFrames,
        knockbackAngleX: g.knockbackAngleX,
        knockbackAngleY: g.knockbackAngleY,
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
    };
  }
}
