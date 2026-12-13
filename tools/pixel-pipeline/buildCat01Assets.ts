import fs from 'node:fs';
import path from 'node:path';
import { AttackId } from '../../src/engine/core/types.ts';
import { CAT_01_ATTACKS } from '../../src/engine/combat/characterMovesets.ts';
import { getFighterIdentity } from '../../src/engine/fighters/roster.ts';
import {
  buildCombatAndDefensiveAnimations,
  type AnimationCategory,
  type AnimationDefinition,
} from './cat01CombatAnimations.ts';
import {
  CELL_HEIGHT,
  CELL_WIDTH,
  GROUND_BASELINE_Y,
  PIVOT_X,
  PIVOT_Y,
  renderCat01Frame,
} from './cat01Design.ts';
import { buildMovementAnimations } from './cat01PoseHelpers.ts';
import { writeRgbaPng } from './png.ts';

const OUT_DIR = 'assets/characters/cat_01';
const SPRITES_DIR = path.join(OUT_DIR, 'sprites');
const CONTACT_DIR = path.join(OUT_DIR, 'contact_sheets');

// Minimal crisp 3x5 bitmap font for contact-sheet row labels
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
  ' ': ['...', '...', '...', '...', '...'],
};

function drawBitmapText(
  rgba: Uint8Array,
  sheetW: number,
  sheetH: number,
  startX: number,
  startY: number,
  text: string,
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
            rgba[off] = 232;
            rgba[off + 1] = 224;
            rgba[off + 2] = 200;
            rgba[off + 3] = 255;
          }
        }
      }
    }
    cursorX += 4 * scale;
  }
}

function buildAllAnimations(): AnimationDefinition[] {
  const movementMap = buildMovementAnimations();
  const movementMeta: Record<
    string,
    { displayName: string; transitionTo: string | null }
  > = {
    idle: { displayName: 'Idle Breathing Stance', transitionTo: null },
    walk: { displayName: 'Combat Walk', transitionTo: null },
    run: { displayName: 'Sprint Run', transitionTo: null },
    turnaround: { displayName: 'Pivot Turnaround', transitionTo: 'idle' },
    jump_startup: { displayName: 'Jump Crouch Startup', transitionTo: 'rising' },
    rising: { displayName: 'Airborne Rising', transitionTo: null },
    falling: { displayName: 'Airborne Falling', transitionTo: null },
    double_jump: { displayName: 'Mid-Air Double Jump Flip', transitionTo: 'falling' },
    fast_fall: { displayName: 'Fast Fall Dive', transitionTo: null },
    landing: { displayName: 'Landing Recovery', transitionTo: 'idle' },
  };

  const movementAnims: AnimationDefinition[] = Object.entries(movementMap).map(([id, def]) => ({
    id,
    displayName: movementMeta[id]?.displayName ?? id,
    category: 'movement' as AnimationCategory,
    frameDurationMs: def.frameDurationMs,
    loop: def.loop,
    transitionTo: movementMeta[id]?.transitionTo ?? null,
    poses: def.poses,
  }));

  return [...movementAnims, ...buildCombatAndDefensiveAnimations()];
}

