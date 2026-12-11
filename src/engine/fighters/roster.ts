import type { FighterId, FighterIdentity } from '../core/types.ts';

/**
 * Approved three-character feline warrior roster (headless metadata only;
 * rendering asset URLs are attached in src/web/config.ts).
 */
export const FIGHTER_IDENTITIES: readonly FighterIdentity[] = [
  {
    id: 'cat_01',
    code: 'CAT_01',
    name: 'SIAMESE BLADE',
    subtitle: 'Siamese Feline Fighter',
    weapon: 'Twin Curved Blades',
    accentColor: { r: 235, g: 138, b: 78, a: 255 },
    slashPrimary: '#ffdc96',
    slashSecondary: '#e8784a',
    badgeColor: '#e88b4a',
  },
  {
    id: 'cat_02',
    code: 'CAT_02',
    name: 'IVORY TEMPEST',
    subtitle: 'White Feline Fighter',
    weapon: 'Steel-Edge Short Sword',
    accentColor: { r: 112, g: 190, b: 245, a: 255 },
    slashPrimary: '#e4f6ff',
    slashSecondary: '#66b8f2',
    badgeColor: '#66b8f2',
  },
  {
    id: 'cat_03',
    code: 'CAT_03',
    name: 'EMBER SHADE',
    subtitle: 'Black Feline Assassin',
    weapon: 'Black-Steel Dagger',
    accentColor: { r: 238, g: 156, b: 58, a: 255 },
    slashPrimary: '#ffd27a',
    slashSecondary: '#c85e2a',
    badgeColor: '#d97a36',
  },
] as const;

export function getFighterIdentity(id: FighterId): FighterIdentity {
  return FIGHTER_IDENTITIES.find((f) => f.id === id) ?? FIGHTER_IDENTITIES[0];
}
