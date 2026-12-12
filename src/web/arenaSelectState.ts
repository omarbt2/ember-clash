import {
  DEFAULT_SELECT_ARENA_ID,
  listArenaDefinitions,
  type ArenaDefinition,
  type ArenaId,
} from '../engine/index.ts';

export interface ArenaSelectNavInput {
  readonly left: boolean;
  readonly right: boolean;
  readonly up: boolean;
  readonly down: boolean;
  readonly confirm: boolean;
  readonly cancel: boolean;
}

export interface ArenaSelectStepResult {
  readonly selectedIndex: number;
  readonly arenaId: ArenaId;
  readonly moved: boolean;
  readonly confirmed: boolean;
  readonly cancelled: boolean;
}

/**
 * Pure 2x2 grid navigation & confirmation state logic for Arena Select.
 * Shared directly by src/web/menu.ts (keyboard, gamepad, and mouse) and verified
 * by automated Node tests. Navigating never accidentally confirms/starts a match.
 */
export function getArenaSelectList(): readonly ArenaDefinition[] {
  return listArenaDefinitions();
}

export function resolveArenaSelectIndex(arenaId: string | undefined): number {
  const arenas = getArenaSelectList();
  const idx = arenas.findIndex((a) => a.id === arenaId);
  if (idx >= 0) return idx;
  const defIdx = arenas.findIndex((a) => a.id === DEFAULT_SELECT_ARENA_ID);
  return defIdx >= 0 ? defIdx : 0;
}

export function stepArenaSelect(
  currentIndex: number,
  input: ArenaSelectNavInput
): ArenaSelectStepResult {
  const arenas = getArenaSelectList();
  const count = arenas.length;
  let idx = Math.max(0, Math.min(count - 1, currentIndex));
  let moved = false;

  // 2-column grid navigation (indices 0,1 on top row; 2,3 on bottom row)
  if (input.left) {
    idx = (idx + count - 1) % count;
    moved = true;
  } else if (input.right) {
    idx = (idx + 1) % count;
    moved = true;
  } else if (input.up) {
    idx = (idx + count - 2) % count;
    moved = true;
  } else if (input.down) {
    idx = (idx + 2) % count;
    moved = true;
  }

  // Navigation takes priority over confirm on the same tick so directional browsing
  // can never accidentally start a match.
  const cancelled = !moved && input.cancel;
  const confirmed = !moved && !cancelled && input.confirm;

  return {
    selectedIndex: idx,
    arenaId: arenas[idx].id as ArenaId,
    moved,
    confirmed,
    cancelled,
  };
}
