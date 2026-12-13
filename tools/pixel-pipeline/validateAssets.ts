import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { AttackId } from '../../src/engine/core/types.ts';
import { CAT_01_ATTACKS } from '../../src/engine/combat/characterMovesets.ts';
import { readRgbaPng } from './png.ts';

export const REQUIRED_CAT01_ANIMATIONS: readonly string[] = [
  // Movement (10)
  'idle',
  'walk',
  'run',
  'turnaround',
  'jump_startup',
  'rising',
  'falling',
  'double_jump',
  'fast_fall',
  'landing',
  // Ground combat (8)
  'jab',
  'forward_tilt',
  'up_tilt',
  'down_tilt',
  'dash_attack',
  'forward_smash',
  'up_smash',
  'down_smash',
  // Aerial combat (5)
  'neutral_air',
  'forward_air',
  'back_air',
  'up_air',
  'down_air',
  // Specials (4)
  'neutral_special',
  'side_special',
  'up_special',
  'down_special',
  // Defensive & damage states (11; counter stance is CAT_02 only)
  'shield_idle',
  'shield_hit',
  'shield_break',
  'spot_dodge',
  'forward_roll',
  'backward_roll',
  'air_dodge',
  'hitstun',
  'knockdown',
  'tech_roll',
  'ko',
];

const GROUNDED_CHECK_ANIMS = new Set([
  'idle',
  'walk',
  'jab',
  'forward_tilt',
  'up_tilt',
  'down_tilt',
  'dash_attack',
  'forward_smash',
  'up_smash',
  'down_smash',
  'shield_idle',
  'shield_hit',
  'shield_break',
  'spot_dodge',
]);

export interface ValidationReport {
  characterId: string;
  valid: boolean;
  checkedAnimations: number;
  totalFrames: number;
  errors: string[];
  warnings: string[];
}

interface ManifestAnimationEntry {
  characterId: string;
  animationId: string;
  filePath: string;
  frameWidth: number;
  frameHeight: number;
  frameCount: number;
  frameDurationMs: number;
  facingDirection: string;
  pivot: { x: number; y: number };
  groundBaseline: number;
  loop: boolean;
  engineTiming?: {
    attackId: AttackId;
    startupFrames: number;
    activeFrames: number;
    recoveryFrames: number;
    totalEngineTicks: number;
    frameTickRanges?: Array<{
      frameIndex: number;
      startTick: number;
      endTick: number;
      phase: string;
    }>;
  };
}

interface ManifestFile {
  characterId: string;
  cellWidth: number;
  cellHeight: number;
  groundBaseline: number;
  pivot: { x: number; y: number };
  facingDirection: string;
  moveToAnimationMap: Record<string, string>;
  animations: Record<string, ManifestAnimationEntry>;
}

