import { SIMULATION_CONFIG } from '../core/config.ts';
import type { Aabb, ArenaId, BlastZones, BlastZoneSide, Vec2 } from '../core/types.ts';

export interface Platform {
  aabb: Aabb;
  isMainFloor: boolean;
  oneWay?: boolean;
  /** Optional semantic tag for engine/renderer identification (never alters collision). */
  label?: string;
}

export interface ArenaWorldBounds {
  readonly width: number;
  readonly height: number;
}

export interface ArenaSpawnPoint {
  /** Left X coordinate of the fighter's 48px-wide collision body. */
  readonly x: number;
  /** Floor/surface Y coordinate where the fighter's feet rest. */
  readonly y: number;
  /** Initial horizontal facing direction. */
  readonly facing: 1 | -1;
}

export interface CameraBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZoom: number;
  readonly maxZoom: number;
}

export interface ArenaHazardZone {
  readonly id: string;
  readonly kind: 'lava' | 'wind' | 'spikes' | 'custom';
  readonly aabb: Aabb;
  readonly active: boolean;
}

export type ArenaLayoutType =
  | 'symmetrical'
  | 'asymmetrical'
  | 'competitive_flat'
  | 'vertical';

export type ArenaRecoveryDifficulty = 'standard' | 'moderate' | 'challenging';

export interface ArenaGameplayMetadata {
  readonly layoutType: ArenaLayoutType;
  readonly recoveryDifficulty: ArenaRecoveryDifficulty;
  readonly recommendedForCompetitive: boolean;
  readonly allowOverlappingPlatforms?: boolean;
  readonly themeKey: string;
}

export interface ArenaDefinition {
  readonly id: string;
  readonly name: string;
  readonly subtitle: string;
  readonly description: string;
  readonly world: ArenaWorldBounds;
  readonly mainPlatform: Platform;
  readonly elevatedPlatforms: readonly Platform[];
  readonly spawnPoints: readonly [ArenaSpawnPoint, ArenaSpawnPoint];
  readonly blastZones: BlastZones;
  readonly cameraBounds: CameraBounds;
  readonly metadata: ArenaGameplayMetadata;
  readonly hazards?: readonly ArenaHazardZone[];
}

export interface CollisionOutcome {
  grounded: boolean;
  onOneWayPlatform: boolean;
  landedPlatform: Platform | null;
  hitCeiling: boolean;
  hitWall: -1 | 0 | 1;
}

export interface StagePositionInfo {
  readonly aboveStage: boolean;
  readonly belowMainFloor: boolean;
  readonly leftOfStage: boolean;
  readonly rightOfStage: boolean;
  readonly offStage: boolean;
  readonly horizontalDistToStage: number;
  readonly verticalDistToMainFloor: number;
  readonly nearestPlatform: Platform | null;
  readonly withinRecoverableEnvelope: boolean;
}

export interface ArenaSnapshot {
  readonly arenaId?: ArenaId | string;
  readonly platforms: readonly Platform[];
  readonly deathZoneY: number;
  readonly blastZones?: BlastZones;
  readonly spawnXs: readonly [number, number];
  readonly spawnY: number;
  readonly spawnYs?: readonly [number, number];
  readonly world?: ArenaWorldBounds;
  readonly cameraBounds?: CameraBounds;
}

export interface IArenaCollision {
  readonly arenaId: string;
  readonly platforms: readonly Platform[];
  readonly deathZoneY: number;
  readonly blastZones: BlastZones;
  readonly spawnY: number;
  readonly world: ArenaWorldBounds;
  readonly cameraBounds: CameraBounds;
  spawnX(playerIndex: number): number;
  spawnYFor(playerIndex: number): number;
  selectSafeSpawnX(playerIndex: number, opponentBody?: Aabb): number;
  resolveCollision(
    body: Aabb,
    velocity: Vec2,
    prevBody?: Aabb,
    dropThroughFrames?: number
  ): CollisionOutcome;
  isOutOfBlastZones(body: Aabb): BlastZoneSide | null;
  classifyStagePosition(body: Aabb, jumpsRemaining: number): StagePositionInfo;
}

export function aabbIntersects(a: Aabb, b: Aabb): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function arenaDefinitionToSnapshot(def: ArenaDefinition): ArenaSnapshot {
  const platforms: Platform[] = [
    {
      aabb: { ...def.mainPlatform.aabb },
      isMainFloor: true,
      oneWay: false,
      label: def.mainPlatform.label ?? 'main_floor',
    },
    ...def.elevatedPlatforms.map((p, idx) => ({
      aabb: { ...p.aabb },
      isMainFloor: false,
      oneWay: p.oneWay ?? true,
      label: p.label ?? `platform_${idx + 1}`,
    })),
  ];

  return {
    arenaId: def.id,
    platforms,
    deathZoneY: def.blastZones.bottom,
    blastZones: { ...def.blastZones },
    spawnXs: [def.spawnPoints[0].x, def.spawnPoints[1].x],
    spawnY: def.spawnPoints[0].y,
    spawnYs: [def.spawnPoints[0].y, def.spawnPoints[1].y],
    world: { ...def.world },
    cameraBounds: { ...def.cameraBounds },
  };
}

/**
 * Default baseline arena geometry (Ember Citadel layout) with genuine left/right
 * off-stage pits, one-way elevated side platforms, and 4-sided blast zones.
 */
export function createDefaultArenaSnapshot(): ArenaSnapshot {
  const W = SIMULATION_CONFIG.renderWidth;
  const H = SIMULATION_CONFIG.renderHeight;
  const floorTop = H - 80;
  const sideTop = floorTop - 160;
  const thick = 20;
  const sideW = 240;
  const sideMargin = 260;

  return {
    arenaId: 'ember_citadel',
    platforms: [
      {
        aabb: { x: 140, y: floorTop, w: W - 280, h: H - floorTop },
        isMainFloor: true,
        oneWay: false,
        label: 'main_floor',
      },
      {
        aabb: { x: sideMargin, y: sideTop, w: sideW, h: thick },
        isMainFloor: false,
        oneWay: true,
        label: 'left_bastion',
      },
      {
        aabb: { x: W - sideMargin - sideW, y: sideTop, w: sideW, h: thick },
        isMainFloor: false,
        oneWay: true,
        label: 'right_bastion',
      },
    ],
    deathZoneY: H + 200,
    blastZones: {
      left: -260,
      right: W + 260,
      top: -260,
      bottom: H + 200,
    },
    spawnY: floorTop,
    spawnYs: [floorTop, floorTop],
    spawnXs: [340, W - 340 - 48],
    world: { width: W, height: H },
    cameraBounds: {
      minX: -120,
      maxX: W + 120,
      minY: -120,
      maxY: H + 60,
      minZoom: 0.88,
      maxZoom: 1.32,
    },
  };
}
