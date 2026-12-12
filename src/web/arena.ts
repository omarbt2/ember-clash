import {
  aabbIntersects,
  Arena,
  type ArenaDefinition,
  type Platform,
} from '../engine/index.ts';
import type { CameraState } from './camera';
import { CONFIG } from './config';
import { computeCroppedBlitRect, type CroppedBlitRect } from './arenaBlitMath';

export { aabbIntersects, Arena, computeCroppedBlitRect, type CroppedBlitRect, type Platform };

const CACHE_X = -320;
const CACHE_Y = -260;
const CACHE_W = 1960;
const CACHE_H = 1240;

const LAYER_Y = -140;
const LAYER_H = 1100;

export interface ArenaRenderOptions {
  readonly backgroundOnly?: boolean;
  readonly skipParticles?: boolean;
}

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  colorIdx: number;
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
  readonly neonSign?: string;
}

interface CachedPlatformSlice {
  readonly worldX: number;
  readonly worldY: number;
  readonly width: number;
  readonly height: number;
  readonly canvas: HTMLCanvasElement;
}

interface CachedArenaLayers {
  readonly key: string;
  readonly skyCanvas: HTMLCanvasElement;
  readonly farCanvas: HTMLCanvasElement;
  readonly midCanvas: HTMLCanvasElement;
  readonly platformSlices: CachedPlatformSlice[];
}

const CITY_FAR_BUILDINGS: readonly BuildingSpec[] = [
  { x: -240, w: 132, h: 330, windows: 4 },
  { x: -90, w: 102, h: 410, windows: 3, antenna: true },
  { x: 35, w: 145, h: 280, windows: 5 },
  { x: 200, w: 118, h: 445, windows: 4, antenna: true },
  { x: 340, w: 162, h: 330, windows: 5 },
  { x: 525, w: 120, h: 390, windows: 3 },
  { x: 670, w: 158, h: 465, windows: 5, antenna: true },
  { x: 855, w: 135, h: 310, windows: 4 },
  { x: 1015, w: 122, h: 420, windows: 4, waterTower: true },
  { x: 1160, w: 150, h: 350, windows: 5 },
  { x: 1335, w: 135, h: 395, windows: 4, antenna: true },
  { x: 1495, w: 130, h: 320, windows: 4 },
];

const CITY_MID_BUILDINGS: readonly BuildingSpec[] = [
  { x: -160, w: 140, h: 225, windows: 4 },
  { x: 20, w: 124, h: 278, windows: 3, waterTower: true, neonSign: '#45d9ff' },
  { x: 205, w: 142, h: 205, windows: 4 },
  { x: 420, w: 130, h: 252, windows: 4, antenna: true, neonSign: '#ff6ca8' },
  { x: 650, w: 148, h: 230, windows: 5 },
  { x: 855, w: 126, h: 286, windows: 3, antenna: true, neonSign: '#45d9ff' },
  { x: 1045, w: 152, h: 222, windows: 4, waterTower: true },
  { x: 1240, w: 146, h: 256, windows: 4 },
  { x: 1425, w: 140, h: 215, windows: 4 },
];

const STAR_COORDS: ReadonlyArray<readonly [number, number, number]> = [
  [-120, 62, 2], [-42, 108, 2], [44, 54, 2], [116, 134, 2], [186, 46, 2],
  [254, 118, 2], [332, 64, 3], [418, 96, 2], [512, 42, 2], [588, 112, 2],
  [674, 58, 3], [752, 92, 2], [848, 44, 2], [924, 128, 2], [1038, 66, 2],
  [1128, 104, 3], [1206, 52, 2], [1294, 88, 2], [1396, 118, 2], [1484, 58, 2],
  [142, 166, 2], [386, 154, 2], [626, 168, 2], [964, 162, 2], [1174, 152, 2],
  [290, -40, 2], [720, -64, 2], [1080, -48, 2], [470, -82, 3],
];

const CITADEL_SPIRES: ReadonlyArray<readonly [number, number, number]> = [
  [-190, 270, 74], [-25, 225, 62], [145, 250, 72], [360, 200, 64],
  [585, 235, 66], [790, 198, 66], [990, 240, 74], [1190, 210, 62], [1375, 265, 72],
];

const SPIRE_MONOLITHS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-190, 145, 62, 360], [-20, 110, 56, 390], [160, 185, 48, 275], [375, 92, 54, 305],
  [895, 102, 56, 320], [1105, 175, 50, 280], [1290, 128, 62, 360], [1465, 160, 54, 310],
];

const ANTENNA_BEACON_XS: readonly number[] = [-41, 257, 747, 1400];

// Precomputed zero-allocation color tables for hot-loop particles
const EMBER_COLORS: readonly string[] = ['#ff8838', '#ffa147', '#ffbe59', '#ff6d32'];
const MOON_MOTE_COLOR = '#aac8ff';
const OBSIDIAN_ASH_COLOR = '#eb8a5c';
const SKY_MOTE_COLOR = '#fffae4';
const SKY_CLOUD_FAR_TOP = '#d8ebfc';
const SKY_CLOUD_FAR_SHADE = '#9bc0e2';
const SKY_CLOUD_MID_TOP = '#ecf5ff';
const SKY_CLOUD_MID_SHADE = '#a4c6e6';

function createOffscreenCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Procedural Canvas 2D arena renderer with offscreen static layer caching.
 * Static skies, multi-depth parallax backdrops, and platform silhouettes are
 * pre-baked once per arena into offscreen canvases (zero per-frame gradient or
 * template-string allocations), while light atmospheric particles and subtle
 * beacons/ember seams animate smoothly at display refresh rate.
 *
 * Visual status: intentional procedural Canvas 2D artwork (not hand-drawn external
 * pixel sprites). Strictly cosmetic — never alters authoritative collision boxes
 * or simulation state.
 */
