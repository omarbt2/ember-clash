import type { FighterPose } from './cat01Design.ts';

export const BASE_IDLE_POSE: FighterPose = {
  pelvisX: 80,
  pelvisY: 73,
  torsoTiltDeg: 4,
  torsoTwist: 0,
  headPose: 'neutral',
  headOffsetX: 1,
  headOffsetY: 0,

  // Tall athletic fighting stance on ground baseline y = 116
  frontKneeX: 90,
  frontKneeY: 94,
  frontFootX: 92,
  frontFootY: 116,
  frontFootTiltDeg: 0,

  backKneeX: 69,
  backKneeY: 94,
  backFootX: 64,
  backFootY: 116,
  backFootTiltDeg: 0,

  // Near arm (viewer-left shoulder in 3/4 stance) holding double-ended curved blade across hip
  frontElbowX: 69,
  frontElbowY: 63,
  frontHandX: 77,
  frontHandY: 72,
  frontWeapon: { angleDeg: 14, length: 26, curveDir: -1, twinBackBlade: true },

  // Far/lead arm (viewer-right shoulder) holding curved blade poised forward-upward
  backElbowX: 92,
  backElbowY: 61,
  backHandX: 100,
  backHandY: 66,
  backWeapon: { angleDeg: -42, length: 23, curveDir: -1 },

  // Expressive S-curved Siamese tail
  tailMidX: 55,
  tailMidY: 86,
  tailTipX: 45,
  tailTipY: 68,
};

export function clonePose(overrides: Partial<FighterPose> = {}): FighterPose {
  return {
    ...BASE_IDLE_POSE,
    ...overrides,
    frontWeapon: { ...BASE_IDLE_POSE.frontWeapon, ...(overrides.frontWeapon ?? {}) },
    backWeapon: { ...BASE_IDLE_POSE.backWeapon, ...(overrides.backWeapon ?? {}) },
  };
}

export function lerpPose(a: FighterPose, b: FighterPose, t: number): FighterPose {
  const lerp = (u: number, v: number) => u + (v - u) * t;
  return {
    pelvisX: lerp(a.pelvisX, b.pelvisX),
    pelvisY: lerp(a.pelvisY, b.pelvisY),
    torsoTiltDeg: lerp(a.torsoTiltDeg, b.torsoTiltDeg),
    torsoTwist: lerp(a.torsoTwist ?? 0, b.torsoTwist ?? 0),
    headPose: t < 0.5 ? a.headPose : b.headPose,
    headOffsetX: lerp(a.headOffsetX ?? 0, b.headOffsetX ?? 0),
    headOffsetY: lerp(a.headOffsetY ?? 0, b.headOffsetY ?? 0),

    frontKneeX: lerp(a.frontKneeX, b.frontKneeX),
    frontKneeY: lerp(a.frontKneeY, b.frontKneeY),
    frontFootX: lerp(a.frontFootX, b.frontFootX),
    frontFootY: lerp(a.frontFootY, b.frontFootY),
    frontFootTiltDeg: lerp(a.frontFootTiltDeg ?? 0, b.frontFootTiltDeg ?? 0),

    backKneeX: lerp(a.backKneeX, b.backKneeX),
    backKneeY: lerp(a.backKneeY, b.backKneeY),
    backFootX: lerp(a.backFootX, b.backFootX),
    backFootY: lerp(a.backFootY, b.backFootY),
    backFootTiltDeg: lerp(a.backFootTiltDeg ?? 0, b.backFootTiltDeg ?? 0),

    frontElbowX: lerp(a.frontElbowX, b.frontElbowX),
    frontElbowY: lerp(a.frontElbowY, b.frontElbowY),
    frontHandX: lerp(a.frontHandX, b.frontHandX),
    frontHandY: lerp(a.frontHandY, b.frontHandY),
    frontArmBehind: t < 0.5 ? a.frontArmBehind : b.frontArmBehind,
    frontWeapon: {
      angleDeg: lerp(a.frontWeapon.angleDeg, b.frontWeapon.angleDeg),
      length: lerp(a.frontWeapon.length ?? 26, b.frontWeapon.length ?? 26),
      curveDir: b.frontWeapon.curveDir ?? a.frontWeapon.curveDir,
      twinBackBlade: t < 0.5 ? a.frontWeapon.twinBackBlade : b.frontWeapon.twinBackBlade,
      hidden: t < 0.5 ? a.frontWeapon.hidden : b.frontWeapon.hidden,
    },

    backElbowX: lerp(a.backElbowX, b.backElbowX),
    backElbowY: lerp(a.backElbowY, b.backElbowY),
    backHandX: lerp(a.backHandX, b.backHandX),
    backHandY: lerp(a.backHandY, b.backHandY),
    backArmInFront: t < 0.5 ? a.backArmInFront : b.backArmInFront,
    backWeapon: {
      angleDeg: lerp(a.backWeapon.angleDeg, b.backWeapon.angleDeg),
      length: lerp(a.backWeapon.length ?? 23, b.backWeapon.length ?? 23),
      curveDir: b.backWeapon.curveDir ?? a.backWeapon.curveDir,
      hidden: t < 0.5 ? a.backWeapon.hidden : b.backWeapon.hidden,
    },

    tailMidX: lerp(a.tailMidX, b.tailMidX),
    tailMidY: lerp(a.tailMidY, b.tailMidY),
    tailTipX: lerp(a.tailTipX, b.tailTipX),
    tailTipY: lerp(a.tailTipY, b.tailTipY),

    slashArcs: t >= 0.45 ? b.slashArcs : a.slashArcs,
    shieldState: b.shieldState ?? a.shieldState,
    alphaScale: lerp(a.alphaScale ?? 1, b.alphaScale ?? 1),
    rotationDeg: lerp(a.rotationDeg ?? 0, b.rotationDeg ?? 0),
  };
}

