import { hexToRgba, PixelCanvas, type Rgba } from './pixelCanvas.ts';

export const CELL_WIDTH = 160;
export const CELL_HEIGHT = 128;
export const GROUND_BASELINE_Y = 116;
export const PIVOT_X = 80;
export const PIVOT_Y = 116;

// Palette sampled directly from src/assets/images/cat_01_siamese_fighter_1797021847435.jpg
export const CAT01_PALETTE = {
  outline: hexToRgba('#140d10'),
  // Siamese fur (cream & chocolate points)
  creamHi: hexToRgba('#f2e5cb'),
  creamMid: hexToRgba('#dfd0b0'),
  creamShade: hexToRgba('#b89e82'),
  pointHi: hexToRgba('#6b483a'),
  pointMid: hexToRgba('#452c23'),
  pointDark: hexToRgba('#2b1817'),
  innerEar: hexToRgba('#945f53'),
  // Expressive Siamese blue cat eyes & whiskers
  eyeGlow: hexToRgba('#78ebff'),
  eyeBlue: hexToRgba('#2394f5'),
  eyeDark: hexToRgba('#0f1628'),
  whiteSpec: hexToRgba('#f7fbff'),
  whisker: hexToRgba('#efe6d2', 225),
  // Armor vest & gold trim
  navyHi: hexToRgba('#4c5c78'),
  navyMid: hexToRgba('#2d364a'),
  navyDark: hexToRgba('#1b202e'),
  goldHi: hexToRgba('#f2cb63'),
  goldMid: hexToRgba('#cf9f34'),
  goldDark: hexToRgba('#8c631a'),
  tabardHi: hexToRgba('#cfc6b2'),
  tabardShade: hexToRgba('#968d7b'),
  // Leather bracers, belt, boots & claws
  leatherHi: hexToRgba('#9e6740'),
  leatherMid: hexToRgba('#73472a'),
  leatherDark: hexToRgba('#4a2a19'),
  buckle: hexToRgba('#c2ccd9'),
  claw: hexToRgba('#efe3c8'),
  // Dual curved blades (steel — crisp dark spine + bright silver edge matching reference)
  steelHi: hexToRgba('#eaf3fc'),
  steelMid: hexToRgba('#8ea2ba'),
  steelDark: hexToRgba('#2e3645'),
  // Weapon motion trails & impact bursts
  slashSecondary: hexToRgba('#e8784a', 170),
  slashPrimary: hexToRgba('#ffdc96', 215),
  slashWhite: hexToRgba('#fff7e0', 245),
  shieldFill: hexToRgba('#6ed2ff', 75),
  shieldRim: hexToRgba('#9be6ff', 225),
  shieldWarn: hexToRgba('#ffe082', 225),
  dizzyRed: hexToRgba('#ff6b57', 230),
} as const;

const HEAD_PALETTE: Readonly<Record<string, Rgba>> = {
  'C': CAT01_PALETTE.creamHi,
  'c': CAT01_PALETTE.creamMid,
  's': CAT01_PALETTE.creamShade,
  'P': CAT01_PALETTE.pointHi,
  'p': CAT01_PALETTE.pointMid,
  'd': CAT01_PALETTE.pointDark,
  'i': CAT01_PALETTE.innerEar,
  'B': CAT01_PALETTE.eyeBlue,
  'E': CAT01_PALETTE.eyeGlow,
  'K': CAT01_PALETTE.eyeDark,
  'W': CAT01_PALETTE.whiteSpec,
  'G': CAT01_PALETTE.navyMid,
  'N': CAT01_PALETTE.navyHi,
  'g': CAT01_PALETTE.goldHi,
};

const HEAD_NEUTRAL: readonly string[] = [
  '..p.........p............',
  '..pi.......pdp...........',
  '..pip.....pdip...........',
  '..picP...pddip...........',
  '..piccCCCCdddp...........',
  '..pCCCCCCCCppp...........',
  '.cCCCCCCCCppppd..........',
  '.cCCCCCCCpPpppd..........',
  '.cCCCCCCppWEKEpdd........',
  '.sCCCCCCppdBKpdddK.......',
  '.sCCCCCCsppppddddp.......',
  '..sCCCCCssppddddp........',
  '..ssCCCssspppddd.........',
  '...ssssssspppdd..........',
  '....ssssCCppp............',
  '.....sssCCCC.............',
  '......sCCCCC.............',
  '.....GGggGGGG............',
  '.....NgggggGN............',
];

const HEAD_UP: readonly string[] = [
  '.p.........p.............',
  '.pi.......pdp............',
  '.pip.....pdip............',
  '.picP...pddip............',
  '.piccCCCCdddp............',
  '.pCCCCCCCCppp............',
  '.cCCCCCCpPpppd...........',
  '.cCCCCCCppWEKEpdd........',
  '.sCCCCCCppdBKpdddK.......',
  '.sCCCCCCsppppddddp.......',
  '..sCCCCCssppddddp........',
  '..ssCCCssspppddd.........',
  '...sssssCCpppdd..........',
  '....ssssCCCC.............',
  '.....sssCCCC.............',
  '.....GGggGGGG............',
  '.....NgggggGN............',
];

