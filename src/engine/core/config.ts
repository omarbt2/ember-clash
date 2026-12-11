/**
 * Authoritative headless simulation timing and logical space constants.
 * Mirrors src/Core/Config.h (kRenderWidth, kRenderHeight, kTargetFps, kMaxDeltaSeconds)
 * and existing web loop constants without DOM or asset dependencies.
 */
export const SIMULATION_CONFIG = {
  windowTitle: 'Ember Clash',
  renderWidth: 1280,
  renderHeight: 720,
  targetFps: 60,
  fixedStepSeconds: 1 / 60,
  maxDeltaSeconds: 1 / 15,
  maxSimTicksPerFrame: 4,
  matchZoom: 1.24,
} as const;

export type SimulationConfig = typeof SIMULATION_CONFIG;
