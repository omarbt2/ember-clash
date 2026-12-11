import { SIMULATION_CONFIG } from '../core/config.ts';
import { MOVEMENT_CONFIG, PHYSICS_CONFIG } from '../physics/config.ts';
import type { Aabb, BlastZones, BlastZoneSide, Vec2 } from '../core/types.ts';
import {
  aabbIntersects,
  createDefaultArenaSnapshot,
  type ArenaSnapshot,
  type CollisionOutcome,
  type IArenaCollision,
  type Platform,
  type StagePositionInfo,
} from './types.ts';

/**
 * Authoritative headless Arena simulation.
 * Owns stage geometry, one-way & solid platform collision resolution (fixing the
 * C++ Arena.cpp horizontal velocity clamping bug), 4-sided blast zones, safe
 * spawn selection, and stage spatial classification for AI recovery.
 * Zero DOM, Canvas, or non-deterministic RNG dependencies.
 */
export class Arena implements IArenaCollision {
  platforms: Platform[] = [];
  deathZoneY = SIMULATION_CONFIG.renderHeight + 200;
  blastZones: BlastZones = {
    left: -260,
    right: SIMULATION_CONFIG.renderWidth + 260,
    top: -260,
    bottom: SIMULATION_CONFIG.renderHeight + 200,
  };
  spawnY = SIMULATION_CONFIG.renderHeight - 80;
  private spawnXs: [number, number] = [340, SIMULATION_CONFIG.renderWidth - 340 - 48];

  constructor(initial?: ArenaSnapshot) {
    if (initial) {
      this.loadSnapshot(initial);
    } else {
      this.resetDefault();
    }
  }

  resetDefault(): void {
    this.loadSnapshot(createDefaultArenaSnapshot());
  }

  loadSnapshot(snap: ArenaSnapshot): void {
    this.platforms = snap.platforms.map((p) => ({
      aabb: { ...p.aabb },
      isMainFloor: p.isMainFloor,
      oneWay: Boolean(p.oneWay),
    }));
    this.deathZoneY = snap.deathZoneY;
    this.blastZones = snap.blastZones
      ? { ...snap.blastZones }
      : {
          left: -260,
          right: SIMULATION_CONFIG.renderWidth + 260,
          top: -260,
          bottom: snap.deathZoneY,
        };
    this.spawnY = snap.spawnY;
    this.spawnXs = [snap.spawnXs[0], snap.spawnXs[1]];
  }

  toSnapshot(): ArenaSnapshot {
    return {
      platforms: this.platforms.map((p) => ({
        aabb: { ...p.aabb },
        isMainFloor: p.isMainFloor,
        oneWay: Boolean(p.oneWay),
      })),
      deathZoneY: this.deathZoneY,
      blastZones: { ...this.blastZones },
      spawnXs: [this.spawnXs[0], this.spawnXs[1]],
      spawnY: this.spawnY,
    };
  }

  get mainFloor(): Platform | null {
    return this.platforms.find((p) => p.isMainFloor) ?? this.platforms[0] ?? null;
  }

  spawnX(playerIndex: number): number {
    return this.spawnXs[playerIndex === 0 ? 0 : 1];
  }

  /**
   * Selects a safe spawn X coordinate on the main stage.
   * When an opponent body is provided, picks the candidate spawn slot with the
   * largest horizontal separation from the opponent to prevent spawn-camping.
   */
  selectSafeSpawnX(playerIndex: number, opponentBody?: Aabb): number {
    const main = this.mainFloor;
    if (!opponentBody || !main) {
      return this.spawnX(playerIndex);
    }

    const centerX = main.aabb.x + main.aabb.w * 0.5 - 24;
    const candidates = [this.spawnXs[0], this.spawnXs[1], centerX];
    const oppCx = opponentBody.x + opponentBody.w * 0.5;

    let bestX = this.spawnX(playerIndex);
    let bestDist = -1;
    for (const cx of candidates) {
      const dist = Math.abs(cx + 24 - oppCx);
      if (dist > bestDist) {
        bestDist = dist;
        bestX = cx;
      }
    }
    return bestX;
  }

