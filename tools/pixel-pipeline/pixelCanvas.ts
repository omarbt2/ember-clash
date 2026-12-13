export type Rgba = readonly [number, number, number, number];

export function hexToRgba(hex: string, alpha = 255): Rgba {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b, alpha] as const;
}

/**
 * Integer-locked pixel-art surface with optional mask tags so exterior
 * 1px ink outlines can be applied around the character without dirtying
 * internal cluster lines or additive VFX layers.
 */
export class PixelCanvas {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
  /** 0 = empty, 1 = character body/weapon (receives exterior outline), 2 = VFX/overlay (no body outline) */
  readonly tags: Uint8Array;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.data = new Uint8Array(width * height * 4);
    this.tags = new Uint8Array(width * height);
  }

  setPx(x: number, y: number, color: Rgba, tag: 1 | 2 = 1): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return;
    if (color[3] === 0) return;

    const idx = iy * this.width + ix;
    const off = idx * 4;

    if (color[3] === 255) {
      this.data[off] = color[0];
      this.data[off + 1] = color[1];
      this.data[off + 2] = color[2];
      this.data[off + 3] = 255;
    } else {
      const sa = color[3] / 255;
      const da = this.data[off + 3] / 255;
      const outA = sa + da * (1 - sa);
      if (outA > 0) {
        this.data[off] = Math.round((color[0] * sa + this.data[off] * da * (1 - sa)) / outA);
        this.data[off + 1] = Math.round((color[1] * sa + this.data[off + 1] * da * (1 - sa)) / outA);
        this.data[off + 2] = Math.round((color[2] * sa + this.data[off + 2] * da * (1 - sa)) / outA);
        this.data[off + 3] = Math.round(outA * 255);
      }
    }
    if (tag === 1 || this.tags[idx] === 0) {
      this.tags[idx] = tag;
    }
  }

  getPx(x: number, y: number): Rgba {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) return [0, 0, 0, 0];
    const off = (y * this.width + x) * 4;
    return [this.data[off], this.data[off + 1], this.data[off + 2], this.data[off + 3]];
  }

  fillRect(x: number, y: number, w: number, h: number, color: Rgba, tag: 1 | 2 = 1): void {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const x1 = x0 + Math.round(w);
    const y1 = y0 + Math.round(h);
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        this.setPx(px, py, color, tag);
      }
    }
  }

  drawLine(x0: number, y0: number, x1: number, y1: number, color: Rgba, thickness = 1, tag: 1 | 2 = 1): void {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const sx = ix0 < ix1 ? 1 : -1;
    const dy = -Math.abs(iy1 - iy0);
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;

    const r = Math.max(0, (thickness - 1) * 0.5);
    while (true) {
      if (thickness <= 1) {
        this.setPx(ix0, iy0, color, tag);
      } else {
        this.fillDisc(ix0, iy0, r, color, tag);
      }
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        ix0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        iy0 += sy;
      }
    }
  }

  fillDisc(cx: number, cy: number, r: number, color: Rgba, tag: 1 | 2 = 1): void {
    const icx = Math.round(cx);
    const icy = Math.round(cy);
    const ir = Math.ceil(r);
    const r2 = (r + 0.35) * (r + 0.35);
    for (let dy = -ir; dy <= ir; dy++) {
      for (let dx = -ir; dx <= ir; dx++) {
        if (dx * dx + dy * dy <= r2) {
          this.setPx(icx + dx, icy + dy, color, tag);
        }
      }
    }
  }

  fillEllipse(cx: number, cy: number, rx: number, ry: number, color: Rgba, tag: 1 | 2 = 1): void {
    const icx = Math.round(cx);
    const icy = Math.round(cy);
    const irx = Math.ceil(rx);
    const iry = Math.ceil(ry);
    const rx2 = Math.max(0.5, rx + 0.25) ** 2;
    const ry2 = Math.max(0.5, ry + 0.25) ** 2;
    for (let dy = -iry; dy <= iry; dy++) {
      for (let dx = -irx; dx <= irx; dx++) {
        if ((dx * dx) / rx2 + (dy * dy) / ry2 <= 1) {
          this.setPx(icx + dx, icy + dy, color, tag);
        }
      }
    }
  }

  /**
   * Draws a shaded pixel-art limb segment with directional top-left lighting
   * (light, base, shadow) so athletic muscles/fur/leather read with depth.
   */
  drawShadedSegment(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    r0: number,
    r1: number,
    base: Rgba,
    highlight: Rgba,
    shadow: Rgba,
    tag: 1 | 2 = 1
  ): void {
    const steps = Math.max(4, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.6));
    // Perpendicular vector for directional cel-shading
    const len = Math.max(0.001, Math.hypot(x1 - x0, y1 - y0));
    const nx = -(y1 - y0) / len;
    const ny = (x1 - x0) / len;
    // Light direction from upper-left (-0.6, -0.8)
    const lightFlip = nx * -0.6 + ny * -0.8 >= 0 ? 1 : -1;

    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      const r = r0 + (r1 - r0) * t;
      const ir = Math.ceil(r);
      const r2 = (r + 0.28) * (r + 0.28);

      for (let dy = -ir; dy <= ir; dy++) {
        for (let dx = -ir; dx <= ir; dx++) {
          if (dx * dx + dy * dy <= r2) {
            const side = ((dx * nx + dy * ny) * lightFlip) / Math.max(1, r);
            const col = side > 0.35 ? highlight : side < -0.35 ? shadow : base;
            this.setPx(cx + dx, cy + dy, col, tag);
          }
        }
      }
    }
  }

  /**
   * Draws an ASCII pixel-art matrix anchored around (anchorX, anchorY).
   * Characters not found in palette are skipped (transparent).
   */
  blitMatrix(
    rows: readonly string[],
    palette: Readonly<Record<string, Rgba>>,
    anchorX: number,
    anchorY: number,
    flipX = false,
    tag: 1 | 2 = 1
  ): void {
    const h = rows.length;
    const w = rows[0]?.length ?? 0;
    const ox = Math.round(anchorX - w * 0.5);
    const oy = Math.round(anchorY - h * 0.5);
    for (let y = 0; y < h; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        const col = palette[ch];
        if (!col) continue;
        const px = flipX ? ox + (w - 1 - x) : ox + x;
        this.setPx(px, oy + y, col, tag);
      }
    }
  }

  /**
   * Applies a clean 1px 4-connected exterior outline around character pixels (tag === 1),
   * skipping empty pixels and VFX-only pixels (tag === 2) unless adjacent to body pixels.
   */
  applyExteriorOutline(outlineColor: Rgba): void {
    const toOutline: number[] = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const idx = y * this.width + x;
        if (this.data[idx * 4 + 3] !== 0) continue;
        const touchesBody =
          (x > 0 && this.tags[idx - 1] === 1) ||
          (x < this.width - 1 && this.tags[idx + 1] === 1) ||
          (y > 0 && this.tags[idx - this.width] === 1) ||
          (y < this.height - 1 && this.tags[idx + this.width] === 1);
        if (touchesBody) {
          toOutline.push(idx);
        }
      }
    }
    for (const idx of toOutline) {
      const off = idx * 4;
      this.data[off] = outlineColor[0];
      this.data[off + 1] = outlineColor[1];
      this.data[off + 2] = outlineColor[2];
      this.data[off + 3] = outlineColor[3];
    }
  }

  /**
   * Blits this cell onto a horizontal sprite strip canvas at cell index `colIndex`.
   */
  copyToSheet(sheet: Uint8Array, sheetWidth: number, colIndex: number, rowIndex = 0): void {
    const startX = colIndex * this.width;
    const startY = rowIndex * this.height;
    for (let y = 0; y < this.height; y++) {
      const dstRow = ((startY + y) * sheetWidth + startX) * 4;
      const srcRow = y * this.width * 4;
      sheet.set(this.data.subarray(srcRow, srcRow + this.width * 4), dstRow);
    }
  }
}
