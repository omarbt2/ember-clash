import { SIMULATION_CONFIG } from '../../core/config.ts';
import type { ArenaDefinition } from '../types.ts';

const W = SIMULATION_CONFIG.renderWidth;
const H = SIMULATION_CONFIG.renderHeight;
const BRIDGE_TOP = 636;

/**
 * ARENA 03 — OBSIDIAN BRIDGE
 * Straightforward competitive tournament stage:
 * - Wide, flat obsidian bridge deck (1080px) with open center neutral
 * - Two compact, symmetrical side ledges (150px wide, 110px high) near bridge piers
 * - Clear sightlines, symmetrical recovery, and minimal vertical clutter
 */
export const OBSIDIAN_BRIDGE_ARENA: ArenaDefinition = {
  id: 'obsidian_bridge',
  name: 'OBSIDIAN BRIDGE',
  subtitle: 'Tournament Span',
  description: 'Wide, flat competitive obsidian span with two compact symmetrical side ledges.',
  world: {
    width: W,
    height: H,
  },
  mainPlatform: {
    aabb: { x: 100, y: BRIDGE_TOP, w: 1080, h: H - BRIDGE_TOP },
    isMainFloor: true,
    oneWay: false,
    label: 'obsidian_bridge_span',
  },
  elevatedPlatforms: [
    {
      aabb: { x: 170, y: 526, w: 150, h: 16 },
      isMainFloor: false,
      oneWay: true,
      label: 'west_pier_ledge',
    },
    {
      aabb: { x: 960, y: 526, w: 150, h: 16 },
      isMainFloor: false,
      oneWay: true,
      label: 'east_pier_ledge',
    },
  ],
  spawnPoints: [
    { x: 340, y: BRIDGE_TOP, facing: 1 },
    { x: W - 340 - 48, y: BRIDGE_TOP, facing: -1 },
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
    minY: -100,
    maxY: H + 60,
    minZoom: 0.85,
    maxZoom: 1.32,
  },
  metadata: {
    layoutType: 'competitive_flat',
    recoveryDifficulty: 'standard',
    recommendedForCompetitive: true,
    themeKey: 'obsidian_bridge',
  },
};
