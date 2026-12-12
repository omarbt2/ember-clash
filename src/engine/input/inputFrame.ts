import type {
  CombatIntent,
  FighterInputFrame,
  KeyBindings,
  PlayerIntent,
} from '../core/types.ts';

export const DEFAULT_P1_BINDINGS: Readonly<KeyBindings> = {
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  jump: 'KeyW',
  fastFall: 'KeyS',
  jab: 'KeyJ',
  ftilt: 'KeyK',
  nair: 'KeyL',
};

export const DEFAULT_P2_BINDINGS: Readonly<KeyBindings> = {
  moveLeft: 'ArrowLeft',
  moveRight: 'ArrowRight',
  jump: 'ArrowUp',
  fastFall: 'ArrowDown',
  jab: 'Numpad1',
  ftilt: 'Numpad2',
  nair: 'Numpad3',
};

export interface RawKeyboardFrame {
  readonly held: ReadonlySet<string>;
  readonly justPressed: ReadonlySet<string>;
}

export interface RawGamepadFrame {
  readonly axisX: number;
  readonly axisY: number;
  readonly heldButtons: ReadonlySet<number>;
  readonly justPressedButtons: ReadonlySet<number>;
}

export function createEmptyPlayerIntent(): PlayerIntent {
  return {
    moveLeft: false,
    moveRight: false,
    jumpPressed: false,
    jumpHeld: false,
    fastFallHeld: false,
    downPressed: false,
    runHeld: false,
    techPressed: false,
  };
}

export function createEmptyCombatIntent(): CombatIntent {
  return {
    jabPressed: false,
    ftiltPressed: false,
    nairPressed: false,
    upHeld: false,
    upPressed: false,
    downHeld: false,
    attackPressed: false,
    specialPressed: false,
    smashPressed: false,
    shieldHeld: false,
    dodgePressed: false,
  };
}

export function createEmptyFighterInputFrame(): FighterInputFrame {
  return {
    motion: createEmptyPlayerIntent(),
    combat: createEmptyCombatIntent(),
  };
}

/**
 * Headless, pure input frame sampler matching browser keyboard/gamepad events.
 * Preserves exact 7-key KeyBindings while mapping directional modifiers, Specials,
 * Smashes, Shield, and Dodge cleanly for P1, P2, and gamepad.
 */