const HEAD_DOWN: readonly string[] = [
  '..p.........p............',
  '..pi.......pdp...........',
  '..pip.....pdip...........',
  '..picP...pddip...........',
  '..piccCCCCdddp...........',
  '..pCCCCCCCCppp...........',
  '.cCCCCCCCCppppd..........',
  '.cCCCCCCCpppppp..........',
  '.cCCCCCCppPppppd.........',
  '.sCCCCCCppWEKEpdd........',
  '.sCCCCCCppdBKpdddK.......',
  '..sCCCCCsppppddddp.......',
  '..ssCCCCssppddddp........',
  '...ssssssspppddd.........',
  '....ssssCCppp............',
  '.....GGggGGGG............',
  '.....NgggggGN............',
];

const HEAD_REEL: readonly string[] = [
  'p..........p.............',
  'pi........pdp............',
  'picP..CC.pddp............',
  '.picCCCCCCddp............',
  '.cCCCCCCCCppp............',
  '.cCCCCCCppppdd...........',
  '.cCCCCCCppdKKpdd.........',
  '.sCCCCCCppdppddddK.......',
  '..sCCCCCssppddddp........',
  '..ssCCCCsspppddd.........',
  '...ssssssCCppdd..........',
  '....sssCCCCCC............',
  '.....GGggGGGG............',
  '.....NgggggGN............',
];

const HEAD_BACK: readonly string[] = [
  '.P.........P.............',
  '.Pd.......PdP............',
  '.PdP.....PddP............',
  '.PdcP...PdddP............',
  '.PdccCCCCdddP............',
  '.PCCCCCCCCppp............',
  'cCCCCCCCCCCCppp..........',
  'cCCCCCCCCCCCsss..........',
  'sCCCCCCCCCCCsss..........',
  'sCCCCCCCCCCCss...........',
  '.ssCCCCCCCCCss...........',
  '..ssCCCCCCCss............',
  '...sssssssss.............',
  '....sssssss..............',
  '.....GGGGGGG.............',
  '.....NgggggN.............',
];

export type HeadPose = 'neutral' | 'up' | 'down' | 'reel' | 'back';

export interface WeaponSpec {
  /** Angle in degrees (0 = pointing right, -90 = up, 90 = down, 180 = left) */
  angleDeg: number;
  length?: number;
  curveDir?: 1 | -1;
  /** Optional double-ended twin counter-blade on near hand (matches reference silhouette) */
  twinBackBlade?: boolean;
  hidden?: boolean;
}

export interface SlashArcSpec {
  cx: number;
  cy: number;
  radius: number;
  startDeg: number;
  endDeg: number;
  thickness?: number;
  style?: 'twin' | 'crescent' | 'spin' | 'thrust';
}

/**
 * Kinetic blade-sweep smear directly connecting the weapon's previous frame pose
 * to its current frame pose so trails always hug the actual weapon trajectory.
 */
export interface BladeTrailSpec {
  fromHandX: number;
  fromHandY: number;
  fromAngleDeg: number;
  toHandX: number;
  toHandY: number;
  toAngleDeg: number;
  length?: number;
  curveDir?: 1 | -1;
  twinBackBlade?: boolean;
  intensity?: number;
}

export interface ImpactSparkSpec {
  x: number;
  y: number;
  radius?: number;
  angleDeg?: number;
}

export interface FighterPose {
  pelvisX: number;
  pelvisY: number;
  torsoTiltDeg: number;
  /** 3/4 torso yaw twist: -1 = coiled away, 0 = neutral 3/4 stance, +1 = twisted forward */
  torsoTwist?: number;
  headPose?: HeadPose;
  headOffsetX?: number;
  headOffsetY?: number;
  tabardSwingX?: number;

  frontKneeX: number;
  frontKneeY: number;
  frontFootX: number;
  frontFootY: number;
  frontFootTiltDeg?: number;

  backKneeX: number;
  backKneeY: number;
  backFootX: number;
  backFootY: number;
  backFootTiltDeg?: number;

  /** Near/foreground shoulder arm (viewer-left in idle 3/4 view, holds twin-ended scimitar) */
  frontElbowX: number;
  frontElbowY: number;
  frontHandX: number;
  frontHandY: number;
  frontWeapon: WeaponSpec;
  frontArmBehind?: boolean;

  /** Far/lead shoulder arm (viewer-right in idle 3/4 view, holds forward scimitar) */
  backElbowX: number;
  backElbowY: number;
  backHandX: number;
  backHandY: number;
  backWeapon: WeaponSpec;
  backArmInFront?: boolean;

  tailMidX: number;
  tailMidY: number;
  tailTipX: number;
  tailTipY: number;