export class ArenaRenderer {
  private particles: AmbientParticle[] = [];
  private clouds: CloudBlob[] = [];
  private visualTime = 0;
  private activeCache: CachedArenaLayers | null = null;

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
        x: -180 + next() * (CONFIG.renderWidth + 360),
        y: -180 + next() * (CONFIG.renderHeight + 280),
        vx: (next() - 0.5) * 0.55,
        vy: -0.35 - next() * 0.85,
        size: 2 + Math.floor(next() * 3),
        alpha: 0.28 + next() * 0.52,
        phase: next() * Math.PI * 2,
        colorIdx: i % EMBER_COLORS.length,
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

  tickVisuals(dtSeconds = 1 / 60): void {
    const scale = Math.min(3, Math.max(0.05, dtSeconds * 60));
    this.visualTime += scale;
    const minX = -220;
    const maxX = CONFIG.renderWidth + 220;
    const minY = -240;
    const maxY = CONFIG.renderHeight + 140;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.x += p.vx * scale;
      p.y += p.vy * scale;
      if (p.y < minY) p.y = maxY;
      if (p.x < minX) p.x = maxX;
      if (p.x > maxX) p.x = minX;
    }

    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.x += c.speed * scale;
      if (c.x > CONFIG.renderWidth + 320) {
        c.x = -c.w - 280;
      }
    }
  }

  private getOrBuildLayers(arena: Arena): CachedArenaLayers | null {
    const key = `${arena.arenaId}:${arena.platforms.map((p) => `${p.aabb.x},${p.aabb.y},${p.aabb.w},${p.aabb.h}`).join('|')}`;
    if (this.activeCache && this.activeCache.key === key) {
      return this.activeCache;
    }

    const skyCanvas = createOffscreenCanvas(CACHE_W, CACHE_H);
    const farCanvas = createOffscreenCanvas(CACHE_W, LAYER_H);
    const midCanvas = createOffscreenCanvas(CACHE_W, LAYER_H);
    if (!skyCanvas || !farCanvas || !midCanvas) {
      return null;
    }

    const skyCtx = skyCanvas.getContext('2d', { alpha: false });
    const farCtx = farCanvas.getContext('2d');
    const midCtx = midCanvas.getContext('2d');
    if (!skyCtx || !farCtx || !midCtx) {
      return null;
    }

    skyCtx.translate(-CACHE_X, -CACHE_Y);
    farCtx.translate(-CACHE_X, -LAYER_Y);
    midCtx.translate(-CACHE_X, -LAYER_Y);

    switch (arena.arenaId) {
      case 'moonlit_rooftops':
        this.bakeMoonlitSky(skyCtx);
        this.bakeMoonlitFar(farCtx);
        this.bakeMoonlitMid(midCtx);
        break;
      case 'obsidian_bridge':
        this.bakeObsidianSky(skyCtx);
        this.bakeObsidianFar(farCtx);
        this.bakeObsidianMid(midCtx);
        break;
      case 'sky_spire':
        this.bakeSkySpireSky(skyCtx);
        this.bakeSkySpireFar(farCtx);
        this.bakeSkySpireMid(midCtx);
        break;
      case 'ember_citadel':
      default:
        this.bakeEmberSky(skyCtx);
        this.bakeEmberFar(farCtx);
        this.bakeEmberMid(midCtx);
        break;
    }

    // Bake each platform into its own tight offscreen surface (cuts platform overdraw by ~95%)
    const platformSlices: CachedPlatformSlice[] = [];
    for (const p of arena.platforms) {
      const sliceW = Math.max(16, Math.ceil(p.aabb.w) + 14);
      const sliceH = Math.max(16, Math.ceil(p.aabb.h) + 16);
      const worldX = Math.floor(p.aabb.x) - 4;
      const worldY = Math.floor(p.aabb.y) - 4;
      const pCanvas = createOffscreenCanvas(sliceW, sliceH);
      if (!pCanvas) return null;
      const pCtx = pCanvas.getContext('2d');
      if (!pCtx) return null;
      pCtx.translate(-worldX, -worldY);
      const single = [p];
      switch (arena.arenaId) {
        case 'moonlit_rooftops':
          this.bakePlatformsMoonlit(pCtx, single);
          break;
        case 'obsidian_bridge':
          this.bakePlatformsObsidian(pCtx, single);
          break;
        case 'sky_spire':
          this.bakePlatformsSkySpire(pCtx, single);
          break;
        case 'ember_citadel':
        default:
          this.bakePlatformsEmber(pCtx, single);
          break;
      }
      platformSlices.push({
        worldX,
        worldY,
        width: sliceW,
        height: sliceH,
        canvas: pCanvas,
      });
    }

    const entry: CachedArenaLayers = {
      key,
      skyCanvas,
      farCanvas,
      midCanvas,
      platformSlices,
    };
    this.activeCache = entry;
    return entry;
  }

  private drawCroppedLayer(
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    layerX: number,
    layerY: number,
    layerW: number,
    layerH: number,
    visX: number,
    visY: number,
    visW: number,
    visH: number
  ): void {
    const rect = computeCroppedBlitRect(
      layerX,
      layerY,
      layerW,
      layerH,
      visX,
      visY,
      visW,
      visH
    );
    if (!rect) return;
    ctx.drawImage(
      canvas,
      rect.sx,
      rect.sy,
      rect.sw,
      rect.sh,
      rect.dx,
      rect.dy,
      rect.sw,
      rect.sh
    );
  }

  /**
   * Renders the active arena using viewport-cropped pre-baked offscreen layers
   * and tight platform slices, plus minimal allocation-free dynamic ambient effects.
   */
  render(
    ctx: CanvasRenderingContext2D,
    arena: Arena,
    camera?: Readonly<CameraState>,
    options?: ArenaRenderOptions
  ): void {
    const camOffsetX = camera ? camera.centerX - arena.world.width * 0.5 : 0;
    const camOffsetY = camera ? camera.centerY - arena.world.height * 0.5 : 0;
    const visX = camera ? camera.x : 0;
    const visY = camera ? camera.y : 0;
    const visW = camera ? camera.visibleWidth : CONFIG.renderWidth;
    const visH = camera ? camera.visibleHeight : CONFIG.renderHeight;
    const backgroundOnly = options?.backgroundOnly === true;
    const skipParticles = options?.skipParticles === true;

    const layers = this.getOrBuildLayers(arena);
    if (layers) {
      const prevSmooth = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;

      // 1) Static deep sky backdrop (subtle 0.08x drift), viewport-cropped & opaque
      this.drawCroppedLayer(
        ctx,
        layers.skyCanvas,
        CACHE_X + camOffsetX * 0.92,
        CACHE_Y + camOffsetY * 0.92,
        CACHE_W,
        CACHE_H,
        visX,
        visY,
        visW,
        visH
      );

      // 2) Far parallax backdrop (0.2x world travel), viewport-cropped
      this.drawCroppedLayer(
        ctx,
        layers.farCanvas,
        CACHE_X + camOffsetX * 0.8,
        LAYER_Y + camOffsetY * 0.8,
        CACHE_W,
        LAYER_H,
        visX,
        visY,
        visW,
        visH
      );

      if (!backgroundOnly && !skipParticles) {
        this.renderDynamicFarAccents(ctx, arena.arenaId, camOffsetX, camOffsetY);
      }

      // 3) Midground architectural layer (0.45x world travel), viewport-cropped
      this.drawCroppedLayer(
        ctx,
        layers.midCanvas,
        CACHE_X + camOffsetX * 0.55,
        LAYER_Y + camOffsetY * 0.55,
        CACHE_W,
        LAYER_H,
        visX,
        visY,
        visW,
        visH
      );

      if (backgroundOnly) {
        ctx.imageSmoothingEnabled = prevSmooth;
        return;
      }

      if (!skipParticles) {
        this.renderDynamicMidAndParticles(ctx, arena.arenaId, camOffsetX, camOffsetY);
      }

      // 4) Pre-baked crisp 1:1 tight platform slices (cull & crop to visible camera)
      for (let i = 0; i < layers.platformSlices.length; i++) {
        const s = layers.platformSlices[i];
        this.drawCroppedLayer(
          ctx,
          s.canvas,
          s.worldX,
          s.worldY,
          s.width,
          s.height,
          visX,
          visY,
          visW,
          visH
        );
      }

      if (!skipParticles) {
        this.renderDynamicPlatformAccents(ctx, arena);
      }

      ctx.imageSmoothingEnabled = prevSmooth;
      return;
    }

    // Fallback for headless mock contexts without document.createElement('canvas')
    this.renderHeadlessFallback(ctx, arena, camOffsetX, camOffsetY, backgroundOnly, skipParticles);
  }

  private renderHeadlessFallback(
    ctx: CanvasRenderingContext2D,
    arena: Arena,
    camX: number,
    camY: number,
    backgroundOnly = false,
    skipParticles = false
  ): void {
    ctx.fillStyle = '#121828';
    ctx.fillRect(CACHE_X, CACHE_Y, CACHE_W, CACHE_H);
    if (backgroundOnly) return;
    if (!skipParticles) {
      this.renderDynamicMidAndParticles(ctx, arena.arenaId, camX, camY);
    }
    for (const p of arena.platforms) {
      ctx.fillStyle = p.isMainFloor ? '#35405c' : '#586894';
      ctx.fillRect(p.aabb.x, p.aabb.y, p.aabb.w, p.aabb.h);
    }
  }

  private renderDynamicFarAccents(
    ctx: CanvasRenderingContext2D,
    arenaId: string,
    camX: number,
    camY: number
  ): void {
    if (arenaId === 'moonlit_rooftops') {
      if (((Math.floor(this.visualTime) >> 5) & 1) === 0) {
        const baseLine = CONFIG.renderHeight + 120;
        const heights = [410, 445, 465, 395];
        ctx.save();
        ctx.translate(camX * 0.8, camY * 0.8);
        ctx.fillStyle = '#ff5a7a';
        for (let i = 0; i < ANTENNA_BEACON_XS.length; i++) {
          const top = baseLine - heights[i];
          ctx.fillRect(ANTENNA_BEACON_XS[i], top - 48, 6, 6);
        }
        ctx.restore();
      }
    } else if (arenaId === 'sky_spire') {
      ctx.save();
      ctx.translate(camX * 0.8, camY * 0.8);
      ctx.globalAlpha = 0.44;
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        if (c.layer !== 0) continue;
        this.drawPixelCloud(ctx, c.x, c.y, c.w, c.h, SKY_CLOUD_FAR_TOP, SKY_CLOUD_FAR_SHADE);
      }
      ctx.restore();
    }
  }

  private renderDynamicMidAndParticles(
    ctx: CanvasRenderingContext2D,
    arenaId: string,
    camX: number,
    camY: number
  ): void {
    if (arenaId === 'sky_spire') {
      ctx.save();
      ctx.translate(camX * 0.55, camY * 0.55);
      ctx.globalAlpha = 0.68;
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        if (c.layer !== 1) continue;
        this.drawPixelCloud(ctx, c.x, c.y, c.w, c.h, SKY_CLOUD_MID_TOP, SKY_CLOUD_MID_SHADE);
      }
      ctx.restore();
    } else if (arenaId === 'ember_citadel') {
      // Subtle animated brazier flame tongues on citadel towers
      ctx.save();
      ctx.translate(camX * 0.58, camY * 0.58);
      for (let i = 0; i < CITADEL_SPIRES.length; i++) {
        const [sx, sy, sw] = CITADEL_SPIRES[i];
        const flicker = Math.round(Math.sin(this.visualTime * 0.18 + i * 1.4) * 3);
        ctx.fillStyle = '#ff8b38';
        ctx.globalAlpha = 0.72;
        ctx.fillRect(sx + Math.floor(sw * 0.5) - 6, sy - 20 - flicker, 12, 10 + flicker);
        ctx.fillStyle = '#ffe17d';
        ctx.globalAlpha = 0.9;
        ctx.fillRect(sx + Math.floor(sw * 0.5) - 3, sy - 16 - flicker, 6, 7 + Math.max(0, flicker));
      }
      ctx.restore();
    }

    // Allocation-free atmospheric particle pass (uses globalAlpha + precomputed color strings)
    ctx.save();
    if (arenaId === 'ember_citadel') {
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        const flicker = 0.7 + 0.3 * Math.sin(this.visualTime * 0.08 + p.phase);
        ctx.globalAlpha = p.alpha * flicker;
        ctx.fillStyle = EMBER_COLORS[p.colorIdx];
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
    } else if (arenaId === 'moonlit_rooftops') {
      ctx.fillStyle = MOON_MOTE_COLOR;
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        ctx.globalAlpha = p.alpha * 0.38;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, 2);
      }
    } else if (arenaId === 'obsidian_bridge') {
      ctx.fillStyle = OBSIDIAN_ASH_COLOR;
      for (let i = 0; i < this.particles.length; i += 2) {
        const p = this.particles[i];
        ctx.globalAlpha = p.alpha * 0.34;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
      }
    } else {
      ctx.fillStyle = SKY_MOTE_COLOR;
      for (let i = 0; i < this.particles.length; i += 2) {
        const p = this.particles[i];
        ctx.globalAlpha = p.alpha * 0.45;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size + 2, 2);
      }
    }
    ctx.restore();
  }

  private renderDynamicPlatformAccents(
    ctx: CanvasRenderingContext2D,
    arena: Arena
  ): void {
    if (arena.arenaId !== 'obsidian_bridge' || !arena.mainFloor) return;
    const { x, y, w } = arena.mainFloor.aabb;
    const glowPulse = 0.55 + 0.45 * Math.sin(this.visualTime * 0.055);
    ctx.save();
    ctx.fillStyle = '#ff6a33';
    ctx.globalAlpha = 0.48 * glowPulse;
    for (let cx = x + 170; cx < x + w - 90; cx += 240) {
      ctx.fillRect(cx, y + 26, 24, 2);
      ctx.fillRect(cx + 20, y + 28, 3, 18);
      ctx.fillRect(cx + 23, y + 44, 18, 2);
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // ARENA 01 — EMBER CITADEL (Baked Offscreen Layers)
  // ---------------------------------------------------------------------------
  private bakeEmberSky(ctx: CanvasRenderingContext2D): void {
    const sky = ctx.createLinearGradient(0, CACHE_Y, 0, CONFIG.renderHeight + 180);
    sky.addColorStop(0, '#0f0914');
    sky.addColorStop(0.35, '#25111a');
    sky.addColorStop(0.7, '#4d1b18');
    sky.addColorStop(0.92, '#2d1010');
    sky.addColorStop(1, '#150709');
    ctx.fillStyle = sky;
    ctx.fillRect(CACHE_X, CACHE_Y, CACHE_W, CACHE_H);

    // Rich volcanic caldera glow
    const glow = ctx.createRadialGradient(
      CONFIG.renderWidth * 0.5,
      CONFIG.renderHeight - 20,
      40,
      CONFIG.renderWidth * 0.5,
      CONFIG.renderHeight - 20,
      860
    );
    glow.addColorStop(0, 'rgba(255, 134, 52, 0.34)');
    glow.addColorStop(0.45, 'rgba(205, 68, 32, 0.16)');
    glow.addColorStop(1, 'rgba(20, 10, 14, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(CACHE_X, CACHE_Y, CACHE_W, CACHE_H);

    // Faint atmospheric smoke bands
    ctx.fillStyle = 'rgba(255, 145, 92, 0.05)';
    ctx.fillRect(CACHE_X, 180, CACHE_W, 38);
    ctx.fillRect(CACHE_X, 310, CACHE_W, 54);
    ctx.fillStyle = 'rgba(18, 8, 12, 0.28)';
    ctx.fillRect(CACHE_X, 248, CACHE_W, 40);

    // Subtle magma horizon haze near bottom pit
    const lava = ctx.createLinearGradient(0, CONFIG.renderHeight - 70, 0, CONFIG.renderHeight + 220);
    lava.addColorStop(0, 'rgba(225, 72, 34, 0)');
    lava.addColorStop(0.65, 'rgba(225, 72, 34, 0.28)');
    lava.addColorStop(1, 'rgba(255, 110, 42, 0.52)');
    ctx.fillStyle = lava;
    ctx.fillRect(CACHE_X, CONFIG.renderHeight - 70, CACHE_W, 300);
  }

  private bakeEmberFar(ctx: CanvasRenderingContext2D): void {
    // Distant volcanic mountain range with warm rim highlights & glowing magma fissures
    ctx.fillStyle = '#220f17';
    ctx.beginPath();
    ctx.moveTo(CACHE_X, 920);
    ctx.lineTo(-260, 440);
    ctx.lineTo(-90, 390);
    ctx.lineTo(130, 520);
    ctx.lineTo(350, 305);
    ctx.lineTo(560, 475);
    ctx.lineTo(745, 340);
    ctx.lineTo(960, 490);
    ctx.lineTo(1185, 315);
    ctx.lineTo(1480, 465);
    ctx.lineTo(CACHE_X + CACHE_W, 390);
    ctx.lineTo(CACHE_X + CACHE_W, 920);
    ctx.closePath();
    ctx.fill();

    // Glowing magma cascades down mountain saddles
    ctx.fillStyle = 'rgba(255, 110, 42, 0.42)';
    ctx.fillRect(344, 345, 10, 260);
    ctx.fillRect(350, 420, 14, 190);
    ctx.fillRect(1180, 355, 8, 250);
    ctx.fillStyle = 'rgba(255, 186, 84, 0.55)';
    ctx.fillRect(347, 352, 4, 240);
    ctx.fillRect(1182, 362, 4, 235);

    // Distant jagged fortress keep silhouette on center-left ridge
    ctx.fillStyle = '#2d141b';
    ctx.fillRect(585, 338, 110, 150);
    ctx.fillRect(598, 292, 28, 46);
    ctx.fillRect(654, 282, 30, 56);
    ctx.fillStyle = 'rgba(255, 148, 72, 0.38)';
    ctx.fillRect(609, 310, 6, 16);
    ctx.fillRect(666, 302, 6, 18);
  }

  private bakeEmberMid(ctx: CanvasRenderingContext2D): void {
    // Connecting arched aqueduct spans between fortress towers
    ctx.fillStyle = '#2a131a';
    ctx.fillRect(CACHE_X, 415, CACHE_W, 24);
    for (let ax = -220; ax < 1560; ax += 120) {
      ctx.fillStyle = '#241016';
      ctx.fillRect(ax + 16, 439, 88, 12);
      ctx.fillStyle = '#3c1c22';
      ctx.fillRect(ax, 415, 18, 260);
    }

    for (const [sx, sy, sw] of CITADEL_SPIRES) {
      // Main tower shaft
      ctx.fillStyle = '#331820';
      ctx.fillRect(sx, sy, sw, CONFIG.renderHeight + 240 - sy);

      // Masonry band courses
      ctx.fillStyle = 'rgba(18, 8, 12, 0.4)';
      for (let by = sy + 42; by < CONFIG.renderHeight + 180; by += 44) {
        ctx.fillRect(sx + 4, by, sw - 8, 2);
      }

      // Battlement corbel & merlons
      ctx.fillStyle = '#4a242b';
      ctx.fillRect(sx - 5, sy - 10, sw + 10, 12);
      ctx.fillRect(sx - 5, sy - 22, 16, 12);
      ctx.fillRect(sx + sw - 11, sy - 22, 16, 12);
      ctx.fillStyle = '#643238';
      ctx.fillRect(sx - 5, sy - 22, sw + 10, 2);

      // Brazier dish on tower crown
      ctx.fillStyle = '#1b0d12';
      ctx.fillRect(sx + Math.floor(sw * 0.5) - 9, sy - 12, 18, 6);

      // Warm slit window glow
      ctx.fillStyle = 'rgba(255, 166, 76, 0.58)';
      ctx.fillRect(sx + Math.floor(sw * 0.5) - 4, sy + 28, 8, 24);
      ctx.fillRect(sx + Math.floor(sw * 0.5) - 3, sy + 76, 6, 18);

      // Consistent top-left warm rim highlight
      ctx.fillStyle = 'rgba(255, 152, 86, 0.22)';
      ctx.fillRect(sx, sy, 4, CONFIG.renderHeight + 220 - sy);
    }
  }

  private bakePlatformsEmber(ctx: CanvasRenderingContext2D, platforms: readonly Platform[]): void {
    for (const p of platforms) {
      const { x, y, w, h } = p.aabb;

      // Drop shadow
      ctx.fillStyle = 'rgba(8, 4, 6, 0.6)';
      ctx.fillRect(x + 4, y + 7, w, h);

      // Ancient volcanic stone body
      const grad = ctx.createLinearGradient(0, y, 0, y + h);
      if (p.isMainFloor) {
        grad.addColorStop(0, '#624240');
        grad.addColorStop(0.35, '#41292b');
        grad.addColorStop(1, '#231418');
      } else {
        grad.addColorStop(0, '#724e46');
        grad.addColorStop(1, '#3b2526');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);

      // Pixel masonry block seams & recessed arch niches on main deck
      ctx.fillStyle = 'rgba(18, 10, 12, 0.5)';
      for (let gx = x + 48; gx < x + w - 12; gx += 56) {
        ctx.fillRect(gx, y + 7, 2, h - 9);
      }
      if (p.isMainFloor && h >= 40) {
        ctx.fillRect(x + 4, y + 28, w - 8, 2);
        ctx.fillRect(x + 4, y + 54, w - 8, 2);
        // Subtle recessed glowing fortress vents
        for (let vx = x + 96; vx < x + w - 80; vx += 168) {
          ctx.fillStyle = '#1b0d11';
          ctx.fillRect(vx, y + 32, 24, 20);
          ctx.fillStyle = 'rgba(255, 132, 54, 0.35)';
          ctx.fillRect(vx + 6, y + 36, 12, 12);
        }
      }

      // Crisp warm sandstone / bronze top surface highlight (exact walkable edge)
      const topH = Math.min(6, h);
      ctx.fillStyle = p.isMainFloor ? '#e8a85c' : '#f4c578';
      ctx.fillRect(x, y, w, topH);
      ctx.fillStyle = '#fff2ca';
      ctx.fillRect(x, y, w, 2);

      // Border trim
      ctx.strokeStyle = p.isMainFloor ? '#cf803e' : '#e6a256';
      ctx.lineWidth = p.isMainFloor ? 2 : 1.5;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    }
  }

  // ---------------------------------------------------------------------------
  // ARENA 02 — MOONLIT ROOFTOPS (Baked Offscreen Layers)
  // ---------------------------------------------------------------------------
  private bakeMoonlitSky(ctx: CanvasRenderingContext2D): void {
    const sky = ctx.createLinearGradient(0, CACHE_Y, 0, CONFIG.renderHeight + 180);
    sky.addColorStop(0, '#050716');
    sky.addColorStop(0.45, '#121638');
    sky.addColorStop(0.82, '#241e4d');
    sky.addColorStop(1, '#101228');
    ctx.fillStyle = sky;
    ctx.fillRect(CACHE_X, CACHE_Y, CACHE_W, CACHE_H);

    // Crisp multi-magnitude stars
    for (let i = 0; i < STAR_COORDS.length; i++) {
      const [sx, sy, sz] = STAR_COORDS[i];
      ctx.fillStyle = i % 3 === 0 ? 'rgba(230, 240, 255, 0.85)' : 'rgba(182, 204, 255, 0.55)';
      ctx.fillRect(sx, sy, sz, sz);
    }

    // Pixel-layered full moon + cool violet-blue halo
    const moonX = 965;
    const moonY = 128;
    const moonHalo = ctx.createRadialGradient(moonX, moonY, 24, moonX, moonY, 210);
    moonHalo.addColorStop(0, 'rgba(215, 232, 255, 0.38)');
    moonHalo.addColorStop(0.42, 'rgba(130, 148, 235, 0.16)');
    moonHalo.addColorStop(1, 'rgba(20, 24, 58, 0)');
    ctx.fillStyle = moonHalo;
    ctx.fillRect(moonX - 220, moonY - 220, 440, 440);

    ctx.fillStyle = '#ebf2ff';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c5d4f5';
    ctx.fillRect(moonX - 20, moonY - 14, 14, 10);
    ctx.fillRect(moonX + 8, moonY + 6, 15, 13);
    ctx.fillRect(moonX - 6, moonY + 20, 10, 8);
    ctx.fillStyle = '#b4c6eb';
    ctx.fillRect(moonX - 16, moonY - 10, 6, 4);

    // Subtle stratified night cloud wisps
    ctx.fillStyle = 'rgba(148, 174, 242, 0.08)';
    ctx.fillRect(140, 144, 340, 10);
    ctx.fillRect(760, 168, 420, 12);
    ctx.fillRect(420, 214, 290, 8);
  }

  private bakeMoonlitFar(ctx: CanvasRenderingContext2D): void {
    const baseLine = CONFIG.renderHeight + 140;
    for (const b of CITY_FAR_BUILDINGS) {
      const top = baseLine - b.h;
      ctx.fillStyle = '#151838';
      ctx.fillRect(b.x, top, b.w, b.h + 120);
      // Stepped crown trim
      ctx.fillStyle = '#1e224d';
      ctx.fillRect(b.x + 8, top - 10, b.w - 16, 10);
      if (b.antenna) {
        ctx.fillStyle = '#2d3163';
        ctx.fillRect(b.x + Math.floor(b.w * 0.5) - 2, top - 44, 4, 44);
      }
      ctx.fillStyle = 'rgba(178, 206, 255, 0.24)';
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < b.windows; c++) {
          if (((r * 7 + c * 3 + Math.abs(b.x)) & 3) === 0) {
            ctx.fillRect(b.x + 12 + c * 22, top + 18 + r * 28, 8, 12);
          }
        }
      }
    }
  }

  private bakeMoonlitMid(ctx: CanvasRenderingContext2D): void {
    const baseLine = CONFIG.renderHeight + 140;
    for (const b of CITY_MID_BUILDINGS) {
      const top = baseLine - b.h;
      ctx.fillStyle = '#1e224a';
      ctx.fillRect(b.x, top, b.w, b.h + 120);

      // Moonlit cornice & side shadow
      ctx.fillStyle = 'rgba(172, 198, 255, 0.28)';
      ctx.fillRect(b.x, top, b.w, 3);
      ctx.fillStyle = 'rgba(9, 11, 28, 0.35)';
      ctx.fillRect(b.x + b.w - 12, top + 3, 12, b.h + 100);

      if (b.waterTower) {
        ctx.fillStyle = '#2c3264';
        ctx.fillRect(b.x + 24, top - 34, 34, 24);
        ctx.fillStyle = '#3b4380';
        ctx.fillRect(b.x + 22, top - 38, 38, 5);
        ctx.fillStyle = '#242952';
        ctx.fillRect(b.x + 28, top - 10, 4, 10);
        ctx.fillRect(b.x + 50, top - 10, 4, 10);
      }
      if (b.antenna) {
        ctx.fillStyle = '#384078';
        ctx.fillRect(b.x + b.w - 22, top - 36, 3, 36);
        ctx.fillRect(b.x + b.w - 30, top - 24, 19, 2);
      }
      if (b.neonSign) {
        ctx.fillStyle = '#121633';
        ctx.fillRect(b.x + 14, top - 20, 46, 16);
        ctx.fillStyle = b.neonSign;
        ctx.fillRect(b.x + 17, top - 16, 40, 3);
        ctx.fillRect(b.x + 22, top - 10, 28, 3);
      }

      // Warm apartment window glow
      ctx.fillStyle = 'rgba(248, 214, 134, 0.36)';
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < b.windows; c++) {
          if (((r * 5 + c * 11 + b.h) % 3) === 0) {
            ctx.fillRect(b.x + 14 + c * 24, top + 20 + r * 30, 10, 14);
          }
        }
      }
    }
  }

  private bakePlatformsMoonlit(
    ctx: CanvasRenderingContext2D,
    platforms: readonly Platform[]
  ): void {
    for (const p of platforms) {
      const { x, y, w, h } = p.aabb;

      ctx.fillStyle = 'rgba(4, 6, 18, 0.6)';
      ctx.fillRect(x + 4, y + 6, w, h);

      if (p.isMainFloor) {
        const grad = ctx.createLinearGradient(0, y, 0, y + h);
        grad.addColorStop(0, '#444e7a');
        grad.addColorStop(0.28, '#2d3458');
        grad.addColorStop(1, '#171b32');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, w, h);

        // Concrete panel seams & recessed HVAC louvers
        ctx.fillStyle = 'rgba(12, 14, 30, 0.55)';
        for (let gx = x + 64; gx < x + w - 16; gx += 72) {
          ctx.fillRect(gx, y + 10, 3, h - 14);
        }
        ctx.fillStyle = 'rgba(138, 175, 255, 0.24)';
        ctx.fillRect(x + 8, y + 16, w - 16, 3);
        for (let vx = x + 90; vx < x + w - 90; vx += 144) {
          ctx.fillStyle = '#191e3a';
          ctx.fillRect(vx, y + 28, 36, 22);
          ctx.fillStyle = '#5f77b5';
          ctx.fillRect(vx + 4, y + 32, 28, 2);
          ctx.fillRect(vx + 4, y + 38, 28, 2);
          ctx.fillRect(vx + 4, y + 44, 28, 2);
        }

        // Crisp moonlit rooftop ledge
        ctx.fillStyle = '#a4bef5';
        ctx.fillRect(x, y, w, 5);
        ctx.fillStyle = '#e4eeff';
        ctx.fillRect(x, y, w, 2);

        ctx.strokeStyle = '#738cc9';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      } else {
        const grad = ctx.createLinearGradient(0, y, 0, y + h);
        grad.addColorStop(0, '#6273a8');
        grad.addColorStop(1, '#2b3459');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, w, h);

        // Industrial truss cutouts
        ctx.fillStyle = 'rgba(15, 20, 40, 0.6)';
        for (let gx = x + 16; gx < x + w - 12; gx += 22) {
          ctx.fillRect(gx, y + 6, 10, h - 9);
        }

        // Crisp cyan-silver top rail
        ctx.fillStyle = '#a6e6ff';
        ctx.fillRect(x, y, w, 4);
        ctx.fillStyle = '#e8f8ff';
        ctx.fillRect(x, y, w, 1.5);
        ctx.strokeStyle = '#7ebce8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // ARENA 03 — OBSIDIAN BRIDGE (Baked Offscreen Layers)
  // ---------------------------------------------------------------------------
  private bakeObsidianSky(ctx: CanvasRenderingContext2D): void {
    const sky = ctx.createLinearGradient(0, CACHE_Y, 0, CONFIG.renderHeight + 180);
    sky.addColorStop(0, '#080b12');
    sky.addColorStop(0.5, '#131824');
    sky.addColorStop(0.84, '#1e1b24');
    sky.addColorStop(1, '#0d080c');
    ctx.fillStyle = sky;
    ctx.fillRect(CACHE_X, CACHE_Y, CACHE_W, CACHE_H);

    // Subtle deep volcanic chasm glow well below the bridge (leaves combat sightlines spotless)
    const chasm = ctx.createRadialGradient(
      CONFIG.renderWidth * 0.5,
      CONFIG.renderHeight + 110,
      40,
      CONFIG.renderWidth * 0.5,
      CONFIG.renderHeight + 110,
      720
    );
    chasm.addColorStop(0, 'rgba(225, 76, 42, 0.26)');
    chasm.addColorStop(0.55, 'rgba(115, 42, 46, 0.1)');
    chasm.addColorStop(1, 'rgba(10, 12, 18, 0)');
    ctx.fillStyle = chasm;
    ctx.fillRect(CACHE_X, CACHE_Y, CACHE_W, CACHE_H);

    // Subtle vertical light shafts flanking stage sides
    ctx.fillStyle = 'rgba(145, 165, 210, 0.035)';
    ctx.fillRect(140, CACHE_Y, 90, CACHE_H);
    ctx.fillRect(1050, CACHE_Y, 90, CACHE_H);
  }

  private bakeObsidianFar(ctx: CanvasRenderingContext2D): void {
    // Distant volcanic chasm cliffs framing left & right edges without cluttering center
    ctx.fillStyle = '#121520';
    ctx.beginPath();
    ctx.moveTo(CACHE_X, 920);
    ctx.lineTo(CACHE_X, 120);
    ctx.lineTo(150, 210);
    ctx.lineTo(240, 480);
    ctx.lineTo(310, 920);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(CACHE_X + CACHE_W, 920);
    ctx.lineTo(CACHE_X + CACHE_W, 130);
    ctx.lineTo(1140, 220);
    ctx.lineTo(1045, 490);
    ctx.lineTo(975, 920);
    ctx.closePath();
    ctx.fill();
  }

  private bakeObsidianMid(ctx: CanvasRenderingContext2D): void {
    // Monumental twin obsidian pylons + forged iron anchor chains
    const pylons = [48, 1176];
    for (const px of pylons) {
      ctx.fillStyle = '#1b1f2e';
      ctx.fillRect(px, 140, 56, CONFIG.renderHeight + 240);

      // Beveled left/top basalt highlights
      ctx.fillStyle = '#2d344a';
      ctx.fillRect(px - 10, 140, 76, 18);
      ctx.fillRect(px - 6, 126, 68, 14);
      ctx.fillStyle = 'rgba(165, 188, 228, 0.16)';
      ctx.fillRect(px, 158, 4, CONFIG.renderHeight + 180);

      // Glowing carved rune channels
      ctx.fillStyle = 'rgba(245, 110, 62, 0.48)';
      ctx.fillRect(px + 24, 205, 8, 46);
      ctx.fillRect(px + 24, 272, 8, 22);

      // Heavy pixel chain links sloping down into abyss
      ctx.fillStyle = '#262b3d';
      const dir = px < 640 ? 1 : -1;
      for (let step = 0; step < 12; step++) {
        ctx.fillRect(px + 24 + dir * step * 10, 340 + step * 18, 10, 10);
      }
    }
  }

  private bakePlatformsObsidian(
    ctx: CanvasRenderingContext2D,
    platforms: readonly Platform[]
  ): void {
    for (const p of platforms) {
      const { x, y, w, h } = p.aabb;

      ctx.fillStyle = 'rgba(2, 3, 8, 0.7)';
      ctx.fillRect(x + 4, y + 6, w, h);

      const grad = ctx.createLinearGradient(0, y, 0, y + h);
      if (p.isMainFloor) {
        grad.addColorStop(0, '#303647');
        grad.addColorStop(0.35, '#1d212e');
        grad.addColorStop(1, '#10121b');
      } else {
        grad.addColorStop(0, '#3d4459');
        grad.addColorStop(1, '#1e2230');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);

      if (p.isMainFloor) {
        // Faceted basalt masonry joints & beveled keystones
        ctx.fillStyle = 'rgba(8, 10, 16, 0.68)';
        for (let gx = x + 90; gx < x + w - 40; gx += 120) {
          ctx.fillRect(gx, y + 8, 3, h - 12);
          ctx.fillStyle = 'rgba(170, 188, 220, 0.14)';
          ctx.fillRect(gx + 3, y + 10, 18, 3);
          ctx.fillStyle = 'rgba(8, 10, 16, 0.68)';
        }
      }

      // High-contrast top fighting surface for tournament readability
      const topH = Math.min(5, h);
      ctx.fillStyle = p.isMainFloor ? '#cdd7eb' : '#b2bdd9';
      ctx.fillRect(x, y, w, topH);
      ctx.fillStyle = '#f4f8ff';
      ctx.fillRect(x, y, w, 2);

      // Crisp outline border
      ctx.strokeStyle = p.isMainFloor ? 'rgba(235, 118, 66, 0.72)' : 'rgba(176, 196, 232, 0.75)';
      ctx.lineWidth = p.isMainFloor ? 2 : 1.5;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    }
  }

  // ---------------------------------------------------------------------------
  // ARENA 04 — SKY SPIRE (Baked Offscreen Layers)
  // ---------------------------------------------------------------------------
  private bakeSkySpireSky(ctx: CanvasRenderingContext2D): void {
    const sky = ctx.createLinearGradient(0, CACHE_Y, 0, CONFIG.renderHeight + 160);
    sky.addColorStop(0, '#102444');
    sky.addColorStop(0.32, '#244978');
    sky.addColorStop(0.68, '#5382b0');
    sky.addColorStop(1, '#a2c6de');
    ctx.fillStyle = sky;
    ctx.fillRect(CACHE_X, CACHE_Y, CACHE_W, CACHE_H);

    // Warm sun-haze glow from upper left
    const sun = ctx.createRadialGradient(240, 36, 20, 240, 36, 620);
    sun.addColorStop(0, 'rgba(255, 246, 210, 0.38)');
    sun.addColorStop(0.45, 'rgba(255, 225, 165, 0.14)');
    sun.addColorStop(1, 'rgba(60, 110, 165, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(CACHE_X, CACHE_Y, CACHE_W, CACHE_H);
  }

  private bakeSkySpireFar(ctx: CanvasRenderingContext2D): void {
    // Distant sunlit horizon cloud shelf
    ctx.fillStyle = 'rgba(225, 239, 255, 0.25)';
    ctx.fillRect(CACHE_X, 620, CACHE_W, 180);

    for (const [mx, my, mw, mh] of SPIRE_MONOLITHS) {
      ctx.fillStyle = 'rgba(40, 72, 116, 0.56)';
      ctx.fillRect(mx, my, mw, mh);
      // Tapered floating island root
      ctx.fillRect(mx + 8, my + mh, mw - 16, 22);
      ctx.fillRect(mx + 18, my + mh + 22, mw - 36, 16);
      // Sunlit left rim & golden cornice
      ctx.fillStyle = 'rgba(225, 240, 255, 0.28)';
      ctx.fillRect(mx, my, 4, mh);
      ctx.fillStyle = 'rgba(242, 204, 106, 0.32)';
      ctx.fillRect(mx, my, mw, 4);
    }
  }

  private bakeSkySpireMid(ctx: CanvasRenderingContext2D): void {
    // Subtle sunlit floating temple arch ruins on outer edges (keeping combat lanes clear)
    const ruins = [
      { x: 42, y: 390, w: 68, h: 140 },
      { x: 1170, y: 375, w: 68, h: 140 },
    ];
    for (const r of ruins) {
      ctx.fillStyle = 'rgba(62, 96, 142, 0.62)';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = 'rgba(232, 242, 255, 0.35)';
      ctx.fillRect(r.x - 6, r.y - 8, r.w + 12, 10);
      ctx.fillStyle = 'rgba(242, 204, 106, 0.48)';
      ctx.fillRect(r.x - 6, r.y - 10, r.w + 12, 3);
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

  private bakePlatformsSkySpire(
    ctx: CanvasRenderingContext2D,
    platforms: readonly Platform[]
  ): void {
    for (const p of platforms) {
      const { x, y, w, h } = p.aabb;

      ctx.fillStyle = 'rgba(18, 36, 68, 0.42)';
      ctx.fillRect(x + 4, y + 6, w, h);

      const grad = ctx.createLinearGradient(0, y, 0, y + h);
      if (p.isMainFloor) {
        grad.addColorStop(0, '#e0e8f4');
        grad.addColorStop(0.35, '#a0b4cf');
        grad.addColorStop(1, '#587196');
      } else {
        grad.addColorStop(0, '#e8f0fa');
        grad.addColorStop(1, '#8ca3c4');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);

      if (p.isMainFloor) {
        // Fluted marble columns & golden filigree band
        ctx.fillStyle = 'rgba(64, 88, 126, 0.42)';
        for (let gx = x + 36; gx < x + w - 24; gx += 48) {
          ctx.fillRect(gx, y + 14, 4, h - 20);
        }
        ctx.fillStyle = 'rgba(242, 204, 106, 0.45)';
        ctx.fillRect(x + 6, y + 10, w - 12, 2);
      }

      // Gilded sky-gold top surface highlight
      const topH = Math.min(5, h);
      ctx.fillStyle = '#f2cc6a';
      ctx.fillRect(x, y, w, topH);
      ctx.fillStyle = '#fff6d4';
      ctx.fillRect(x, y, w, 2);

      // Crisp navy outline for unmistakable fighter contrast against bright sky
      ctx.strokeStyle = p.isMainFloor ? '#273e62' : '#36527a';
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

  const [sp1, sp2] = def.spawnPoints;
  ctx.fillStyle = '#eb5f4b';
  ctx.fillRect(x + (sp1.x + 20) * sx, y + (sp1.y - 18) * sy, 4, 6);
  ctx.fillStyle = '#509beb';
  ctx.fillRect(x + (sp2.x + 20) * sx, y + (sp2.y - 18) * sy, 4, 6);

  ctx.restore();
}
