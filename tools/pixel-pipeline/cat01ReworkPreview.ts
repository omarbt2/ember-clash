import fs from 'node:fs';
import path from 'node:path';
import { AttackId } from '../../src/engine/core/types.ts';
import { CAT_01_ATTACKS } from '../../src/engine/combat/characterMovesets.ts';
import {
  CELL_HEIGHT,
  CELL_WIDTH,
  GROUND_BASELINE_Y,
  PIVOT_X,
  renderCat01Frame,
  type FighterPose,
} from './cat01Design.ts';
import { buildMovementAnimations, clonePose } from './cat01PoseHelpers.ts';
import { readRgbaPng, writeRgbaPng } from './png.ts';

interface PreviewFrameSpec {
  phaseLabel: string;
  pose: FighterPose;
}

interface PreviewAnimSpec {
  id: 'idle' | 'jab' | 'forward_tilt';
  title: string;
  frameDurationMs: number;
  loop: boolean;
  frames: PreviewFrameSpec[];
}

const FONT_3X5: Readonly<Record<string, readonly string[]>> = {
  A: ['.X.', 'X.X', 'XXX', 'X.X', 'X.X'],
  B: ['XX.', 'X.X', 'XX.', 'X.X', 'XX.'],
  C: ['.XX', 'X..', 'X..', 'X..', '.XX'],
  D: ['XX.', 'X.X', 'X.X', 'X.X', 'XX.'],
  E: ['XXX', 'X..', 'XX.', 'X..', 'XXX'],
  F: ['XXX', 'X..', 'XX.', 'X..', 'X..'],
  G: ['.XX', 'X..', 'X.X', 'X.X', '.XX'],
  H: ['X.X', 'X.X', 'XXX', 'X.X', 'X.X'],
  I: ['XXX', '.X.', '.X.', '.X.', 'XXX'],
  J: ['..X', '..X', '..X', 'X.X', '.X.'],
  K: ['X.X', 'X.X', 'XX.', 'X.X', 'X.X'],
  L: ['X..', 'X..', 'X..', 'X..', 'XXX'],
  M: ['X.X', 'XXX', 'X.X', 'X.X', 'X.X'],
  N: ['XX.', 'X.X', 'X.X', 'X.X', 'X.X'],
  O: ['.X.', 'X.X', 'X.X', 'X.X', '.X.'],
  P: ['XX.', 'X.X', 'XX.', 'X..', 'X..'],
  Q: ['.X.', 'X.X', 'X.X', 'X.X', '.XX'],
  R: ['XX.', 'X.X', 'XX.', 'X.X', 'X.X'],
  S: ['.XX', 'X..', '.X.', '..X', 'XX.'],
  T: ['XXX', '.X.', '.X.', '.X.', '.X.'],
  U: ['X.X', 'X.X', 'X.X', 'X.X', 'XXX'],
  V: ['X.X', 'X.X', 'X.X', 'X.X', '.X.'],
  W: ['X.X', 'X.X', 'X.X', 'XXX', 'X.X'],
  X: ['X.X', 'X.X', '.X.', 'X.X', 'X.X'],
  Y: ['X.X', 'X.X', '.X.', '.X.', '.X.'],
  Z: ['XXX', '..X', '.X.', 'X..', 'XXX'],
  '0': ['XXX', 'X.X', 'X.X', 'X.X', 'XXX'],
  '1': ['.X.', 'XX.', '.X.', '.X.', 'XXX'],
  '2': ['XX.', '..X', '.X.', 'X..', 'XXX'],
  '3': ['XX.', '..X', '.X.', '..X', 'XX.'],
  '4': ['X.X', 'X.X', 'XXX', '..X', '..X'],
  '5': ['XXX', 'X..', 'XX.', '..X', 'XX.'],
  '6': ['.XX', 'X..', 'XXX', 'X.X', 'XXX'],
  '7': ['XXX', '..X', '.X.', '.X.', '.X.'],
  '8': ['XXX', 'X.X', 'XXX', 'X.X', 'XXX'],
  '9': ['XXX', 'X.X', 'XXX', '..X', 'XX.'],
  _: ['...', '...', '...', '...', 'XXX'],
  '-': ['...', '...', 'XXX', '...', '...'],
  ':': ['...', '.X.', '...', '.X.', '...'],
  ' ': ['...', '...', '...', '...', '...'],
};

