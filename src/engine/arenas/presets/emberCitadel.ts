import { SIMULATION_CONFIG } from '../../core/config.ts';
import type { ArenaDefinition } from '../types.ts';

const W = SIMULATION_CONFIG.renderWidth;
const H = SIMULATION_CONFIG.renderHeight;
const FLOOR_TOP = H - 80; // 640

/**
 * ARENA 01 — EMBER CITADEL
 * Ancient floating volcanic fortress with symmetrical side bastions.
 * Preserves exact Phase 1 baseline platform coordinates for full backwards compatibility.
 */
export const EMBER_CITADEL_ARENA: ArenaDefinition = {
  id: 'ember_citadel',
  name: 'EMBER CITADEL',
  subtitle: 'Volcanic Fortress',
  description: 'Symmetrical floating stone citadel with two balanced elevated side bastions.',
  world: {
    width: W,
    height: H,
  },
  mainPlatform: {
    aabb: { x: 140, y: FLOOR_TOP, w: 1000, h: 80 },
    isMainFloor: true,
    oneWay: false,
    label: 'citadel_main_deck',
  },
  elevatedPlatforms: [
    {
      aabb: { x: 260, y: 480, w: 240, h: 20 },
      isMainFloor: false,
      oneWay: true,
      label: 'left_bastion',
    },
    {
      aabb: { x: 780, y: 480, w: 240, h: 20 },
      isMainFloor: false,
      oneWay: true,
      label: 'right_bastion',
    },
  ],
  spawnPoints: [
    { x: 340, y: FLOOR_TOP, facing: 1 },
    { x: W - 340 - 48, y: FLOOR_TOP, facing: -1 },
  ],
  blastZones: {
    left: -260,
    right: W + 260,
    top: -260,
    bottom: H + 200,
  },
  cameraBounds: {
    minX: -120,
    maxX: W + 120,
    minY: -120,
    maxY: H + 60,
    minZoom: 0.88,
    maxZoom: 1.32,
  },
  metadata: {
    layoutType: 'symmetrical',
    recoveryDifficulty: 'standard',
    recommendedForCompetitive: true,
    themeKey: 'ember_citadel',
  },
};