  /**
   * Checks whether a fighter body has crossed any of the 4 blast zones.
   */
  isOutOfBlastZones(body: Aabb): BlastZoneSide | null {
    if (body.y > this.blastZones.bottom) return 'bottom';
    if (body.y + body.h < this.blastZones.top) return 'top';
    if (body.x + body.w < this.blastZones.left) return 'left';
    if (body.x > this.blastZones.right) return 'right';
    return null;
  }

  /**
   * Resolves platform collisions for a fighter body.
   * - One-way platforms: passable from below, solid on top when falling from above,
   *   and intentionally bypassed when dropThroughFrames > 0. Stable at any horizontal speed.
   * - Solid platforms: resolves top landing, bottom bonk, and left/right walls with
   *   corrected horizontal velocity clamping (fixing the inverted signs in C++ Arena.cpp).
   */
  resolveCollision(
    body: Aabb,
    velocity: Vec2,
    prevBody?: Aabb,
    dropThroughFrames = 0
  ): CollisionOutcome {
    const prev = prevBody ?? {
      x: body.x - velocity.x,
      y: body.y - velocity.y,
      w: body.w,
      h: body.h,
    };

    const outcome: CollisionOutcome = {
      grounded: false,
      onOneWayPlatform: false,
      landedPlatform: null,
      hitCeiling: false,
      hitWall: 0,
    };

    for (const p of this.platforms) {
      if (p.oneWay) {
        // One-way platform rules:
        // 1. Ignore when moving upward or intentionally dropping through.
        if (velocity.y < 0 || dropThroughFrames > 0) continue;

        // 2. Require horizontal overlap with platform top.
        const horizOverlap =
          body.x + body.w > p.aabb.x && body.x < p.aabb.x + p.aabb.w;
        if (!horizOverlap) continue;

        // 3. Swept vertical check from previous feet to current feet so high
        //    falling speeds or fast horizontal movement never tunnel or snag sides.
        const prevFeet = prev.y + prev.h;
        const currFeet = body.y + body.h;
        const wasAboveTop = prevFeet <= p.aabb.y + MOVEMENT_CONFIG.oneWayTopSnapEpsilon;
        const crossedTop = currFeet >= p.aabb.y;

        if (wasAboveTop && crossedTop) {
          body.y = p.aabb.y - body.h;
          velocity.y = 0;
          outcome.grounded = true;
          outcome.onOneWayPlatform = true;
          outcome.landedPlatform = p;
        }
        continue;
      }

      // Solid platform resolution
      if (!aabbIntersects(body, p.aabb)) {
        continue;
      }

      const prevFeet = prev.y + prev.h;
      const prevTop = prev.y;
      const prevRight = prev.x + prev.w;
      const prevLeft = prev.x;

      // Prefer swept directional resolution when the body clearly entered from one side,
      // preventing high-speed horizontal running near stage corners from falsely wall-clipping.
      if (prevFeet <= p.aabb.y + MOVEMENT_CONFIG.oneWayTopSnapEpsilon && velocity.y >= 0) {
        body.y = p.aabb.y - body.h;
        velocity.y = 0;
        outcome.grounded = true;
        outcome.onOneWayPlatform = false;
        outcome.landedPlatform = p;
        continue;
      }

      if (prevTop >= p.aabb.y + p.aabb.h - MOVEMENT_CONFIG.oneWayTopSnapEpsilon && velocity.y < 0) {
        body.y = p.aabb.y + p.aabb.h;
        velocity.y = 0;
        outcome.hitCeiling = true;
        continue;
      }

      if (prevRight <= p.aabb.x + 2 && velocity.x > 0) {
        body.x = p.aabb.x - body.w;
        velocity.x = 0;
        outcome.hitWall = 1;
        continue;
      }

      if (prevLeft >= p.aabb.x + p.aabb.w - 2 && velocity.x < 0) {
        body.x = p.aabb.x + p.aabb.w;
        velocity.x = 0;
        outcome.hitWall = -1;
        continue;
      }

      // Fallback minimum-penetration axis resolution (with FIXED velocity clamp signs!)
      const pushRightSide = p.aabb.x + p.aabb.w - body.x; // push body to right of platform
      const pushLeftSide = body.x + body.w - p.aabb.x;    // push body to left of platform
      const pushUp = body.y + body.h - p.aabb.y;
      const pushDown = p.aabb.y + p.aabb.h - body.y;

      const minH = Math.min(pushRightSide, pushLeftSide);
      const minV = Math.min(pushUp, pushDown);

      if (minH < minV) {
        if (pushRightSide < pushLeftSide) {
          body.x = p.aabb.x + p.aabb.w;
          // Body pushed right off platform's right face -> stop leftward penetration (vx < 0)
          if (velocity.x < 0) velocity.x = 0;
          outcome.hitWall = -1;
        } else {
          body.x = p.aabb.x - body.w;
          // Body pushed left off platform's left face -> stop rightward penetration (vx > 0)
          if (velocity.x > 0) velocity.x = 0;
          outcome.hitWall = 1;
        }
      } else {
        if (pushUp < pushDown) {
          body.y = p.aabb.y - body.h;
          if (velocity.y >= 0) {
            velocity.y = 0;
            outcome.grounded = true;
            outcome.onOneWayPlatform = false;
            outcome.landedPlatform = p;
          }
        } else {
          body.y = p.aabb.y + p.aabb.h;
          if (velocity.y < 0) velocity.y = 0;
          outcome.hitCeiling = true;
        }
      }
    }

    return outcome;
  }

