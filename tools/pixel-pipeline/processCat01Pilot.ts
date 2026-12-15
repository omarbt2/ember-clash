import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { writeRgbaPng } from './png.ts';

const SRC_W = 1376;
const SRC_H = 768;
const CELL_W = 160;
const CELL_H = 128;
const GROUND_BASELINE = 116;
const PIVOT_X = 80;
const TARGET_SCALE = 0.28; // ~355px standing height -> ~100px inside 160x128 cell

interface RawRgba {
  width: number;
  height: number;
  data: Uint8Array;
}

interface BBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function decodeJpegToRgba(filePath: string): RawRgba {
  const raw = execFileSync('convert', [filePath, '-depth', '8', 'rgba:-'], {
    maxBuffer: 32 * 1024 * 1024,
  });
  if (raw.length !== SRC_W * SRC_H * 4) {
    throw new Error(`Unexpected decoded size ${raw.length} for ${filePath}`);
  }
  return { width: SRC_W, height: SRC_H, data: new Uint8Array(raw) };
}

function isMagentaBg(r: number, g: number, b: number): boolean {
  const magExcess = Math.min(r, b) - g;
  return magExcess > 50 && r > 90 && b > 90;
}

function buildForegroundMask(img: RawRgba): Uint8Array {
  const total = img.width * img.height;
  const fg = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    const off = i * 4;
    if (!isMagentaBg(img.data[off], img.data[off + 1], img.data[off + 2])) {
      fg[i] = 1;
    }
  }
  return fg;
}

function cleanAndDespillPixels(img: RawRgba, fg: Uint8Array): Uint8Array {
  const w = img.width;
  const h = img.height;
  const out = new Uint8Array(img.data.length);
  out.set(img.data);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const off = idx * 4;
      if (!fg[idx]) {
        out[off + 3] = 0;
        continue;
      }
      // Check 2px neighborhood for transparency (JPEG chroma bleed zone)
      let nearBg = false;
      for (let dy = -2; dy <= 2 && !nearBg; dy++) {
        for (let dx = -2; dx <= 2 && !nearBg; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= w || ny < 0 || ny >= h || !fg[ny * w + nx]) {
            nearBg = true;
          }
        }
      }
      if (nearBg) {
        const r = out[off];
        const g = out[off + 1];
        const b = out[off + 2];
        const magExcess = Math.min(r, b) - g;
        if (magExcess > 32) {
          out[off + 3] = 0;
        } else if (magExcess > 10) {
          // Despill magenta fringe back to neutral/ink tone
          out[off] = Math.min(r, g + 8);
          out[off + 2] = Math.min(b, g + 8);
        }
      }
    }
  }
  return out;
}

interface Component {
  pixels: number[];
  bbox: BBox;
  cx: number;
  cy: number;
}

