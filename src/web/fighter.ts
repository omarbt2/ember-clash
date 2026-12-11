import { attackFrameIsActive, attackTotalFrames, getAttack } from './attacks';
import { COLORS, COMBAT, getFighterProfile, PHYSICS, rgbaStr } from './config';
import { stepMotion } from './motion';
import { spriteBank } from './sprites';
import {
  Aabb,
  AttackId,
  CombatIntent,
  FighterId,
  FighterState,
  PlayerIntent,
  Vec2,
} from './types';
import type { Arena } from './arena';

export const FIGHTER_BODY_WIDTH = 48;
export const FIGHTER_BODY_HEIGHT = 64;

function applyGravityOnly(v: Vec2, fastFallHeld: boolean): Vec2 {
  let vy = v.y + PHYSICS.gravity;
  if (vy > PHYSICS.terminalVelocity) vy = PHYSICS.terminalVelocity;
  if (fastFallHeld && vy > 0) {
    vy += PHYSICS.gravity * (PHYSICS.fastFallMultiplier - 1.0);
    if (vy > PHYSICS.terminalVelocity) vy = PHYSICS.terminalVelocity;
  }
  return { x: v.x, y: vy };
}

export class Fighter {
  readonly playerIndex: number;
  fighterId: FighterId;

  body: Aabb = { x: 0, y: 0, w: FIGHTER_BODY_WIDTH, h: FIGHTER_BODY_HEIGHT };
  velocity: Vec2 = { x: 0, y: 0 };
  grounded = true;
  jumpsRemaining = 2;
  dead = false;
  damagePercent = 0;
  stocks: number = COMBAT.startingStocks;
  facing: 1 | -1 = 1;

  state: FighterState = FighterState.Idle;
  currentAttackId: AttackId = AttackId.None;
  attackFrame = 0;
  attackHasHit = false;
  hitstunFrames = 0;
  invulnFrames = 0;

  // Visual animation state
  animTick = 0;
  hitFlashFrames = 0;
  landSquashFrames = 0;
  jumpBurstFrames = 0;
  lastJumpedType: 'none' | 'first' | 'double' = 'none';

  constructor(playerIndex: number, fighterId: FighterId, arena: Arena) {
    this.playerIndex = playerIndex;
    this.fighterId = fighterId;
    this.stocks = COMBAT.startingStocks;
    this.respawn(arena);
  }

  respawn(arena: Arena): void {
    this.body = {
      x: arena.spawnX(this.playerIndex),
      y: arena.spawnY - FIGHTER_BODY_HEIGHT,
      w: FIGHTER_BODY_WIDTH,
      h: FIGHTER_BODY_HEIGHT,
    };
    this.velocity = { x: 0, y: 0 };
    this.grounded = true;
    this.jumpsRemaining = 2;
    this.dead = false;
    this.damagePercent = 0;
    this.facing = this.playerIndex === 0 ? 1 : -1;
    this.state = FighterState.Idle;
    this.currentAttackId = AttackId.None;
    this.attackFrame = 0;
    this.attackHasHit = false;
    this.hitstunFrames = 0;
    this.invulnFrames = 0;
    this.hitFlashFrames = 0;
    this.landSquashFrames = 0;
    this.jumpBurstFrames = 0;
    if (this.stocks === 0) {
      this.stocks = COMBAT.startingStocks;
    }
  }

  setRespawnInvulnSeconds(seconds: number): void {
    if (seconds <= 0) {
      this.invulnFrames = 0;
      return;
    }
    this.invulnFrames = Math.round(seconds * 60);
  }

  resetForRematch(arena: Arena): void {
    this.stocks = COMBAT.startingStocks;
    this.respawn(arena);
  }

