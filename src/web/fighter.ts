import {
  attackFrameIsActive,
  attackTotalFrames,
  DEFENSE_CONFIG,
  Fighter,
  FIGHTER_BODY_HEIGHT,
  FIGHTER_BODY_WIDTH,
  getAttack,
} from '../engine/index.ts';
import { COLORS, getFighterProfile, rgbaStr } from './config';
import { spriteBank } from './sprites';
import { FighterState } from './types';

export { Fighter, FIGHTER_BODY_HEIGHT, FIGHTER_BODY_WIDTH };

const INVULN_DASH: number[] = [6, 4];
const P1_SOLID = rgbaStr(COLORS.fighterP1);
const P2_SOLID = rgbaStr(COLORS.fighterP2);
const P1_CB_SOLID = rgbaStr(COLORS.fighterP1CB);
const P2_CB_SOLID = rgbaStr(COLORS.fighterP2CB);
const P1_RING = rgbaStr(COLORS.fighterP1, 0.72);
const P2_RING = rgbaStr(COLORS.fighterP2, 0.72);
const P1_CB_RING = rgbaStr(COLORS.fighterP1CB, 0.72);
const P2_CB_RING = rgbaStr(COLORS.fighterP2CB, 0.72);

export function getInterpolatedFighterOrigin(
  fighter: Readonly<Fighter>,
  alpha: number
): { x: number; y: number } {
  const t = alpha >= 0.999 ? 1 : alpha <= 0 ? 0 : alpha;
  if (t === 1) {
    return { x: fighter.body.x, y: fighter.body.y };
  }
  const dx = fighter.body.x - fighter.prevBody.x;
  const dy = fighter.body.y - fighter.prevBody.y;
  if (Math.abs(dx) > 96 || Math.abs(dy) > 96) {
    return { x: fighter.body.x, y: fighter.body.y };
  }
  return {
    x: fighter.prevBody.x + dx * t,
    y: fighter.prevBody.y + dy * t,
  };
}

/**
 * Pure Canvas 2D renderer for the authoritative headless Fighter in
 * src/engine/fighters/fighter.ts. Contains zero gameplay/physics state mutation.
 */