function extractComponentsByRow(
  fg: Uint8Array,
  w: number,
  h: number,
  expectedCols: number,
  expectedRows: number
): Component[] {
  const vis = new Uint8Array(w * h);
  const q = new Int32Array(w * h);
  const large: Component[] = [];
  const small: Component[] = [];

  for (let i = 0; i < w * h; i++) {
    if (!fg[i] || vis[i]) continue;
    let head = 0;
    let tail = 0;
    q[tail++] = i;
    vis[i] = 1;
    const pixels: number[] = [];
    let minX = w;
    let maxX = -1;
    let minY = h;
    let maxY = -1;

    while (head < tail) {
      const p = q[head++];
      pixels.push(p);
      const x = p % w;
      const y = (p / w) | 0;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
            const np = ny * w + nx;
            if (fg[np] && !vis[np]) {
              vis[np] = 1;
              q[tail++] = np;
            }
          }
        }
      }
    }

    const comp: Component = {
      pixels,
      bbox: { minX, maxX, minY, maxY },
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
    };
    if (pixels.length >= 2000) {
      large.push(comp);
    } else if (pixels.length >= 4) {
      small.push(comp);
    }
  }

  // Attach small floating fragments (e.g. disconnected claw/blade tip) to nearest large component
  for (const s of small) {
    let best: Component | null = null;
    let bestDist = Infinity;
    for (const l of large) {
      const dx = Math.max(0, l.bbox.minX - s.cx, s.cx - l.bbox.maxX);
      const dy = Math.max(0, l.bbox.minY - s.cy, s.cy - l.bbox.maxY);
      const d = Math.hypot(dx, dy);
      if (d < 36 && d < bestDist) {
        bestDist = d;
        best = l;
      }
    }
    if (best) {
      for (const p of s.pixels) best.pixels.push(p);
      best.bbox.minX = Math.min(best.bbox.minX, s.bbox.minX);
      best.bbox.maxX = Math.max(best.bbox.maxX, s.bbox.maxX);
      best.bbox.minY = Math.min(best.bbox.minY, s.bbox.minY);
      best.bbox.maxY = Math.max(best.bbox.maxY, s.bbox.maxY);
    }
  }

  // Sort by row (cy < h/2 first), then left-to-right (cx)
  const midY = h / 2;
  large.sort((a, b) => {
    const rowA = a.cy < midY ? 0 : 1;
    const rowB = b.cy < midY ? 0 : 1;
    if (rowA !== rowB) return rowA - rowB;
    return a.cx - b.cx;
  });

  if (large.length !== expectedCols * expectedRows) {
    console.warn(`Expected ${expectedCols * expectedRows} components, found ${large.length}`);
  }
  return large;
}

/**
 * 2D Dijkstra min-cut seam path from yTop to yBot within [xMin..xMax],
 * snaking freely through #FF00FF background around tails and extended blades.
 */
function findMinCutSeam2D(
  fg: Uint8Array,
  w: number,
  yTop: number,
  yBot: number,
  xMin: number,
  xMax: number,
  tailYStart: number,
  rightTailMaxNx: number,
  lowerTailCapY: number,
  lowerTargetNx: number,
  upperTargetNx: number
): Array<[number, number]> {
  const rows = yBot - yTop + 1;
  const cw = xMax - xMin + 1;
  const total = rows * cw;
  const dist = new Float64Array(total).fill(1e9);
  const parent = new Int32Array(total).fill(-1);

  const heapIdx: number[] = [];
  const heapVal: number[] = [];
  const push = (idx: number, v: number) => {
    let i = heapIdx.length;
    heapIdx.push(idx);
    heapVal.push(v);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapVal[p] <= v) break;
      heapIdx[i] = heapIdx[p];
      heapVal[i] = heapVal[p];
      i = p;
    }
    heapIdx[i] = idx;
    heapVal[i] = v;
  };
  const pop = (): [number, number] => {
    const resIdx = heapIdx[0];
    const resVal = heapVal[0];
    const lastIdx = heapIdx.pop()!;
    const lastVal = heapVal.pop()!;
    if (heapIdx.length > 0) {
      let i = 0;
      heapIdx[0] = lastIdx;
      heapVal[0] = lastVal;
      const n = heapIdx.length;
      while (true) {
        let s = i;
        const l = 2 * i + 1;
        const r = 2 * i + 2;
        if (l < n && heapVal[l] < heapVal[s]) s = l;
        if (r < n && heapVal[r] < heapVal[s]) s = r;
        if (s === i) break;
        [heapIdx[i], heapIdx[s]] = [heapIdx[s], heapIdx[i]];
        [heapVal[i], heapVal[s]] = [heapVal[s], heapVal[i]];
        i = s;
      }
    }
    return [resIdx, resVal];
  };

  const upperMid = upperTargetNx;
  for (let lx = 0; lx < cw; lx++) {
    const cost = (fg[yTop * w + (xMin + lx)] ? 1000 : 0) + Math.abs(lx - upperMid) * 0.01;
    dist[lx] = cost;
    push(lx, cost);
  }

  const dx4 = [-1, 1, 0, 0];
  const dy4 = [0, 0, -1, 1];
  let endNode = -1;

  while (heapIdx.length > 0) {
    const [u, d] = pop();
    if (d > dist[u]) continue;
    const ly = (u / cw) | 0;
    const lx = u % cw;
    if (ly === rows - 1) {
      endNode = u;
      break;
    }
    for (let k = 0; k < 4; k++) {
      const nx = lx + dx4[k];
      const ny = ly + dy4[k];
      if (nx < 0 || nx >= cw || ny < 0 || ny >= rows) continue;
      const absY = yTop + ny;
      // Hard cap ONLY inside the 25px tail-bottom band so seams cannot sneak down the right side of Frame k+1's tail,
      // while still giving front boots room below the tail band (y > 300).
      if (absY >= lowerTailCapY && absY <= lowerTailCapY + 25 && nx > rightTailMaxNx) continue;
      const v = ny * cw + nx;
      const target =
        absY >= tailYStart && absY <= lowerTailCapY + 25 ? lowerTargetNx : upperMid;
      const stepCost =
        (fg[absY * w + (xMin + nx)] ? 1000 : 0) +
        0.02 +
        Math.abs(nx - target) * 0.08;
      const nd = d + stepCost;
      if (nd < dist[v]) {
        dist[v] = nd;
        parent[v] = u;
        push(v, nd);
      }
    }
  }

  const pathCoords: Array<[number, number]> = [];
  let cur = endNode;
  while (cur !== -1) {
    const ly = (cur / cw) | 0;
    const lx = cur % cw;
    pathCoords.push([xMin + lx, yTop + ly]);
    cur = parent[cur];
  }
  return pathCoords;
}

