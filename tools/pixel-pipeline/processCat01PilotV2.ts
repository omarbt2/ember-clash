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
const TARGET_SCALE = 0.28;

interface RawRgba {
  width: number;
  height: number;
  data: Uint8Array;
}

interface CellRect {
  x0: number;
  y0: number;
  x1: number; // exclusive
  y1: number; // exclusive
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
          out[off] = Math.min(r, g + 8);
          out[off + 2] = Math.min(b, g + 8);
        }
      } else {
        out[off + 3] = 255;
      }
    }
  }
  return out;
}

/**
 * Computes explicit rectangular grid-cell bounds for a row:
 * Starts from exact equal division [c * W / cols], then snaps each divider
 * to the cleanest vertical channel within +/- maxShift px (if min-fg improves)
 * so posed characters aren't sliced mid-limb while strictly preserving
 * rectangular grid boundaries and ALL non-background pixels inside each cell.
 */
function computeRowCells(
  fg: Uint8Array,
  w: number,
  y0: number,
  y1: number,
  cols: number,
  maxShift = 100
): CellRect[] {
  const dividers: number[] = [0];
  for (let c = 1; c < cols; c++) {
    const nominal = Math.round((c * w) / cols);
    const minSearch = Math.max(dividers[dividers.length - 1] + 40, nominal - maxShift);
    const maxSearch = Math.min(w - 40, nominal + maxShift);
    let bestX = nominal;
    let bestCnt = Number.POSITIVE_INFINITY;
    for (let x = minSearch; x <= maxSearch; x++) {
      let cnt = 0;
      for (let y = y0; y < y1; y++) {
        if (fg[y * w + x]) cnt++;
      }
      if (cnt < bestCnt || (cnt === bestCnt && Math.abs(x - nominal) < Math.abs(bestX - nominal))) {
        bestCnt = cnt;
        bestX = x;
      }
    }
    dividers.push(bestX);
  }
  dividers.push(w);

  const cells: CellRect[] = [];
  for (let c = 0; c < cols; c++) {
    cells.push({ x0: dividers[c], y0, x1: dividers[c + 1], y1 });
  }
  return cells;
}

function findHorizontalRowSplit(fg: Uint8Array, w: number, h: number): number {
  const nominal = Math.floor(h / 2);
  let bestY = nominal;
  let bestCnt = Number.POSITIVE_INFINITY;
  for (let y = nominal - 48; y <= nominal + 48; y++) {
    let cnt = 0;
    for (let x = 0; x < w; x++) {
      if (fg[y * w + x]) cnt++;
    }
    if (cnt < bestCnt || (cnt === bestCnt && Math.abs(y - nominal) < Math.abs(bestY - nominal))) {
      bestCnt = cnt;
      bestY = y;
    }
  }
  return bestY;
}

/**
 * Crops the exact cell rectangle, preserves ALL non-background pixels inside that cell
 * (no connected-component filtering, no proximity-based dropping of weapon fragments),
 * and scales uniformly using nearest-neighbor into a 160x128 transparent RGBA frame.
 */