export function validateCharacterAssets(characterDir = 'assets/characters/cat_01'): ValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const manifestPath = path.join(characterDir, 'manifest.json');

  if (!fs.existsSync(manifestPath)) {
    return {
      characterId: 'cat_01',
      valid: false,
      checkedAnimations: 0,
      totalFrames: 0,
      errors: [`Missing manifest.json at ${manifestPath}`],
      warnings,
    };
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as ManifestFile;
  const animIds = Object.keys(manifest.animations);

  // 1) Check required animations exist and no duplicates/missing
  for (const reqId of REQUIRED_CAT01_ANIMATIONS) {
    if (!manifest.animations[reqId]) {
      errors.push(`Missing required animation in manifest: ${reqId}`);
    }
  }
  for (const id of animIds) {
    if (!REQUIRED_CAT01_ANIMATIONS.includes(id)) {
      warnings.push(`Unexpected extra animation in manifest: ${id}`);
    }
  }

  // 2) Check all 17 moves in CAT_01_ATTACKS are mapped
  const allAttackIds = Object.values(AttackId).filter(
    (v): v is AttackId => typeof v === 'number' && v !== AttackId.None
  );
  for (const atkId of allAttackIds) {
    const enumName = AttackId[atkId];
    const animKey = manifest.moveToAnimationMap?.[enumName];
    if (!animKey || !manifest.animations[animKey]) {
      errors.push(`Move ${enumName} (${atkId}) is not mapped to a valid animation in moveToAnimationMap`);
    }
  }

  // 3) Check sprites/ has no orphaned PNGs not referenced by manifest
  const spritesDir = path.join(characterDir, 'sprites');
  const referencedFiles = new Set(animIds.map((id) => path.basename(manifest.animations[id].filePath)));
  if (fs.existsSync(spritesDir)) {
    for (const file of fs.readdirSync(spritesDir)) {
      if (file.endsWith('.png') && !referencedFiles.has(file)) {
        errors.push(`Orphaned sprite sheet not referenced in manifest: sprites/${file}`);
      }
    }
  } else {
    errors.push(`Missing sprites directory: ${spritesDir}`);
  }

  let totalFrames = 0;

  // 4) Validate every PNG sheet pixel-by-pixel
  for (const id of animIds) {
    const entry = manifest.animations[id];
    if (entry.characterId !== manifest.characterId) {
      errors.push(`${id}: mismatched characterId (${entry.characterId})`);
    }
    if (entry.animationId !== id) {
      errors.push(`${id}: mismatched animationId (${entry.animationId})`);
    }
    if (entry.frameWidth !== manifest.cellWidth || entry.frameHeight !== manifest.cellHeight) {
      errors.push(`${id}: non-uniform cell size ${entry.frameWidth}x${entry.frameHeight}`);
    }
    if (entry.facingDirection !== 'right') {
      errors.push(`${id}: facingDirection must be 'right', got '${entry.facingDirection}'`);
    }
    if (entry.groundBaseline !== manifest.groundBaseline) {
      errors.push(`${id}: groundBaseline ${entry.groundBaseline} != ${manifest.groundBaseline}`);
    }
    if (entry.pivot.x !== manifest.pivot.x || entry.pivot.y !== manifest.pivot.y) {
      errors.push(`${id}: pivot mismatch`);
    }

    // Validate engineTiming sync against CAT_01_ATTACKS
    if (entry.engineTiming) {
      const atk = CAT_01_ATTACKS[entry.engineTiming.attackId];
      if (!atk) {
        errors.push(`${id}: invalid attackId ${entry.engineTiming.attackId}`);
      } else {
        if (
          entry.engineTiming.startupFrames !== atk.startupFrames ||
          entry.engineTiming.activeFrames !== atk.activeFrames ||
          entry.engineTiming.recoveryFrames !== atk.recoveryFrames
        ) {
          errors.push(
            `${id}: engineTiming mismatch (${entry.engineTiming.startupFrames}/${entry.engineTiming.activeFrames}/${entry.engineTiming.recoveryFrames} vs engine ${atk.startupFrames}/${atk.activeFrames}/${atk.recoveryFrames})`
          );
        }
        const ranges = entry.engineTiming.frameTickRanges ?? [];
        if (ranges.length !== entry.frameCount) {
          errors.push(`${id}: frameTickRanges count (${ranges.length}) != frameCount (${entry.frameCount})`);
        } else {
          const expectedTotal = atk.startupFrames + atk.activeFrames + atk.recoveryFrames;
          const lastTick = ranges[ranges.length - 1]?.endTick;
          if (ranges[0]?.startTick !== 0 || lastTick !== expectedTotal - 1) {
            errors.push(`${id}: frameTickRanges [${ranges[0]?.startTick}..${lastTick}] != [0..${expectedTotal - 1}]`);
          }
        }
      }
    }

    const fullPath = path.join(characterDir, entry.filePath);
    if (!fs.existsSync(fullPath)) {
      errors.push(`${id}: missing PNG file ${fullPath}`);
      continue;
    }

    let png;
    try {
      png = readRgbaPng(fullPath);
    } catch (err) {
      errors.push(`${id}: PNG decode failed (${(err as Error).message})`);
      continue;
    }

    if (png.colorType !== 6 || png.bitDepth !== 8) {
      errors.push(`${id}: expected 8-bit RGBA (colorType=6, bitDepth=8), got ${png.colorType}/${png.bitDepth}`);
    }

    const expectedW = entry.frameWidth * entry.frameCount;
    if (png.width !== expectedW || png.height !== entry.frameHeight) {
      errors.push(
        `${id}: PNG size ${png.width}x${png.height} != expected ${expectedW}x${entry.frameHeight}`
      );
      continue;
    }

    let sheetHasTransparency = false;
    for (let f = 0; f < entry.frameCount; f++) {
      totalFrames++;
      const x0 = f * entry.frameWidth;
      let opaqueCount = 0;
      let minX = entry.frameWidth;
      let maxX = -1;
      let minY = entry.frameHeight;
      let maxY = -1;

      for (let y = 0; y < entry.frameHeight; y++) {
        for (let x = 0; x < entry.frameWidth; x++) {
          const a = png.data[(y * png.width + (x0 + x)) * 4 + 3];
          if (a === 0) {
            sheetHasTransparency = true;
          } else {
            opaqueCount++;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (opaqueCount === 0) {
        errors.push(`${id} frame ${f}: empty frame (0 visible pixels)`);
        continue;
      }

      // Check for cell boundary overflow / clipping
      if (minX === 0 || maxX === entry.frameWidth - 1 || minY === 0 || maxY === entry.frameHeight - 1) {
        errors.push(
          `${id} frame ${f}: pixel touches/clips cell boundary [minX=${minX}, maxX=${maxX}, minY=${minY}, maxY=${maxY}] in ${entry.frameWidth}x${entry.frameHeight}`
        );
      }

      // Check grounded stance feet contact near groundBaseline (frame 0..end except aerial apex)
      if (GROUNDED_CHECK_ANIMS.has(id) && (maxY < entry.groundBaseline - 5 || maxY > entry.groundBaseline + 4)) {
        warnings.push(`${id} frame ${f}: grounded maxY=${maxY} drifted from baseline=${entry.groundBaseline}`);
      }
    }

    if (!sheetHasTransparency) {
      errors.push(`${id}: image has no transparent pixels`);
    }
  }

  return {
    characterId: manifest.characterId,
    valid: errors.length === 0,
    checkedAnimations: animIds.length,
    totalFrames,
    errors,
    warnings,
  };
}

const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const report = validateCharacterAssets('assets/characters/cat_01');
  console.log(JSON.stringify(report, null, 2));
  if (!report.valid) {
    process.exit(1);
  }
}
