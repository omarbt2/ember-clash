import type { Aabb, ArenaWorldBounds, CameraBounds } from '../engine/index.ts';

export interface CameraFighterTarget {
  readonly body: Readonly<Aabb>;
  readonly dead: boolean;
}

export interface CameraConfig {
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  /** Horizontal framing margin around the fighter bounding box (world px). */
  readonly paddingX: number;
  /** Vertical framing margin around the fighter bounding box (world px). */
  readonly paddingY: number;
  /** Slight vertical bias so the main floor sits naturally in the lower third. */
  readonly verticalBiasY: number;
  /** Smoothing factor per 60 Hz frame for camera center tracking. */
  readonly positionSmooth: number;
  /** Smoothing factor per 60 Hz frame for zoom transitions. */
  readonly zoomSmooth: number;
  /** Maximum zoom delta allowed per 60 Hz frame to prevent abrupt snaps. */
  readonly maxZoomDeltaPerTick: number;
}

export const DEFAULT_CAMERA_CONFIG: Readonly<CameraConfig> = {
  viewportWidth: 1280,
  viewportHeight: 720,
  paddingX: 250,
  paddingY: 185,
  verticalBiasY: 22,
  positionSmooth: 0.14,
  zoomSmooth: 0.1,
  maxZoomDeltaPerTick: 0.025,
};

export interface CameraState {
  /** World-space center X of the viewport. */
  centerX: number;
  /** World-space center Y of the viewport. */
  centerY: number;
  /** Current zoom scale factor (>1 zooms in, <1 zooms out). */
  zoom: number;
  /** Top-left world X of the current camera view (derived from centerX & zoom). */
  x: number;
  /** Top-left world Y of the current camera view (derived from centerY & zoom). */
  y: number;
  /** Visible world width at current zoom. */
  visibleWidth: number;
  /** Visible world height at current zoom. */
  visibleHeight: number;
  /** Target center X before smoothing (for inspection/tests). */
  targetCenterX: number;
  /** Target center Y before smoothing (for inspection/tests). */
  targetCenterY: number;
  /** Target zoom before smoothing (for inspection/tests). */
  targetZoom: number;
}

export interface CameraUpdateInput {
  readonly fighters: readonly CameraFighterTarget[];
  readonly bounds: Readonly<CameraBounds>;
  readonly world: Readonly<ArenaWorldBounds>;
  readonly activeMatch: boolean;
  readonly dt?: number;
}

function clamp(v: number, lo: number, hi: number): number {
  if (lo > hi) return (lo + hi) * 0.5;
  return Math.max(lo, Math.min(hi, v));
}

function deriveViewportRect(state: CameraState, config: CameraConfig): void {
  const visW = config.viewportWidth / state.zoom;
  const visH = config.viewportHeight / state.zoom;
  state.visibleWidth = visW;
  state.visibleHeight = visH;
  state.x = state.centerX - visW * 0.5;
  state.y = state.centerY - visH * 0.5;
}

export function createCameraState(
  world: Readonly<ArenaWorldBounds> = { width: 1280, height: 720 },
  config: CameraConfig = DEFAULT_CAMERA_CONFIG
): CameraState {
  const state: CameraState = {
    centerX: world.width * 0.5,
    centerY: world.height * 0.5,
    zoom: 1.0,
    x: 0,
    y: 0,
    visibleWidth: config.viewportWidth,
    visibleHeight: config.viewportHeight,
    targetCenterX: world.width * 0.5,
    targetCenterY: world.height * 0.5,
    targetZoom: 1.0,
  };
  deriveViewportRect(state, config);
  return state;
}

/**
 * Computes the desired clamped camera center and zoom for a frame without mutating any input.
 */
