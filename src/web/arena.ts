import {
  aabbIntersects,
  Arena,
  type Platform,
} from '../engine/index.ts';
import { COLORS, CONFIG, rgbaStr } from './config';

export { aabbIntersects, Arena, type Platform };

interface EmberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  hue: number;
}

/**
 * Pure Canvas 2D renderer and visual-only ember particle layer for the
 * authoritative headless Arena in src/engine/arenas/arena.ts.
 * Visual randomness here never touches or alters gameplay state.
 */
export class ArenaRenderer {
  private embers: EmberParticle[] = [];

  constructor() {
    this.initEmbers();
  }

  private initEmbers(): void {
    this.embers = [];
    for (let i = 0; i < 36; i++) {
      this.embers.push({
        x: Math.random() * CONFIG.renderWidth,
        y: Math.random() * CONFIG.renderHeight,
        vx: (Math.random() - 0.5) * 0.5,
        vy: -0.35 - Math.random() * 0.85,
        size: 2 + Math.floor(Math.random() * 3),
        alpha: 0.25 + Math.random() * 0.55,
        hue: 22 + Math.random() * 26,
      });
    }
  }

  tickVisuals(): void {
    for (const e of this.embers) {
      e.x += e.vx;
      e.y += e.vy;
      if (e.y < -12) {
        e.y = CONFIG.renderHeight + 12;
        e.x = Math.random() * CONFIG.renderWidth;
      }
      if (e.x < -12) e.x = CONFIG.renderWidth + 12;
      if (e.x > CONFIG.renderWidth + 12) e.x = -12;
    }
  }

  render(ctx: CanvasRenderingContext2D, arena: Arena): void {
    const W = CONFIG.renderWidth;
    const H = CONFIG.renderHeight;

    // Deep vertical twilight arena sky gradient (matching ArtConfig.h)
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, rgbaStr(COLORS.arenaBgTop));
    sky.addColorStop(0.7, '#101628');
    sky.addColorStop(1, rgbaStr(COLORS.arenaBgBottom));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Subtle distant arena silhouette pillars & ember glow at horizon
    const glow = ctx.createRadialGradient(W * 0.5, H - 60, 40, W * 0.5, H - 60, 560);
    glow.addColorStop(0, 'rgba(220, 110, 48, 0.14)');
    glow.addColorStop(0.55, 'rgba(70, 110, 175, 0.06)');
    glow.addColorStop(1, 'rgba(8, 12, 24, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Subtle architectural horizon columns
    ctx.fillStyle = 'rgba(26, 36, 62, 0.45)';
    const pillars = [150, 390, 860, 1080];
    for (const px of pillars) {
      ctx.fillRect(px, 210, 44, H - 210);
      ctx.fillStyle = 'rgba(42, 58, 92, 0.35)';
      ctx.fillRect(px + 6, 210, 8, H - 210);
      ctx.fillStyle = 'rgba(26, 36, 62, 0.45)';
    }

    // Floating ember motes
    for (const e of this.embers) {
      ctx.fillStyle = `hsla(${e.hue}, 95%, 64%, ${e.alpha})`;
      ctx.fillRect(Math.round(e.x), Math.round(e.y), e.size, e.size);
    }

    // Blast-zone hazard glow along bottom pit edges
    const pitGrad = ctx.createLinearGradient(0, H - 40, 0, H);
    pitGrad.addColorStop(0, 'rgba(180, 40, 48, 0)');
    pitGrad.addColorStop(1, 'rgba(180, 40, 48, 0.25)');
    ctx.fillStyle = pitGrad;
    ctx.fillRect(0, H - 40, W, 40);

    // Render authoritative engine platforms
    for (const p of arena.platforms) {
      const { x, y, w, h } = p.aabb;

      // Subtle under-shadow
      ctx.fillStyle = 'rgba(4, 6, 14, 0.45)';
      ctx.fillRect(x + 4, y + 6, w, h);

      // Platform body with vertical shading
      const bodyGrad = ctx.createLinearGradient(0, y, 0, y + h);
      bodyGrad.addColorStop(0, rgbaStr(COLORS.arenaPlatformBody));
      bodyGrad.addColorStop(1, '#1d3654');
      ctx.fillStyle = bodyGrad;
      ctx.fillRect(x, y, w, h);

      // Subtle stone bevel lines
      ctx.fillStyle = 'rgba(12, 22, 38, 0.35)';
      for (let gx = x + 48; gx < x + w - 16; gx += 64) {
        ctx.fillRect(gx, y + 6, 2, h - 8);
      }

      // Crisp top surface highlight strip
      const rim = Math.min(5, h);
      ctx.fillStyle = rgbaStr(COLORS.arenaPlatformTop);
      ctx.fillRect(x, y, w, rim);

      // Golden ember edge trim on main stage floor; translucent cyan rim on one-way platforms
      if (p.isMainFloor) {
        ctx.strokeStyle = rgbaStr(COLORS.arenaPlatformRim);
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      } else {
        ctx.strokeStyle = 'rgba(145, 205, 245, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
      }
    }
  }
}