function extractSeamSplitRow(
  fg: Uint8Array,
  w: number,
  yTop: number,
  yBot: number,
  headBandTop: number,
  headBandBot: number,
  tailYStart: number,
  rightTailMaxNx: number,
  lowerTailCapY: number,
  lowerTargetNx: number,
  upperTargetNx: number
): Component[] {
  const headCounts = new Array(w).fill(0);
  for (let y = headBandTop; y <= headBandBot; y++) {
    for (let x = 0; x < w; x++) {
      if (fg[y * w + x]) headCounts[x]++;
    }
  }
  const centers: number[] = [];
  let start = -1;
  for (let x = 0; x < w; x++) {
    if (headCounts[x] > 8) {
      if (start === -1) start = x;
    } else if (start !== -1) {
      if (x - start > 20) centers.push(Math.round((start + x - 1) / 2));
      start = -1;
    }
  }
  if (start !== -1 && w - start > 20) centers.push(Math.round((start + w - 1) / 2));

  // Build masked copy of fg with 2D min-cut barriers separating characters
  const rowFg = new Uint8Array(fg);
  for (let i = 0; i < centers.length - 1; i++) {
    const xMin = Math.max(0, centers[i] + 15);
    const xMax = Math.min(w - 1, centers[i + 1] - 15);
    const seam = findMinCutSeam2D(
      fg,
      w,
      yTop,
      yBot,
      xMin,
      xMax,
      tailYStart,
      rightTailMaxNx,
      lowerTailCapY,
      lowerTargetNx,
      upperTargetNx
    );
    for (const [sx, sy] of seam) {
      rowFg[sy * w + sx] = 0;
      if (sx + 1 < w) rowFg[sy * w + (sx + 1)] = 0;
    }
  }

  // Extract 8-connected components strictly within [yTop..yBot], then match to centers
  const vis = new Uint8Array(rowFg.length);
  const q = new Int32Array(rowFg.length);
  const large: Component[] = [];
  const small: Component[] = [];

  for (let y = yTop; y <= yBot; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!rowFg[i] || vis[i]) continue;
      let head = 0;
      let tail = 0;
      q[tail++] = i;
      vis[i] = 1;
      const pixels: number[] = [];
      let minX = w;
      let maxX = -1;
      let minY = yBot + 1;
      let maxY = -1;
      while (head < tail) {
        const p = q[head++];
        pixels.push(p);
        const px = p % w;
        const py = (p / w) | 0;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = px + dx;
            const ny = py + dy;
            if (nx >= 0 && nx < w && ny >= yTop && ny <= yBot) {
              const np = ny * w + nx;
              if (rowFg[np] && !vis[np]) {
                vis[np] = 1;
                q[tail++] = np;
              }
            }
          }
        }
      }
      const comp: Component = {
        pixels,
        bbox: { minX, maxX, minY, maxY },
        cx: (minX + maxX) / 2,
        cy: (minY + maxY) / 2,
      };
      if (pixels.length >= 2000) large.push(comp);
      else if (pixels.length >= 4) small.push(comp);
    }
  }

  for (const s of small) {
    let best: Component | null = null;
    let bestDist = Infinity;
    for (const l of large) {
      const dx = Math.max(0, l.bbox.minX - s.cx, s.cx - l.bbox.maxX);
      const dy = Math.max(0, l.bbox.minY - s.cy, s.cy - l.bbox.maxY);
      const d = Math.hypot(dx, dy);
      if (d < 6 && d < bestDist) {
        bestDist = d;
        best = l;
      }
    }
    if (best) {
      for (const p of s.pixels) best.pixels.push(p);
      best.bbox.minX = Math.min(best.bbox.minX, s.bbox.minX);
      best.bbox.maxX = Math.max(best.bbox.maxX, s.bbox.maxX);
      best.bbox.minY = Math.min(best.bbox.minY, s.bbox.minY);
      best.bbox.maxY = Math.max(best.bbox.maxY, s.bbox.maxY);
    }
  }

  large.sort((a, b) => a.cx - b.cx);
  return large;
}