  bladeTrails?: readonly BladeTrailSpec[];
  impactSparks?: readonly ImpactSparkSpec[];
  slashArcs?: readonly SlashArcSpec[];
  shieldState?: 'none' | 'active' | 'hit' | 'break';
  alphaScale?: number;
  rotationDeg?: number;
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function rotatePoint(x: number, y: number, cx: number, cy: number, deg: number): [number, number] {
  if (Math.abs(deg) < 0.01) return [x, y];
  const r = degToRad(deg);
  const c = Math.cos(r);
  const s = Math.sin(r);
  const dx = x - cx;
  const dy = y - cy;
  return [cx + dx * c - dy * s, cy + dx * s + dy * c];
}

function shortestAngleDiffDeg(fromDeg: number, toDeg: number): number {
  let d = ((toDeg - fromDeg + 540) % 360) - 180;
  if (d < -180) d += 360;
  return d;
}

function drawCurvedBlade(
  canvas: PixelCanvas,
  handX: number,
  handY: number,
  spec: WeaponSpec
): void {
  if (spec.hidden) return;
  const len = spec.length ?? 26;
  const curveSign = spec.curveDir ?? -1;
  const rad = degToRad(spec.angleDeg);
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  const nx = -uy * curveSign;
  const ny = ux * curveSign;

  // Pommel & grip
  const gripBackX = handX - ux * 3.5;
  const gripBackY = handY - uy * 3.5;
  canvas.drawLine(gripBackX, gripBackY, handX + ux * 2, handY + uy * 2, CAT01_PALETTE.navyDark, 2);
  canvas.setPx(gripBackX, gripBackY, CAT01_PALETTE.goldMid);

  // Gold curved crossguard
  const guardBaseX = handX + ux * 3;
  const guardBaseY = handY + uy * 3;
  canvas.drawLine(
    guardBaseX - nx * 3.2,
    guardBaseY - ny * 3.2,
    guardBaseX + nx * 3.2,
    guardBaseY + ny * 3.2,
    CAT01_PALETTE.goldMid,
    2
  );
  canvas.setPx(guardBaseX, guardBaseY, CAT01_PALETTE.goldHi);

  // Smooth curved scimitar steel blade with dark fuller spine + bright silver edge
  const steps = Math.max(22, Math.ceil(len * 2.2));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const dist = 4 + t * len;
    const curve = Math.pow(t, 1.75) * 6.5;
    const bx = handX + ux * dist + nx * curve;
    const by = handY + uy * dist + ny * curve;

    if (t > 0.88) {
      canvas.setPx(bx, by, CAT01_PALETTE.steelHi);
      continue;
    }

    canvas.setPx(bx - nx * 1.1, by - ny * 1.1, CAT01_PALETTE.steelDark);
    canvas.setPx(bx, by, CAT01_PALETTE.steelMid);
    canvas.setPx(bx + nx * 1.1, by + ny * 1.1, CAT01_PALETTE.steelHi);
    if (t > 0.14 && t < 0.72) {
      canvas.setPx(bx - nx * 0.45, by - ny * 0.45, CAT01_PALETTE.steelDark);
    }
  }

  // Twin counter-blade extending from the pommel end (iconic CAT_01 silhouette)
  if (spec.twinBackBlade) {
    const backLen = Math.round(len * 0.56);
    const bSteps = Math.max(14, Math.ceil(backLen * 2));
    const gbx = handX - ux * 3.5;
    const gby = handY - uy * 3.5;
    canvas.drawLine(
      gbx - nx * 2.4,
      gby - ny * 2.4,
      gbx + nx * 2.4,
      gby + ny * 2.4,
      CAT01_PALETTE.goldMid,
      1.5
    );
    for (let i = 0; i <= bSteps; i++) {
      const t = i / bSteps;
      const dist = 4 + t * backLen;
      const curve = Math.pow(t, 1.75) * 4.5;
      const bx = handX - ux * dist + nx * curve;
      const by = handY - uy * dist + ny * curve;
      if (t > 0.85) {
        canvas.setPx(bx, by, CAT01_PALETTE.steelHi);
        continue;
      }
      canvas.setPx(bx - nx * 0.85, by - ny * 0.85, CAT01_PALETTE.steelDark);
      canvas.setPx(bx, by, CAT01_PALETTE.steelMid);
      canvas.setPx(bx + nx * 0.85, by + ny * 0.85, CAT01_PALETTE.steelHi);
    }
  }
}

