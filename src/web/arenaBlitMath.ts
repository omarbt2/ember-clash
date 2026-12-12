export interface CroppedBlitRect {
  readonly sx: number;
  readonly sy: number;
  readonly sw: number;
  readonly sh: number;
  readonly dx: number;
  readonly dy: number;
}

/**
 * Computes the exact clipped source & destination rectangle to blit only the
 * visible portion of a world-aligned offscreen canvas onto the active camera view.
 */
export function computeCroppedBlitRect(
  layerX: number,
  layerY: number,
  layerW: number,
  layerH: number,
  visX: number,
  visY: number,
  visW: number,
  visH: number
): CroppedBlitRect | null {
  const pad = 4;
  const vx0 = visX - pad;
  const vy0 = visY - pad;
  const vx1 = visX + visW + pad;
  const vy1 = visY + visH + pad;

  const ix0 = Math.max(layerX, vx0);
  const iy0 = Math.max(layerY, vy0);
  const ix1 = Math.min(layerX + layerW, vx1);
  const iy1 = Math.min(layerY + layerH, vy1);

  if (ix1 <= ix0 || iy1 <= iy0) {
    return null;
  }

  const sx = Math.max(0, Math.floor(ix0 - layerX));
  const sy = Math.max(0, Math.floor(iy0 - layerY));
  const ex = Math.min(layerW, Math.ceil(ix1 - layerX));
  const ey = Math.min(layerH, Math.ceil(iy1 - layerY));
  const sw = ex - sx;
  const sh = ey - sy;

  if (sw <= 0 || sh <= 0) {
    return null;
  }

  return {
    sx,
    sy,
    sw,
    sh,
    dx: layerX + sx,
    dy: layerY + sy,
  };
}