export function renderFighter(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  colorBlind: boolean,
  alpha = 1
): void {
  if (fighter.dead) return;

  const profile = getFighterProfile(fighter.fighterId);
  const sprite = spriteBank.get(fighter.fighterId);

  const origin = getInterpolatedFighterOrigin(fighter, alpha);
  const footX = origin.x + fighter.body.w * 0.5;
  const footY = origin.y + fighter.body.h;

  if (fighter.grounded) {
    ctx.fillStyle = 'rgba(4, 7, 16, 0.45)';
    ctx.beginPath();
    ctx.ellipse(footX, footY + 1, 30, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const pRing =
    fighter.playerIndex === 0
      ? colorBlind
        ? P1_CB_RING
        : P1_RING
      : colorBlind
        ? P2_CB_RING
        : P2_RING;

  ctx.strokeStyle = pRing;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(footX, footY + 1, 24, 5, 0, 0, Math.PI * 2);
  ctx.stroke();

  if (fighter.jumpBurstFrames > 0 && !fighter.grounded) {
    const t = 1 - fighter.jumpBurstFrames / 8;
    ctx.save();
    ctx.strokeStyle = '#dcf0ff';
    ctx.globalAlpha = (1 - t) * 0.7;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(footX, footY + 4, 16 + t * 24, 4 + t * 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Compute visual sprite transform purely from engine state & move metadata
  let scaleX = 1;
  let scaleY = 1;
  let offsetX = 0;
  let offsetY = 0;
  let rot = 0;

  const speedX = Math.abs(fighter.velocity.x);

  if (fighter.state === FighterState.Hitstun) {
    rot = -fighter.facing * 0.22;
    scaleX = 0.92;
    scaleY = 1.06;
    offsetX = ((fighter.animTick % 2) * 2 - 1) * 2;
  } else if (fighter.state === FighterState.Knockdown) {
    rot = -fighter.facing * 0.55;
    scaleX = 1.08;
    scaleY = 0.84;
    offsetY = 6;
  } else if (fighter.state === FighterState.ShieldBreak) {
    rot = Math.sin(fighter.animTick * 0.28) * 0.26;
    scaleX = 0.94;
    scaleY = 1.04;
  } else if (fighter.state === FighterState.Shielding || fighter.state === FighterState.ShieldStun) {
    scaleX = 1.04;
    scaleY = 0.92;
    offsetY = 2;
  } else if (fighter.state === FighterState.Dodge) {
    if (fighter.dodgeKind === 'roll') {
      rot = fighter.dodgeDir * 0.34;
      scaleX = 1.08;
      scaleY = 0.88;
    } else if (fighter.dodgeKind === 'spot') {
      scaleX = 0.86;
      scaleY = 1.08;
    } else {
      rot = fighter.facing * 0.18;
      scaleX = 0.9;
      scaleY = 0.95;
    }
  } else if (fighter.state === FighterState.TechRoll) {
    rot = fighter.facing * 0.28;
    scaleX = 1.08;
    scaleY = 0.9;
  } else if (fighter.state === FighterState.Landing) {
    scaleX = 1.12;
    scaleY = 0.88;
  } else if (fighter.state === FighterState.Attacking) {
    const atk = getAttack(fighter.currentAttackId, fighter.attackCatalog);
    const total = Math.max(1, attackTotalFrames(atk));
    const p = fighter.attackFrame / total;
    const isActive = attackFrameIsActive(atk, fighter.attackFrame);
    const anim = atk.animation;

    if (anim?.pose === 'spin' || anim?.pose === 'upper_ascent') {
      rot = fighter.facing * p * Math.PI * 1.8;
      scaleX = 1.06;
      scaleY = 0.96;
    } else if (anim?.pose === 'counter') {
      scaleX = 0.94;
      scaleY = 1.04;
      rot = -fighter.facing * 0.08;
    } else if (anim?.pose === 'uppercut') {
      offsetY = isActive ? -8 : 0;
      rot = -fighter.facing * (isActive ? 0.14 : 0.04);
      scaleX = 0.94;
      scaleY = isActive ? 1.1 : 0.98;
    } else if (anim?.pose === 'low_sweep') {
      offsetY = 4;
      offsetX = fighter.facing * (isActive ? anim.lungePx ?? 10 : 0);
      scaleX = 1.1;
      scaleY = 0.88;
    } else if (anim?.pose === 'dive_kick') {
      rot = fighter.facing * 0.35;
      scaleX = 0.95;
      scaleY = 1.08;
    } else {
      const lungePx = anim?.lungePx ?? 12;
      const lunge = isActive ? lungePx : p < 0.35 ? -lungePx * 0.35 : (1 - p) * lungePx * 0.6;
      offsetX = fighter.facing * lunge;
      rot = fighter.facing * (isActive ? anim?.tiltAngle ?? 0.14 : -0.05);
      scaleX = isActive ? 1.1 : 0.97;
      scaleY = isActive ? 0.93 : 1.03;
    }
  } else if (!fighter.grounded) {
    if (fighter.velocity.y < -2) {
      scaleX = 0.91;
      scaleY = 1.1;
      rot = fighter.facing * 0.05;
    } else {
      scaleX = 1.04;
      scaleY = 0.96;
      rot = fighter.facing * -0.04;
    }
  } else if (speedX > 0.3) {
    const cycle = fighter.animTick * 0.35;
    offsetY = -Math.abs(Math.sin(cycle)) * 6;
    rot = fighter.facing * (0.09 + Math.sin(cycle) * 0.04);
    scaleX = 1.03;
    scaleY = 0.97;
  } else {
    const breath = Math.sin(fighter.animTick * 0.09);
    scaleY = 1 + breath * 0.025;
    scaleX = 1 - breath * 0.015;
  }

  if (fighter.landSquashFrames > 0) {
    const s = fighter.landSquashFrames / 6;
    scaleX *= 1 + 0.14 * s;
    scaleY *= 1 - 0.12 * s;
  }

  let bodyAlpha = 1.0;
  if (fighter.state === FighterState.Dodge) {
    bodyAlpha = fighter.isDodgeInvulnerable() ? 0.38 : 0.76;
  } else if (fighter.invulnFrames > 0 && Math.floor(fighter.invulnFrames / 4) % 2 === 0) {
    bodyAlpha = 0.45;
  } else if (fighter.helpless) {
    bodyAlpha = 0.72;
  }

  const targetH = 116;

  ctx.save();
  ctx.globalAlpha = bodyAlpha;
  ctx.translate(footX + offsetX, footY + offsetY);
  ctx.rotate(rot);
  ctx.scale(fighter.facing * scaleX, scaleY);
  ctx.imageSmoothingEnabled = false;

  if (sprite) {
    const aspect = sprite.width / Math.max(1, sprite.height);
    const drawH = targetH;
    const drawW = drawH * aspect;
    const src = fighter.hitFlashFrames > 0 ? sprite.flashCanvas : sprite.canvas;
    ctx.drawImage(src, -drawW * 0.5, -drawH + 4, drawW, drawH);
  } else {
    ctx.fillStyle =
      fighter.playerIndex === 0
        ? colorBlind
          ? P1_CB_SOLID
          : P1_SOLID
        : colorBlind
          ? P2_CB_SOLID
          : P2_SOLID;
    ctx.fillRect(-24, -64, 48, 64);
  }

  ctx.restore();

  // Dynamic weapon slash arc VFX during attack active/startup frames
  if (fighter.state === FighterState.Attacking) {
    renderWeaponSlash(ctx, fighter, origin.x, origin.y, profile.slashPrimary, profile.slashSecondary);
  }

  // Active Shield Bubble
  if (fighter.state === FighterState.Shielding || fighter.state === FighterState.ShieldStun) {
    const ratio = Math.max(0.28, fighter.shieldHp / DEFENSE_CONFIG.maxShieldHp);
    const radius = 24 + 28 * ratio;
    const cy = origin.y + fighter.body.h * 0.44;
    ctx.save();
    ctx.fillStyle =
      fighter.state === FighterState.ShieldStun
        ? 'rgba(255, 220, 120, 0.28)'
        : fighter.playerIndex === 0
          ? 'rgba(110, 210, 255, 0.22)'
          : 'rgba(255, 130, 110, 0.22)';
    ctx.strokeStyle =
      fighter.state === FighterState.ShieldStun
        ? '#ffe082'
        : fighter.playerIndex === 0
          ? 'rgba(155, 230, 255, 0.85)'
          : 'rgba(255, 165, 145, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(footX, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Counter Stance / Counter Trigger Aura
  if (fighter.isCounterActive() || fighter.counterFlashFrames > 0) {
    const cy = origin.y + fighter.body.h * 0.42;
    ctx.save();
    ctx.strokeStyle = fighter.counterFlashFrames > 0 ? '#ffffff' : '#ffe885';
    ctx.lineWidth = fighter.counterFlashFrames > 0 ? 3.5 : 2;
    ctx.beginPath();
    ctx.moveTo(footX, cy - 36);
    ctx.lineTo(footX + 32, cy);
    ctx.lineTo(footX, cy + 36);
    ctx.lineTo(footX - 32, cy);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  // Shield Break Dizzy Ring
  if (fighter.state === FighterState.ShieldBreak) {
    const cy = origin.y - 10;
    ctx.save();
    ctx.strokeStyle = '#ff6b57';
    ctx.lineWidth = 2;
    const orbX = footX + Math.cos(fighter.animTick * 0.24) * 20;
    ctx.beginPath();
    ctx.ellipse(footX, cy, 22, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(orbX - 3, cy - 3, 6, 6);
    ctx.restore();
  }

  // Respawn / tech invulnerability protective aura ring
  if (fighter.invulnFrames > 0) {
    ctx.save();
    ctx.strokeStyle =
      fighter.state === FighterState.TechRoll
        ? 'rgba(130, 235, 255, 0.75)'
        : 'rgba(230, 245, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash(INVULN_DASH);
    ctx.beginPath();
    ctx.arc(footX, origin.y + 20, 48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function renderWeaponSlash(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  originX: number,
  originY: number,
  primary: string,
  secondary: string
): void {
  const atk = getAttack(fighter.currentAttackId, fighter.attackCatalog);
  const activeStart = atk.startupFrames;
  const activeEnd = atk.startupFrames + atk.activeFrames + 2;
  if (fighter.attackFrame < activeStart || fighter.attackFrame > activeEnd) return;

  const progress =
    (fighter.attackFrame - activeStart) / Math.max(1, activeEnd - activeStart);
  const alpha = Math.max(0, 1 - progress * 0.85);
  const cx = originX + fighter.body.w * 0.5;
  const cy = originY + fighter.body.h * 0.42;
  const radius = atk.vfx?.arcRadius ?? 44;
  const style = atk.animation?.trailStyle ?? 'arc';

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.scale(fighter.facing, 1);

  if (style === 'spin') {
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 10 * (1 - progress * 0.5);
    ctx.beginPath();
    ctx.arc(0, 0, radius, -Math.PI * 0.85 + progress * 2.8, Math.PI * 0.9 + progress * 2.8);
    ctx.stroke();

    ctx.strokeStyle = primary;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 2, -Math.PI * 0.6 + progress * 2.8, Math.PI * 0.7 + progress * 2.8);
    ctx.stroke();
  } else if (style === 'twin_arc') {
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 10 * (1 - progress * 0.45);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(14, -4, radius, -Math.PI * 0.48, Math.PI * 0.22);
    ctx.stroke();

    ctx.strokeStyle = primary;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(18, 6, radius - 4, -Math.PI * 0.22, Math.PI * 0.48);
    ctx.stroke();
  } else if (style === 'thrust' || style === 'ember_flash') {
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 9 * (1 - progress * 0.45);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(14 + radius * 1.15, style === 'ember_flash' ? -4 : 0);
    ctx.stroke();

    ctx.strokeStyle = primary;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(18 + radius * 1.15, style === 'ember_flash' ? -3 : 0);
    ctx.stroke();
  } else if (style === 'crescent') {
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 12 * (1 - progress * 0.45);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(8, -12, radius, -Math.PI * 0.85, -Math.PI * 0.1);
    ctx.stroke();

    ctx.strokeStyle = primary;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(10, -14, radius + 2, -Math.PI * 0.8, -Math.PI * 0.15);
    ctx.stroke();
  } else {
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 12 * (1 - progress * 0.45);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(16, 4, radius, -Math.PI * 0.5, Math.PI * 0.28);
    ctx.stroke();

    ctx.strokeStyle = primary;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(20, 4, radius + 2, -Math.PI * 0.44, Math.PI * 0.22);
    ctx.stroke();
  }

  ctx.restore();
}
