import {
  aabbIntersects,
  Arena,
  type ArenaDefinition,
  type Platform,
} from '../engine/index.ts';
import type { CameraState } from './camera';
import { CONFIG } from './config';

export { aabbIntersects, Arena, type Platform };

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

interface CloudBlob {
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number;
  layer: 0 | 1;
}

interface BuildingSpec {
  readonly x: number;
  readonly w: number;
  readonly h: number;
  readonly windows: number;
  readonly antenna?: boolean;
  readonly waterTower?: boolean;
}

const CITY_FAR_BUILDINGS: readonly BuildingSpec[] = [
  { x: -160, w: 120, h: 310, windows: 4 },
  { x: -10, w: 96, h: 390, windows: 3, antenna: true },
  { x: 110, w: 140, h: 270, windows: 5 },
  { x: 270, w: 110, h: 430, windows: 4, antenna: true },
  { x: 405, w: 155, h: 320, windows: 5 },
  { x: 580, w: 115, h: 380, windows: 3 },
  { x: 720, w: 150, h: 450, windows: 5, antenna: true },
  { x: 895, w: 130, h: 300, windows: 4 },
  { x: 1045, w: 118, h: 410, windows: 4, waterTower: true },
  { x: 1185, w: 145, h: 340, windows: 5 },
  { x: 1350, w: 120, h: 380, windows: 3 },
];

const CITY_MID_BUILDINGS: readonly BuildingSpec[] = [
  { x: -120, w: 130, h: 210, windows: 4 },
  { x: 50, w: 115, h: 265, windows: 3, waterTower: true },
  { x: 230, w: 135, h: 195, windows: 4 },
  { x: 440, w: 125, h: 240, windows: 4, antenna: true },
  { x: 670, w: 140, h: 220, windows: 5 },
  { x: 870, w: 120, h: 275, windows: 3, antenna: true },
  { x: 1055, w: 145, h: 215, windows: 4 },
  { x: 1245, w: 140, h: 245, windows: 4 },
];

const STAR_COORDS: ReadonlyArray<readonly [number, number, number]> = [
  [84, 72, 2], [176, 48, 2], [254, 118, 2], [332, 64, 3], [418, 96, 2],
  [512, 42, 2], [588, 112, 2], [674, 58, 3], [752, 92, 2], [848, 44, 2],
  [924, 128, 2], [1038, 66, 2], [1128, 104, 3], [1206, 52, 2], [1294, 88, 2],
  [142, 166, 2], [386, 154, 2], [626, 168, 2], [964, 162, 2], [1174, 152, 2],
];

const CITADEL_SPIRES: ReadonlyArray<readonly [number, number, number]> = [
  [-90, 290, 68], [72, 210, 56], [248, 250, 72], [456, 195, 62],
  [764, 200, 64], [954, 245, 74], [1148, 215, 58], [1312, 280, 66],
];

const SPIRE_MONOLITHS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-60, 120, 58, 380], [115, 190, 44, 260], [340, 95, 52, 290],
  [890, 105, 54, 310], [1095, 175, 48, 270], [1260, 130, 60, 350],
];

/**
 * Procedural pixel-art-inspired Canvas 2D arena renderer.
 * Renders all four distinct stages with parallax backgrounds, atmospheric particles,
 * and 1:1 authoritative collision platform silhouettes.
 *
 * Visual status: intentional procedural Canvas 2D artwork (no external raster
 * background assets required). Strictly cosmetic — never touches gameplay state.
 */
export class ArenaRenderer {
  private particles: AmbientParticle[] = [];
  private clouds: CloudBlob[] = [];
  private visualTick = 0;

  constructor() {
    this.initParticlePool();
    this.initCloudPool();
  }