export function sampleFighterInputFrame(
  playerIndex: number,
  bindings: KeyBindings,
  isSinglePlayer: boolean,
  keyboard: RawKeyboardFrame,
  gamepad?: RawGamepadFrame
): FighterInputFrame {
  let moveLeft = keyboard.held.has(bindings.moveLeft);
  let moveRight = keyboard.held.has(bindings.moveRight);
  let jumpPressed = keyboard.justPressed.has(bindings.jump);
  let jumpHeld = keyboard.held.has(bindings.jump);
  let fastFallHeld = keyboard.held.has(bindings.fastFall);
  let downPressed = keyboard.justPressed.has(bindings.fastFall);
  let runHeld = playerIndex === 0 ? keyboard.held.has('ShiftLeft') : keyboard.held.has('ShiftRight');
  let techPressed =
    playerIndex === 0
      ? keyboard.justPressed.has('ShiftLeft')
      : keyboard.justPressed.has('ShiftRight');
  let jabPressed = keyboard.justPressed.has(bindings.jab);
  let ftiltPressed = keyboard.justPressed.has(bindings.ftilt);
  let nairPressed = keyboard.justPressed.has(bindings.nair);

  // Phase 3 extended combat controls (disjoint P1 & P2 bindings)
  let upHeld = playerIndex === 0 ? keyboard.held.has('KeyI') : keyboard.held.has('Numpad8');
  let upPressed =
    playerIndex === 0 ? keyboard.justPressed.has('KeyI') : keyboard.justPressed.has('Numpad8');
  let downHeld = fastFallHeld;
  let specialPressed =
    playerIndex === 0 ? keyboard.justPressed.has('KeyU') : keyboard.justPressed.has('Numpad4');
  let smashPressed =
    playerIndex === 0 ? keyboard.justPressed.has('KeyO') : keyboard.justPressed.has('Numpad5');
  let shieldHeld =
    playerIndex === 0 ? keyboard.held.has('KeyH') : keyboard.held.has('Numpad6');
  let dodgePressed =
    playerIndex === 0 ? keyboard.justPressed.has('KeyN') : keyboard.justPressed.has('Numpad0');

  if (playerIndex === 0) {
    if (keyboard.justPressed.has('Space')) jumpPressed = true;
    if (keyboard.held.has('Space')) jumpHeld = true;
    if (isSinglePlayer) {
      if (keyboard.held.has('ArrowLeft')) moveLeft = true;
      if (keyboard.held.has('ArrowRight')) moveRight = true;
      if (keyboard.justPressed.has('ArrowUp')) jumpPressed = true;
      if (keyboard.held.has('ArrowUp')) jumpHeld = true;
      if (keyboard.held.has('ArrowDown')) {
        fastFallHeld = true;
        downHeld = true;
      }
      if (keyboard.justPressed.has('ArrowDown')) downPressed = true;
    }
    if (gamepad) {
      if (gamepad.axisX < -0.25 || gamepad.heldButtons.has(14)) moveLeft = true;
      if (gamepad.axisX > 0.25 || gamepad.heldButtons.has(15)) moveRight = true;
      if (gamepad.axisY < -0.45 || gamepad.heldButtons.has(12)) {
        upHeld = true;
      }
      if (gamepad.axisY > 0.35 || gamepad.heldButtons.has(13)) {
        fastFallHeld = true;
        downHeld = true;
      }
      if (gamepad.justPressedButtons.has(13)) downPressed = true;
      if (gamepad.justPressedButtons.has(0) || gamepad.justPressedButtons.has(12)) {
        jumpPressed = true;
      }
      if (gamepad.heldButtons.has(0) || gamepad.heldButtons.has(12)) {
        jumpHeld = true;
      }
      if (gamepad.heldButtons.has(4) || gamepad.heldButtons.has(5)) {
        runHeld = true;
      }
      if (gamepad.justPressedButtons.has(4) || gamepad.justPressedButtons.has(5)) {
        techPressed = true;
      }
      if (gamepad.justPressedButtons.has(2)) jabPressed = true;
      if (gamepad.justPressedButtons.has(1)) ftiltPressed = true;
      if (gamepad.justPressedButtons.has(3)) specialPressed = true;
      if (gamepad.heldButtons.has(6) || gamepad.heldButtons.has(4)) shieldHeld = true;
      if (gamepad.justPressedButtons.has(7)) smashPressed = true;
      if (gamepad.justPressedButtons.has(5)) dodgePressed = true;
    }
  }

  return {
    motion: {
      moveLeft,
      moveRight,
      jumpPressed,
      jumpHeld,
      fastFallHeld,
      downPressed,
      runHeld,
      techPressed,
    },
    combat: {
      jabPressed,
      ftiltPressed,
      nairPressed,
      upHeld,
      upPressed,
      downHeld,
      attackPressed: false,
      specialPressed,
      smashPressed,
      shieldHeld,
      dodgePressed,
    },
  };
}

/**
 * Pure key-state edge tracker for deterministic headless input sequences.
 * Ensures edge-triggered presses fire only on the tick they transition from up -> down.
 */
export class HeadlessKeyboardTracker {
  private held = new Set<string>();
  private queuedPresses = new Set<string>();
  private justPressed = new Set<string>();

  keyDown(code: string, isRepeat = false): void {
    if (!isRepeat && !this.held.has(code)) {
      this.queuedPresses.add(code);
    }
    this.held.add(code);
  }

  keyUp(code: string): void {
    this.held.delete(code);
  }

  clear(): void {
    this.held.clear();
    this.queuedPresses.clear();
    this.justPressed.clear();
  }

  beginFrame(): RawKeyboardFrame {
    this.justPressed = new Set(this.queuedPresses);
    this.queuedPresses.clear();
    return {
      held: this.held,
      justPressed: this.justPressed,
    };
  }
}
