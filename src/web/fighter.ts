import {
  attackFrameIsActive,
  attackTotalFrames,
  Fighter,
  FIGHTER_BODY_HEIGHT,
  FIGHTER_BODY_WIDTH,
  getAttack,
} from '../engine/index.ts';
import { COLORS, getFighterProfile, rgbaStr } from './config';
import { spriteBank } from './sprites';
import { AttackId, FighterState } from './types';

export { Fighter, FIGHTER_BODY_HEIGHT, FIGHTER_BODY_WIDTH };

/**
 * Pure Canvas 2D renderer for the authoritative headless Fighter in
 * src/engine/fighters/fighter.ts. Contains zero gameplay/physics state mutation.
 */
export function renderFighter(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  colorBlind: boolean
): void {
  if (fighter.dead) return;

  const profile = getFighterProfile(fighter.fighterId);
  const sprite = spriteBank.get(fighter.fighterId);

  const footX = fighter.body.x + fighter.body.w * 0.5;
  const footY = fighter.body.y + fighter.body.h;

  // Grounded contact shadow ellipse
  if (fighter.grounded) {
    ctx.fillStyle = 'rgba(4, 7, 16, 0.45)';
    ctx.beginPath();
    ctx.ellipse(footX, footY + 1, 30, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player indicator ring beneath feet
  const pCol =
    fighter.playerIndex === 0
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
  if (fighter.jumpBurstFrames > 0 && !fighter.grounded) {
    const t = 1 - fighter.jumpBurstFrames / 8;
    ctx.strokeStyle = `rgba(220, 240, 255, ${(1 - t) * 0.7})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(footX, footY + 4, 16 + t * 24, 4 + t * 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Compute visual sprite transform purely from engine state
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
    if (fighter.currentAttackId === AttackId.NeutralAir) {
      rot = fighter.facing * p * Math.PI * 1.6;
      scaleX = 1.08;
      scaleY = 0.94;
    } else if (fighter.currentAttackId === AttackId.ForwardTilt) {
      const lunge = isActive ? 16 : p < 0.35 ? -6 : (1 - p) * 10;
      offsetX = fighter.facing * lunge;
      rot = fighter.facing * (isActive ? 0.16 : -0.06);
      scaleX = isActive ? 1.12 : 0.96;
      scaleY = isActive ? 0.92 : 1.04;
    } else {
      const lunge = isActive ? 11 : (1 - p) * 5;
      offsetX = fighter.facing * lunge;
      rot = fighter.facing * (isActive ? 0.1 : 0);
      scaleX = isActive ? 1.08 : 1.0;
      scaleY = isActive ? 0.95 : 1.0;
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

  // Invulnerability blink
  const invulnAlpha =
    fighter.invulnFrames > 0 && Math.floor(fighter.invulnFrames / 4) % 2 === 0 ? 0.45 : 1.0;

  const targetH = 116;

  ctx.save();
  ctx.globalAlpha = invulnAlpha;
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
    ctx.fillStyle = rgbaStr(pCol);
    ctx.fillRect(-24, -64, 48, 64);
  }

  ctx.restore();

  // Dynamic weapon slash arc VFX during attack active/startup frames
  if (fighter.state === FighterState.Attacking) {
    renderWeaponSlash(ctx, fighter, profile.slashPrimary, profile.slashSecondary);
  }

  // Respawn / tech invulnerability protective aura ring
  if (fighter.invulnFrames > 0) {
    ctx.save();
    ctx.strokeStyle =
      fighter.state === FighterState.TechRoll
        ? 'rgba(130, 235, 255, 0.75)'
        : 'rgba(230, 245, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(footX, fighter.body.y + 20, 48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function renderWeaponSlash(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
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
  const cx = fighter.body.x + fighter.body.w * 0.5;
  const cy = fighter.body.y + fighter.body.h * 0.42;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.scale(fighter.facing, 1);

  if (fighter.currentAttackId === AttackId.NeutralAir) {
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
  } else if (fighter.currentAttackId === AttackId.ForwardTilt) {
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