  private tryStartAttack(ci: CombatIntent): boolean {
    let requested = AttackId.None;
    if (ci.nairPressed) requested = AttackId.NeutralAir;
    if (ci.ftiltPressed) requested = AttackId.ForwardTilt;
    if (ci.jabPressed) requested = AttackId.Jab;
    if (requested === AttackId.None) return false;

    const atk = getAttack(requested);
    if (atk.requiresGround && !this.grounded) return false;
    if (atk.requiresAir && this.grounded) return false;

    this.currentAttackId = requested;
    this.attackFrame = 0;
    this.attackHasHit = false;
    this.state = FighterState.Attacking;
    return true;
  }

  private advanceAttack(): void {
    this.attackFrame += 1;
    const atk = getAttack(this.currentAttackId);
    if (this.attackFrame >= attackTotalFrames(atk)) {
      this.state = FighterState.Idle;
      this.currentAttackId = AttackId.None;
      this.attackFrame = 0;
      this.attackHasHit = false;
    }
  }

  update(motionIntent: PlayerIntent, combatIntent: CombatIntent, arena: Arena): void {
    this.lastJumpedType = 'none';
    if (this.dead) return;

    this.animTick += 1;
    if (this.invulnFrames > 0) this.invulnFrames -= 1;
    if (this.hitFlashFrames > 0) this.hitFlashFrames -= 1;
    if (this.landSquashFrames > 0) this.landSquashFrames -= 1;
    if (this.jumpBurstFrames > 0) this.jumpBurstFrames -= 1;

    if (this.state === FighterState.Hitstun) {
      this.hitstunFrames -= 1;
      if (this.hitstunFrames <= 0) {
        this.hitstunFrames = 0;
        this.state = FighterState.Idle;
      }
    }

    if (this.state === FighterState.Attacking) {
      this.advanceAttack();
    }

    if (this.state === FighterState.Idle) {
      this.tryStartAttack(combatIntent);
    }

    if (this.state === FighterState.Idle) {
      if (motionIntent.moveLeft && !motionIntent.moveRight) this.facing = -1;
      if (motionIntent.moveRight && !motionIntent.moveLeft) this.facing = 1;
    }

    const wasGrounded = this.grounded;

    if (this.state === FighterState.Idle) {
      const out = stepMotion(
        {
          velocity: this.velocity,
          grounded: this.grounded,
          jumpsRemaining: this.jumpsRemaining,
        },
        motionIntent
      );
      this.velocity = out.velocity;
      this.jumpsRemaining = out.jumpsRemaining;
      this.lastJumpedType = out.jumpedType;
      if (out.jumpedType !== 'none') {
        this.jumpBurstFrames = 8;
      }
    } else {
      this.velocity = applyGravityOnly(this.velocity, motionIntent.fastFallHeld);
      // Slight ground drag during attack/hitstun so grounded swings settle naturally
      if (this.grounded) {
        this.velocity.x *= 0.86;
      }
    }

    this.body.x += this.velocity.x;
    this.body.y += this.velocity.y;

    this.grounded = arena.resolveCollision(this.body, this.velocity);
    if (!wasGrounded && this.grounded) {
      this.landSquashFrames = 6;
    }
  }

  applyHit(damage: number, knockbackVelocity: Vec2, hitstun: number): void {
    if (this.dead) return;
    if (this.invulnFrames > 0) return;

    this.damagePercent = Math.min(COMBAT.maxDamagePercent, this.damagePercent + damage);
    this.velocity = { x: knockbackVelocity.x, y: knockbackVelocity.y };
    this.hitstunFrames = Math.max(COMBAT.minHitstunFrames, hitstun);
    this.hitFlashFrames = 5;
    this.state = FighterState.Hitstun;
    this.currentAttackId = AttackId.None;
    this.attackFrame = 0;
    this.attackHasHit = false;
  }

  activeHitbox(): Aabb | null {
    if (this.state !== FighterState.Attacking) return null;
    if (this.attackHasHit) return null;
    const atk = getAttack(this.currentAttackId);
    if (!attackFrameIsActive(atk, this.attackFrame)) return null;

    const localX =
      this.facing > 0 ? atk.hitbox.x : FIGHTER_BODY_WIDTH - atk.hitbox.x - atk.hitbox.w;
    return {
      x: this.body.x + localX,
      y: this.body.y + atk.hitbox.y,
      w: atk.hitbox.w,
      h: atk.hitbox.h,
    };
  }

