import type { ArenaId } from '../core/types.ts';
import type { ArenaDefinition } from './types.ts';
import { assertValidArenaDefinition } from './validation.ts';
import { EMBER_CITADEL_ARENA } from './presets/emberCitadel.ts';
import { MOONLIT_ROOFTOPS_ARENA } from './presets/moonlitRooftops.ts';
import { OBSIDIAN_BRIDGE_ARENA } from './presets/obsidianBridge.ts';
import { SKY_SPIRE_ARENA } from './presets/skySpire.ts';

export const DEFAULT_SELECT_ARENA_ID: ArenaId = 'obsidian_bridge';
export const LEGACY_BASELINE_ARENA_ID: ArenaId = 'ember_citadel';

/**
 * Authoritative headless Arena Registry.
 * Validates every registered stage definition and rejects duplicate IDs.
 */
export class ArenaRegistry {
  private readonly arenas = new Map<string, ArenaDefinition>();

  register(def: ArenaDefinition): void {
    assertValidArenaDefinition(def);
    if (this.arenas.has(def.id)) {
      throw new Error(`Duplicate arena id "${def.id}" cannot be registered`);
    }
    this.arenas.set(def.id, def);
  }

  has(id: string): boolean {
    return this.arenas.has(id);
  }

  tryGet(id: string): ArenaDefinition | undefined {
    return this.arenas.get(id);
  }

  get(id: string): ArenaDefinition {
    const found = this.arenas.get(id);
    if (!found) {
      throw new Error(`Unknown arena id "${id}"`);
    }
    return found;
  }

  list(): readonly ArenaDefinition[] {
    return Array.from(this.arenas.values());
  }

  ids(): readonly string[] {
    return Array.from(this.arenas.keys());
  }
}

export function createBuiltinArenaRegistry(): ArenaRegistry {
  const reg = new ArenaRegistry();
  reg.register(OBSIDIAN_BRIDGE_ARENA);
  reg.register(EMBER_CITADEL_ARENA);
  reg.register(MOONLIT_ROOFTOPS_ARENA);
  reg.register(SKY_SPIRE_ARENA);
  return reg;
}

export const arenaRegistry = createBuiltinArenaRegistry();

export function getArenaDefinition(id: string): ArenaDefinition {
  return arenaRegistry.get(id);
}

export function listArenaDefinitions(): readonly ArenaDefinition[] {
  return arenaRegistry.list();
}