export function computeCameraTargets(
  input: CameraUpdateInput,
  config: CameraConfig = DEFAULT_CAMERA_CONFIG
): { centerX: number; centerY: number; zoom: number } {
  const { bounds, world, activeMatch } = input;
  const stageCenterX = world.width * 0.5;
  const stageCenterY = world.height * 0.52;

  if (!activeMatch) {
    const overviewZoom = clamp(1.0, bounds.minZoom, bounds.maxZoom);
    return clampCenterToBounds(stageCenterX, world.height * 0.5, overviewZoom, bounds, config);
  }

  const alive = input.fighters.filter((f) => !f.dead);

  if (alive.length === 0) {
    // Both fighters off-stage / respawning: frame central stage calmly
    const neutralZoom = clamp(1.0, bounds.minZoom, bounds.maxZoom);
    return clampCenterToBounds(stageCenterX, stageCenterY, neutralZoom, bounds, config);
  }

  // Softly constrain extreme off-stage fighter coordinates so a KO near the blast zone
  // does not yank the entire arena out of view while still tracking recovery plays.
  const softMinX = bounds.minX - 60;
  const softMaxX = bounds.maxX + 60;
  const softMinY = bounds.minY - 60;
  const softMaxY = bounds.maxY + 40;

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const f of alive) {
    const fx1 = clamp(f.body.x, softMinX, softMaxX);
    const fx2 = clamp(f.body.x + f.body.w, softMinX, softMaxX);
    // Include visual sprite headroom (~32px above hurtbox top)
    const fy1 = clamp(f.body.y - 32, softMinY, softMaxY);
    const fy2 = clamp(f.body.y + f.body.h, softMinY, softMaxY);
    if (fx1 < minX) minX = fx1;
    if (fx2 > maxX) maxX = fx2;
    if (fy1 < minY) minY = fy1;
    if (fy2 > maxY) maxY = fy2;
  }

  let focusX: number;
  let focusY: number;
  let spanX: number;
  let spanY: number;

  if (alive.length === 1) {
    // One fighter alive while opponent is dead/respawning: blend toward stage center
    // so respawn transitions stay smooth and the stage stays readable.
    const fCx = (minX + maxX) * 0.5;
    const fCy = (minY + maxY) * 0.5;
    focusX = fCx * 0.7 + stageCenterX * 0.3;
    focusY = fCy * 0.72 + stageCenterY * 0.28 + config.verticalBiasY;
    spanX = Math.abs(fCx - stageCenterX) + config.paddingX * 2.2;
    spanY = Math.abs(fCy - stageCenterY) + config.paddingY * 2.2;
  } else {
    focusX = (minX + maxX) * 0.5;
    focusY = (minY + maxY) * 0.5 + config.verticalBiasY;
    spanX = maxX - minX + config.paddingX * 2;
    spanY = maxY - minY + config.paddingY * 2;
  }

  const zoomX = config.viewportWidth / Math.max(1, spanX);
  const zoomY = config.viewportHeight / Math.max(1, spanY);
  const maxBoundsZoomX = config.viewportWidth / Math.max(1, bounds.maxX - bounds.minX);
  const maxBoundsZoomY = config.viewportHeight / Math.max(1, bounds.maxY - bounds.minY);
  const effectiveMinZoom = Math.max(bounds.minZoom, maxBoundsZoomX, maxBoundsZoomY);
  const effectiveMaxZoom = Math.max(effectiveMinZoom, bounds.maxZoom);

  const targetZoom = clamp(Math.min(zoomX, zoomY), effectiveMinZoom, effectiveMaxZoom);
  return clampCenterToBounds(focusX, focusY, targetZoom, bounds, config);
}

function clampCenterToBounds(
  centerX: number,
  centerY: number,
  zoom: number,
  bounds: Readonly<CameraBounds>,
  config: CameraConfig
): { centerX: number; centerY: number; zoom: number } {
  const halfW = (config.viewportWidth / zoom) * 0.5;
  const halfH = (config.viewportHeight / zoom) * 0.5;

  const clampedX = clamp(centerX, bounds.minX + halfW, bounds.maxX - halfW);
  const clampedY = clamp(centerY, bounds.minY + halfH, bounds.maxY - halfH);

  return {
    centerX: clampedX,
    centerY: clampedY,
    zoom,
  };
}

/**
 * Pure camera step function. Mutates ONLY the provided CameraState and never
 * touches engine state, fighter coordinates, or physics.
 */
export function updateCameraState(
  state: CameraState,
  input: CameraUpdateInput,
  config: CameraConfig = DEFAULT_CAMERA_CONFIG
): CameraState {
  const target = computeCameraTargets(input, config);
  state.targetCenterX = target.centerX;
  state.targetCenterY = target.centerY;
  state.targetZoom = target.zoom;

  const dtScale = input.dt !== undefined ? Math.max(0.1, Math.min(3, input.dt * 60)) : 1;
  const posAlpha = 1 - Math.pow(1 - config.positionSmooth, dtScale);
  const zoomAlpha = 1 - Math.pow(1 - config.zoomSmooth, dtScale);

  const rawZoomDelta = (target.zoom - state.zoom) * zoomAlpha;
  const maxZoomStep = config.maxZoomDeltaPerTick * dtScale;
  state.zoom += clamp(rawZoomDelta, -maxZoomStep, maxZoomStep);

  state.centerX += (target.centerX - state.centerX) * posAlpha;
  state.centerY += (target.centerY - state.centerY) * posAlpha;

  // Re-clamp smoothed center to arena bounds at current smoothed zoom
  const clamped = clampCenterToBounds(
    state.centerX,
    state.centerY,
    state.zoom,
    input.bounds,
    config
  );
  state.centerX = clamped.centerX;
  state.centerY = clamped.centerY;
  deriveViewportRect(state, config);
  return state;
}

/**
 * Stateful convenience wrapper used by src/web/main.ts.
 */
export class DynamicCamera {
  readonly state: CameraState;
  readonly config: CameraConfig;

  constructor(
    world: Readonly<ArenaWorldBounds> = { width: 1280, height: 720 },
    config: CameraConfig = DEFAULT_CAMERA_CONFIG
  ) {
    this.config = config;
    this.state = createCameraState(world, config);
  }

  snapTo(input: CameraUpdateInput): CameraState {
    const target = computeCameraTargets(input, this.config);
    this.state.centerX = target.centerX;
    this.state.centerY = target.centerY;
    this.state.zoom = target.zoom;
    this.state.targetCenterX = target.centerX;
    this.state.targetCenterY = target.centerY;
    this.state.targetZoom = target.zoom;
    deriveViewportRect(this.state, this.config);
    return this.state;
  }

  update(input: CameraUpdateInput): CameraState {
    return updateCameraState(this.state, input, this.config);
  }
}
