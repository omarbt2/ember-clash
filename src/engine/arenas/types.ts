import { SIMULATION_CONFIG } from '../core/config.ts';
import type { Aabb, BlastZones, BlastZoneSide, Vec2 } from '../core/types.ts';

export interface Platform {
  aabb: Aabb;
  isMainFloor: boolean;
  oneWay?: boolean;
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
  readonly platforms: readonly Platform[];
  readonly deathZoneY: number;
  readonly blastZones?: BlastZones;
  readonly spawnXs: readonly [number, number];
  readonly spawnY: number;
}

export interface IArenaCollision {
  readonly platforms: readonly Platform[];
  readonly deathZoneY: number;
  readonly blastZones: BlastZones;
  readonly spawnY: number;
  spawnX(playerIndex: number): number;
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

/**
 * Default baseline arena geometry with genuine left/right off-stage pits,
 * one-way elevated side platforms, and 4-sided blast zones.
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
    platforms: [
      {
        aabb: { x: 140, y: floorTop, w: W - 280, h: H - floorTop },
        isMainFloor: true,
        oneWay: false,
      },
      {
        aabb: { x: sideMargin, y: sideTop, w: sideW, h: thick },
        isMainFloor: false,
        oneWay: true,
      },
      {
        aabb: { x: W - sideMargin - sideW, y: sideTop, w: sideW, h: thick },
        isMainFloor: false,
        oneWay: true,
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
    spawnXs: [340, W - 340 - 48],
  };
}