function drawBitmapText(
  rgba: Uint8Array,
  sheetW: number,
  sheetH: number,
  startX: number,
  startY: number,
  text: string,
  color: readonly [number, number, number] = [235, 228, 206],
  scale = 2
): void {
  const upper = text.toUpperCase();
  let cursorX = startX;
  for (const ch of upper) {
    const glyph = FONT_3X5[ch] ?? FONT_3X5[' '];
    for (let gy = 0; gy < 5; gy++) {
      for (let gx = 0; gx < 3; gx++) {
        if (glyph[gy][gx] !== 'X') continue;
        for (let dy = 0; dy < scale; dy++) {
          for (let dx = 0; dx < scale; dx++) {
            const px = cursorX + gx * scale + dx;
            const py = startY + gy * scale + dy;
            if (px < 0 || py < 0 || px >= sheetW || py >= sheetH) continue;
            const off = (py * sheetW + px) * 4;
            rgba[off] = color[0];
            rgba[off + 1] = color[1];
            rgba[off + 2] = color[2];
            rgba[off + 3] = 255;
          }
        }
      }
    }
    cursorX += 4 * scale;
  }
}

export function buildReworkPreviewAnimations(): PreviewAnimSpec[] {
  // 1. IDLE (8 genuine frames — rhythmic breathing, knee bounce, guard blade counter-weave, S-tail flow)
  const idleAnim = buildMovementAnimations().idle;
  const idleFrames: PreviewFrameSpec[] = idleAnim.poses.map((pose, idx) => ({
    phaseLabel: `F${idx} IDLE`,
    pose,
  }));

  // 2. JAB — Twin Quick Slash (6 distinct chronological frames covering all 6 phases)
  // Near arm coils all the way behind hip -> snaps forward through vertical arc -> full horizontal lunge extension -> downward cut impact -> hip follow-through -> guard recovery
  const jabFrames: PreviewFrameSpec[] = [
    {
      phaseLabel: 'F0 ANTICIPATION',
      pose: clonePose({
        pelvisX: 74,
        pelvisY: 77,
        torsoTiltDeg: -12,
        torsoTwist: -0.65,
        headOffsetX: -1,
        headOffsetY: 1,
        frontKneeX: 83,
        frontKneeY: 96,
        frontFootX: 86,
        backKneeX: 64,
        backKneeY: 96,
        backFootX: 58,
        // Near arm + twin blade coiled all the way behind rear hip
        frontElbowX: 59,
        frontElbowY: 67,
        frontHandX: 57,
        frontHandY: 72,
        frontWeapon: { angleDeg: 174, length: 26, curveDir: 1, twinBackBlade: true },
        // Far guard blade checks forward-high
        backElbowX: 89,
        backElbowY: 59,
        backHandX: 98,
        backHandY: 56,
        backWeapon: { angleDeg: -26, length: 23, curveDir: -1 },
        tailMidX: 50,
        tailMidY: 88,
        tailTipX: 34,
        tailTipY: 72,
      }),
    },
    {
      phaseLabel: 'F1 STARTUP',
      pose: clonePose({
        pelvisX: 80,
        pelvisY: 75,
        torsoTiltDeg: 10,
        torsoTwist: -0.1,
        frontKneeX: 91,
        frontKneeY: 94,
        frontFootX: 97,
        backKneeX: 66,
        backKneeY: 95,
        backFootX: 58,
        // Near elbow drives forward while blade whips up-forward through -58deg
        frontElbowX: 78,
        frontElbowY: 58,
        frontHandX: 86,
        frontHandY: 52,
        frontWeapon: { angleDeg: -58, length: 27, curveDir: -1, twinBackBlade: true },
        backElbowX: 84,
        backElbowY: 63,
        backHandX: 84,
        backHandY: 70,
        backWeapon: { angleDeg: 135, length: 22, curveDir: 1 },
        tailMidX: 54,
        tailMidY: 82,
        tailTipX: 36,
        tailTipY: 68,
        bladeTrails: [
          {
            fromHandX: 84,
            fromHandY: 53,
            fromAngleDeg: -84,
            toHandX: 86,
            toHandY: 52,
            toAngleDeg: -58,
            length: 27,
            curveDir: -1,
            twinBackBlade: false,
            intensity: 0.65,
          },
        ],
      }),
    },
    {
      phaseLabel: 'F2 ACTIVE',
      pose: clonePose({
        pelvisX: 88,
        pelvisY: 77,
        torsoTiltDeg: 26,
        torsoTwist: 0.72,
        headOffsetX: 2,
        headOffsetY: 1,
        // Deep forward lunge stance
        frontKneeX: 101,
        frontKneeY: 96,
        frontFootX: 107,
        backKneeX: 66,
        backKneeY: 97,
        backFootX: 54,
        // Full horizontal arm & twin-blade extension
        frontElbowX: 99,
        frontElbowY: 60,
        frontHandX: 116,
        frontHandY: 61,
        frontWeapon: { angleDeg: 4, length: 28, curveDir: -1, twinBackBlade: true },
        // Far arm pulls sharply behind waist for counterbalance
        backElbowX: 74,
        backElbowY: 64,
        backHandX: 64,
        backHandY: 71,
        backWeapon: { angleDeg: 160, length: 22, curveDir: 1 },
        tailMidX: 56,
        tailMidY: 79,
        tailTipX: 34,
        tailTipY: 62,
        bladeTrails: [
          {
            fromHandX: 106,
            fromHandY: 56,
            fromAngleDeg: -36,
            toHandX: 116,
            toHandY: 61,
            toAngleDeg: 4,
            length: 28,
            curveDir: -1,
            twinBackBlade: false,
            intensity: 1,
          },
        ],
      }),
    },
    {
      phaseLabel: 'F3 IMPACT',
      pose: clonePose({
        pelvisX: 90,
        pelvisY: 78,
        torsoTiltDeg: 28,
        torsoTwist: 0.85,
        headOffsetX: 2,
        headOffsetY: 2,
        frontKneeX: 103,
        frontKneeY: 97,
        frontFootX: 109,
        backKneeX: 67,
        backKneeY: 98,
        backFootX: 54,
        // Blade bites downward-forward with contact spark at blade tip
        frontElbowX: 100,
        frontElbowY: 62,
        frontHandX: 117,
        frontHandY: 66,
        frontWeapon: { angleDeg: 26, length: 28, curveDir: -1, twinBackBlade: true },
        backElbowX: 72,
        backElbowY: 65,
        backHandX: 61,
        backHandY: 72,
        backWeapon: { angleDeg: 164, length: 22, curveDir: 1 },
        tailMidX: 56,
        tailMidY: 77,
        tailTipX: 34,
        tailTipY: 58,
        bladeTrails: [
          {
            fromHandX: 116,
            fromHandY: 61,
            fromAngleDeg: -8,
            toHandX: 117,
            toHandY: 66,
            toAngleDeg: 26,
            length: 28,
            curveDir: -1,
            twinBackBlade: false,
            intensity: 0.95,
          },
        ],
        impactSparks: [{ x: 141, y: 74, radius: 10, angleDeg: 18 }],
      }),
    },
    {
      phaseLabel: 'F4 FOLLOW-THRU',
      pose: clonePose({
        pelvisX: 86,
        pelvisY: 76,
        torsoTiltDeg: 18,
        torsoTwist: 0.4,
        frontKneeX: 97,
        frontKneeY: 95,
        frontFootX: 102,
        backKneeX: 67,
        backKneeY: 96,
        backFootX: 58,
        // Blade finishes downward sweep across lead thigh
        frontElbowX: 90,
        frontElbowY: 68,
        frontHandX: 102,
        frontHandY: 78,
        frontWeapon: { angleDeg: 58, length: 26, curveDir: -1, twinBackBlade: true },
        backElbowX: 82,
        backElbowY: 64,
        backHandX: 88,
        backHandY: 70,
        backWeapon: { angleDeg: -10, length: 23, curveDir: -1 },
        tailMidX: 54,
        tailMidY: 82,
        tailTipX: 38,
        tailTipY: 66,
        bladeTrails: [
          {
            fromHandX: 117,
            fromHandY: 66,
            fromAngleDeg: 26,
            toHandX: 102,
            toHandY: 78,
            toAngleDeg: 58,
            length: 26,
            curveDir: -1,
            twinBackBlade: false,
            intensity: 0.55,
          },
        ],
      }),
    },
    {
      phaseLabel: 'F5 RECOVERY',
      pose: clonePose({
        pelvisX: 82,
        pelvisY: 74,
        torsoTiltDeg: 8,
        torsoTwist: 0.1,
        frontKneeX: 92,
        frontKneeY: 94,
        frontFootX: 95,
        backKneeX: 69,
        backKneeY: 94,
        backFootX: 62,
        frontElbowX: 74,
        frontElbowY: 65,
        frontHandX: 83,
        frontHandY: 74,
        frontWeapon: { angleDeg: 24, length: 26, curveDir: -1, twinBackBlade: true },
        backElbowX: 90,
        backElbowY: 62,
        backHandX: 98,
        backHandY: 67,
        backWeapon: { angleDeg: -34, length: 23, curveDir: -1 },
        tailMidX: 55,
        tailMidY: 85,
        tailTipX: 43,
        tailTipY: 68,
      }),
    },
  ];

  // 3. FORWARD TILT — Scissor Crescent (8 unique frames covering all 6 phases & 2-hit crossing twin-blade slashes)
  const fTiltFrames: PreviewFrameSpec[] = [
    {
      phaseLabel: 'F0 ANTICIPATION',
      pose: clonePose({
        pelvisX: 72,
        pelvisY: 80,
        torsoTiltDeg: -16,
        torsoTwist: -0.8,
        headOffsetX: -1,
        headOffsetY: 1,
        frontKneeX: 83,
        frontKneeY: 98,
        frontFootX: 85,
        backKneeX: 61,
        backKneeY: 98,
        backFootX: 54,
        // Both blades coiled behind torso: far blade raised high overhead-back, near blade tucked low-back
        frontElbowX: 60,
        frontElbowY: 69,
        frontHandX: 59,
        frontHandY: 76,
        frontWeapon: { angleDeg: -165, length: 26, curveDir: 1, twinBackBlade: true },
        backElbowX: 74,
        backElbowY: 50,
        backHandX: 72,
        backHandY: 39,
        backWeapon: { angleDeg: -128, length: 24, curveDir: -1 },
        tailMidX: 48,
        tailMidY: 89,
        tailTipX: 30,
        tailTipY: 75,
      }),
    },
    {
      phaseLabel: 'F1 STARTUP',
      pose: clonePose({
        pelvisX: 80,
        pelvisY: 77,
        torsoTiltDeg: 12,
        torsoTwist: -0.15,
        frontKneeX: 92,
        frontKneeY: 95,
        frontFootX: 98,
        backKneeX: 65,
        backKneeY: 96,
        backFootX: 57,
        // Far blade drives overhead-forward to launch Slash 1; near blade coils across waist ready to cross
        backArmInFront: true,
        backElbowX: 89,
        backElbowY: 50,
        backHandX: 98,
        backHandY: 44,
        backWeapon: { angleDeg: -50, length: 25, curveDir: -1 },
        frontElbowX: 66,
        frontElbowY: 67,
        frontHandX: 72,
        frontHandY: 74,
        frontWeapon: { angleDeg: -138, length: 26, curveDir: 1, twinBackBlade: true },
        tailMidX: 53,
        tailMidY: 84,
        tailTipX: 34,
        tailTipY: 68,
        bladeTrails: [
          {
            fromHandX: 72,
            fromHandY: 39,
            fromAngleDeg: -128,
            toHandX: 98,
            toHandY: 44,
            toAngleDeg: -50,
            length: 25,
            curveDir: -1,
            intensity: 0.9,
          },
        ],
      }),
    },
    {
      phaseLabel: 'F2 ACTIVE 1',
      pose: clonePose({
        pelvisX: 87,
        pelvisY: 77,
        torsoTiltDeg: 22,
        torsoTwist: 0.4,
        headOffsetX: 2,
        headOffsetY: 1,
        frontKneeX: 100,
        frontKneeY: 96,
        frontFootX: 106,
        backKneeX: 66,
        backKneeY: 97,
        backFootX: 55,
        // Far blade whips across in a fierce diagonal downward-forward slash (Hit 0)
        backArmInFront: true,
        backElbowX: 98,
        backElbowY: 58,
        backHandX: 115,
        backHandY: 64,
        backWeapon: { angleDeg: 14, length: 26, curveDir: -1 },
        // Near blade coils low-left loading Hit 1 upward cross
        frontElbowX: 64,
        frontElbowY: 68,
        frontHandX: 68,
        frontHandY: 78,
        frontWeapon: { angleDeg: 166, length: 26, curveDir: 1, twinBackBlade: true },
        tailMidX: 56,
        tailMidY: 80,
        tailTipX: 34,
        tailTipY: 62,
        bladeTrails: [
          {
            fromHandX: 98,
            fromHandY: 44,
            fromAngleDeg: -50,
            toHandX: 115,
            toHandY: 64,
            toAngleDeg: 14,
            length: 26,
            curveDir: -1,
            intensity: 1,
          },
        ],
      }),
    },
    {
      phaseLabel: 'F3 IMPACT 1',
      pose: clonePose({
        pelvisX: 88,
        pelvisY: 78,
        torsoTiltDeg: 25,
        torsoTwist: 0.55,
        headOffsetX: 2,
        headOffsetY: 1,
        frontKneeX: 102,
        frontKneeY: 97,
        frontFootX: 107,
        backKneeX: 67,
        backKneeY: 97,
        backFootX: 54,
        // Far blade follows through low-forward while near blade erupts forward across chest
        backElbowX: 94,
        backElbowY: 68,
        backHandX: 107,
        backHandY: 80,
        backWeapon: { angleDeg: 52, length: 25, curveDir: -1 },
        frontElbowX: 88,
        frontElbowY: 66,
        frontHandX: 103,
        frontHandY: 68,
        frontWeapon: { angleDeg: 22, length: 27, curveDir: 1, twinBackBlade: true },
        tailMidX: 56,
        tailMidY: 79,
        tailTipX: 34,
        tailTipY: 59,
        bladeTrails: [
          {
            fromHandX: 112,
            fromHandY: 70,
            fromAngleDeg: 26,
            toHandX: 107,
            toHandY: 80,
            toAngleDeg: 52,
            length: 25,
            curveDir: -1,
            intensity: 0.85,
          },
        ],
        impactSparks: [{ x: 132, y: 76, radius: 8, angleDeg: 28 }],
      }),
    },
    {
      phaseLabel: 'F4 ACTIVE 2 CROSS',
      pose: clonePose({
        pelvisX: 90,
        pelvisY: 78,
        torsoTiltDeg: 28,
        torsoTwist: 0.8,
        headOffsetX: 2,
        headOffsetY: 2,
        frontKneeX: 104,
        frontKneeY: 97,
        frontFootX: 109,
        backKneeX: 67,
        backKneeY: 98,
        backFootX: 54,
        // Coordinated X-SCISSOR CRESCENT! Near blade slashes high-forward (-22deg) crossing far blade (+28deg)!
        frontElbowX: 99,
        frontElbowY: 56,
        frontHandX: 118,
        frontHandY: 56,
        frontWeapon: { angleDeg: -22, length: 28, curveDir: 1, twinBackBlade: true },
        backElbowX: 97,
        backElbowY: 65,
        backHandX: 112,
        backHandY: 73,
        backWeapon: { angleDeg: 28, length: 25, curveDir: -1 },
        tailMidX: 57,
        tailMidY: 78,
        tailTipX: 35,
        tailTipY: 57,
        bladeTrails: [
          {
            fromHandX: 108,
            fromHandY: 64,
            fromAngleDeg: 10,
            toHandX: 118,
            toHandY: 56,
            toAngleDeg: -22,
            length: 28,
            curveDir: 1,
            twinBackBlade: false,
            intensity: 1,
          },
          {
            fromHandX: 109,
            fromHandY: 78,
            fromAngleDeg: 46,
            toHandX: 112,
            toHandY: 73,
            toAngleDeg: 28,
            length: 25,
            curveDir: -1,
            intensity: 0.72,
          },
        ],
      }),
    },
    {
      phaseLabel: 'F5 IMPACT 2 SPREAD',
      pose: clonePose({
        pelvisX: 90,
        pelvisY: 77,
        torsoTiltDeg: 22,
        torsoTwist: 0.6,
        headOffsetX: 2,
        headOffsetY: 1,
        frontKneeX: 103,
        frontKneeY: 96,
        frontFootX: 108,
        backKneeX: 68,
        backKneeY: 97,
        backFootX: 56,
        // Wide open X-scissor completion: near blade flared high (-52deg), far blade flared low (+60deg)
        frontElbowX: 96,
        frontElbowY: 49,
        frontHandX: 111,
        frontHandY: 42,
        frontWeapon: { angleDeg: -52, length: 27, curveDir: 1, twinBackBlade: true },
        backElbowX: 93,
        backElbowY: 69,
        backHandX: 101,
        backHandY: 84,
        backWeapon: { angleDeg: 60, length: 24, curveDir: -1 },
        tailMidX: 56,
        tailMidY: 80,
        tailTipX: 36,
        tailTipY: 60,
        bladeTrails: [
          {
            fromHandX: 118,
            fromHandY: 56,
            fromAngleDeg: -22,
            toHandX: 111,
            toHandY: 42,
            toAngleDeg: -52,
            length: 27,
            curveDir: 1,
            twinBackBlade: false,
            intensity: 0.9,
          },
          {
            fromHandX: 112,
            fromHandY: 73,
            fromAngleDeg: 28,
            toHandX: 101,
            toHandY: 84,
            toAngleDeg: 60,
            length: 24,
            curveDir: -1,
            intensity: 0.7,
          },
        ],
        impactSparks: [{ x: 136, y: 60, radius: 11, angleDeg: -10 }],
      }),
    },
    {
      phaseLabel: 'F6 FOLLOW-THRU',
      pose: clonePose({
        pelvisX: 85,
        pelvisY: 75,
        torsoTiltDeg: 12,
        torsoTwist: 0.25,
        frontKneeX: 96,
        frontKneeY: 95,
        frontFootX: 101,
        backKneeX: 68,
        backKneeY: 95,
        backFootX: 59,
        frontElbowX: 82,
        frontElbowY: 60,
        frontHandX: 94,
        frontHandY: 63,
        frontWeapon: { angleDeg: -18, length: 26, curveDir: -1, twinBackBlade: true },
        backElbowX: 91,
        backElbowY: 65,
        backHandX: 98,
        backHandY: 74,
        backWeapon: { angleDeg: 24, length: 23, curveDir: -1 },
        tailMidX: 55,
        tailMidY: 84,
        tailTipX: 40,
        tailTipY: 66,
      }),
    },
    {
      phaseLabel: 'F7 RECOVERY',
      pose: clonePose({
        pelvisX: 81,
        pelvisY: 74,
        torsoTiltDeg: 5,
        torsoTwist: 0.05,
        frontKneeX: 91,
        frontKneeY: 94,
        frontFootX: 94,
        backKneeX: 69,
        backKneeY: 94,
        backFootX: 63,
        frontElbowX: 71,
        frontElbowY: 64,
        frontHandX: 79,
        frontHandY: 72,
        frontWeapon: { angleDeg: 14, length: 26, curveDir: -1, twinBackBlade: true },
        backElbowX: 91,
        backElbowY: 62,
        backHandX: 99,
        backHandY: 67,
        backWeapon: { angleDeg: -38, length: 23, curveDir: -1 },
        tailMidX: 55,
        tailMidY: 85,
        tailTipX: 44,
        tailTipY: 68,
      }),
    },
  ];

  return [
    {
      id: 'idle',
      title: 'IDLE — BREATHING & GUARD STANCE',
      frameDurationMs: 100,
      loop: true,
      frames: idleFrames,
    },
    {
      id: 'jab',
      title: `JAB — ${CAT_01_ATTACKS[AttackId.Jab].name.toUpperCase()} (${CAT_01_ATTACKS[AttackId.Jab].startupFrames}S/${CAT_01_ATTACKS[AttackId.Jab].activeFrames}A/${CAT_01_ATTACKS[AttackId.Jab].recoveryFrames}R)`,
      frameDurationMs: 42,
      loop: false,
      frames: jabFrames,
    },
    {
      id: 'forward_tilt',
      title: `FORWARD TILT — ${CAT_01_ATTACKS[AttackId.ForwardTilt].name.toUpperCase()} (${CAT_01_ATTACKS[AttackId.ForwardTilt].startupFrames}S/${CAT_01_ATTACKS[AttackId.ForwardTilt].activeFrames}A/${CAT_01_ATTACKS[AttackId.ForwardTilt].recoveryFrames}R)`,
      frameDurationMs: 52,
      loop: false,
      frames: fTiltFrames,
    },
  ];
}