export function buildMovementAnimations(): Record<string, { poses: FighterPose[]; frameDurationMs: number; loop: boolean }> {
  // 1. IDLE (8 frames martial breathing, knee bounce, guard blade counter-weave & flowing tail)
  const idle: FighterPose[] = [];
  for (let i = 0; i < 8; i++) {
    const ph = (i / 8) * Math.PI * 2;
    const breath = Math.sin(ph);
    const bounce = Math.cos(ph);
    const bob = breath * 1.8;
    const kneeShift = breath * 1.3;
    idle.push(
      clonePose({
        pelvisX: 80 + bounce * 0.8,
        pelvisY: 73 + bob,
        torsoTiltDeg: 4 + breath * 2.5,
        torsoTwist: bounce * 0.08,
        headOffsetY: breath * 0.8,
        frontKneeX: 90 + kneeShift,
        frontKneeY: 94 + bob * 0.65,
        backKneeX: 69 + kneeShift * 0.6,
        backKneeY: 94 + bob * 0.65,
        frontElbowX: 69 - bounce * 1.4,
        frontElbowY: 63 + bob * 0.9,
        frontHandX: 77 + bounce * 1.8,
        frontHandY: 72 + bob * 1.1,
        frontWeapon: { angleDeg: 14 + breath * 4.5, length: 26, twinBackBlade: true },
        backElbowX: 92 + bounce * 1.2,
        backElbowY: 61 + bob * 0.8,
        backHandX: 100 + bounce * 2.0,
        backHandY: 66 - breath * 1.6,
        backWeapon: { angleDeg: -42 - bounce * 5.0, length: 23 },
        tailMidX: 55 - breath * 2.5,
        tailMidY: 86 + bounce * 2.2,
        tailTipX: 44 + bounce * 5.0,
        tailTipY: 68 - breath * 5.5,
      })
    );
  }

  // 2. WALK (8 frames crisp two-step feline martial stride)
  const walk: FighterPose[] = [];
  for (let i = 0; i < 8; i++) {
    const ph = (i / 8) * Math.PI * 2;
    const stride = Math.sin(ph);
    const liftFront = Math.max(0, -Math.cos(ph)) * 5;
    const liftBack = Math.max(0, Math.cos(ph)) * 5;
    const bob = -Math.abs(Math.cos(ph)) * 2.0;
    walk.push(
      clonePose({
        pelvisX: 80 + stride * 1.5,
        pelvisY: 73 + bob,
        torsoTiltDeg: 8,
        frontKneeX: 82 + stride * 10,
        frontKneeY: 94 - liftFront * 0.7,
        frontFootX: 80 + stride * 13,
        frontFootY: 116 - liftFront,
        frontFootTiltDeg: liftFront > 1 ? 12 : 0,

        backKneeX: 78 - stride * 10,
        backKneeY: 94 - liftBack * 0.7,
        backFootX: 76 - stride * 13,
        backFootY: 116 - liftBack,
        backFootTiltDeg: liftBack > 1 ? 12 : 0,

        frontElbowX: 77 - stride * 4,
        frontElbowY: 65 + bob,
        frontHandX: 89 - stride * 5,
        frontHandY: 69 + bob,
        frontWeapon: { angleDeg: 18 - stride * 7, length: 25, twinBackBlade: true },

        backElbowX: 88 + stride * 4,
        backElbowY: 61 + bob,
        backHandX: 97 + stride * 5,
        backHandY: 64 + bob,
        backWeapon: { angleDeg: -38 + stride * 7, length: 23 },

        tailMidX: 54,
        tailMidY: 81 + Math.sin(ph) * 3,
        tailTipX: 43,
        tailTipY: 67 - Math.cos(ph) * 4,
      })
    );
  }

  // 3. RUN (8 frames aggressive forward sprint, blades swept back cleanly separated)
  const run: FighterPose[] = [];
  for (let i = 0; i < 8; i++) {
    const ph = (i / 8) * Math.PI * 2;
    const s = Math.sin(ph);
    const c = Math.cos(ph);
    const liftF = Math.max(0, -c) * 8;
    const liftB = Math.max(0, c) * 8;
    const bob = -Math.abs(c) * 3.0;
    run.push(
      clonePose({
        pelvisX: 81,
        pelvisY: 76 + bob,
        torsoTiltDeg: 22,
        headOffsetX: 2,
        headOffsetY: 2,

        frontKneeX: 85 + s * 15,
        frontKneeY: 93 - liftF * 0.8,
        frontFootX: 79 + s * 19,
        frontFootY: 116 - liftF,
        frontFootTiltDeg: liftF > 2 ? 22 : 0,

        backKneeX: 77 - s * 15,
        backKneeY: 93 - liftB * 0.8,
        backFootX: 75 - s * 19,
        backFootY: 116 - liftB,
        backFootTiltDeg: liftB > 2 ? 22 : 0,

        // Twin blades swept cleanly back at distinct angles during sprint
        frontElbowX: 71 - s * 6,
        frontElbowY: 66 + bob,
        frontHandX: 64 - s * 8,
        frontHandY: 72 + bob,
        frontWeapon: { angleDeg: 162 - s * 5, length: 26, curveDir: 1, twinBackBlade: false },

        backElbowX: 91 + s * 6,
        backElbowY: 61 + bob,
        backHandX: 98 + s * 7,
        backHandY: 65 + bob,
        backWeapon: { angleDeg: 142 + s * 6, length: 23, curveDir: -1 },

        tailMidX: 52,
        tailMidY: 78 + s * 3,
        tailTipX: 35,
        tailTipY: 74 - c * 4,
      })
    );
  }

  // 4. TURNAROUND (4 frames quick martial pivot)
  const turnaround: FighterPose[] = [
    clonePose({ torsoTiltDeg: 10, headPose: 'neutral', frontHandX: 86, backHandX: 76 }),
    clonePose({
      torsoTiltDeg: 2,
      pelvisY: 75,
      headPose: 'back',
      frontKneeX: 82,
      frontFootX: 84,
      backKneeX: 76,
      backFootX: 72,
      frontHandX: 77,
      backHandX: 85,
      frontWeapon: { angleDeg: 170, twinBackBlade: false },
      backWeapon: { angleDeg: 15, curveDir: -1 },
      tailMidX: 92,
      tailTipX: 106,
      tailTipY: 70,
    }),
    clonePose({
      torsoTiltDeg: -4,
      pelvisY: 74,
      headPose: 'neutral',
      frontKneeX: 86,
      frontFootX: 88,
      backKneeX: 72,
      backFootX: 67,
      frontHandX: 81,
      backHandX: 94,
    }),
    clonePose(),
  ];

  // 5. JUMP STARTUP (3 frames compressed crouch anticipation)
  const jump_startup: FighterPose[] = [
    clonePose({ pelvisY: 76, frontKneeY: 96, backKneeY: 96, torsoTiltDeg: 8 }),
    clonePose({
      pelvisY: 82,
      torsoTiltDeg: 15,
      headPose: 'up',
      frontKneeX: 93,
      frontKneeY: 98,
      frontFootX: 91,
      backKneeX: 71,
      backKneeY: 98,
      backFootX: 66,
      frontElbowX: 72,
      frontElbowY: 74,
      frontHandX: 68,
      frontHandY: 82,
      frontWeapon: { angleDeg: 145, twinBackBlade: false },
      backElbowX: 88,
      backElbowY: 72,
      backHandX: 92,
      backHandY: 80,
      backWeapon: { angleDeg: 140 },
      tailMidX: 56,
      tailMidY: 94,
      tailTipX: 44,
      tailTipY: 86,
    }),
    clonePose({
      pelvisY: 72,
      torsoTiltDeg: 6,
      headPose: 'up',
      frontKneeX: 88,
      frontKneeY: 92,
      frontFootY: 112,
      frontFootTiltDeg: 25,
      backKneeX: 72,
      backKneeY: 94,
      backFootY: 113,
      backFootTiltDeg: 25,
      frontHandX: 86,
      frontHandY: 64,
      frontWeapon: { angleDeg: -35, twinBackBlade: true },
      backHandX: 96,
      backHandY: 58,
      backWeapon: { angleDeg: -55 },
    }),
  ];

  // 6. RISING (4 frames upward feline bound)
  const rising: FighterPose[] = [0, 1, 2, 3].map((i) =>
    clonePose({
      pelvisY: 66 + (i % 2) * 1.5,
      torsoTiltDeg: 6,
      headPose: 'up',
      frontKneeX: 92,
      frontKneeY: 83,
      frontFootX: 87,
      frontFootY: 102,
      frontFootTiltDeg: 35,
      backKneeX: 72,
      backKneeY: 89,
      backFootX: 66,
      backFootY: 109,
      backFootTiltDeg: 40,
      frontElbowX: 74,
      frontElbowY: 58,
      frontHandX: 83,
      frontHandY: 62,
      frontWeapon: { angleDeg: -22 + i * 2, twinBackBlade: true },
      backElbowX: 89,
      backElbowY: 54,
      backHandX: 97,
      backHandY: 52,
      backWeapon: { angleDeg: -58 - i * 2 },
      tailMidX: 58,
      tailMidY: 84,
      tailTipX: 48,
      tailTipY: 98 + (i % 2) * 3,
    })
  );

  // 7. FALLING (4 frames poised airborne descent)
  const falling: FighterPose[] = [0, 1, 2, 3].map((i) =>
    clonePose({
      pelvisY: 68 + Math.sin((i / 4) * Math.PI * 2) * 1.5,
      torsoTiltDeg: 10,
      headPose: 'down',
      frontKneeX: 91,
      frontKneeY: 88,
      frontFootX: 93,
      frontFootY: 108,
      frontFootTiltDeg: 14,
      backKneeX: 70,
      backKneeY: 86,
      backFootX: 63,
      backFootY: 104,
      backFootTiltDeg: 18,
      frontElbowX: 72,
      frontElbowY: 58,
      frontHandX: 65,
      frontHandY: 55,
      frontWeapon: { angleDeg: -165 + i * 3, twinBackBlade: false },
      backElbowX: 90,
      backElbowY: 58,
      backHandX: 99,
      backHandY: 56,
      backWeapon: { angleDeg: -22 - i * 3 },
      tailMidX: 52,
      tailMidY: 64,
      tailTipX: 40,
      tailTipY: 48 + (i % 2) * 4,
    })
  );

  // 8. DOUBLE JUMP (6 frames agile tucked mid-air somersault flip)
  const doubleJumpAngles = [45, 110, 175, 240, 305, 355];
  const double_jump: FighterPose[] = doubleJumpAngles.map((rot) =>
    clonePose({
      pelvisY: 72,
      torsoTiltDeg: 22,
      headPose: 'up',
      rotationDeg: rot,
      frontKneeX: 92,
      frontKneeY: 82,
      frontFootX: 82,
      frontFootY: 94,
      frontFootTiltDeg: 35,
      backKneeX: 74,
      backKneeY: 84,
      backFootX: 66,
      backFootY: 96,
      backFootTiltDeg: 35,
      frontElbowX: 74,
      frontElbowY: 62,
      frontHandX: 84,
      frontHandY: 66,
      frontWeapon: { angleDeg: -20, twinBackBlade: false },
      backElbowX: 88,
      backElbowY: 58,
      backHandX: 94,
      backHandY: 54,
      backWeapon: { angleDeg: -70 },
      tailMidX: 58,
      tailMidY: 78,
      tailTipX: 46,
      tailTipY: 68,
    })
  );

  // 9. FAST FALL (4 frames steep tucked dive descent)
  const fast_fall: FighterPose[] = [0, 1, 2, 3].map((i) =>
    clonePose({
      pelvisY: 69 + (i % 2),
      torsoTiltDeg: 18,
      headPose: 'down',
      frontKneeX: 89,
      frontKneeY: 89,
      frontFootX: 88,
      frontFootY: 111,
      frontFootTiltDeg: 28,
      backKneeX: 72,
      backKneeY: 87,
      backFootX: 69,
      backFootY: 108,
      backFootTiltDeg: 32,
      frontElbowX: 73,
      frontElbowY: 56,
      frontHandX: 67,
      frontHandY: 48,
      frontWeapon: { angleDeg: -115, twinBackBlade: false },
      backElbowX: 89,
      backElbowY: 56,
      backHandX: 96,
      backHandY: 48,
      backWeapon: { angleDeg: -75 },
      tailMidX: 48,
      tailMidY: 58,
      tailTipX: 37,
      tailTipY: 42 - (i % 2) * 3,
    })
  );

  // 10. LANDING (4 frames ground-contact shock absorption -> recovery)
  const landing: FighterPose[] = [
    clonePose({
      pelvisY: 82,
      torsoTiltDeg: 14,
      headPose: 'down',
      frontKneeX: 94,
      frontKneeY: 98,
      frontFootX: 95,
      backKneeX: 68,
      backKneeY: 98,
      backFootX: 62,
      frontHandX: 85,
      frontHandY: 80,
      frontWeapon: { angleDeg: 18, twinBackBlade: true },
      backHandX: 96,
      backHandY: 76,
      tailMidX: 55,
      tailMidY: 94,
      tailTipX: 42,
      tailTipY: 86,
    }),
    clonePose({
      pelvisY: 80,
      torsoTiltDeg: 10,
      headPose: 'down',
      frontKneeX: 93,
      frontKneeY: 97,
      frontFootX: 94,
      backKneeX: 68,
      backKneeY: 97,
      backFootX: 63,
      frontHandX: 84,
      frontHandY: 78,
      tailMidX: 55,
      tailMidY: 91,
      tailTipX: 43,
      tailTipY: 79,
    }),
    clonePose({ pelvisY: 76, torsoTiltDeg: 6, frontKneeY: 95, backKneeY: 95 }),
    clonePose(),
  ];

  return {
    idle: { poses: idle, frameDurationMs: 110, loop: true },
    walk: { poses: walk, frameDurationMs: 75, loop: true },
    run: { poses: run, frameDurationMs: 55, loop: true },
    turnaround: { poses: turnaround, frameDurationMs: 45, loop: false },
    jump_startup: { poses: jump_startup, frameDurationMs: 35, loop: false },
    rising: { poses: rising, frameDurationMs: 70, loop: true },
    falling: { poses: falling, frameDurationMs: 70, loop: true },
    double_jump: { poses: double_jump, frameDurationMs: 40, loop: false },
    fast_fall: { poses: fast_fall, frameDurationMs: 55, loop: true },
    landing: { poses: landing, frameDurationMs: 40, loop: false },
  };
}
