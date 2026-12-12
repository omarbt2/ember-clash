import { arenaRegistry, DEFAULT_SELECT_ARENA_ID } from '../engine/index.ts';
import { createDefaultSettings } from './config';
import type { ArenaId, Settings } from './types';

const STORAGE_KEY = 'ember_clash_settings_v2';

export function loadSettings(): Settings {
  const defaults = createDefaultSettings();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Settings>;
    const validArenaId: ArenaId =
      typeof parsed.arenaId === 'string' && arenaRegistry.has(parsed.arenaId)
        ? (parsed.arenaId as ArenaId)
        : DEFAULT_SELECT_ARENA_ID;
    return {
      ...defaults,
      ...parsed,
      arenaId: validArenaId,
      p1Bindings: { ...defaults.p1Bindings, ...(parsed.p1Bindings ?? {}) },
      p2Bindings: { ...defaults.p2Bindings, ...(parsed.p2Bindings ?? {}) },
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(s: Settings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // Ignore storage quota errors
  }
}