function writeContactSheet(
  filePath: string,
  entries: readonly { def: AnimationDefinition; frames: Uint8Array[] }[]
): void {
  const maxFrames = Math.max(...entries.map((e) => e.frames.length));
  const scale = 2;
  const pad = 10;
  const labelHeight = 16;
  const cellDrawW = CELL_WIDTH * scale;
  const cellDrawH = CELL_HEIGHT * scale;
  const rowH = labelHeight + cellDrawH + pad;
  const sheetW = maxFrames * (cellDrawW + pad) + pad;
  const sheetH = entries.length * rowH + pad;
  const rgba = new Uint8Array(sheetW * sheetH * 4);

  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 28;
    rgba[i + 1] = 34;
    rgba[i + 2] = 48;
    rgba[i + 3] = 255;
  }

  entries.forEach((entry, rowIdx) => {
    const rowTop = pad + rowIdx * rowH;
    drawBitmapText(
      rgba,
      sheetW,
      sheetH,
      pad,
      rowTop + 2,
      `${entry.def.id} (${entry.frames.length}F)`
    );

    const cellTop = rowTop + labelHeight;
    entry.frames.forEach((frameData, colIdx) => {
      const cellLeft = pad + colIdx * (cellDrawW + pad);

      // Subtle cell box, center pivot vertical axis & ground baseline
      for (let y = 0; y < cellDrawH; y++) {
        for (let x = 0; x < cellDrawW; x++) {
          const dstOff = ((cellTop + y) * sheetW + (cellLeft + x)) * 4;
          if (y === GROUND_BASELINE_Y * scale) {
            rgba[dstOff] = 84;
            rgba[dstOff + 1] = 108;
            rgba[dstOff + 2] = 140;
          } else if (x === PIVOT_X * scale && y % 6 < 3) {
            rgba[dstOff] = 56;
            rgba[dstOff + 1] = 70;
            rgba[dstOff + 2] = 96;
          } else if (x === 0 || y === 0 || x === cellDrawW - 1 || y === cellDrawH - 1) {
            rgba[dstOff] = 50;
            rgba[dstOff + 1] = 58;
            rgba[dstOff + 2] = 76;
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

  writeRgbaPng(filePath, sheetW, sheetH, rgba);
}

function main(): void {
  fs.mkdirSync(SPRITES_DIR, { recursive: true });
  fs.mkdirSync(CONTACT_DIR, { recursive: true });

  // Clean up temporary preview files from earlier movement check
  for (const tempFile of ['movement_preview.png', 'closeup_idle.png']) {
    const p = path.join(CONTACT_DIR, tempFile);
    if (fs.existsSync(p)) {
      fs.unlinkSync(p);
    }
  }

  const allAnimations = buildAllAnimations();
  const renderedMap = new Map<string, { def: AnimationDefinition; frames: Uint8Array[] }>();

  for (const def of allAnimations) {
    const frames = def.poses.map((pose) => renderCat01Frame(pose).data);
    const stripW = CELL_WIDTH * frames.length;
    const stripH = CELL_HEIGHT;
    const stripRgba = new Uint8Array(stripW * stripH * 4);

    frames.forEach((frameData, idx) => {
      const offsetX = idx * CELL_WIDTH;
      for (let y = 0; y < CELL_HEIGHT; y++) {
        const srcRowStart = y * CELL_WIDTH * 4;
        const dstRowStart = (y * stripW + offsetX) * 4;
        stripRgba.set(frameData.subarray(srcRowStart, srcRowStart + CELL_WIDTH * 4), dstRowStart);
      }
    });

    const outSpritePath = path.join(SPRITES_DIR, `${def.id}.png`);
    writeRgbaPng(outSpritePath, stripW, stripH, stripRgba);
    renderedMap.set(def.id, { def, frames });
  }

  // Export categorized contact sheets for human visual inspection
  const byCategory = (cats: readonly AnimationCategory[]) =>
    allAnimations
      .filter((a) => cats.includes(a.category))
      .map((a) => renderedMap.get(a.id)!);

  writeContactSheet(path.join(CONTACT_DIR, 'movement_contact.png'), byCategory(['movement']));
  writeContactSheet(path.join(CONTACT_DIR, 'ground_combat_contact.png'), byCategory(['ground_combat']));
  writeContactSheet(
    path.join(CONTACT_DIR, 'aerial_special_contact.png'),
    byCategory(['aerial_combat', 'special'])
  );
  writeContactSheet(path.join(CONTACT_DIR, 'defensive_contact.png'), byCategory(['defensive']));

  // Build authoritative CAT_01 manifest.json
  const identity = getFighterIdentity('cat_01');
  const moveToAnimationMap: Record<string, string> = {};
  const animationsManifest: Record<string, unknown> = {};

  for (const def of allAnimations) {
    const relSpritePath = `sprites/${def.id}.png`;
    let engineTiming: Record<string, unknown> | undefined;

    if (def.attackId !== undefined) {
      const atkName = AttackId[def.attackId];
      moveToAnimationMap[atkName] = def.id;
      const atk = CAT_01_ATTACKS[def.attackId];
      engineTiming = {
        attackId: def.attackId,
        attackEnumName: atkName,
        moveName: atk.name,
        startupFrames: atk.startupFrames,
        activeFrames: atk.activeFrames,
        recoveryFrames: atk.recoveryFrames,
        totalEngineTicks: atk.startupFrames + atk.activeFrames + atk.recoveryFrames,
        ...(atk.landingLagFrames !== undefined ? { landingLagFrames: atk.landingLagFrames } : {}),
        ...(atk.cooldownFrames !== undefined ? { cooldownFrames: atk.cooldownFrames } : {}),
        ...(atk.grantsHelplessOnEnd ? { grantsHelplessOnEnd: true } : {}),
        ...(atk.cancelRules ? { cancelRules: atk.cancelRules } : {}),
        frameTickRanges: def.frameTickRanges,
      };
    }

    animationsManifest[def.id] = {
      characterId: 'cat_01',
      animationId: def.id,
      displayName: def.displayName,
      category: def.category,
      filePath: relSpritePath,
      frameWidth: CELL_WIDTH,
      frameHeight: CELL_HEIGHT,
      frameCount: def.poses.length,
      frameDurationMs: def.frameDurationMs,
      facingDirection: 'right',
      pivot: { x: PIVOT_X, y: PIVOT_Y },
      groundBaseline: GROUND_BASELINE_Y,
      loop: def.loop,
      transitionTo: def.transitionTo,
      ...(engineTiming ? { engineTiming } : {}),
    };
  }

  const manifest = {
    schemaVersion: 1,
    characterId: 'cat_01',
    characterCode: identity.code,
    characterName: identity.name,
    weapon: identity.weapon,
    referenceAsset: 'src/assets/images/cat_01_siamese_fighter_1797021847435.jpg',
    format: 'horizontal_strip_rgba_png',
    cellWidth: CELL_WIDTH,
    cellHeight: CELL_HEIGHT,
    groundBaseline: GROUND_BASELINE_Y,
    pivot: { x: PIVOT_X, y: PIVOT_Y },
    facingDirection: 'right',
    recommendedRenderDimensions: {
      cellWidthPx: CELL_WIDTH,
      cellHeightPx: CELL_HEIGHT,
      characterStandingHeightPx: 78,
      targetWorldBodyHeightPx: 68,
      targetWorldSpriteHeightPx: 112,
      renderScale: 1.43,
      anchorRule: 'Align sprite pivot (80, 116) to engine foot ground position (fighter.x + fighter.w/2, fighter.y + fighter.h).',
    },
    facingRules: {
      authoredDirection: 'right',
      flipMethod: 'ctx.translate(anchorX, anchorY); ctx.scale(facingDir, 1); drawImage(...) with imageSmoothingEnabled = false',
      note: 'All sheets are authored facing RIGHT. Mirror horizontally around pivot.x when facingDir === -1.',
    },
    assetLoadingRequirements: {
      preloadStrategy: 'Batch-preload all 38 sprite sheets via HTMLImageElement + createImageBitmap at match/character load before gameplay starts.',
      runtimeAllocationRule: 'Zero per-frame canvas allocations or PNG decoding during 60Hz render ticks.',
      fallbackRetention: 'Keep procedural Canvas 2D fallback renderer intact in src/web/fighter.ts until Phase 4.2 integration is validated.',
    },
    moveToAnimationMap,
    stateToAnimationMap: {
      Idle: {
        groundedIdle: 'idle',
        groundedWalk: 'walk',
        groundedRun: 'run',
        turnaround: 'turnaround',
        jumpStartup: 'jump_startup',
        airRising: 'rising',
        airFalling: 'falling',
        doubleJump: 'double_jump',
        fastFall: 'fast_fall',
      },
      Landing: 'landing',
      Attacking: 'moveToAnimationMap[fighter.activeAttack]',
      Shielding: 'shield_idle',
      ShieldStun: 'shield_hit',
      ShieldBreak: 'shield_break',
      Dodge: {
        spot: 'spot_dodge',
        rollForward: 'forward_roll',
        rollBackward: 'backward_roll',
        air: 'air_dodge',
      },
      Hitstun: 'hitstun',
      Knockdown: 'knockdown',
      TechRoll: 'tech_roll',
      KO: 'ko',
    },
    animationCount: allAnimations.length,
    animations: animationsManifest,
  };

  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(
    `Generated ${allAnimations.length} CAT_01 sprite sheets, manifest.json, and 4 contact sheets in ${OUT_DIR}.`
  );
}

main();