  private initParticlePool(): void {
    this.particles = [];
    // Deterministic cosmetic initial distribution via simple LCG (visual-only)
    let s = 0x1a2b3c4d;
    const next = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 0xffffffff;
    };
    for (let i = 0; i < 42; i++) {
      this.particles.push({
        x: -160 + next() * (CONFIG.renderWidth + 320),
        y: -140 + next() * (CONFIG.renderHeight + 220),
        vx: (next() - 0.5) * 0.55,
        vy: -0.35 - next() * 0.85,
        size: 2 + Math.floor(next() * 3),
        alpha: 0.25 + next() * 0.55,
        phase: next() * Math.PI * 2,
      });
    }
  }

  private initCloudPool(): void {
    this.clouds = [
      { x: -120, y: 120, w: 260, h: 42, speed: 0.14, layer: 0 },
      { x: 340, y: 82, w: 310, h: 48, speed: 0.11, layer: 0 },
      { x: 860, y: 138, w: 280, h: 44, speed: 0.15, layer: 0 },
      { x: 1240, y: 92, w: 240, h: 38, speed: 0.12, layer: 0 },
      { x: -80, y: 310, w: 220, h: 36, speed: 0.24, layer: 1 },
      { x: 470, y: 265, w: 250, h: 40, speed: 0.2, layer: 1 },
      { x: 980, y: 330, w: 230, h: 36, speed: 0.26, layer: 1 },
      { x: 180, y: 580, w: 340, h: 52, speed: 0.28, layer: 1 },
      { x: 760, y: 605, w: 380, h: 56, speed: 0.25, layer: 1 },
    ];
  }

  tickVisuals(): void {
    this.visualTick += 1;
    const minX = -200;
    const maxX = CONFIG.renderWidth + 200;
    const minY = -220;
    const maxY = CONFIG.renderHeight + 120;

    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.y < minY) {
        p.y = maxY;
      }
      if (p.x < minX) p.x = maxX;
      if (p.x > maxX) p.x = minX;
    }

    for (const c of this.clouds) {
      c.x += c.speed;
      if (c.x > CONFIG.renderWidth + 260) {
        c.x = -c.w - 220;
      }
    }
  }

  /**
   * Renders the full world-space backdrop, parallax silhouettes, atmospheric effects,
   * and authoritative 1:1 collision platforms for the active arena.
   */
  render(
    ctx: CanvasRenderingContext2D,
    arena: Arena,
    camera?: Readonly<CameraState>
  ): void {
    const camOffsetX = camera ? camera.centerX - arena.world.width * 0.5 : 0;
    const camOffsetY = camera ? camera.centerY - arena.world.height * 0.5 : 0;

    switch (arena.arenaId) {
      case 'moonlit_rooftops':
        this.renderMoonlitRooftopsBg(ctx, camOffsetX, camOffsetY);
        this.renderPlatformsMoonlit(ctx, arena.platforms);
        break;
      case 'obsidian_bridge':
        this.renderObsidianBridgeBg(ctx, camOffsetX, camOffsetY);
        this.renderPlatformsObsidian(ctx, arena.platforms);
        break;
      case 'sky_spire':
        this.renderSkySpireBg(ctx, camOffsetX, camOffsetY);
        this.renderPlatformsSkySpire(ctx, arena.platforms);
        break;
      case 'ember_citadel':
      default:
        this.renderEmberCitadelBg(ctx, camOffsetX, camOffsetY);
        this.renderPlatformsEmberCitadel(ctx, arena.platforms);
        break;
    }
  }

  // ---------------------------------------------------------------------------
  // ARENA 01 — EMBER CITADEL (Warm Volcanic Fortress)
  // ---------------------------------------------------------------------------
  private renderEmberCitadelBg(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number
  ): void {
    const bx = -240;
    const by = -260;
    const bw = CONFIG.renderWidth + 480;
    const bh = CONFIG.renderHeight + 460;

    const sky = ctx.createLinearGradient(0, by, 0, CONFIG.renderHeight + 160);
    sky.addColorStop(0, '#140c16');
    sky.addColorStop(0.45, '#2b151a');
    sky.addColorStop(0.78, '#4a1d19');
    sky.addColorStop(1, '#1a0a0c');
    ctx.fillStyle = sky;
    ctx.fillRect(bx, by, bw, bh);

    // Warm volcanic caldera glow
    const glow = ctx.createRadialGradient(
      CONFIG.renderWidth * 0.5 - camX * 0.1,
      CONFIG.renderHeight - 40,
      50,
      CONFIG.renderWidth * 0.5 - camX * 0.1,
      CONFIG.renderHeight - 40,
      740
    );
    glow.addColorStop(0, 'rgba(255, 126, 52, 0.30)');
    glow.addColorStop(0.45, 'rgba(195, 68, 36, 0.16)');
    glow.addColorStop(1, 'rgba(20, 10, 14, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(bx, by, bw, bh);

    // Far parallax volcanic peaks & distant citadel silhouette (0.18x)
    ctx.save();
    ctx.translate(camX * 0.82, camY * 0.82);
    ctx.fillStyle = '#241118';
    ctx.beginPath();
    ctx.moveTo(-240, 780);
    ctx.lineTo(-100, 410);
    ctx.lineTo(130, 520);
    ctx.lineTo(350, 320);
    ctx.lineTo(560, 480);
    ctx.lineTo(740, 355);
    ctx.lineTo(960, 495);
    ctx.lineTo(1180, 330);
    ctx.lineTo(1480, 470);
    ctx.lineTo(1540, 780);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Midground fortress spires & stone arches (0.42x parallax)
    ctx.save();
    ctx.translate(camX * 0.58, camY * 0.58);
    for (const [sx, sy, sw] of CITADEL_SPIRES) {
      ctx.fillStyle = '#331920';
      ctx.fillRect(sx, sy, sw, CONFIG.renderHeight + 180 - sy);
      // Battlement merlons (pixel-art crown)
      ctx.fillStyle = '#472329';
      ctx.fillRect(sx - 4, sy - 10, sw + 8, 12);
      ctx.fillRect(sx - 4, sy - 20, 14, 10);
      ctx.fillRect(sx + sw - 10, sy - 20, 14, 10);
      // Warm slit window glow
      ctx.fillStyle = 'rgba(255, 166, 76, 0.55)';
      ctx.fillRect(sx + Math.floor(sw * 0.5) - 4, sy + 28, 8, 22);
      // Rim light along left edge (consistent top-left lighting)
      ctx.fillStyle = 'rgba(255, 148, 84, 0.18)';
      ctx.fillRect(sx, sy, 4, CONFIG.renderHeight + 140 - sy);
    }
    ctx.restore();

    // Drifting volcanic embers
    for (const p of this.particles) {
      const flicker = 0.7 + 0.3 * Math.sin(this.visualTick * 0.08 + p.phase);
      ctx.fillStyle = `rgba(255, ${135 + Math.floor(p.phase * 14)}, 58, ${p.alpha * flicker})`;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }

    // Subtle lower magma haze near bottom blast pit
    const lava = ctx.createLinearGradient(0, CONFIG.renderHeight - 50, 0, CONFIG.renderHeight + 110);
    lava.addColorStop(0, 'rgba(225, 72, 34, 0)');
    lava.addColorStop(1, 'rgba(225, 72, 34, 0.34)');
    ctx.fillStyle = lava;
    ctx.fillRect(bx, CONFIG.renderHeight - 50, bw, 160);
  }

  private renderPlatformsEmberCitadel(
    ctx: CanvasRenderingContext2D,
    platforms: readonly Platform[]
  ): void {
    for (const p of platforms) {
      const { x, y, w, h } = p.aabb;

      // Drop shadow
      ctx.fillStyle = 'rgba(8, 4, 6, 0.55)';
      ctx.fillRect(x + 4, y + 6, w, h);

      // Ancient volcanic stone body
      const grad = ctx.createLinearGradient(0, y, 0, y + h);
      if (p.isMainFloor) {
        grad.addColorStop(0, '#5a3d3c');
        grad.addColorStop(0.4, '#3d2729');
        grad.addColorStop(1, '#25161a');
      } else {
        grad.addColorStop(0, '#6a4942');
        grad.addColorStop(1, '#3b2626');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);

      // Pixel masonry block seams
      ctx.fillStyle = 'rgba(18, 10, 12, 0.45)';
      for (let gx = x + 48; gx < x + w - 12; gx += 56) {
        ctx.fillRect(gx, y + 6, 2, h - 8);
      }
      if (h >= 40) {
        ctx.fillRect(x + 4, y + 28, w - 8, 2);
        ctx.fillRect(x + 4, y + 54, w - 8, 2);
      }

      // Crisp warm sandstone / bronze top surface highlight (exact walkable edge)
      const topH = Math.min(6, h);
      ctx.fillStyle = p.isMainFloor ? '#e4a45a' : '#f2c174';
      ctx.fillRect(x, y, w, topH);
      ctx.fillStyle = '#fff0c2';
      ctx.fillRect(x, y, w, 2);

      // Border trim
      ctx.strokeStyle = p.isMainFloor ? '#c77c3c' : '#e09d52';
      ctx.lineWidth = p.isMainFloor ? 2 : 1.5;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    }
  }

  // ---------------------------------------------------------------------------
  // ARENA 02 — MOONLIT ROOFTOPS (Deep Indigo/Violet Night City)
  // ---------------------------------------------------------------------------
  private renderMoonlitRooftopsBg(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number
  ): void {
    const bx = -240;
    const by = -260;
    const bw = CONFIG.renderWidth + 480;
    const bh = CONFIG.renderHeight + 460;

    const sky = ctx.createLinearGradient(0, by, 0, CONFIG.renderHeight + 140);
    sky.addColorStop(0, '#07091a');
    sky.addColorStop(0.5, '#131636');
    sky.addColorStop(0.85, '#221d47');
    sky.addColorStop(1, '#101228');
    ctx.fillStyle = sky;
    ctx.fillRect(bx, by, bw, bh);

    // Stars (minimal parallax)
    ctx.save();
    ctx.translate(camX * 0.92, camY * 0.92);
    for (let i = 0; i < STAR_COORDS.length; i++) {
      const [sx, sy, sz] = STAR_COORDS[i];
      const twinkle = 0.55 + 0.45 * Math.sin(this.visualTick * 0.04 + i * 1.7);
      ctx.fillStyle = `rgba(218, 228, 255, ${twinkle * 0.75})`;
      ctx.fillRect(sx, sy, sz, sz);
    }

    // Pixel-layered full moon + cool violet-blue halo
    const moonX = 965;
    const moonY = 128;
    const moonHalo = ctx.createRadialGradient(moonX, moonY, 24, moonX, moonY, 175);
    moonHalo.addColorStop(0, 'rgba(205, 222, 255, 0.34)');
    moonHalo.addColorStop(0.45, 'rgba(130, 148, 235, 0.14)');
    moonHalo.addColorStop(1, 'rgba(20, 24, 58, 0)');
    ctx.fillStyle = moonHalo;
    ctx.fillRect(moonX - 180, moonY - 180, 360, 360);

    ctx.fillStyle = '#e7efff';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c5d4f5';
    ctx.fillRect(moonX - 18, moonY - 12, 12, 10);
    ctx.fillRect(moonX + 8, moonY + 6, 14, 12);
    ctx.fillRect(moonX - 6, moonY + 18, 8, 8);
    ctx.restore();

    // Far skyline (0.2x parallax)
    ctx.save();
    ctx.translate(camX * 0.8, camY * 0.8);
    const baseLine = CONFIG.renderHeight + 120;
    for (const b of CITY_FAR_BUILDINGS) {
      const top = baseLine - b.h;
      ctx.fillStyle = '#17193a';
      ctx.fillRect(b.x, top, b.w, b.h);
      if (b.antenna) {
        ctx.fillStyle = '#2d3163';
        ctx.fillRect(b.x + Math.floor(b.w * 0.5) - 2, top - 44, 4, 44);
        // Blinking red aircraft beacon
        if (((this.visualTick >> 5) & 1) === 0) {
          ctx.fillStyle = '#ff5a7a';
          ctx.fillRect(b.x + Math.floor(b.w * 0.5) - 3, top - 48, 6, 6);
        }
      }
      // Subtle lit pixel windows
      ctx.fillStyle = 'rgba(178, 206, 255, 0.22)';
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < b.windows; c++) {
          if (((r * 7 + c * 3 + b.x) & 3) === 0) {
            ctx.fillRect(b.x + 12 + c * 22, top + 18 + r * 28, 8, 12);
          }
        }
      }
    }
    ctx.restore();

    // Midground skyline with rooftop water towers & warm street glow (0.45x parallax)
    ctx.save();
    ctx.translate(camX * 0.55, camY * 0.55);
    for (const b of CITY_MID_BUILDINGS) {
      const top = baseLine - b.h;
      ctx.fillStyle = '#1f234c';
      ctx.fillRect(b.x, top, b.w, b.h);
      // Moonlight edge highlight on top-right edge
      ctx.fillStyle = 'rgba(165, 192, 255, 0.25)';
      ctx.fillRect(b.x, top, b.w, 3);
      if (b.waterTower) {
        ctx.fillStyle = '#2b3060';
        ctx.fillRect(b.x + 24, top - 34, 34, 24);
        ctx.fillRect(b.x + 28, top - 10, 4, 10);
        ctx.fillRect(b.x + 50, top - 10, 4, 10);
      }
      if (b.antenna) {
        ctx.fillStyle = '#384078';
        ctx.fillRect(b.x + b.w - 22, top - 36, 3, 36);
        ctx.fillRect(b.x + b.w - 30, top - 24, 19, 2);
      }
      ctx.fillStyle = 'rgba(248, 214, 134, 0.34)';
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < b.windows; c++) {
          if (((r * 5 + c * 11 + b.h) % 3) === 0) {
            ctx.fillRect(b.x + 14 + c * 24, top + 20 + r * 30, 10, 14);
          }
        }
      }
    }
    ctx.restore();

    // Subtle cool night breeze motes
    for (const p of this.particles) {
      ctx.fillStyle = `rgba(170, 200, 255, ${p.alpha * 0.38})`;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, 2);
    }
  }

  private renderPlatformsMoonlit(
    ctx: CanvasRenderingContext2D,
    platforms: readonly Platform[]
  ): void {
    for (const p of platforms) {
      const { x, y, w, h } = p.aabb;

      ctx.fillStyle = 'rgba(4, 6, 18, 0.55)';
      ctx.fillRect(x + 4, y + 6, w, h);

      if (p.isMainFloor) {
        // Concrete rooftop cornice + urban parapet body
        const grad = ctx.createLinearGradient(0, y, 0, y + h);
        grad.addColorStop(0, '#3e476e');
        grad.addColorStop(0.28, '#2b3152');
        grad.addColorStop(1, '#181c33');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, w, h);

        // Rooftop architectural panel seams & neon-violet accent strip
        ctx.fillStyle = 'rgba(12, 14, 30, 0.5)';
        for (let gx = x + 64; gx < x + w - 16; gx += 72) {
          ctx.fillRect(gx, y + 10, 3, h - 14);
        }
        ctx.fillStyle = 'rgba(138, 175, 255, 0.22)';
        ctx.fillRect(x + 8, y + 16, w - 16, 3);

        // Crisp moonlit rooftop ledge
        ctx.fillStyle = '#9db7f0';
        ctx.fillRect(x, y, w, 5);
        ctx.fillStyle = '#dce8ff';
        ctx.fillRect(x, y, w, 2);

        ctx.strokeStyle = '#6f87c4';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      } else {
        // Steel skylight / penthouse catwalk one-way ledge
        const grad = ctx.createLinearGradient(0, y, 0, y + h);
        grad.addColorStop(0, '#5a6a9c');
        grad.addColorStop(1, '#2a3356');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, w, h);

        // Industrial truss lattice inside catwalk
        ctx.fillStyle = 'rgba(15, 20, 40, 0.55)';
        for (let gx = x + 16; gx < x + w - 12; gx += 22) {
          ctx.fillRect(gx, y + 6, 10, h - 9);
        }

        // Crisp cyan-silver top strip
        ctx.fillStyle = '#9ce2ff';
        ctx.fillRect(x, y, w, 4);
        ctx.strokeStyle = '#7bb8e8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // ARENA 03 — OBSIDIAN BRIDGE (Competitive Dark Volcanic Stone Span)
  // ---------------------------------------------------------------------------
  private renderObsidianBridgeBg(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number
  ): void {
    const bx = -240;
    const by = -260;
    const bw = CONFIG.renderWidth + 480;
    const bh = CONFIG.renderHeight + 460;

    // Restrained high-clarity dark slate gradient for clear tournament sightlines
    const sky = ctx.createLinearGradient(0, by, 0, CONFIG.renderHeight + 160);
    sky.addColorStop(0, '#0a0d14');
    sky.addColorStop(0.55, '#151a26');
    sky.addColorStop(0.88, '#1e1b24');
    sky.addColorStop(1, '#0d090e');
    ctx.fillStyle = sky;
    ctx.fillRect(bx, by, bw, bh);

    // Subtle deep chasm glow well below the bridge
    const chasm = ctx.createRadialGradient(
      CONFIG.renderWidth * 0.5,
      CONFIG.renderHeight + 90,
      40,
      CONFIG.renderWidth * 0.5,
      CONFIG.renderHeight + 90,
      620
    );
    chasm.addColorStop(0, 'rgba(215, 72, 46, 0.22)');
    chasm.addColorStop(0.55, 'rgba(110, 42, 48, 0.08)');
    chasm.addColorStop(1, 'rgba(10, 12, 18, 0)');
    ctx.fillStyle = chasm;
    ctx.fillRect(bx, by, bw, bh);

    // Restrained distant bridge pylons (0.35x parallax) — never clutter combat center
    ctx.save();
    ctx.translate(camX * 0.65, camY * 0.65);
    const pylons = [60, 1170];
    for (const px of pylons) {
      ctx.fillStyle = '#1c202e';
      ctx.fillRect(px, 150, 54, CONFIG.renderHeight + 160);
      ctx.fillStyle = '#293044';
      ctx.fillRect(px - 8, 150, 70, 16);
      // Subtle glowing rune slot
      ctx.fillStyle = 'rgba(245, 110, 62, 0.45)';
      ctx.fillRect(px + 23, 210, 8, 44);
    }
    ctx.restore();

    // Very subtle drifting ash motes
    for (let i = 0; i < this.particles.length; i += 2) {
      const p = this.particles[i];
      ctx.fillStyle = `rgba(235, 138, 92, ${p.alpha * 0.32})`;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
    }
  }

  private renderPlatformsObsidian(
    ctx: CanvasRenderingContext2D,
    platforms: readonly Platform[]
  ): void {
    const glowPulse = 0.62 + 0.38 * Math.sin(this.visualTick * 0.05);

    for (const p of platforms) {
      const { x, y, w, h } = p.aabb;

      ctx.fillStyle = 'rgba(2, 3, 8, 0.65)';
      ctx.fillRect(x + 4, y + 6, w, h);

      // Sharp dark volcanic obsidian silhouette
      const grad = ctx.createLinearGradient(0, y, 0, y + h);
      if (p.isMainFloor) {
        grad.addColorStop(0, '#2c3140');
        grad.addColorStop(0.35, '#1c1f2b');
        grad.addColorStop(1, '#10121a');
      } else {
        grad.addColorStop(0, '#383e52');
        grad.addColorStop(1, '#1d202e');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);

      // Angular obsidian facets & glowing ember veins inside main deck
      if (p.isMainFloor) {
        ctx.fillStyle = 'rgba(8, 10, 16, 0.65)';
        for (let gx = x + 90; gx < x + w - 40; gx += 120) {
          ctx.fillRect(gx, y + 8, 3, h - 12);
        }
        // Subtle glowing volcanic cracks
        ctx.fillStyle = `rgba(255, 104, 52, ${0.42 * glowPulse})`;
        const crackXs = [x + 170, x + 410, x + 650, x + 890];
        for (const cx of crackXs) {
          if (cx + 28 < x + w) {
            ctx.fillRect(cx, y + 26, 22, 2);
            ctx.fillRect(cx + 18, y + 28, 3, 18);
            ctx.fillRect(cx + 21, y + 44, 16, 2);
          }
        }
      }

      // High-contrast top fighting surface for tournament readability
      const topH = Math.min(5, h);
      ctx.fillStyle = p.isMainFloor ? '#c8d2e6' : '#aeb9d4';
      ctx.fillRect(x, y, w, topH);
      ctx.fillStyle = '#f2f6ff';
      ctx.fillRect(x, y, w, 2);

      // Crisp silhouette border with ember edge accent
      ctx.strokeStyle = p.isMainFloor
        ? `rgba(235, 118, 66, ${0.65 + 0.2 * glowPulse})`
        : 'rgba(172, 192, 228, 0.72)';
      ctx.lineWidth = p.isMainFloor ? 2 : 1.5;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    }
  }

  // ---------------------------------------------------------------------------
  // ARENA 04 — SKY SPIRE (Cloudborne Floating Tower)
  // ---------------------------------------------------------------------------
  private renderSkySpireBg(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number
  ): void {
    const bx = -240;
    const by = -340;
    const bw = CONFIG.renderWidth + 480;
    const bh = CONFIG.renderHeight + 560;

    // Atmospheric high-altitude cerulean-to-sunlit-mist gradient
    const sky = ctx.createLinearGradient(0, by, 0, CONFIG.renderHeight + 140);
    sky.addColorStop(0, '#13284a');
    sky.addColorStop(0.35, '#254a78');
    sky.addColorStop(0.72, '#5180ad');
    sky.addColorStop(1, '#9cc0d9');
    ctx.fillStyle = sky;
    ctx.fillRect(bx, by, bw, bh);

    // Warm sun-haze glow from upper left (consistent lighting direction)
    const sun = ctx.createRadialGradient(240 - camX * 0.1, 40 - camY * 0.1, 20, 240, 40, 540);
    sun.addColorStop(0, 'rgba(255, 244, 206, 0.35)');
    sun.addColorStop(0.45, 'rgba(255, 225, 165, 0.12)');
    sun.addColorStop(1, 'rgba(60, 110, 165, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(bx, by, bw, bh);

    // Far floating monoliths & spire silhouettes (0.2x parallax)
    ctx.save();
    ctx.translate(camX * 0.8, camY * 0.8);
    for (const [mx, my, mw, mh] of SPIRE_MONOLITHS) {
      ctx.fillStyle = 'rgba(42, 74, 116, 0.55)';
      ctx.fillRect(mx, my, mw, mh);
      // Tapered floating base
      ctx.fillRect(mx + 8, my + mh, mw - 16, 22);
      ctx.fillRect(mx + 18, my + mh + 22, mw - 36, 16);
      // Sunlit left rim
      ctx.fillStyle = 'rgba(218, 236, 255, 0.25)';
      ctx.fillRect(mx, my, 4, mh);
    }

    // Far cloud layer
    for (const c of this.clouds) {
      if (c.layer !== 0) continue;
      this.drawPixelCloud(ctx, c.x, c.y, c.w, c.h, 'rgba(216, 235, 252, 0.42)', 'rgba(155, 192, 226, 0.32)');
    }
    ctx.restore();

    // Midground cloud banks (0.45x parallax)
    ctx.save();
    ctx.translate(camX * 0.55, camY * 0.55);
    for (const c of this.clouds) {
      if (c.layer !== 1) continue;
      this.drawPixelCloud(ctx, c.x, c.y, c.w, c.h, 'rgba(236, 245, 255, 0.65)', 'rgba(164, 198, 230, 0.46)');
    }
    ctx.restore();

    // Subtle sunlit wind motes
    for (let i = 0; i < this.particles.length; i += 2) {
      const p = this.particles[i];
      ctx.fillStyle = `rgba(255, 250, 228, ${p.alpha * 0.45})`;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size + 2, 2);
    }
  }

  private drawPixelCloud(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    topColor: string,
    shadeColor: string
  ): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    ctx.fillStyle = shadeColor;
    ctx.fillRect(rx + 12, ry + Math.round(h * 0.45), w - 24, Math.round(h * 0.55));
    ctx.fillStyle = topColor;
    ctx.fillRect(rx, ry + Math.round(h * 0.25), w, Math.round(h * 0.5));
    ctx.fillRect(rx + Math.round(w * 0.16), ry, Math.round(w * 0.42), Math.round(h * 0.45));
    ctx.fillRect(rx + Math.round(w * 0.52), ry + 6, Math.round(w * 0.3), Math.round(h * 0.4));
  }

  private renderPlatformsSkySpire(
    ctx: CanvasRenderingContext2D,
    platforms: readonly Platform[]
  ): void {
    for (const p of platforms) {
      const { x, y, w, h } = p.aabb;

      ctx.fillStyle = 'rgba(18, 36, 68, 0.38)';
      ctx.fillRect(x + 4, y + 6, w, h);

      // Ivory marble & sky-temple masonry
      const grad = ctx.createLinearGradient(0, y, 0, y + h);
      if (p.isMainFloor) {
        grad.addColorStop(0, '#dbe4f0');
        grad.addColorStop(0.35, '#9cb0cc');
        grad.addColorStop(1, '#587196');
      } else {
        grad.addColorStop(0, '#e5edf7');
        grad.addColorStop(1, '#8da4c4');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);

      // Fluted temple column trim on main plinth
      if (p.isMainFloor) {
        ctx.fillStyle = 'rgba(64, 88, 126, 0.42)';
        for (let gx = x + 36; gx < x + w - 24; gx += 48) {
          ctx.fillRect(gx, y + 12, 4, h - 18);
        }
      }

      // Gilded sky-gold top surface highlight
      const topH = Math.min(5, h);
      ctx.fillStyle = '#f2cc6a';
      ctx.fillRect(x, y, w, topH);
      ctx.fillStyle = '#fff6d4';
      ctx.fillRect(x, y, w, 2);

      // Crisp bronze-navy outline for high fighter contrast against bright sky
      ctx.strokeStyle = p.isMainFloor ? '#2a4266' : '#3a5780';
      ctx.lineWidth = p.isMainFloor ? 2 : 1.5;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    }
  }
}

