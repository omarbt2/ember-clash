import { FIGHTER_BODY_HEIGHT, FIGHTER_BODY_WIDTH } from '../fighters/types.ts';
import type { Aabb } from '../core/types.ts';
import { aabbIntersects, type ArenaDefinition, type Platform } from './types.ts';

export interface ArenaValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

function isFinitePositive(n: number): boolean {
  return Number.isFinite(n) && n > 0;
}

function isFiniteAabb(a: Aabb | undefined | null): a is Aabb {
  return (
    Boolean(a) &&
    Number.isFinite(a!.x) &&
    Number.isFinite(a!.y) &&
    isFinitePositive(a!.w) &&
    isFinitePositive(a!.h)
  );
}

/**
 * Validates an ArenaDefinition against physical, structural, spawn, blast-zone,
 * and camera-bound invariants without blocking intentionally creative layouts.
 */
export function validateArenaDefinition(def: ArenaDefinition): ArenaValidationResult {
  const errors: string[] = [];

  if (!def || typeof def !== 'object') {
    return { valid: false, errors: ['Arena definition must be an object'] };
  }

  if (!def.id || typeof def.id !== 'string' || def.id.trim().length === 0) {
    errors.push('Arena id must be a non-empty string');
  }
  if (!def.name || typeof def.name !== 'string' || def.name.trim().length === 0) {
    errors.push('Arena name must be a non-empty string');
  }
  if (!def.description || typeof def.description !== 'string' || def.description.trim().length === 0) {
    errors.push('Arena description must be a non-empty string');
  }

  // World dimensions
  if (!def.world || !isFinitePositive(def.world.width) || !isFinitePositive(def.world.height)) {
    errors.push('Arena world dimensions must have finite positive width and height');
  }

  // Blast zones
  const bz = def.blastZones;
  const hasValidBlastZones =
    Boolean(bz) &&
    Number.isFinite(bz.left) &&
    Number.isFinite(bz.right) &&
    Number.isFinite(bz.top) &&
    Number.isFinite(bz.bottom) &&
    bz.left < bz.right &&
    bz.top < bz.bottom;

  if (!hasValidBlastZones) {
    errors.push('Arena blastZones must define finite bounds with left < right and top < bottom');
  }

  // Main platform
  const main = def.mainPlatform;
  const hasValidMain = Boolean(main) && isFiniteAabb(main.aabb);
  if (!hasValidMain) {
    errors.push('Arena must define a valid mainPlatform with positive finite dimensions');
  } else {
    if (!main.isMainFloor) {
      errors.push('mainPlatform must have isMainFloor set to true');
    }
    if (main.oneWay) {
      errors.push('mainPlatform must be solid (oneWay must be false)');
    }
    if (hasValidBlastZones) {
      if (
        main.aabb.x <= bz.left ||
        main.aabb.x + main.aabb.w >= bz.right ||
        main.aabb.y <= bz.top + FIGHTER_BODY_HEIGHT ||
        main.aabb.y + main.aabb.h >= bz.bottom
      ) {
        errors.push('mainPlatform must lie strictly inside blastZones with vertical clearance');
      }
    }
    if (def.world && isFinitePositive(def.world.width) && isFinitePositive(def.world.height)) {
      if (
        main.aabb.x < 0 ||
        main.aabb.x + main.aabb.w > def.world.width ||
        main.aabb.y < 0 ||
        main.aabb.y > def.world.height
      ) {
        errors.push('mainPlatform must lie within permitted world bounds');
      }
    }
  }

  // Elevated platforms
  const allPlatforms: Platform[] = hasValidMain ? [main] : [];
  if (!Array.isArray(def.elevatedPlatforms)) {
    errors.push('elevatedPlatforms must be an array');
  } else {
    def.elevatedPlatforms.forEach((p, idx) => {
      if (!p || !isFiniteAabb(p.aabb)) {
        errors.push(`elevatedPlatforms[${idx}] has invalid dimensions`);
        return;
      }
      if (p.isMainFloor) {
        errors.push(`elevatedPlatforms[${idx}] must not set isMainFloor=true`);
      }
      if (hasValidBlastZones) {
        if (
          p.aabb.x < bz.left ||
          p.aabb.x + p.aabb.w > bz.right ||
          p.aabb.y < bz.top ||
          p.aabb.y + p.aabb.h > bz.bottom
        ) {
          errors.push(`elevatedPlatforms[${idx}] lies outside blastZones`);
        }
      }
      if (def.world && isFinitePositive(def.world.width) && isFinitePositive(def.world.height)) {
        const marginX = 200;
        const marginTop = 200;
        if (
          p.aabb.x < -marginX ||
          p.aabb.x + p.aabb.w > def.world.width + marginX ||
          p.aabb.y < -marginTop ||
          p.aabb.y + p.aabb.h > def.world.height + 60
        ) {
          errors.push(`elevatedPlatforms[${idx}] lies outside permitted world bounds`);
        }
      }
      allPlatforms.push(p);
    });
  }

  // Optional overlap check between solid platforms unless explicitly allowed
  if (!def.metadata?.allowOverlappingPlatforms) {
    for (let i = 0; i < allPlatforms.length; i++) {
      for (let j = i + 1; j < allPlatforms.length; j++) {
        const a = allPlatforms[i];
        const b = allPlatforms[j];
        if (!a.oneWay && !b.oneWay && aabbIntersects(a.aabb, b.aabb)) {
          errors.push(`Solid platforms ${i} and ${j} overlap without allowOverlappingPlatforms`);
        }
      }
    }
  }

  // Camera bounds
  const cam = def.cameraBounds;
  if (
    !cam ||
    !Number.isFinite(cam.minX) ||
    !Number.isFinite(cam.maxX) ||
    !Number.isFinite(cam.minY) ||
    !Number.isFinite(cam.maxY) ||
    !isFinitePositive(cam.minZoom) ||
    !isFinitePositive(cam.maxZoom) ||
    cam.minX >= cam.maxX ||
    cam.minY >= cam.maxY ||
    cam.minZoom > cam.maxZoom
  ) {
    errors.push('Arena cameraBounds must define valid min/max bounds and positive zoom range');
  }

  // Spawn points
  if (!Array.isArray(def.spawnPoints) || def.spawnPoints.length !== 2) {
    errors.push('Arena must define exactly 2 spawnPoints');
  } else {
    const spawnBodies: Aabb[] = [];
    def.spawnPoints.forEach((sp, idx) => {
      if (!sp || !Number.isFinite(sp.x) || !Number.isFinite(sp.y)) {
        errors.push(`spawnPoints[${idx}] must have finite x and y coordinates`);
        return;
      }

      const body: Aabb = {
        x: sp.x,
        y: sp.y - FIGHTER_BODY_HEIGHT,
        w: FIGHTER_BODY_WIDTH,
        h: FIGHTER_BODY_HEIGHT,
      };
      spawnBodies.push(body);

      if (hasValidBlastZones) {
        if (
          body.x < bz.left ||
          body.x + body.w > bz.right ||
          body.y < bz.top ||
          body.y + body.h > bz.bottom
        ) {
          errors.push(`spawnPoints[${idx}] lies outside blastZones`);
        }
      }

      // Must not intersect any solid platform geometry
      for (const p of allPlatforms) {
        if (!p.oneWay && aabbIntersects(body, p.aabb)) {
          errors.push(`spawnPoints[${idx}] intersects solid platform geometry`);
          break;
        }
      }

      // Must stand cleanly on a supporting platform surface (feet within 2px of top, body horizontally supported)
      const supported = allPlatforms.some((p) => {
        const yAligned = Math.abs(p.aabb.y - sp.y) <= 2;
        const horizSupported =
          body.x >= p.aabb.x - 4 && body.x + body.w <= p.aabb.x + p.aabb.w + 4;
        return yAligned && horizSupported;
      });
      if (!supported) {
        errors.push(`spawnPoints[${idx}] is not supported by any platform top surface`);
      }
    });

    if (spawnBodies.length === 2 && aabbIntersects(spawnBodies[0], spawnBodies[1])) {
      errors.push('spawnPoints[0] and spawnPoints[1] overlap each other');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function assertValidArenaDefinition(def: ArenaDefinition): void {
  const result = validateArenaDefinition(def);
  if (!result.valid) {
    throw new Error(`Invalid arena definition "${def?.id ?? 'unknown'}": ${result.errors.join('; ')}`);
  }
}