/**
 * Renders a single extracted component onto a 160x128 transparent RGBA cell
 * using nearest-neighbor sampling ONLY, anchored by torso X centroid -> PIVOT_X
 * and feet bottom maxY -> GROUND_BASELINE.
 */
function renderComponentToCell(
  srcRgba: Uint8Array,
  srcW: number,
  srcH: number,
  comp: Component,
  scale: number
): Uint8Array {
  // Build isolated mask for ONLY this component's pixels
  const compMask = new Uint8Array(srcW * srcH);
  let torsoSumX = 0;
  let torsoCount = 0;
  const torsoYMin = comp.bbox.minY + (comp.bbox.maxY - comp.bbox.minY) * 0.25;
  const torsoYMax = comp.bbox.minY + (comp.bbox.maxY - comp.bbox.minY) * 0.7;

  for (const p of comp.pixels) {
    if (srcRgba[p * 4 + 3] === 0) continue;
    compMask[p] = 1;
    const x = p % srcW;
    const y = (p / srcW) | 0;
    if (y >= torsoYMin && y <= torsoYMax) {
      torsoSumX += x;
      torsoCount++;
    }
  }

  const anchorSrcX = torsoCount > 0 ? torsoSumX / torsoCount : comp.cx;
  const anchorSrcY = comp.bbox.maxY;

  const cell = new Uint8Array(CELL_W * CELL_H * 4);

  for (let dy = 0; dy < CELL_H; dy++) {
    for (let dx = 0; dx < CELL_W; dx++) {
      // Nearest-neighbor inverse transform
      const sx = Math.round(anchorSrcX + (dx - PIVOT_X) / scale);
      const sy = Math.round(anchorSrcY + (dy - GROUND_BASELINE) / scale);
      if (sx < 0 || sx >= srcW || sy < 0 || sy >= srcH) continue;
      const sp = sy * srcW + sx;
      if (!compMask[sp]) continue;
      const sOff = sp * 4;
      const dOff = (dy * CELL_W + dx) * 4;
      cell[dOff] = srcRgba[sOff];
      cell[dOff + 1] = srcRgba[sOff + 1];
      cell[dOff + 2] = srcRgba[sOff + 2];
      cell[dOff + 3] = 255;
    }
  }

  return cell;
}