/**
 * Renders a crisp miniature stage preview inside Arena Select cards showing both
 * the arena's distinct atmospheric palette and its exact scaled engine collision geometry.
 */
export function renderArenaThumbnail(
  ctx: CanvasRenderingContext2D,
  def: ArenaDefinition,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Theme sky gradient & iconic motif
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  if (def.id === 'ember_citadel') {
    grad.addColorStop(0, '#180d18');
    grad.addColorStop(0.65, '#461b18');
    grad.addColorStop(1, '#240c0d');
  } else if (def.id === 'moonlit_rooftops') {
    grad.addColorStop(0, '#080b1f');
    grad.addColorStop(0.65, '#1d1c45');
    grad.addColorStop(1, '#121530');
  } else if (def.id === 'obsidian_bridge') {
    grad.addColorStop(0, '#0b0e16');
    grad.addColorStop(0.7, '#1b202e');
    grad.addColorStop(1, '#1c1114');
  } else {
    grad.addColorStop(0, '#162f56');
    grad.addColorStop(0.55, '#3b6a9c');
    grad.addColorStop(1, '#98bdd8');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Iconic miniature silhouette cue
  if (def.id === 'moonlit_rooftops') {
    ctx.fillStyle = '#e7efff';
    ctx.beginPath();
    ctx.arc(x + w - 34, y + 24, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(22, 26, 58, 0.78)';
    ctx.fillRect(x + 14, y + 48, 28, h - 48);
    ctx.fillRect(x + w - 58, y + 42, 34, h - 42);
  } else if (def.id === 'ember_citadel') {
    ctx.fillStyle = 'rgba(255, 132, 56, 0.25)';
    ctx.fillRect(x, y + h - 26, w, 26);
    ctx.fillStyle = 'rgba(54, 24, 30, 0.85)';
    ctx.fillRect(x + 20, y + 36, 18, h - 36);
    ctx.fillRect(x + w - 38, y + 36, 18, h - 36);
  } else if (def.id === 'sky_spire') {
    ctx.fillStyle = 'rgba(235, 246, 255, 0.58)';
    ctx.fillRect(x + 14, y + 28, 56, 10);
    ctx.fillRect(x + w - 76, y + 38, 62, 10);
    ctx.fillRect(x + 34, y + h - 24, 88, 12);
  } else {
    ctx.fillStyle = 'rgba(215, 72, 46, 0.22)';
    ctx.fillRect(x, y + h - 18, w, 18);
  }

  // Exact scaled engine platform geometry preview
  const sx = w / def.world.width;
  const sy = h / def.world.height;

  const drawMiniPlat = (p: Platform) => {
    const px = x + p.aabb.x * sx;
    const py = y + p.aabb.y * sy;
    const pw = Math.max(4, p.aabb.w * sx);
    const ph = Math.max(3, p.aabb.h * sy);

    ctx.fillStyle = p.isMainFloor
      ? def.id === 'sky_spire'
        ? '#c7d5e8'
        : def.id === 'obsidian_bridge'
          ? '#262b3a'
          : def.id === 'moonlit_rooftops'
            ? '#343d63'
            : '#523434'
      : def.id === 'sky_spire'
        ? '#e5eef8'
        : '#66769e';
    ctx.fillRect(px, py, pw, ph);

    ctx.fillStyle = p.isMainFloor
      ? def.id === 'ember_citadel'
        ? '#f0b668'
        : def.id === 'sky_spire'
          ? '#f5cf6b'
          : '#d6e2f8'
      : '#9ce2ff';
    ctx.fillRect(px, py, pw, 2);
  };

  drawMiniPlat(def.mainPlatform);
  for (const ep of def.elevatedPlatforms) {
    drawMiniPlat(ep);
  }

  // Subtle spawn pips on main platform
  const [sp1, sp2] = def.spawnPoints;
  ctx.fillStyle = '#eb5f4b';
  ctx.fillRect(x + (sp1.x + 20) * sx, y + (sp1.y - 18) * sy, 4, 6);
  ctx.fillStyle = '#509beb';
  ctx.fillRect(x + (sp2.x + 20) * sx, y + (sp2.y - 18) * sy, 4, 6);

  ctx.restore();
}