function drawMaskLine(
  bandMask: Uint8Array,
  alphaMask: Uint8Array,
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  band: number,
  alpha: number
): void {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const sx = ix0 < ix1 ? 1 : -1;
  const dy = -Math.abs(iy1 - iy0);
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx + dy;
  while (true) {
    if (ix0 >= 0 && ix0 < width && iy0 >= 0 && iy0 < height) {
      const idx = iy0 * width + ix0;
      if (band > bandMask[idx]) bandMask[idx] = band;
      if (alpha > alphaMask[idx]) alphaMask[idx] = alpha;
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

function fillScanlinePolygonMask(
  bandMask: Uint8Array,
  alphaMask: Uint8Array,
  width: number,
  height: number,
  poly: readonly [number, number][],
  band: number,
  alpha: number
): void {
  if (poly.length < 3) return;
  let minY = height;
  let maxY = -1;
  for (const [, py] of poly) {
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  const yStart = Math.max(0, Math.floor(minY));
  const yEnd = Math.min(height - 1, Math.ceil(maxY));

  for (let y = yStart; y <= yEnd; y++) {
    const sy = y + 0.5;
    const xs: number[] = [];
    for (let i = 0; i < poly.length; i++) {
      const [x0, y0] = poly[i];
      const [x1, y1] = poly[(i + 1) % poly.length];
      if ((y0 <= sy && y1 > sy) || (y1 <= sy && y0 > sy)) {
        const t = (sy - y0) / (y1 - y0);
        xs.push(x0 + t * (x1 - x0));
      }
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const xStart = Math.max(0, Math.floor(xs[i] + 0.5));
      const xEnd = Math.min(width - 1, Math.floor(xs[i + 1] - 0.5));
      for (let x = xStart; x <= xEnd; x++) {
        const idx = y * width + x;
        if (band > bandMask[idx]) bandMask[idx] = band;
        if (alpha > alphaMask[idx]) alphaMask[idx] = alpha;
      }
    }
  }

  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % poly.length];
    drawMaskLine(bandMask, alphaMask, width, height, x0, y0, x1, y1, band, alpha);
  }
}

function drawBladeMotionTrails(canvas: PixelCanvas, trails: readonly BladeTrailSpec[]): void {
  const totalPixels = canvas.width * canvas.height;
  const bandMask = new Uint8Array(totalPixels);
  const alphaMask = new Uint8Array(totalPixels);

  for (const trail of trails) {
    const len = trail.length ?? 26;
    const curveSign = trail.curveDir ?? -1;
    const rawDelta = shortestAngleDiffDeg(trail.fromAngleDeg, trail.toAngleDeg);
    const maxArc = 40;
    let startAngle = trail.fromAngleDeg;
    let startHandX = trail.fromHandX;
    let startHandY = trail.fromHandY;
    let deltaDeg = rawDelta;

    if (Math.abs(rawDelta) > maxArc) {
      const frac = 1 - maxArc / Math.abs(rawDelta);
      startAngle = trail.fromAngleDeg + rawDelta * frac;
      startHandX = trail.fromHandX + (trail.toHandX - trail.fromHandX) * frac;
      startHandY = trail.fromHandY + (trail.toHandY - trail.fromHandY) * frac;
      deltaDeg = Math.sign(rawDelta) * maxArc;
    }

    const intensity = trail.intensity ?? 1;

    const sampleBladePt = (u: number, t: number): [number, number] => {
      // Stop right behind the active steel blade (uMax = 0.96)
      const uClamped = u * 0.96;
      const ang = startAngle + deltaDeg * uClamped;
      const hx = startHandX + (trail.toHandX - startHandX) * uClamped;
      const hy = startHandY + (trail.toHandY - startHandY) * uClamped;
      const rad = degToRad(ang);
      const ux = Math.cos(rad);
      const uy = Math.sin(rad);
      const nx = -uy * curveSign;
      const ny = ux * curveSign;
      const dist = 4 + t * len;
      const curve = Math.pow(t, 1.75) * 6.5;
      return [hx + ux * dist + nx * curve, hy + uy * dist + ny * curve];
    };

    const buildCrescentPoly = (
      uStart: number,
      uEnd: number,
      innerAtEnd: number,
      innerAtStart: number,
      outerT = 1.0,
      steps = 28
    ): [number, number][] => {
      const outerPts: [number, number][] = [];
      const innerPts: [number, number][] = [];
      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const u = uStart + (uEnd - uStart) * frac;
        const innerT = innerAtStart + (innerAtEnd - innerAtStart) * Math.pow(frac, 0.72);
        outerPts.push(sampleBladePt(u, outerT));
        innerPts.push(sampleBladePt(u, Math.min(outerT, innerT)));
      }
      return [...outerPts, ...innerPts.reverse()];
    };

    // Band 1: Crisp vibrant ember wake tapering smoothly to a sharp point
    fillScanlinePolygonMask(
      bandMask,
      alphaMask,
      canvas.width,
      canvas.height,
      buildCrescentPoly(0.0, 1.0, 0.44, 0.98, 1.0, 32),
      1,
      Math.min(255, Math.round(225 * intensity))
    );

    // Band 2: Vibrant cel-shaded gold core
    fillScanlinePolygonMask(
      bandMask,
      alphaMask,
      canvas.width,
      canvas.height,
      buildCrescentPoly(0.28, 1.0, 0.54, 0.95, 1.0, 24),
      2,
      Math.min(255, Math.round(242 * intensity))
    );

    // Band 3: White-hot razor rim right behind the cutting blade tip
    fillScanlinePolygonMask(
      bandMask,
      alphaMask,
      canvas.width,
      canvas.height,
      buildCrescentPoly(0.62, 1.0, 0.62, 0.94, 1.0, 18),
      3,
      Math.min(255, Math.round(255 * intensity))
    );
  }

  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const idx = y * canvas.width + x;
      const band = bandMask[idx];
      if (band === 0) continue;
      // Preserve character body, face, armor, 1px dark outline, and steel blades cleanly
      if (canvas.tags[idx] === 1 || (canvas.data[idx * 4 + 3] > 0 && canvas.tags[idx] === 0)) {
        continue;
      }
      const base =
        band === 3
          ? CAT01_PALETTE.slashWhite
          : band === 2
            ? CAT01_PALETTE.slashPrimary
            : CAT01_PALETTE.slashSecondary;
      const col: Rgba = [base[0], base[1], base[2], alphaMask[idx]];
      canvas.setPx(x, y, col, 2);
    }
  }
}

function drawImpactSparks(canvas: PixelCanvas, sparks: readonly ImpactSparkSpec[]): void {
  for (const sp of sparks) {
    const r = sp.radius ?? 9;
    const baseDeg = sp.angleDeg ?? 0;
    // Crisp pixel-art 4-point contact flash anchored to the blade hit point
    canvas.fillDisc(sp.x, sp.y, 2.2, CAT01_PALETTE.slashWhite, 2);
    for (let k = 0; k < 4; k++) {
      const a = degToRad(baseDeg + k * 90);
      const len = k % 2 === 0 ? r : r * 0.72;
      canvas.drawLine(
        sp.x,
        sp.y,
        sp.x + Math.cos(a) * len,
        sp.y + Math.sin(a) * len,
        CAT01_PALETTE.slashPrimary,
        1.5,
        2
      );
      canvas.drawLine(
        sp.x,
        sp.y,
        sp.x + Math.cos(a) * (len * 0.55),
        sp.y + Math.sin(a) * (len * 0.55),
        CAT01_PALETTE.slashWhite,
        1,
        2
      );
    }
  }
}