  /**
   * Computes stage spatial relationship for off-stage detection and honest AI recovery.
   */
  classifyStagePosition(body: Aabb, jumpsRemaining: number): StagePositionInfo {
    const main = this.mainFloor;
    const cx = body.x + body.w * 0.5;
    const feetY = body.y + body.h;

    if (!main) {
      return {
        aboveStage: false,
        belowMainFloor: false,
        leftOfStage: false,
        rightOfStage: false,
        offStage: true,
        horizontalDistToStage: 0,
        verticalDistToMainFloor: 0,
        nearestPlatform: null,
        withinRecoverableEnvelope: false,
      };
    }

    const leftEdge = main.aabb.x;
    const rightEdge = main.aabb.x + main.aabb.w;
    const floorY = main.aabb.y;

    const leftOfStage = cx < leftEdge;
    const rightOfStage = cx > rightEdge;
    const offStage = leftOfStage || rightOfStage || feetY > floorY + 8;
    const aboveStage = !leftOfStage && !rightOfStage && feetY <= floorY + 2;
    const belowMainFloor = feetY > floorY + 2;

    let horizontalDistToStage = 0;
    if (leftOfStage) horizontalDistToStage = leftEdge - cx;
    else if (rightOfStage) horizontalDistToStage = cx - rightEdge;

    const verticalDistToMainFloor = feetY - floorY;

    let nearestPlatform: Platform | null = null;
    let bestD2 = Number.POSITIVE_INFINITY;
    for (const p of this.platforms) {
      const clampedX = Math.max(p.aabb.x, Math.min(p.aabb.x + p.aabb.w, cx));
      const dx = clampedX - cx;
      const dy = p.aabb.y - feetY;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        nearestPlatform = p;
      }
    }

    // Physical reach estimate based on remaining jumps (h = v^2 / (2g))
    const g = PHYSICS_CONFIG.gravity;
    const maxSingleHeight =
      (PHYSICS_CONFIG.firstJumpVelocity * PHYSICS_CONFIG.firstJumpVelocity) / (2 * g);
    const maxDoubleHeight =
      (PHYSICS_CONFIG.doubleJumpVelocity * PHYSICS_CONFIG.doubleJumpVelocity) / (2 * g);
    const maxRise =
      jumpsRemaining >= 2
        ? maxSingleHeight + maxDoubleHeight
        : jumpsRemaining === 1
          ? maxDoubleHeight
          : 0;
    const maxHorizReach = (jumpsRemaining + 1) * 190;

    const withinRecoverableEnvelope =
      this.isOutOfBlastZones(body) === null &&
      verticalDistToMainFloor <= maxRise + 20 &&
      horizontalDistToStage <= maxHorizReach;

    return {
      aboveStage,
      belowMainFloor,
      leftOfStage,
      rightOfStage,
      offStage,
      horizontalDistToStage,
      verticalDistToMainFloor,
      nearestPlatform,
      withinRecoverableEnvelope,
    };
  }
}
