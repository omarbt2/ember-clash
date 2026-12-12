import { SIMULATION_CONFIG } from '../../core/config.ts';
import type { ArenaDefinition } from '../types.ts';

const W = SIMULATION_CONFIG.renderWidth;
const H = SIMULATION_CONFIG.renderHeight;
const SPIRE_FLOOR = 644;

/**
 * ARENA 04 — SKY SPIRE
 * Vertical floating tower above the clouds:
 * - Narrower main stone plinth (700px) raising off-stage stakes
 * - Multi-tier vertical progression: twin mid cloud wings (524), upper sanctuary (396), and top crown perch (276)
 * - Expanded upper blast-zone & vertical camera bounds for high-altitude combat
 */
export const SKY_SPIRE_ARENA: ArenaDefinition = {
  id: 'sky_spire',
  name: 'SKY SPIRE',
  subtitle: 'Cloudborne Tower',
  description: 'Narrow floating plinth rising into a multi-tier vertical spire above the clouds.',
  world: {
    width: W,
    height: H,
  },
  mainPlatform: {
    aabb: { x: 290, y: SPIRE_FLOOR, w: 700, h: H - SPIRE_FLOOR },
    isMainFloor: true,
    oneWay: false,
    label: 'spire_base_plinth',
  },
  elevatedPlatforms: [
    {
      aabb: { x: 210, y: 524, w: 210, h: 18 },
      isMainFloor: false,
      oneWay: true,
      label: 'west_cloud_wing',
    },
    {
      aabb: { x: 860, y: 524, w: 210, h: 18 },
      isMainFloor: false,
      oneWay: true,
      label: 'east_cloud_wing',
    },
    {
      aabb: { x: 520, y: 396, w: 240, h: 18 },
      isMainFloor: false,
      oneWay: true,
      label: 'upper_sanctuary',
    },
    {
      aabb: { x: 560, y: 276, w: 160, h: 16 },
      isMainFloor: false,
      oneWay: true,
      label: 'crown_perch',
    },
  ],
  spawnPoints: [
    { x: 400, y: SPIRE_FLOOR, facing: 1 },
    { x: W - 400 - 48, y: SPIRE_FLOOR, facing: -1 },
  ],
  blastZones: {
    left: -240,
    right: W + 240,
    top: -380,
    bottom: H + 200,
  },
  cameraBounds: {
    minX: -120,
    maxX: W + 120,
    minY: -220,
    maxY: H + 60,
    minZoom: 0.80,
    maxZoom: 1.30,
  },
  metadata: {
    layoutType: 'vertical',
    recoveryDifficulty: 'challenging',
    recommendedForCompetitive: false,
    themeKey: 'sky_spire',
  },
};