function drawPawBoot(
  canvas: PixelCanvas,
  hockX: number,
  hockY: number,
  footX: number,
  footY: number,
  tiltDeg = 0
): void {
  const dirX = Math.cos(degToRad(tiltDeg));
  const dirY = Math.sin(degToRad(tiltDeg));

  canvas.drawShadedSegment(
    hockX,
    hockY - 2,
    footX - dirX * 1.5,
    footY - 3,
    3.5,
    2.9,
    CAT01_PALETTE.leatherMid,
    CAT01_PALETTE.leatherHi,
    CAT01_PALETTE.leatherDark
  );
  canvas.drawLine(hockX - 3, hockY - 2, hockX + 3, hockY - 2, CAT01_PALETTE.leatherHi, 1);
  canvas.drawLine(hockX - 2, hockY + 2, hockX + 3, hockY + 2, CAT01_PALETTE.leatherDark, 1);
  const midX = (hockX + footX) * 0.5;
  const midY = (hockY + footY) * 0.5;
  canvas.drawLine(midX - 2, midY, midX + 2, midY, CAT01_PALETTE.leatherDark, 1);

  const pawCenterX = footX + dirX * 3.5;
  const pawCenterY = footY - 1.5 + dirY * 1.5;
  canvas.fillEllipse(pawCenterX, pawCenterY, 5.4, 2.5, CAT01_PALETTE.pointMid);
  canvas.fillEllipse(pawCenterX - 0.5, pawCenterY - 0.8, 3.8, 1.5, CAT01_PALETTE.pointHi);
  canvas.drawLine(footX + dirX * 1, footY - 3, footX + dirX * 2, footY, CAT01_PALETTE.leatherHi, 1);

  canvas.setPx(pawCenterX + dirX * 5.2, footY - 1, CAT01_PALETTE.claw);
  canvas.setPx(pawCenterX + dirX * 6.0, footY, CAT01_PALETTE.claw);
  canvas.setPx(pawCenterX + dirX * 3.6, footY, CAT01_PALETTE.claw);
}

function drawLeg(
  canvas: PixelCanvas,
  hipX: number,
  hipY: number,
  kneeX: number,
  kneeY: number,
  footX: number,
  footY: number,
  isFront: boolean,
  footTiltDeg = 0
): void {
  canvas.drawShadedSegment(
    hipX,
    hipY,
    kneeX,
    kneeY,
    4.9,
    3.6,
    isFront ? CAT01_PALETTE.creamMid : CAT01_PALETTE.creamShade,
    isFront ? CAT01_PALETTE.creamHi : CAT01_PALETTE.creamMid,
    CAT01_PALETTE.creamShade
  );

  const hockX = kneeX + (footX - kneeX) * 0.45 - 3.5;
  const hockY = kneeY + (footY - kneeY) * 0.45;

  canvas.drawShadedSegment(
    kneeX,
    kneeY,
    hockX,
    hockY,
    3.4,
    2.8,
    CAT01_PALETTE.pointMid,
    CAT01_PALETTE.pointHi,
    CAT01_PALETTE.pointDark
  );

  drawPawBoot(canvas, hockX, hockY, footX, footY, footTiltDeg);
}

function drawArm(
  canvas: PixelCanvas,
  shoulderX: number,
  shoulderY: number,
  elbowX: number,
  elbowY: number,
  handX: number,
  handY: number,
  isNear: boolean
): void {
  canvas.drawShadedSegment(
    shoulderX,
    shoulderY,
    elbowX,
    elbowY,
    3.2,
    2.7,
    isNear ? CAT01_PALETTE.creamMid : CAT01_PALETTE.creamShade,
    isNear ? CAT01_PALETTE.creamHi : CAT01_PALETTE.creamMid,
    CAT01_PALETTE.creamShade
  );

  const wristX = elbowX + (handX - elbowX) * 0.78;
  const wristY = elbowY + (handY - elbowY) * 0.78;
  canvas.drawShadedSegment(
    elbowX,
    elbowY,
    wristX,
    wristY,
    3.3,
    2.6,
    CAT01_PALETTE.leatherMid,
    CAT01_PALETTE.leatherHi,
    CAT01_PALETTE.leatherDark
  );

  canvas.fillDisc(handX, handY, 2.8, CAT01_PALETTE.pointMid);
  canvas.setPx(handX - 1, handY - 1, CAT01_PALETTE.pointHi);
}

function drawTail(
  canvas: PixelCanvas,
  rootX: number,
  rootY: number,
  midX: number,
  midY: number,
  tipX: number,
  tipY: number
): void {
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const x = inv * inv * rootX + 2 * inv * t * midX + t * t * tipX;
    const y = inv * inv * rootY + 2 * inv * t * midY + t * t * tipY;
    const r = t > 0.85 ? 1.5 : 2.1;
    const col =
      t < 0.28
        ? CAT01_PALETTE.creamShade
        : t < 0.65
          ? CAT01_PALETTE.pointMid
          : CAT01_PALETTE.pointDark;
    const hi = t < 0.28 ? CAT01_PALETTE.creamMid : CAT01_PALETTE.pointHi;
    canvas.fillDisc(x, y, r, col);
    canvas.setPx(x, y - 1, hi);
  }
}

