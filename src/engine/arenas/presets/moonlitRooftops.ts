import { SIMULATION_CONFIG } from '../../core/config.ts';
import type { ArenaDefinition } from '../types.ts';

const W = SIMULATION_CONFIG.renderWidth;
const H = SIMULATION_CONFIG.renderHeight;
const ROOF_TOP = 632;

/**
 * ARENA 02 — MOONLIT ROOFTOPS
 * Nighttime urban rooftop arena with an asymmetrical two-tier layout:
 * - Lower-left skylight overhang reachable in a single jump (120px above deck)
 * - Higher-right penthouse ledge creating vertical control and varied approach routes (208px above deck)
 */
export const MOONLIT_ROOFTOPS_ARENA: ArenaDefinition = {
  id: 'moonlit_rooftops',
  name: 'MOONLIT ROOFTOPS',
  subtitle: 'Nocturnal Skyline',
  description: 'Asymmetrical city rooftop with staggered heights and angled aerial approach lanes.',
  world: {
    width: W,
    height: H,
  },
  mainPlatform: {
    aabb: { x: 200, y: ROOF_TOP, w: 880, h: H - ROOF_TOP },
    isMainFloor: true,
    oneWay: false,
    label: 'rooftop_main_deck',
  },
  elevatedPlatforms: [
    {
      aabb: { x: 240, y: 512, w: 200, h: 18 },
      isMainFloor: false,
      oneWay: true,
      label: 'left_skylight_canopy',
    },
    {
      aabb: { x: 760, y: 424, w: 210, h: 18 },
      isMainFloor: false,
      oneWay: true,
      label: 'right_penthouse_ledge',
    },
  ],
  spawnPoints: [
    { x: 350, y: ROOF_TOP, facing: 1 },
    { x: 882, y: ROOF_TOP, facing: -1 },
  ],
  blastZones: {
    left: -240,
    right: W + 240,
    top: -280,
    bottom: H + 200,
  },
  cameraBounds: {
    minX: -120,
    maxX: W + 120,
    minY: -140,
    maxY: H + 60,
    minZoom: 0.86,
    maxZoom: 1.32,
  },
  metadata: {
    layoutType: 'asymmetrical',
    recoveryDifficulty: 'moderate',
    recommendedForCompetitive: true,
    themeKey: 'moonlit_rooftops',
  },
};