function packStrip(cells: Uint8Array[]): { width: number; height: number; data: Uint8Array } {
  const width = CELL_W * cells.length;
  const height = CELL_H;
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    const startX = i * CELL_W;
    for (let y = 0; y < CELL_H; y++) {
      const dstOff = (y * width + startX) * 4;
      const srcOff = y * CELL_W * 4;
      data.set(cell.subarray(srcOff, srcOff + CELL_W * 4), dstOff);
    }
  }
  return { width, height, data };
}

function saveEnlargedContactSheet(
  framesDir: string,
  frameFiles: string[],
  outPath: string,
  title: string,
  colsPerRow: number,
  scaleFactor = 2
): void {
  const tempTileDir = path.join('/tmp/cat01_pilot_tiles', path.basename(outPath, '.png'));
  fs.mkdirSync(tempTileDir, { recursive: true });
  const tilePaths: string[] = [];

  for (let i = 0; i < frameFiles.length; i++) {
    const tileOut = path.join(tempTileDir, `tile_${String(i).padStart(2, '0')}.png`);
    const framePath = path.join(framesDir, frameFiles[i]);
    const wScaled = CELL_W * scaleFactor;
    const hScaled = CELL_H * scaleFactor;
    execFileSync('convert', [
      '-size',
      `${wScaled}x${hScaled}`,
      'xc:#1a1e2e',
      '(',
      framePath,
      '-filter',
      'Point',
      '-resize',
      `${wScaled}x${hScaled}`,
      ')',
      '-composite',
      '-stroke',
      '#3a4466',
      '-strokewidth',
      '1',
      '-fill',
      'none',
      '-draw',
      `rectangle 0,0 ${wScaled - 1},${hScaled - 1}`,
      '-stroke',
      'none',
      '-fill',
      '#ffd166',
      '-font',
      'DejaVu-Sans-Bold',
      '-pointsize',
      '14',
      '-annotate',
      '+8+20',
      `${title} #${i + 1}`,
      tileOut,
    ]);
    tilePaths.push(tileOut);
  }

  const rows = Math.ceil(tilePaths.length / colsPerRow);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  execFileSync('montage', [
    ...tilePaths,
    '-tile',
    `${colsPerRow}x${rows}`,
    '-geometry',
    '+4+4',
    '-background',
    '#0e111b',
    outPath,
  ]);
}

function buildGifFromFrames(
  framesDir: string,
  frameFiles: string[],
  outGifPath: string,
  delayCs: number,
  displayScale = 2
): void {
  fs.mkdirSync(path.dirname(outGifPath), { recursive: true });
  const tempDir = path.join('/tmp/cat01_pilot_gif', path.basename(outGifPath, '.gif'));
  fs.mkdirSync(tempDir, { recursive: true });
  const rendered: string[] = [];
  const wScaled = CELL_W * displayScale;
  const hScaled = CELL_H * displayScale;

  for (let i = 0; i < frameFiles.length; i++) {
    const out = path.join(tempDir, `f_${String(i).padStart(2, '0')}.png`);
    execFileSync('convert', [
      '-size',
      `${wScaled}x${hScaled}`,
      'xc:#121726',
      '(',
      path.join(framesDir, frameFiles[i]),
      '-filter',
      'Point',
      '-resize',
      `${wScaled}x${hScaled}`,
      ')',
      '-composite',
      out,
    ]);
    rendered.push(out);
  }

  execFileSync('convert', [
    '-delay',
    String(delayCs),
    '-loop',
    '0',
    '-dispose',
    'Background',
    ...rendered,
    outGifPath,
  ]);
}