function drawTorsoAndArmor(
  canvas: PixelCanvas,
  pelvisX: number,
  pelvisY: number,
  chestX: number,
  chestY: number,
  tiltDeg: number,
  torsoTwist: number,
  tabardSwingX: number
): void {
  const tw = Math.max(-1, Math.min(1, torsoTwist));
  const rot = (dx: number, dy: number) => rotatePoint(pelvisX + dx, pelvisY + dy, pelvisX, pelvisY, tiltDeg);

  // Core V-taper armored torso
  canvas.drawShadedSegment(
    pelvisX,
    pelvisY,
    chestX,
    chestY,
    6.4,
    8.2,
    CAT01_PALETTE.navyMid,
    CAT01_PALETTE.navyHi,
    CAT01_PALETTE.navyDark
  );

  // Chestplate + gold V-collar shifting laterally with 3/4 twist
  const [cMidX, cMidY] = rot(1 + tw * 2.5, -19);
  canvas.fillEllipse(cMidX, cMidY, 8.2 - Math.abs(tw) * 1.2, 6.2, CAT01_PALETTE.navyMid);
  canvas.fillEllipse(cMidX, cMidY - 1, 6.4 - Math.abs(tw) * 1.0, 4.4, CAT01_PALETTE.navyHi);

  // Cream/grey abdominal inner tunic panel rotated with spine
  const [abTopX, abTopY] = rot(1 + tw * 2.5, -15);
  const [abBotX, abBotY] = rot(1 + tw * 1.6, -4);
  canvas.drawShadedSegment(
    abBotX,
    abBotY,
    abTopX,
    abTopY,
    3.2,
    3.6,
    CAT01_PALETTE.tabardHi,
    CAT01_PALETTE.creamHi,
    CAT01_PALETTE.tabardShade
  );
  canvas.drawLine(abTopX - 3, abTopY, abBotX - 3, abBotY, CAT01_PALETTE.goldMid, 1);
  canvas.drawLine(abTopX + 3, abTopY, abBotX + 3, abBotY, CAT01_PALETTE.goldMid, 1);

  // Gold V-trim & chest emblem
  const [vLeftX, vLeftY] = rot(-5 + tw * 2, -23);
  const [vRightX, vRightY] = rot(7 + tw * 2, -23);
  const [vApexX, vApexY] = rot(1.5 + tw * 3, -19);
  canvas.drawLine(vLeftX, vLeftY, vApexX, vApexY, CAT01_PALETTE.goldMid, 1);
  canvas.drawLine(vRightX, vRightY, vApexX, vApexY, CAT01_PALETTE.goldMid, 1);
  canvas.fillDisc(vApexX, vApexY - 1, 1.6, CAT01_PALETTE.goldHi);

  // Layered shoulder pauldrons compressing/turning naturally with torsoTwist
  const nearShoulderDx = -6.5 + tw * 3.5;
  const farShoulderDx = 6.5 - tw * 2.0;
  const [nShX, nShY] = rot(nearShoulderDx, -20);
  const [fShX, fShY] = rot(farShoulderDx, -20);

  canvas.fillEllipse(nShX, nShY + 1, 4.6, 3.4, CAT01_PALETTE.navyDark);
  canvas.fillEllipse(nShX, nShY, 3.8, 2.3, CAT01_PALETTE.navyHi);
  canvas.setPx(nShX, nShY, CAT01_PALETTE.goldHi);
  canvas.drawLine(nShX - 3, nShY + 2, nShX + 3, nShY + 2, CAT01_PALETTE.goldMid, 1);

  canvas.fillEllipse(fShX, fShY + 1, 4.2, 3.0, CAT01_PALETTE.navyMid);
  canvas.fillEllipse(fShX, fShY, 3.1, 1.9, CAT01_PALETTE.navyHi);
  canvas.setPx(fShX, fShY, CAT01_PALETTE.goldHi);

  // Rotated utility belt, leather pouches & silver buckle
  const [bL, bLy] = rot(-7, 0);
  const [bR, bRy] = rot(7, 0);
  canvas.drawLine(bL, bLy, bR, bRy, CAT01_PALETTE.leatherMid, 4);
  canvas.drawLine(bL, bLy - 1, bR, bRy - 1, CAT01_PALETTE.leatherHi, 1);

  const [pouchX, pouchY] = rot(-4.5 + tw * 1.4, 0);
  canvas.fillRect(pouchX - 2, pouchY - 2, 4, 4, CAT01_PALETTE.leatherDark);
  canvas.fillRect(pouchX - 1, pouchY - 1, 2, 2, CAT01_PALETTE.leatherHi);

  const [buckX, buckY] = rot(2.5 + tw * 2.2, 0);
  canvas.fillRect(buckX - 2, buckY - 2, 4, 4, CAT01_PALETTE.buckle);
  canvas.setPx(buckX, buckY, CAT01_PALETTE.navyDark);

  // Flowing front loincloth tabard (swings naturally with lunge & stride!)
  const [tabTopX, tabTopY] = rot(1 + tw * 1.5, 2);
  const tabBotX = tabTopX + tabardSwingX;
  const tabBotY = tabTopY + 11;
  canvas.drawShadedSegment(
    tabTopX,
    tabTopY,
    tabBotX,
    tabBotY,
    2.4,
    2.2,
    CAT01_PALETTE.tabardHi,
    CAT01_PALETTE.creamHi,
    CAT01_PALETTE.tabardShade
  );
  canvas.drawLine(tabTopX - 2, tabTopY, tabBotX - 2, tabBotY, CAT01_PALETTE.goldMid, 1);
  canvas.drawLine(tabTopX + 2, tabTopY, tabBotX + 2, tabBotY, CAT01_PALETTE.goldMid, 1);
  canvas.drawLine(tabBotX - 2, tabBotY, tabBotX + 2, tabBotY, CAT01_PALETTE.goldHi, 1);

  // Dark hip armor tassets
  const [tasX, tasY] = rot(-5.5, 4);
  canvas.fillRect(tasX - 2, tasY - 2, 4, 6, CAT01_PALETTE.navyDark);
  canvas.drawLine(tasX - 2, tasY + 4, tasX + 1, tasY + 4, CAT01_PALETTE.goldMid, 1);
}