  render(ctx: CanvasRenderingContext2D, colorBlind: boolean): void {
    if (this.dead) return;

    const profile = getFighterProfile(this.fighterId);
    const sprite = spriteBank.get(this.fighterId);

    const footX = this.body.x + this.body.w * 0.5;
    const footY = this.body.y + this.body.h;

    // Grounded contact shadow ellipse
    if (this.grounded) {
      ctx.fillStyle = 'rgba(4, 7, 16, 0.45)';
      ctx.beginPath();
      ctx.ellipse(footX, footY + 1, 30, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player indicator chevron / ring beneath feet for crystal-clear P1 vs P2 readability
    const pCol =
      this.playerIndex === 0
        ? colorBlind
          ? COLORS.fighterP1CB
          : COLORS.fighterP1
        : colorBlind
          ? COLORS.fighterP2CB
          : COLORS.fighterP2;

    ctx.strokeStyle = rgbaStr(pCol, 0.72);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(footX, footY + 1, 24, 5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Double-jump air ring effect
    if (this.jumpBurstFrames > 0 && !this.grounded) {
      const t = 1 - this.jumpBurstFrames / 8;
      ctx.strokeStyle = `rgba(220, 240, 255, ${(1 - t) * 0.7})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(footX, footY + 4, 16 + t * 24, 4 + t * 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Compute expressive procedural animation transform for the feline sprite
    let scaleX = 1;
    let scaleY = 1;
    let offsetX = 0;
    let offsetY = 0;
    let rot = 0;

    const speedX = Math.abs(this.velocity.x);

    if (this.state === FighterState.Hitstun) {
      rot = -this.facing * 0.22;
      scaleX = 0.92;
      scaleY = 1.06;
      offsetX = (Math.random() - 0.5) * 4;
    } else if (this.state === FighterState.Attacking) {
      const atk = getAttack(this.currentAttackId);
      const total = Math.max(1, attackTotalFrames(atk));
      const p = this.attackFrame / total;
      const isActive = attackFrameIsActive(atk, this.attackFrame);
      if (this.currentAttackId === AttackId.NeutralAir) {
        rot = this.facing * p * Math.PI * 1.6;
        scaleX = 1.08;
        scaleY = 0.94;
      } else if (this.currentAttackId === AttackId.ForwardTilt) {
        const lunge = isActive ? 16 : p < 0.35 ? -6 : (1 - p) * 10;
        offsetX = this.facing * lunge;
        rot = this.facing * (isActive ? 0.16 : -0.06);
        scaleX = isActive ? 1.12 : 0.96;
        scaleY = isActive ? 0.92 : 1.04;
      } else {
        const lunge = isActive ? 11 : (1 - p) * 5;
        offsetX = this.facing * lunge;
        rot = this.facing * (isActive ? 0.1 : 0);
        scaleX = isActive ? 1.08 : 1.0;
        scaleY = isActive ? 0.95 : 1.0;
      }
    } else if (!this.grounded) {
      // Rising stretch vs falling tuck
      if (this.velocity.y < -2) {
        scaleX = 0.91;
        scaleY = 1.1;
        rot = this.facing * 0.05;
      } else {
        scaleX = 1.04;
        scaleY = 0.96;
        rot = this.facing * -0.04;
      }
    } else if (speedX > 0.3) {
      // Agile feline run stride
      const cycle = this.animTick * 0.35;
      offsetY = -Math.abs(Math.sin(cycle)) * 6;
      rot = this.facing * (0.09 + Math.sin(cycle) * 0.04);
      scaleX = 1.03;
      scaleY = 0.97;
    } else {
      // Rhythmic martial-arts breathing idle
      const breath = Math.sin(this.animTick * 0.09);
      scaleY = 1 + breath * 0.025;
      scaleX = 1 - breath * 0.015;
    }

    if (this.landSquashFrames > 0) {
      const s = this.landSquashFrames / 6;
      scaleX *= 1 + 0.14 * s;
      scaleY *= 1 - 0.12 * s;
    }

    // Invulnerability blink
    const invulnAlpha =
      this.invulnFrames > 0 && Math.floor(this.invulnFrames / 4) % 2 === 0 ? 0.45 : 1.0;

    // Render crisp pixel-art feline warrior sprite (scaled tall & athletic to ~118px height)
    const targetH = 116;

    ctx.save();
    ctx.globalAlpha = invulnAlpha;
    ctx.translate(footX + offsetX, footY + offsetY);
    ctx.rotate(rot);
    ctx.scale(this.facing * scaleX, scaleY);
    ctx.imageSmoothingEnabled = false;

    if (sprite) {
      const aspect = sprite.width / Math.max(1, sprite.height);
      const drawH = targetH;
      const drawW = drawH * aspect;
      const src = this.hitFlashFrames > 0 ? sprite.flashCanvas : sprite.canvas;
      ctx.drawImage(src, -drawW * 0.5, -drawH + 4, drawW, drawH);
    } else {
      // Brief fallback while image decodes
      ctx.fillStyle = rgbaStr(pCol);
      ctx.fillRect(-24, -64, 48, 64);
    }

    ctx.restore();

    // Dynamic weapon slash arc VFX during attack active/startup frames
    if (this.state === FighterState.Attacking) {
      this.renderWeaponSlash(ctx, profile.slashPrimary, profile.slashSecondary);
    }

    // Respawn invulnerability protective aura ring
    if (this.invulnFrames > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(230, 245, 255, 0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(footX, this.body.y + 20, 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderWeaponSlash(
    ctx: CanvasRenderingContext2D,
    primary: string,
    secondary: string
  ): void {
    const atk = getAttack(this.currentAttackId);
    const activeStart = atk.startupFrames;
    const activeEnd = atk.startupFrames + atk.activeFrames + 2;
    if (this.attackFrame < activeStart || this.attackFrame > activeEnd) return;

    const progress =
      (this.attackFrame - activeStart) / Math.max(1, activeEnd - activeStart);
    const alpha = Math.max(0, 1 - progress * 0.85);
    const cx = this.body.x + this.body.w * 0.5;
    const cy = this.body.y + this.body.h * 0.42;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.scale(this.facing, 1);

    if (this.currentAttackId === AttackId.NeutralAir) {
      // Full 360 spinning blade slash ring
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 10 * (1 - progress * 0.5);
      ctx.beginPath();
      ctx.arc(0, 0, 44, -Math.PI * 0.8 + progress * 2.5, Math.PI * 0.9 + progress * 2.5);
      ctx.stroke();

      ctx.strokeStyle = primary;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 46, -Math.PI * 0.6 + progress * 2.5, Math.PI * 0.7 + progress * 2.5);
      ctx.stroke();
    } else if (this.currentAttackId === AttackId.ForwardTilt) {
      // Wide sweeping heavy curved blade arc
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 14 * (1 - progress * 0.45);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(16, 4, 48, -Math.PI * 0.52, Math.PI * 0.28);
      ctx.stroke();

      ctx.strokeStyle = primary;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(20, 4, 50, -Math.PI * 0.46, Math.PI * 0.22);
      ctx.stroke();
    } else {
      // Fast crisp jab slash streak
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 9 * (1 - progress * 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(14, -4);
      ctx.quadraticCurveTo(38, -10, 52, 4);
      ctx.stroke();

      ctx.strokeStyle = primary;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(18, -3);
      ctx.quadraticCurveTo(40, -8, 54, 4);
      ctx.stroke();
    }

    ctx.restore();
  }
}