interface AnimSummary {
  id: string;
  frameCount: number;
  delayCs: number;
  framePaths: string[];
  spriteSheetPath: string;
  contactSheetPath: string;
  gifPath: string;
}

function main(): void {
  fs.rmSync('/tmp/cat01_pilot_tiles', { recursive: true, force: true });
  fs.rmSync('/tmp/cat01_pilot_gif', { recursive: true, force: true });
  fs.rmSync('/tmp/cat01_pilot_combined_gif', { recursive: true, force: true });

  const baseDir = 'assets/characters/cat_01';
  const sourceDir = path.join(baseDir, 'source');
  const framesRoot = path.join(baseDir, 'frames');
  const pilotRoot = path.join(baseDir, 'pilot');
  const spritesOutDir = path.join(pilotRoot, 'sprites');
  const contactsOutDir = path.join(pilotRoot, 'contact_sheets');
  const gifsOutDir = path.join(pilotRoot, 'gifs');

  const gridSpecs = [
    {
      id: 'idle',
      sourceFile: 'cat_01_idle_source.jpg',
      cols: 4,
      rows: 2,
      hasGridLines: false,
      delayCs: 14,
    },
    {
      id: 'jab',
      sourceFile: 'cat_01_jab_source.jpg',
      cols: 4,
      rows: 2,
      hasGridLines: true,
      delayCs: 9,
    },
    {
      id: 'forward_tilt',
      sourceFile: 'cat_01_forward_tilt_source.jpg',
      cols: 5,
      rows: 2,
      hasGridLines: true,
      delayCs: 10,
    },
    {
      id: 'forward_smash',
      sourceFile: 'cat_01_forward_smash_source.jpg',
      cols: 5,
      rows: 2,
      hasGridLines: false,
      delayCs: 11,
    },
  ];

  const summaries: AnimSummary[] = [];

  const processAnim = (
    id: string,
    srcRgba: Uint8Array,
    comps: Component[],
    colsPerRow: number,
    delayCs: number
  ) => {
    const animFramesDir = path.join(framesRoot, id);
    fs.mkdirSync(animFramesDir, { recursive: true });
    // Remove stale files if re-run
    for (const existing of fs.readdirSync(animFramesDir)) {
      if (existing.endsWith('.png')) fs.unlinkSync(path.join(animFramesDir, existing));
    }

    const cells: Uint8Array[] = [];
    const frameFiles: string[] = [];
    const framePaths: string[] = [];

    for (let i = 0; i < comps.length; i++) {
      const cell = renderComponentToCell(srcRgba, SRC_W, SRC_H, comps[i], TARGET_SCALE);
      cells.push(cell);
      const fname = `frame_${String(i).padStart(2, '0')}.png`;
      const fpath = path.join(animFramesDir, fname);
      writeRgbaPng(fpath, CELL_W, CELL_H, cell);
      frameFiles.push(fname);
      framePaths.push(fpath);
    }

    const strip = packStrip(cells);
    const spriteSheetPath = path.join(spritesOutDir, `${id}.png`);
    writeRgbaPng(spriteSheetPath, strip.width, strip.height, strip.data);

    const contactSheetPath = path.join(contactsOutDir, `${id}_contact.png`);
    saveEnlargedContactSheet(animFramesDir, frameFiles, contactSheetPath, id.toUpperCase(), colsPerRow, 2);

    const gifPath = path.join(gifsOutDir, `${id}.gif`);
    buildGifFromFrames(animFramesDir, frameFiles, gifPath, delayCs, 2);

    summaries.push({
      id,
      frameCount: comps.length,
      delayCs,
      framePaths,
      spriteSheetPath,
      contactSheetPath,
      gifPath,
    });
    console.log(
      `[OK] ${id}: ${comps.length} frames -> ${spriteSheetPath} (${strip.width}x${strip.height}), ${gifPath}`
    );
  };

  for (const spec of gridSpecs) {
    const img = decodeJpegToRgba(path.join(sourceDir, spec.sourceFile));
    const fg = buildForegroundMask(img);
    const clean = cleanAndDespillPixels(img, fg);
    const comps = extractComponentsByRow(fg, SRC_W, SRC_H, spec.cols, spec.rows);
    processAnim(spec.id, clean, comps, spec.cols, spec.delayCs);
  }

  // Process walk & run from combined sheet
  {
    const img = decodeJpegToRgba(path.join(sourceDir, 'cat_01_walk_run_source.jpg'));
    const fg = buildForegroundMask(img);
    const clean = cleanAndDespillPixels(img, fg);
    const walkComps = extractSeamSplitRow(fg, SRC_W, 0, 365, 25, 165, 238, 50, 274, 42, 46);
    const runComps = extractSeamSplitRow(fg, SRC_W, 366, SRC_H - 1, 415, 495, 585, 65, 624, 48, 52);
    processAnim('walk', clean, walkComps, 4, 9);
    processAnim('run', clean, runComps, 4, 8);
  }

  // Build combined contact sheet (all 6 animations stacked)
  const combinedContactPath = path.join(contactsOutDir, 'cat_01_combined_contact.png');
  execFileSync('convert', [
    ...summaries.map((s) => s.contactSheetPath),
    '-background',
    '#0a0d16',
    '-append',
    combinedContactPath,
  ]);

  // Build combined animated preview (2x3 grid of the 6 animations playing simultaneously)
  const combinedFramesDir = '/tmp/cat01_pilot_combined_gif';
  fs.mkdirSync(combinedFramesDir, { recursive: true });
  const maxAnimTicks = 30;
  const combinedFramePaths: string[] = [];
  const tileW = CELL_W * 2;
  const tileH = CELL_H * 2;

  for (let t = 0; t < maxAnimTicks; t++) {
    const panelPaths: string[] = [];
    for (const s of summaries) {
      const fIdx = t % s.frameCount;
      const frameFile = s.framePaths[fIdx];
      const panelPath = path.join(combinedFramesDir, `panel_${s.id}_${t}.png`);
      execFileSync('convert', [
        '-size',
        `${tileW}x${tileH}`,
        'xc:#121726',
        '(',
        frameFile,
        '-filter',
        'Point',
        '-resize',
        `${tileW}x${tileH}`,
        ')',
        '-composite',
        '-fill',
        '#ffd166',
        '-font',
        'DejaVu-Sans-Bold',
        '-pointsize',
        '14',
        '-annotate',
        '+8+20',
        `${s.id.toUpperCase()} (${fIdx + 1}/${s.frameCount})`,
        panelPath,
      ]);
      panelPaths.push(panelPath);
    }
    const outTick = path.join(combinedFramesDir, `tick_${String(t).padStart(2, '0')}.png`);
    execFileSync('montage', [
      ...panelPaths,
      '-tile',
      '3x2',
      '-geometry',
      '+4+4',
      '-background',
      '#0a0d16',
      outTick,
    ]);
    combinedFramePaths.push(outTick);
  }

  const combinedGifPath = path.join(gifsOutDir, 'cat_01_combined_preview.gif');
  execFileSync('convert', [
    '-delay',
    '10',
    '-loop',
    '0',
    ...combinedFramePaths,
    combinedGifPath,
  ]);

  fs.writeFileSync(
    path.join(pilotRoot, 'pilot_manifest.json'),
    JSON.stringify(
      {
        characterId: 'cat_01',
        cellWidth: CELL_W,
        cellHeight: CELL_H,
        pivot: { x: PIVOT_X, y: GROUND_BASELINE },
        scaleMethod: 'nearest-neighbor',
        scaleFactor: TARGET_SCALE,
        animations: summaries,
        combinedContactSheet: combinedContactPath,
        combinedGif: combinedGifPath,
      },
      null,
      2
    )
  );

  console.log('[OK] Combined contact:', combinedContactPath);
  console.log('[OK] Combined GIF:', combinedGifPath);
}

main();