function drawHead(canvas: PixelCanvas, headX: number, headY: number, pose: HeadPose = 'neutral'): void {
  const mat =
    pose === 'up'
      ? HEAD_UP
      : pose === 'down'
        ? HEAD_DOWN
        : pose === 'reel'
          ? HEAD_REEL
          : pose === 'back'
            ? HEAD_BACK
            : HEAD_NEUTRAL;
  canvas.blitMatrix(mat, HEAD_PALETTE, headX, headY, false, 1);
}

function drawWhiskers(canvas: PixelCanvas, headX: number, headY: number, pose: HeadPose = 'neutral'): void {
  if (pose === 'back') return;
  const my = Math.round(headY + (pose === 'up' ? -1 : pose === 'down' ? 2 : 1));
  const mx = Math.round(headX);
  canvas.drawLine(mx + 6, my, mx + 9, my - 1, CAT01_PALETTE.whisker, 1, 2);
  canvas.drawLine(mx + 6, my + 2, mx + 9, my + 2, CAT01_PALETTE.whisker, 1, 2);
  canvas.drawLine(mx - 6, my, mx - 9, my - 1, CAT01_PALETTE.whisker, 1, 2);
  canvas.drawLine(mx - 6, my + 2, mx - 9, my + 2, CAT01_PALETTE.whisker, 1, 2);
}

function drawSlashArcs(canvas: PixelCanvas, arcs: readonly SlashArcSpec[]): void {
  for (const arc of arcs) {
    const thickness = arc.thickness ?? 4;
    const steps = Math.max(16, Math.ceil(Math.abs(arc.endDeg - arc.startDeg) * 0.7));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const deg = arc.startDeg + (arc.endDeg - arc.startDeg) * t;
      const rad = degToRad(deg);
      const px = arc.cx + Math.cos(rad) * arc.radius;
      const py = arc.cy + Math.sin(rad) * arc.radius;
      const taper = Math.sin(t * Math.PI);
      const rOuter = Math.max(0.8, thickness * 0.65 * taper);
      const rInner = Math.max(0.5, thickness * 0.3 * taper);
      canvas.fillDisc(px, py, rOuter, CAT01_PALETTE.slashSecondary, 2);
      canvas.fillDisc(px, py, rInner, CAT01_PALETTE.slashPrimary, 2);
      if (t > 0.35 && t < 0.85) {
        canvas.setPx(px, py, CAT01_PALETTE.slashWhite, 2);
      }
    }
  }
}

function drawShieldOverlay(canvas: PixelCanvas, pose: FighterPose): void {
  if (!pose.shieldState || pose.shieldState === 'none') return;
  const cx = pose.pelvisX;
  const cy = pose.pelvisY - 6;

  if (pose.shieldState === 'break') {
    const hy = pose.pelvisY - 46;
    for (let a = 0; a < 360; a += 12) {
      const rad = degToRad(a);
      canvas.setPx(cx + Math.cos(rad) * 14, hy + Math.sin(rad) * 4, CAT01_PALETTE.dizzyRed, 2);
    }
    canvas.fillRect(cx - 11, hy - 2, 3, 3, CAT01_PALETTE.goldHi, 2);
    canvas.fillRect(cx + 9, hy + 1, 3, 3, CAT01_PALETTE.goldHi, 2);
    return;
  }

  const radius = pose.shieldState === 'hit' ? 35 : 32;
  const rimCol = pose.shieldState === 'hit' ? CAT01_PALETTE.shieldWarn : CAT01_PALETTE.shieldRim;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const d = Math.hypot(dx, dy);
      if (d <= radius && d >= radius - 1.5) {
        canvas.setPx(cx + dx, cy + dy, rimCol, 2);
      } else if (d < radius - 1.5 && (dx + dy) % 2 === 0) {
        canvas.setPx(cx + dx, cy + dy, CAT01_PALETTE.shieldFill, 2);
      }
    }
  }
}

/**
 * Renders one 160x128 pixel-art frame of CAT_01 Siamese Blade facing RIGHT.
 * Ground contact baseline is y = 116; character center pivot is (80, 116).
 */