function renderGridCellToOutputFrame(
  srcRgba: Uint8Array,
  srcW: number,
  rect: CellRect,
  scale: number
): { data: Uint8Array; pixelCount: number; clipped: boolean } {
  let minX = rect.x1;
  let maxX = rect.x0 - 1;
  let minY = rect.y1;
  let maxY = rect.y0 - 1;
  let pixelCount = 0;

  for (let y = rect.y0; y < rect.y1; y++) {
    for (let x = rect.x0; x < rect.x1; x++) {
      const a = srcRgba[(y * srcW + x) * 4 + 3];
      if (a > 0) {
        pixelCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const out = new Uint8Array(CELL_W * CELL_H * 4);
  if (pixelCount === 0) {
    return { data: out, pixelCount: 0, clipped: false };
  }

  const height = maxY - minY;
  const torsoYMin = minY + height * 0.25;
  const torsoYMax = minY + height * 0.7;
  let torsoSumX = 0;
  let torsoCount = 0;
  for (let y = Math.floor(torsoYMin); y <= Math.ceil(torsoYMax); y++) {
    if (y < rect.y0 || y >= rect.y1) continue;
    for (let x = rect.x0; x < rect.x1; x++) {
      if (srcRgba[(y * srcW + x) * 4 + 3] > 0) {
        torsoSumX += x;
        torsoCount++;
      }
    }
  }

  const anchorSrcX = torsoCount > 0 ? torsoSumX / torsoCount : (minX + maxX) / 2;
  const anchorSrcY = maxY;

  // Compute uniform scale (only shrink slightly if an unusually wide lunge exceeds CELL_W)
  const neededLeft = (anchorSrcX - minX) * scale;
  const neededRight = (maxX - anchorSrcX) * scale;
  const neededTop = (anchorSrcY - minY) * scale;
  const effScale = Math.min(
    scale,
    neededLeft > PIVOT_X - 2 ? (PIVOT_X - 2) / Math.max(1, anchorSrcX - minX) : scale,
    neededRight > CELL_W - PIVOT_X - 2 ? (CELL_W - PIVOT_X - 2) / Math.max(1, maxX - anchorSrcX) : scale,
    neededTop > GROUND_BASELINE - 2 ? (GROUND_BASELINE - 2) / Math.max(1, anchorSrcY - minY) : scale
  );

  for (let dy = 0; dy < CELL_H; dy++) {
    for (let dx = 0; dx < CELL_W; dx++) {
      const sx = Math.round(anchorSrcX + (dx - PIVOT_X) / effScale);
      const sy = Math.round(anchorSrcY + (dy - GROUND_BASELINE) / effScale);
      if (sx < rect.x0 || sx >= rect.x1 || sy < rect.y0 || sy >= rect.y1) continue;
      const sOff = (sy * srcW + sx) * 4;
      if (srcRgba[sOff + 3] === 0) continue;
      const dOff = (dy * CELL_W + dx) * 4;
      out[dOff] = srcRgba[sOff];
      out[dOff + 1] = srcRgba[sOff + 1];
      out[dOff + 2] = srcRgba[sOff + 2];
      out[dOff + 3] = 255;
    }
  }

  return { data: out, pixelCount, clipped: effScale < scale };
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
  const tempTileDir = path.join('/tmp/cat01_pilot_v2_tiles', path.basename(outPath, '.png'));
  fs.mkdirSync(tempTileDir, { recursive: true });
  const tilePaths: string[] = [];
  const wScaled = CELL_W * scaleFactor;
  const hScaled = CELL_H * scaleFactor;

  for (let i = 0; i < frameFiles.length; i++) {
    const tileOut = path.join(tempTileDir, `tile_${String(i).padStart(2, '0')}.png`);
    const framePath = path.join(framesDir, frameFiles[i]);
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
  const tempDir = path.join('/tmp/cat01_pilot_v2_gif', path.basename(outGifPath, '.gif'));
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
  declaredGrid: string;
  expectedFrameCount: number;
  actualFrameCount: number;
  delayCs: number;
  framePaths: string[];
  spriteSheetPath: string;
  contactSheetPath: string;
  gifPath: string;
  cellBounds: CellRect[];
}

function main(): void {
  fs.rmSync('/tmp/cat01_pilot_v2_tiles', { recursive: true, force: true });
  fs.rmSync('/tmp/cat01_pilot_v2_gif', { recursive: true, force: true });
  fs.rmSync('/tmp/cat01_pilot_v2_combined_gif', { recursive: true, force: true });

  const v2Root = 'assets/characters/cat_01/pilot_v2';
  const sourceDir = path.join(v2Root, 'source');
  const framesRoot = path.join(v2Root, 'frames');
  const spritesOutDir = path.join(v2Root, 'sprites');
  const contactsOutDir = path.join(v2Root, 'contact_sheets');
  const gifsOutDir = path.join(v2Root, 'gifs');

  fs.mkdirSync(spritesOutDir, { recursive: true });
  fs.mkdirSync(contactsOutDir, { recursive: true });
  fs.mkdirSync(gifsOutDir, { recursive: true });

  const summaries: AnimSummary[] = [];

  const processCellList = (
    id: string,
    declaredGrid: string,
    expectedFrameCount: number,
    cleanRgba: Uint8Array,
    cellRects: CellRect[],
    colsPerRow: number,
    delayCs: number
  ) => {
    const animFramesDir = path.join(framesRoot, id);
    fs.mkdirSync(animFramesDir, { recursive: true });
    for (const existing of fs.readdirSync(animFramesDir)) {
      if (existing.endsWith('.png')) fs.unlinkSync(path.join(animFramesDir, existing));
    }

    const cells: Uint8Array[] = [];
    const frameFiles: string[] = [];
    const framePaths: string[] = [];

    for (let i = 0; i < cellRects.length; i++) {
      const rendered = renderGridCellToOutputFrame(cleanRgba, SRC_W, cellRects[i], TARGET_SCALE);
      cells.push(rendered.data);
      const fname = `frame_${String(i).padStart(2, '0')}.png`;
      const fpath = path.join(animFramesDir, fname);
      writeRgbaPng(fpath, CELL_W, CELL_H, rendered.data);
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
      declaredGrid,
      expectedFrameCount,
      actualFrameCount: cellRects.length,
      delayCs,
      framePaths,
      spriteSheetPath,
      contactSheetPath,
      gifPath,
      cellBounds: cellRects,
    });
    console.log(
      `[V2] ${id}: ${cellRects.length}/${expectedFrameCount} frames -> ${spriteSheetPath} (${strip.width}x${strip.height}), ${gifPath}`
    );
  };

  // 1. Idle (4x2 -> 8)
  {
    const img = decodeJpegToRgba(path.join(sourceDir, 'cat_01_v2_idle_source.jpg'));
    const fg = buildForegroundMask(img);
    const clean = cleanAndDespillPixels(img, fg);
    const yMid = findHorizontalRowSplit(fg, SRC_W, SRC_H);
    const rects = [
      ...computeRowCells(fg, SRC_W, 0, yMid + 1, 4, 24),
      ...computeRowCells(fg, SRC_W, yMid + 1, SRC_H, 4, 24),
    ];
    processCellList('idle', '4x2', 8, clean, rects, 4, 14);
  }

  // 2. Jab (4x2 -> 8)
  {
    const img = decodeJpegToRgba(path.join(sourceDir, 'cat_01_v2_jab_source.jpg'));
    const fg = buildForegroundMask(img);
    const clean = cleanAndDespillPixels(img, fg);
    const yMid = findHorizontalRowSplit(fg, SRC_W, SRC_H);
    const rects = [
      ...computeRowCells(fg, SRC_W, 0, yMid + 1, 4, 48),
      ...computeRowCells(fg, SRC_W, yMid + 1, SRC_H, 4, 48),
    ];
    processCellList('jab', '4x2', 8, clean, rects, 4, 9);
  }

  // 3. Forward Tilt (5x2 -> 10)
  {
    const img = decodeJpegToRgba(path.join(sourceDir, 'cat_01_v2_forward_tilt_source.jpg'));
    const fg = buildForegroundMask(img);
    const clean = cleanAndDespillPixels(img, fg);
    const yMid = findHorizontalRowSplit(fg, SRC_W, SRC_H);
    const rects = [
      ...computeRowCells(fg, SRC_W, 0, yMid + 1, 5, 48),
      ...computeRowCells(fg, SRC_W, yMid + 1, SRC_H, 5, 48),
    ];
    processCellList('forward_tilt', '5x2', 10, clean, rects, 5, 10);
  }

  // 4. Forward Smash (expected 5x2=10, generated 5 top + 4 bottom = 9 genuine poses; never duplicate frames)
  {
    const img = decodeJpegToRgba(path.join(sourceDir, 'cat_01_v2_forward_smash_source.jpg'));
    const fg = buildForegroundMask(img);
    const clean = cleanAndDespillPixels(img, fg);
    const yMid = findHorizontalRowSplit(fg, SRC_W, SRC_H);
    const rects = [
      ...computeRowCells(fg, SRC_W, 0, yMid + 1, 5, 48),
      ...computeRowCells(fg, SRC_W, yMid + 1, SRC_H, 4, 100),
    ];
    processCellList('forward_smash', '5+4 (expected 5x2)', 10, clean, rects, 5, 11);
  }

  // 5 & 6. Walk & Run (expected 8x2=16, generated 6 walk + 7 run = 13 genuine poses; never duplicate frames)
  {
    const img = decodeJpegToRgba(path.join(sourceDir, 'cat_01_v2_walk_run_source.jpg'));
    const fg = buildForegroundMask(img);
    const clean = cleanAndDespillPixels(img, fg);
    const yMid = findHorizontalRowSplit(fg, SRC_W, SRC_H);
    const walkRects = computeRowCells(fg, SRC_W, 0, yMid + 1, 6, 48);
    const runRects = computeRowCells(fg, SRC_W, yMid + 1, SRC_H, 7, 45);
    processCellList('walk', '6x1 (expected 8x1)', 8, clean, walkRects, 4, 9);
    processCellList('run', '7x1 (expected 8x1)', 8, clean, runRects, 4, 8);
  }

  // Combined contact sheet
  const combinedContactPath = path.join(contactsOutDir, 'cat_01_v2_combined_contact.png');
  execFileSync('convert', [
    ...summaries.map((s) => s.contactSheetPath),
    '-background',
    '#0a0d16',
    '-append',
    combinedContactPath,
  ]);

  // Combined animated preview (pre-render each unique frame panel once for fast execution)
  const combinedFramesDir = '/tmp/cat01_pilot_v2_combined_gif';
  fs.mkdirSync(combinedFramesDir, { recursive: true });
  const tileW = CELL_W * 2;
  const tileH = CELL_H * 2;
  const cachedPanels = new Map<string, string[]>();

  for (const s of summaries) {
    const panels: string[] = [];
    for (let fIdx = 0; fIdx < s.actualFrameCount; fIdx++) {
      const panelPath = path.join(combinedFramesDir, `panel_${s.id}_${fIdx}.png`);
      execFileSync('convert', [
        '-size',
        `${tileW}x${tileH}`,
        'xc:#121726',
        '(',
        s.framePaths[fIdx],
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
        `${s.id.toUpperCase()} (${fIdx + 1}/${s.actualFrameCount})`,
        panelPath,
      ]);
      panels.push(panelPath);
    }
    cachedPanels.set(s.id, panels);
  }

  const maxAnimTicks = 24;
  const combinedFramePaths: string[] = [];
  for (let t = 0; t < maxAnimTicks; t++) {
    const panelPaths = summaries.map((s) => cachedPanels.get(s.id)![t % s.actualFrameCount]);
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

  const combinedGifPath = path.join(gifsOutDir, 'cat_01_v2_combined_preview.gif');
  execFileSync('convert', [
    '-delay',
    '10',
    '-loop',
    '0',
    ...combinedFramePaths,
    combinedGifPath,
  ]);

  const totalActualFrames = summaries.reduce((acc, s) => acc + s.actualFrameCount, 0);
  const totalExpectedFrames = summaries.reduce((acc, s) => acc + s.expectedFrameCount, 0);

  fs.writeFileSync(
    path.join(v2Root, 'pilot_v2_manifest.json'),
    JSON.stringify(
      {
        characterId: 'cat_01',
        pilotVersion: 'v2',
        cellWidth: CELL_W,
        cellHeight: CELL_H,
        pivot: { x: PIVOT_X, y: GROUND_BASELINE },
        scaleMethod: 'nearest-neighbor',
        scaleFactor: TARGET_SCALE,
        extractionMethod: 'explicit-grid-cell-rect-preserve-all-foreground',
        expectedTotalFrames: totalExpectedFrames,
        actualTotalFrames: totalActualFrames,
        animations: summaries,
        combinedContactSheet: combinedContactPath,
        combinedGif: combinedGifPath,
      },
      null,
      2
    )
  );

  console.log(`[V2] Total frames: ${totalActualFrames}/${totalExpectedFrames}`);
  console.log('[V2] Combined contact:', combinedContactPath);
  console.log('[V2] Combined GIF:', combinedGifPath);
}

main();
