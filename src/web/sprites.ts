import { FIGHTER_ROSTER } from './config';
import type { FighterId } from './types';

export interface ProcessedSprite {
  canvas: HTMLCanvasElement;
  flashCanvas: HTMLCanvasElement;
  portraitCanvas: HTMLCanvasElement;
  width: number;
  height: number;
}

class SpriteBank {
  private sprites = new Map<FighterId, ProcessedSprite>();
  private loadingStarted = false;

  preloadAll(): void {
    if (this.loadingStarted) return;
    this.loadingStarted = true;
    for (const profile of FIGHTER_ROSTER) {
      this.loadOne(profile.id, profile.imageUrl);
    }
  }

  get(id: FighterId): ProcessedSprite | undefined {
    return this.sprites.get(id);
  }

  private loadOne(id: FighterId, url: string): void {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      try {
        const processed = processSpriteImage(img);
        this.sprites.set(id, processed);
      } catch (err) {
        console.warn(`Sprite processing failed for ${id}:`, err);
      }
    };
    img.src = url;
  }
}

/**
 * Removes the solid uniform green background (#4E8A5E) using border-seeded BFS
 * flood-fill plus gentle green-spill suppression on perimeter anti-aliased pixels,
 * then trims tightly to the opaque character bounds so feet sit flush on platforms.
 */
function processSpriteImage(img: HTMLImageElement): ProcessedSprite {
  // Downscale gently to a crisp 256x256 working sprite so pixel clusters stay sharp
  // and BFS flood-fill runs in <3ms.
  const workSize = 256;
  const work = document.createElement('canvas');
  work.width = workSize;
  work.height = workSize;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('2D context unavailable');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  ctx.drawImage(img, 0, 0, workSize, workSize);

  const imageData = ctx.getImageData(0, 0, workSize, workSize);
  const data = imageData.data;

  // Sample average background RGB from the 4 corners.
  const cornerCoords = [
    [2, 2],
    [workSize - 3, 2],
    [2, workSize - 3],
    [workSize - 3, workSize - 3],
  ];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const [cx, cy] of cornerCoords) {
    const off = (cy * workSize + cx) * 4;
    bgR += data[off];
    bgG += data[off + 1];
    bgB += data[off + 2];
  }
  bgR /= 4;
  bgG /= 4;
  bgB /= 4;

  const isBgLike = (r: number, g: number, b: number): boolean => {
    const dr = r - bgR;
    const dg = g - bgG;
    const db = b - bgB;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);
    // Match close to sampled green backdrop, OR distinctly green-dominant backdrop pixels
    const greenDom = g - Math.max(r, b);
    return dist < 56 || (dist < 88 && greenDom > 14);
  };

  // Flood-fill from all 4 image edges so interior character colors are never touched.
  const total = workSize * workSize;
  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const pushIfBg = (x: number, y: number) => {
    const idx = y * workSize + x;
    if (visited[idx]) return;
    visited[idx] = 1;
    const off = idx * 4;
    if (isBgLike(data[off], data[off + 1], data[off + 2])) {
      isBg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < workSize; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, workSize - 1);
  }
  for (let y = 0; y < workSize; y++) {
    pushIfBg(0, y);
    pushIfBg(workSize - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % workSize;
    const y = (idx / workSize) | 0;
    if (x > 0) pushIfBg(x - 1, y);
    if (x < workSize - 1) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y < workSize - 1) pushIfBg(x, y + 1);
  }

  // Also strip small enclosed green pockets between legs/arms/tail/blades that match the exact backdrop closely.
  for (let idx = 0; idx < total; idx++) {
    if (isBg[idx]) continue;
    const off = idx * 4;
    const r = data[off];
    const g = data[off + 1];
    const b = data[off + 2];
    const dr = r - bgR;
    const dg = g - bgG;
    const db = b - bgB;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);
    const greenDom = g - Math.max(r, b);
    if (dist < 38 && greenDom > 18) {
      isBg[idx] = 1;
    }
  }

  // Apply transparency and clean anti-aliased edge despill.
  let minX = workSize;
  let minY = workSize;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < workSize; y++) {
    for (let x = 0; x < workSize; x++) {
      const idx = y * workSize + x;
      const off = idx * 4;
      if (isBg[idx]) {
        data[off + 3] = 0;
      } else {
        // Check if adjacent to a removed background pixel; if so, remove any green JPEG fringe.
        const touchesBg =
          (x > 0 && isBg[idx - 1]) ||
          (x < workSize - 1 && isBg[idx + 1]) ||
          (y > 0 && isBg[idx - workSize]) ||
          (y < workSize - 1 && isBg[idx + workSize]);

        if (touchesBg) {
          const r = data[off];
          const g = data[off + 1];
          const b = data[off + 2];
          if (g > Math.max(r, b) + 12) {
            // Despill green fringe
            data[off + 1] = Math.min(g, Math.round((r + b) * 0.55));
            const dr = r - bgR;
            const dg = g - bgG;
            const db = b - bgB;
            if (Math.sqrt(dr * dr + dg * dg + db * db) < 72) {
              data[off + 3] = 0;
              continue;
            }
          }
        }

        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);

  if (maxX <= minX || maxY <= minY) {
    minX = 0;
    minY = 0;
    maxX = workSize - 1;
    maxY = workSize - 1;
  }

  const trimW = maxX - minX + 1;
  const trimH = maxY - minY + 1;

  // Main trimmed transparent sprite
  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = trimW;
  spriteCanvas.height = trimH;
  const sCtx = spriteCanvas.getContext('2d')!;
  sCtx.imageSmoothingEnabled = false;
  sCtx.drawImage(work, minX, minY, trimW, trimH, 0, 0, trimW, trimH);

  // White flash silhouette (for hitstun / impact frames)
  const flashCanvas = document.createElement('canvas');
  flashCanvas.width = trimW;
  flashCanvas.height = trimH;
  const fCtx = flashCanvas.getContext('2d')!;
  fCtx.drawImage(spriteCanvas, 0, 0);
  fCtx.globalCompositeOperation = 'source-in';
  fCtx.fillStyle = '#ffffff';
  fCtx.fillRect(0, 0, trimW, trimH);

  // Portrait crop (upper ~48% focusing on cat head & shoulders) for HUD cards
  const portSize = 96;
  const portraitCanvas = document.createElement('canvas');
  portraitCanvas.width = portSize;
  portraitCanvas.height = portSize;
  const pCtx = portraitCanvas.getContext('2d')!;
  pCtx.imageSmoothingEnabled = false;
  const headCropSize = Math.min(trimW, Math.round(trimH * 0.48));
  const headCropX = Math.max(0, Math.round((trimW - headCropSize) * 0.52));
  const headCropY = 0;
  pCtx.drawImage(
    spriteCanvas,
    headCropX,
    headCropY,
    headCropSize,
    headCropSize,
    0,
    0,
    portSize,
    portSize
  );

  return {
    canvas: spriteCanvas,
    flashCanvas,
    portraitCanvas,
    width: trimW,
    height: trimH,
  };
}

export const spriteBank = new SpriteBank();