export function renderCat01Frame(pose: FighterPose): PixelCanvas {
  const work = new PixelCanvas(CELL_WIDTH, CELL_HEIGHT);
  const tw = Math.max(-1, Math.min(1, pose.torsoTwist ?? 0));

  const [chestX, chestY] = rotatePoint(
    pose.pelvisX,
    pose.pelvisY - 21,
    pose.pelvisX,
    pose.pelvisY,
    pose.torsoTiltDeg
  );
  const [headX, headY] = rotatePoint(
    pose.pelvisX + 1 + tw * 1.5 + (pose.headOffsetX ?? 0),
    pose.pelvisY - 37 + (pose.headOffsetY ?? 0),
    pose.pelvisX,
    pose.pelvisY,
    pose.torsoTiltDeg * 0.85
  );

  // True 3/4 anatomical shoulder anchors rotating & twisting with torso
  const [nearShoulderX, nearShoulderY] = rotatePoint(
    pose.pelvisX - 6.5 + tw * 3.5,
    pose.pelvisY - 19,
    pose.pelvisX,
    pose.pelvisY,
    pose.torsoTiltDeg
  );
  const [farShoulderX, farShoulderY] = rotatePoint(
    pose.pelvisX + 6.5 - tw * 2.0,
    pose.pelvisY - 19,
    pose.pelvisX,
    pose.pelvisY,
    pose.torsoTiltDeg
  );

  const drawNearArm = () => {
    drawArm(
      work,
      nearShoulderX,
      nearShoulderY,
      pose.frontElbowX,
      pose.frontElbowY,
      pose.frontHandX,
      pose.frontHandY,
      true
    );
    drawCurvedBlade(work, pose.frontHandX, pose.frontHandY, pose.frontWeapon);
  };

  const drawFarArm = () => {
    drawArm(
      work,
      farShoulderX,
      farShoulderY,
      pose.backElbowX,
      pose.backElbowY,
      pose.backHandX,
      pose.backHandY,
      false
    );
    drawCurvedBlade(work, pose.backHandX, pose.backHandY, pose.backWeapon);
  };

  // 1) Behind-torso arms
  if (!pose.backArmInFront) {
    drawFarArm();
  }
  if (pose.frontArmBehind) {
    drawNearArm();
  }

  // 2) Siamese tail
  drawTail(
    work,
    pose.pelvisX - 4,
    pose.pelvisY + 1,
    pose.tailMidX,
    pose.tailMidY,
    pose.tailTipX,
    pose.tailTipY
  );

  // 3) Trailing (back) leg
  drawLeg(
    work,
    pose.pelvisX - 4,
    pose.pelvisY + 4,
    pose.backKneeX,
    pose.backKneeY,
    pose.backFootX,
    pose.backFootY,
    false,
    pose.backFootTiltDeg ?? 0
  );

  // 4) Torso armor + belt + flowing tabard
  const tabSwing = pose.tabardSwingX ?? -pose.torsoTiltDeg * 0.14;
  drawTorsoAndArmor(
    work,
    pose.pelvisX,
    pose.pelvisY,
    chestX,
    chestY,
    pose.torsoTiltDeg,
    tw,
    tabSwing
  );

  // 5) Lead (front) leg
  drawLeg(
    work,
    pose.pelvisX + 4,
    pose.pelvisY + 4,
    pose.frontKneeX,
    pose.frontKneeY,
    pose.frontFootX,
    pose.frontFootY,
    true,
    pose.frontFootTiltDeg ?? 0
  );

  // 6) Siamese cat head
  drawHead(work, headX, headY, pose.headPose ?? 'neutral');

  // 7) Foreground arms & curved blades
  if (pose.backArmInFront) {
    drawFarArm();
  }
  if (!pose.frontArmBehind) {
    drawNearArm();
  }

  // 8) Crisp 1px exterior dark ink outline pass
  work.applyExteriorOutline(CAT01_PALETTE.outline);

  // 9) Delicate cat whiskers (post-outline tag=2)
  drawWhiskers(work, headX, headY, pose.headPose ?? 'neutral');

  // 10) Optional whole-body rotation
  let output = work;
  if (pose.rotationDeg && Math.abs(pose.rotationDeg) > 0.5) {
    output = new PixelCanvas(CELL_WIDTH, CELL_HEIGHT);
    const rotCx = pose.pelvisX;
    const rotCy = pose.pelvisY - 8;
    const rad = degToRad(-pose.rotationDeg);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    for (let y = 0; y < CELL_HEIGHT; y++) {
      for (let x = 0; x < CELL_WIDTH; x++) {
        const dx = x - rotCx;
        const dy = y - rotCy;
        const sx = Math.round(rotCx + dx * cos - dy * sin);
        const sy = Math.round(rotCy + dx * sin + dy * cos);
        const col = work.getPx(sx, sy);
        if (col[3] > 0) {
          output.setPx(x, y, col, 1);
        }
      }
    }
  }

  // 11) Tethered weapon motion trails, impact flashes, & defensive overlays
  if (pose.bladeTrails && pose.bladeTrails.length > 0) {
    drawBladeMotionTrails(output, pose.bladeTrails);
  }
  if (pose.impactSparks && pose.impactSparks.length > 0) {
    drawImpactSparks(output, pose.impactSparks);
  }
  if (pose.slashArcs && pose.slashArcs.length > 0) {
    drawSlashArcs(output, pose.slashArcs);
  }
  drawShieldOverlay(output, pose);

  // 12) Optional transparency modulation
  if (pose.alphaScale !== undefined && pose.alphaScale < 1) {
    for (let i = 3; i < output.data.length; i += 4) {
      if (output.data[i] > 0) {
        output.data[i] = Math.max(1, Math.round(output.data[i] * pose.alphaScale));
      }
    }
  }

  return output;
}
