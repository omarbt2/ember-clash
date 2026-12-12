import { COLORS, COMBAT, CONFIG, getFighterProfile, rgbaStr } from './config';
import { spriteBank } from './sprites';
import { MatchPhase } from './types';
import type { Fighter } from './fighter';
import { getInterpolatedFighterOrigin } from './fighter';
import type { Match } from './match';

const HUD_TEXT_COLOR = rgbaStr(COLORS.hudText);
const HUD_TEXT_CB_COLOR = rgbaStr(COLORS.hudTextColorBlind);
const HUD_STOCK_LOST_COLOR = rgbaStr(COLORS.hudStockLost);
const HIT_SPARK_OUTER_COLOR = '#fab43c';
const HIT_SPARK_INNER_COLOR = rgbaStr(COLORS.hitSparkInner);
const P1_COLOR = rgbaStr(COLORS.fighterP1);
const P2_COLOR = rgbaStr(COLORS.fighterP2);
const P1_CB_COLOR = rgbaStr(COLORS.fighterP1CB);
const P2_CB_COLOR = rgbaStr(COLORS.fighterP2CB);
const P1_RING_COLOR = rgbaStr(COLORS.fighterP1, 0.7);
const P2_RING_COLOR = rgbaStr(COLORS.fighterP2, 0.7);
const P1_CB_RING_COLOR = rgbaStr(COLORS.fighterP1CB, 0.7);
const P2_CB_RING_COLOR = rgbaStr(COLORS.fighterP2CB, 0.7);

export class Hud {
  static drawWorldOverlays(
    ctx: CanvasRenderingContext2D,
    match: Match,
    colorBlind: boolean,
    alpha = 1
  ): void {
    // Floating damage % above fighters (world space)
    ctx.save();
    ctx.font = '700 15px "JetBrains Mono", "Consolas", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    for (const f of match.fighters) {
      if (f.dead) continue;
      const dmg = `${f.damagePercent}%`;
      const origin = getInterpolatedFighterOrigin(f, alpha);
      const cx = origin.x + f.body.w * 0.5;
      const y = origin.y - 52;

      ctx.fillStyle = 'rgba(8, 12, 22, 0.85)';
      ctx.fillText(dmg, cx + 1.5, y + 1.5);
      ctx.fillStyle = colorBlind
        ? HUD_TEXT_CB_COLOR
        : f.damagePercent >= 100
          ? '#ff7a59'
          : HUD_TEXT_COLOR;
      ctx.fillText(dmg, cx, y);
    }
    ctx.restore();

