import { CONFIG } from './config';
import type { CombatIntent, KeyBindings, PlayerIntent } from './types';

export interface PointerState {
  x: number;
  y: number;
  clicked: boolean;
  inside: boolean;
}

export function formatKeyCode(code: string): string {
  if (!code) return '---';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'NUM ' + code.slice(6);
  switch (code) {
    case 'ArrowLeft': return 'LEFT';
    case 'ArrowRight': return 'RIGHT';
    case 'ArrowUp': return 'UP';
    case 'ArrowDown': return 'DOWN';
    case 'Space': return 'SPACE';
    case 'Enter': return 'ENTER';
    case 'Escape': return 'ESC';
    case 'ShiftLeft':
    case 'ShiftRight': return 'SHIFT';
    default: return code.toUpperCase().slice(0, 8);
  }
}

export class InputManager {
  private held = new Set<string>();
  private justPressed = new Set<string>();
  private queuedPresses = new Set<string>();
  private lastCapturedKey: string | null = null;
  private queuedCaptureKey: string | null = null;

  private prevGamepadButtons: boolean[] = [];
  private padJustPressed = new Set<number>();
  private padHeld = new Set<number>();
  private padAxisX = 0;
  private padAxisY = 0;

  pointer: PointerState = { x: 0, y: 0, clicked: false, inside: false };
  private queuedClick = false;
  private canvas: HTMLCanvasElement;
  private onUserGesture: () => void;

  constructor(canvas: HTMLCanvasElement, onUserGesture: () => void) {
    this.canvas = canvas;
    this.onUserGesture = onUserGesture;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    canvas.addEventListener('mousemove', this.handleMouseMove);
    canvas.addEventListener('mouseleave', this.handleMouseLeave);
    canvas.addEventListener('mousedown', this.handleMouseDown);
  }

  destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.canvas.removeEventListener('mousemove', this.handleMouseMove);
    this.canvas.removeEventListener('mouseleave', this.handleMouseLeave);
    this.canvas.removeEventListener('mousedown', this.handleMouseDown);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.onUserGesture();
    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    if (!e.repeat) {
      this.queuedPresses.add(e.code);
      this.queuedCaptureKey = e.code;
    }
    this.held.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.held.delete(e.code);
  };

  private handleBlur = (): void => {
    this.held.clear();
  };

  private updatePointerCoords(e: MouseEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * CONFIG.renderWidth;
    this.pointer.y = ((e.clientY - rect.top) / rect.height) * CONFIG.renderHeight;
    this.pointer.inside = true;
  }

  private handleMouseMove = (e: MouseEvent): void => {
    this.updatePointerCoords(e);
  };

  private handleMouseLeave = (): void => {
    this.pointer.inside = false;
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (e.button !== 0) return;
    this.onUserGesture();
    this.canvas.focus();
    this.updatePointerCoords(e);
    this.queuedClick = true;
  };

  beginFrame(): void {
    this.justPressed = new Set(this.queuedPresses);
    this.queuedPresses.clear();
    this.lastCapturedKey = this.queuedCaptureKey;
    this.queuedCaptureKey = null;
    this.pointer.clicked = this.queuedClick;
    this.queuedClick = false;
    this.pollGamepad();
  }

  private pollGamepad(): void {
    this.padJustPressed.clear();
    this.padHeld.clear();
    this.padAxisX = 0;
    this.padAxisY = 0;

    if (!navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    let pad: Gamepad | null = null;
    for (const p of pads) {
      if (p && p.connected) {
        pad = p;
        break;
      }
    }
    if (!pad) {
      this.prevGamepadButtons = [];
      return;
    }

    const deadzone = 0.25;
    this.padAxisX = Math.abs(pad.axes[0] ?? 0) > deadzone ? (pad.axes[0] ?? 0) : 0;
    this.padAxisY = Math.abs(pad.axes[1] ?? 0) > deadzone ? (pad.axes[1] ?? 0) : 0;

    for (let i = 0; i < pad.buttons.length; i++) {
      const pressed = Boolean(pad.buttons[i]?.pressed);
      if (pressed) {
        this.padHeld.add(i);
        if (!this.prevGamepadButtons[i]) {
          this.padJustPressed.add(i);
          this.onUserGesture();
        }
      }
      this.prevGamepadButtons[i] = pressed;
    }
  }

  isHeld(code: string): boolean {
    return this.held.has(code);
  }

  wasPressed(code: string): boolean {
    return this.justPressed.has(code);
  }

  anyKeyPressed(): boolean {
    return this.justPressed.size > 0 || this.padJustPressed.size > 0 || this.pointer.clicked;
  }

  capturedKey(): string | null {
    return this.lastCapturedKey;
  }

  menuUp(): boolean {
    return (
      this.wasPressed('ArrowUp') ||
      this.wasPressed('KeyW') ||
      this.padJustPressed.has(12)
    );
  }

  menuDown(): boolean {
    return (
      this.wasPressed('ArrowDown') ||
      this.wasPressed('KeyS') ||
      this.padJustPressed.has(13)
    );
  }

  menuLeft(): boolean {
    return (
      this.wasPressed('ArrowLeft') ||
      this.wasPressed('KeyA') ||
      this.padJustPressed.has(14)
    );
  }

  menuRight(): boolean {
    return (
      this.wasPressed('ArrowRight') ||
      this.wasPressed('KeyD') ||
      this.padJustPressed.has(15)
    );
  }

  menuConfirm(): boolean {
    return (
      this.wasPressed('Enter') ||
      this.wasPressed('Space') ||
      this.padJustPressed.has(0)
    );
  }

  menuCancel(): boolean {
    return (
      this.wasPressed('Escape') ||
      this.wasPressed('Backspace') ||
      this.padJustPressed.has(1)
    );
  }

  menuPause(): boolean {
    return (
      this.wasPressed('KeyP') ||
      this.wasPressed('Escape') ||
      this.padJustPressed.has(9)
    );
  }

  sampleFighter(
    playerIndex: number,
    bindings: KeyBindings,
    isSinglePlayer: boolean
  ): { motion: PlayerIntent; combat: CombatIntent } {
    let moveLeft = this.isHeld(bindings.moveLeft);
    let moveRight = this.isHeld(bindings.moveRight);
    let jumpPressed = this.wasPressed(bindings.jump);
    let fastFallHeld = this.isHeld(bindings.fastFall);
    let jabPressed = this.wasPressed(bindings.jab);
    let ftiltPressed = this.wasPressed(bindings.ftilt);
    let nairPressed = this.wasPressed(bindings.nair);

    if (playerIndex === 0) {
      // Allow Space as alternate jump for P1 (matches README controls)
      if (this.wasPressed('Space')) jumpPressed = true;
      // In single-player vs CPU, also allow arrow keys for comfortable movement
      if (isSinglePlayer) {
        if (this.isHeld('ArrowLeft')) moveLeft = true;
        if (this.isHeld('ArrowRight')) moveRight = true;
        if (this.wasPressed('ArrowUp')) jumpPressed = true;
        if (this.isHeld('ArrowDown')) fastFallHeld = true;
      }
      // Gamepad support for P1
      if (this.padAxisX < -0.25 || this.padHeld.has(14)) moveLeft = true;
      if (this.padAxisX > 0.25 || this.padHeld.has(15)) moveRight = true;
      if (this.padAxisY > 0.35 || this.padHeld.has(13)) fastFallHeld = true;
      if (this.padJustPressed.has(0) || this.padJustPressed.has(12)) jumpPressed = true;
      if (this.padJustPressed.has(2)) jabPressed = true;
      if (this.padJustPressed.has(1)) ftiltPressed = true;
      if (this.padJustPressed.has(3)) nairPressed = true;
    }

    return {
      motion: { moveLeft, moveRight, jumpPressed, fastFallHeld },
      combat: { jabPressed, ftiltPressed, nairPressed },
    };
  }
}