function renderEnlargedPreview(
  outPath: string,
  rows: readonly { anim: PreviewAnimSpec; renderedFrames: Uint8Array[] }[],
  scale = 3
): void {
  const cols = Math.max(...rows.map((r) => r.renderedFrames.length));
  const pad = 12;
  const headerH = 20;
  const subLabelH = 14;
  const cellDrawW = CELL_WIDTH * scale;
  const cellDrawH = CELL_HEIGHT * scale;
  const rowH = headerH + subLabelH + cellDrawH + pad;
  const sheetW = cols * (cellDrawW + pad) + pad;
  const sheetH = rows.length * rowH + pad;

  const rgba = new Uint8Array(sheetW * sheetH * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 24;
    rgba[i + 1] = 29;
    rgba[i + 2] = 42;
    rgba[i + 3] = 255;
  }

  rows.forEach(({ anim, renderedFrames }, rIdx) => {
    const rowTop = pad + rIdx * rowH;
    drawBitmapText(rgba, sheetW, sheetH, pad, rowTop + 2, anim.title, [242, 203, 99], 2);

    const labelTop = rowTop + headerH;
    const cellTop = labelTop + subLabelH;

    renderedFrames.forEach((frameData, cIdx) => {
      const cellLeft = pad + cIdx * (cellDrawW + pad);
      const label = anim.frames[cIdx].phaseLabel;
      const isActiveOrImpact = label.includes('ACTIVE') || label.includes('IMPACT');
      drawBitmapText(
        rgba,
        sheetW,
        sheetH,
        cellLeft + 4,
        labelTop + 1,
        label,
        isActiveOrImpact ? [255, 196, 110] : [182, 198, 222],
        2
      );

      for (let y = 0; y < cellDrawH; y++) {
        for (let x = 0; x < cellDrawW; x++) {
          const dstOff = ((cellTop + y) * sheetW + (cellLeft + x)) * 4;
          if (y === GROUND_BASELINE_Y * scale) {
            rgba[dstOff] = 86;
            rgba[dstOff + 1] = 114;
            rgba[dstOff + 2] = 148;
          } else if (x === PIVOT_X * scale && y % 8 < 4) {
            rgba[dstOff] = 56;
            rgba[dstOff + 1] = 70;
            rgba[dstOff + 2] = 96;
          } else if (x === 0 || y === 0 || x === cellDrawW - 1 || y === cellDrawH - 1) {
            rgba[dstOff] = isActiveOrImpact ? 128 : 52;
            rgba[dstOff + 1] = isActiveOrImpact ? 88 : 60;
            rgba[dstOff + 2] = isActiveOrImpact ? 56 : 78;
          }
        }
      }

      for (let sy = 0; sy < CELL_HEIGHT; sy++) {
        for (let sx = 0; sx < CELL_WIDTH; sx++) {
          const srcOff = (sy * CELL_WIDTH + sx) * 4;
          const sa = frameData[srcOff + 3];
          if (sa === 0) continue;
          const a = sa / 255;
          for (let dy = 0; dy < scale; dy++) {
            for (let dx = 0; dx < scale; dx++) {
              const dstOff = ((cellTop + sy * scale + dy) * sheetW + (cellLeft + sx * scale + dx)) * 4;
              rgba[dstOff] = Math.round(frameData[srcOff] * a + rgba[dstOff] * (1 - a));
              rgba[dstOff + 1] = Math.round(frameData[srcOff + 1] * a + rgba[dstOff + 1] * (1 - a));
              rgba[dstOff + 2] = Math.round(frameData[srcOff + 2] * a + rgba[dstOff + 2] * (1 - a));
            }
          }
        }
      }
    });
  });

  writeRgbaPng(outPath, sheetW, sheetH, rgba);
}