    // Hit-spark burst at impact point
    if (match.hitSparkAge > 0 && match.lastHit.valid) {
      Hud.drawHitSpark(ctx, match.lastHit.x, match.lastHit.y, match.hitSparkAge);
    }
  }

  static drawHitSpark(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    age: number
  ): void {
    const total = COMBAT.hitSparkFrames;
    const t = age / total;
    const armLong = 24 * t + 6;
    const armShort = 4 * t + 2;

    ctx.save();
    ctx.translate(x, y);

    // Outer amber starburst
    ctx.fillStyle = HIT_SPARK_OUTER_COLOR;
    ctx.globalAlpha = Math.min(1, t + 0.25);
    ctx.fillRect(-armLong, -armShort, armLong * 2, armShort * 2);
    ctx.fillRect(-armShort, -armLong, armShort * 2, armLong * 2);

    ctx.rotate(Math.PI / 4);
    const diag = armLong * 0.72;
    ctx.fillRect(-diag, -armShort * 0.7, diag * 2, armShort * 1.4);
    ctx.fillRect(-armShort * 0.7, -diag, armShort * 1.4, diag * 2);

    // Hot white core
    ctx.globalAlpha = 1;
    ctx.fillStyle = HIT_SPARK_INNER_COLOR;
    const core = 7 * t + 3;
    ctx.fillRect(-core, -core, core * 2, core * 2);
    ctx.restore();
  }

  static drawScreenHud(
    ctx: CanvasRenderingContext2D,
    match: Match,
    colorBlind: boolean,
    isCpu: boolean
  ): void {
    Hud.drawFighterCard(ctx, match.fighters[0], 0, colorBlind, 'P1');
    Hud.drawFighterCard(ctx, match.fighters[1], 1, colorBlind, isCpu ? 'CPU' : 'P2');

    // Subtle controls hint bar at bottom during live match
    ctx.save();
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(200, 212, 232, 0.52)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      'A/D Move · W/Space Jump · S Down · I Up-Aim · J Attack · K Tilt · L Air · U Special · O Smash · H Shield · N Dodge · P Pause',
      CONFIG.renderWidth * 0.5,
      CONFIG.renderHeight - 10
    );
    ctx.restore();

    if (match.isIntroActive()) {
      Hud.drawBanner(
        ctx,
        match.introBannerState === 0 ? 'READY...' : 'FIGHT!',
        match.introBannerState === 0 ? '#f0d25a' : '#ff8c42'
      );
    }

    if (match.phase === MatchPhase.MatchOver) {
      const showInitial = match.koBannerTimer < COMBAT.koBannerInitialSeconds;
      if (showInitial) {
        Hud.drawBanner(ctx, 'GAME!', '#fae65a');
      } else {
        const winnerIdx = match.fighters[0].stocks > 0 ? 0 : 1;
        const winnerProfile = getFighterProfile(match.fighters[winnerIdx].fighterId);
        const tag = winnerIdx === 0 ? 'P1' : isCpu ? 'CPU' : 'P2';
        Hud.drawBanner(ctx, `${tag} WINS  —  ${winnerProfile.name}`, '#fae65a');
      }
    }
  }

  private static drawFighterCard(
    ctx: CanvasRenderingContext2D,
    fighter: Fighter,
    side: 0 | 1,
    colorBlind: boolean,
    tag: string
  ): void {
    const profile = getFighterProfile(fighter.fighterId);
    const sprite = spriteBank.get(fighter.fighterId);

    const cardW = 286;
    const cardH = 82;
    const margin = 18;
    const x = side === 0 ? margin : CONFIG.renderWidth - margin - cardW;
    const y = margin;

    const accentSolid =
      side === 0
        ? colorBlind
          ? P1_CB_COLOR
          : P1_COLOR
        : colorBlind
          ? P2_CB_COLOR
          : P2_COLOR;
    const accentRing =
      side === 0
        ? colorBlind
          ? P1_CB_RING_COLOR
          : P1_RING_COLOR
        : colorBlind
          ? P2_CB_RING_COLOR
          : P2_RING_COLOR;

    ctx.save();

    // Card panel backdrop
    ctx.fillStyle = 'rgba(14, 19, 34, 0.84)';
    ctx.fillRect(x, y, cardW, cardH);

    // Top accent border
    ctx.fillStyle = accentSolid;
    ctx.fillRect(x, y, cardW, 3);

    // Subtle frame outline
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, cardW - 1, cardH - 1);

    // Portrait frame
    const portSize = 66;
    const portX = side === 0 ? x + 8 : x + cardW - portSize - 8;
    const portY = y + 9;
    ctx.fillStyle = 'rgba(26, 35, 58, 0.9)';
    ctx.fillRect(portX, portY, portSize, portSize);
    ctx.strokeStyle = accentRing;
    ctx.strokeRect(portX + 0.5, portY + 0.5, portSize - 1, portSize - 1);

    if (sprite) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      if (side === 1) {
        ctx.translate(portX + portSize, portY);
        ctx.scale(-1, 1);
        ctx.drawImage(sprite.portraitCanvas, 0, 0, portSize, portSize);
      } else {
        ctx.drawImage(sprite.portraitCanvas, portX, portY, portSize, portSize);
      }
      ctx.restore();
    }

    const infoX = side === 0 ? x + 84 : x + cardW - 84;
    ctx.textAlign = side === 0 ? 'left' : 'right';

    // Tag + Fighter name
    ctx.font = '700 13px "JetBrains Mono", "Consolas", monospace';
    ctx.fillStyle = accentSolid;
    ctx.textBaseline = 'top';
    ctx.fillText(`${tag}  ${profile.name}`, infoX, y + 10);

    // Stock pips
    const pipW = 24;
    const pipH = 8;
    const pipGap = 6;
    const pipY = y + 30;
    for (let i = 0; i < COMBAT.startingStocks; i++) {
      const px =
        side === 0
          ? infoX + i * (pipW + pipGap)
          : infoX - (i + 1) * pipW - i * pipGap;
      if (i < fighter.stocks) {
        ctx.fillStyle = accentSolid;
        ctx.fillRect(px, pipY, pipW, pipH);
      } else {
        ctx.strokeStyle = HUD_STOCK_LOST_COLOR;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px + 0.75, pipY + 0.75, pipW - 1.5, pipH - 1.5);
      }
    }

    // Large crisp Damage % readout
    const dmgText = `${fighter.damagePercent}%`;
    ctx.font = '800 30px "JetBrains Mono", "Consolas", monospace';
    ctx.textBaseline = 'bottom';
    const dmgColor = colorBlind
      ? HUD_TEXT_CB_COLOR
      : fighter.damagePercent >= 120
        ? '#ff5f4b'
        : fighter.damagePercent >= 70
          ? '#ffd166'
          : HUD_TEXT_COLOR;
    ctx.fillStyle = dmgColor;
    ctx.fillText(dmgText, infoX, y + cardH - 6);

    ctx.restore();
  }

  private static drawBanner(
    ctx: CanvasRenderingContext2D,
    text: string,
    color: string
  ): void {
    const bandH = 92;
    const bandY = 170;

    ctx.save();
    ctx.fillStyle = 'rgba(10, 13, 22, 0.88)';
    ctx.fillRect(0, bandY, CONFIG.renderWidth, bandH);

    ctx.fillStyle = color;
    ctx.fillRect(0, bandY, CONFIG.renderWidth, 3);
    ctx.fillRect(0, bandY + bandH - 3, CONFIG.renderWidth, 3);

    ctx.font = '900 44px "JetBrains Mono", "Consolas", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillText(text, CONFIG.renderWidth * 0.5 + 3, bandY + bandH * 0.5 + 3);
    ctx.fillStyle = color;
    ctx.fillText(text, CONFIG.renderWidth * 0.5, bandY + bandH * 0.5);
    ctx.restore();
  }
}