function measureFrameDiffPct(a: Uint8Array, b: Uint8Array): number {
  let diff = 0;
  let unionOpaque = 0;
  for (let i = 0; i < a.length; i += 4) {
    const aOpaque = a[i + 3] > 0;
    const bOpaque = b[i + 3] > 0;
    if (aOpaque || bOpaque) {
      unionOpaque++;
      if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) {
        diff++;
      }
    }
  }
  return unionOpaque === 0 ? 0 : Math.round((diff / unionOpaque) * 1000) / 10;
}

interface FrameBounds {
  frame: number;
  opaquePixels: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function validatePreviewStrip(
  stripPath: string,
  anim: PreviewAnimSpec,
  adjacentDiffs: number[],
  weaponDeltas: number[]
): {
  valid: boolean;
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  frameBounds: FrameBounds[];
  errors: string[];
} {
  const img = readRgbaPng(stripPath);
  const errors: string[] = [];
  const expectedWidth = CELL_WIDTH * anim.frames.length;

  if (img.width !== expectedWidth || img.height !== CELL_HEIGHT) {
    errors.push(`Expected ${expectedWidth}x${CELL_HEIGHT}, got ${img.width}x${img.height}`);
  }
  if (img.bitDepth !== 8 || img.colorType !== 6) {
    errors.push(`Expected 8-bit RGBA (colorType 6), got depth=${img.bitDepth} colorType=${img.colorType}`);
  }

  const frameBounds: FrameBounds[] = [];
  for (let f = 0; f < anim.frames.length; f++) {
    let minX = CELL_WIDTH;
    let maxX = -1;
    let minY = CELL_HEIGHT;
    let maxY = -1;
    let opaquePixels = 0;

    for (let y = 0; y < CELL_HEIGHT; y++) {
      for (let x = 0; x < CELL_WIDTH; x++) {
        const off = (y * img.width + (f * CELL_WIDTH + x)) * 4;
        if (img.data[off + 3] > 0) {
          opaquePixels++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (opaquePixels === 0) {
      errors.push(`${anim.id} frame ${f} is empty`);
    }
    if (minX < 1 || maxX > CELL_WIDTH - 2 || minY < 1 || maxY > CELL_HEIGHT - 2) {
      errors.push(`${anim.id} frame ${f} touches/clips cell border (${minX},${minY})..(${maxX},${maxY})`);
    }
    if (maxY < GROUND_BASELINE_Y - 2 || maxY > GROUND_BASELINE_Y + 3) {
      errors.push(`${anim.id} frame ${f} maxY=${maxY} drifted from ground baseline ${GROUND_BASELINE_Y}`);
    }

    frameBounds.push({ frame: f, opaquePixels, minX, maxX, minY, maxY });
  }

  for (let i = 0; i < adjacentDiffs.length; i++) {
    if (adjacentDiffs[i] < 20) {
      errors.push(`${anim.id} transition ${i}->${(i + 1) % anim.frames.length} diff ${adjacentDiffs[i]}% < 20%`);
    }
  }

  if (anim.id !== 'idle') {
    for (let i = 0; i < weaponDeltas.length; i++) {
      if (weaponDeltas[i] <= 0) {
        errors.push(`${anim.id} transition ${i}->${i + 1} has zero weapon motion`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    width: img.width,
    height: img.height,
    bitDepth: img.bitDepth ?? 0,
    colorType: img.colorType ?? 0,
    frameBounds,
    errors,
  };
}

function main(): void {
  const previewDir = 'assets/characters/cat_01/previews';
  fs.mkdirSync(previewDir, { recursive: true });

  const specs = buildReworkPreviewAnimations();
  const rows: { anim: PreviewAnimSpec; renderedFrames: Uint8Array[] }[] = [];
  const report: Record<string, unknown> = {};
  const manifestAnimations: Record<string, unknown> = {};
  let allValid = true;

  for (const anim of specs) {
    const renderedFrames = anim.frames.map((f) => renderCat01Frame(f.pose).data);
    rows.push({ anim, renderedFrames });

    // Write 1x transparent lossless RGBA strip
    const stripW = CELL_WIDTH * renderedFrames.length;
    const stripRgba = new Uint8Array(stripW * CELL_HEIGHT * 4);
    renderedFrames.forEach((frameData, idx) => {
      const offsetX = idx * CELL_WIDTH;
      for (let y = 0; y < CELL_HEIGHT; y++) {
        const srcRowStart = y * CELL_WIDTH * 4;
        const dstRowStart = (y * stripW + offsetX) * 4;
        stripRgba.set(frameData.subarray(srcRowStart, srcRowStart + CELL_WIDTH * 4), dstRowStart);
      }
    });
    const stripPath = path.join(previewDir, `${anim.id}_strip.png`);
    writeRgbaPng(stripPath, stripW, CELL_HEIGHT, stripRgba);

    // Write 3x enlarged individual preview sheet for easy chronological inspection
    const previewPath = path.join(previewDir, `${anim.id}_preview.png`);
    renderEnlargedPreview(previewPath, [{ anim, renderedFrames }], 3);

    // Compute per-frame uniqueness & weapon angle/hand deltas
    const frameDiffs: number[] = [];
    const weaponChanges: number[] = [];
    for (let i = 0; i < renderedFrames.length; i++) {
      const next = (i + 1) % renderedFrames.length;
      if (i < renderedFrames.length - 1 || anim.loop) {
        frameDiffs.push(measureFrameDiffPct(renderedFrames[i], renderedFrames[next]));
      }
      if (i > 0) {
        const p0 = anim.frames[i - 1].pose;
        const p1 = anim.frames[i].pose;
        const dFront =
          Math.abs(p1.frontWeapon.angleDeg - p0.frontWeapon.angleDeg) +
          Math.hypot(p1.frontHandX - p0.frontHandX, p1.frontHandY - p0.frontHandY);
        const dBack =
          Math.abs(p1.backWeapon.angleDeg - p0.backWeapon.angleDeg) +
          Math.hypot(p1.backHandX - p0.backHandX, p1.backHandY - p0.backHandY);
        weaponChanges.push(Math.round((dFront + dBack) * 10) / 10);
      }
    }

    const validation = validatePreviewStrip(stripPath, anim, frameDiffs, weaponChanges);
    if (!validation.valid) {
      allValid = false;
    }

    report[anim.id] = {
      frameCount: renderedFrames.length,
      adjacentPixelDiffPct: frameDiffs,
      weaponMotionDeltas: weaponChanges,
      phases: anim.frames.map((f) => f.phaseLabel),
      validation,
    };

    const attackMeta =
      anim.id === 'jab'
        ? CAT_01_ATTACKS[AttackId.Jab]
        : anim.id === 'forward_tilt'
          ? CAT_01_ATTACKS[AttackId.ForwardTilt]
          : null;

    manifestAnimations[anim.id] = {
      spriteSheet: `${anim.id}_strip.png`,
      previewSheet: `${anim.id}_preview.png`,
      frameWidth: CELL_WIDTH,
      frameHeight: CELL_HEIGHT,
      frameCount: renderedFrames.length,
      frameDurationMs: anim.frameDurationMs,
      loop: anim.loop,
      pivot: { x: PIVOT_X, y: GROUND_BASELINE_Y },
      phases: anim.frames.map((f) => f.phaseLabel),
      ...(attackMeta
        ? {
            attackId: attackMeta.id,
            moveName: attackMeta.name,
            engineTiming: {
              startupFrames: attackMeta.startupFrames,
              activeFrames: attackMeta.activeFrames,
              recoveryFrames: attackMeta.recoveryFrames,
              totalTicks: attackMeta.startupFrames + attackMeta.activeFrames + attackMeta.recoveryFrames,
              hitWindows: attackMeta.hitGroups
                ? attackMeta.hitGroups.map((hg) => ({
                    groupIndex: hg.groupIndex,
                    startTick: hg.startFrame,
                    endTick: hg.endFrame,
                  }))
                : [
                    {
                      groupIndex: 0,
                      startTick: attackMeta.startupFrames,
                      endTick: attackMeta.startupFrames + attackMeta.activeFrames - 1,
                    },
                  ],
            },
          }
        : {}),
    };
  }

  // Write combined 2x enlarged contact sheet comparing all 3 reworked animations together
  renderEnlargedPreview(path.join(previewDir, 'rework_preview_sheet.png'), rows, 2);

  const previewManifest = {
    characterId: 'CAT_01',
    displayName: 'Siamese Blade',
    scope: 'rework-visual-proof-3-animations',
    cellSize: { width: CELL_WIDTH, height: CELL_HEIGHT },
    groundBaselineY: GROUND_BASELINE_Y,
    pivot: { x: PIVOT_X, y: GROUND_BASELINE_Y },
    allValid,
    animations: manifestAnimations,
  };

  fs.writeFileSync(path.join(previewDir, 'preview_manifest.json'), JSON.stringify(previewManifest, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(previewDir, 'preview_report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify(report, null, 2));

  if (!allValid) {
    process.exitCode = 1;
  }
}

main();
