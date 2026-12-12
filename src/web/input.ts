import { sampleFighterInputFrame } from '../engine/input/inputFrame.ts';
import { CONFIG } from './config';
import { normalizeInputTimestamp } from './perfDiagnostics';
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
  private queuedPresses = new Set<string>();

  // Gameplay edges persist across 0-tick render frames until consumed by the first sim tick
  private gameplayJustPressed = new Set<string>();
  private gameplayPadJustPressed = new Set<number>();

  // UI/menu/pause edges are consumed once per render frame for instant UI/pause responsiveness
  private uiJustPressed = new Set<string>();
  private uiPadJustPressed = new Set<number>();
  private lastCapturedKey: string | null = null;
  private queuedCaptureKey: string | null = null;

  private prevGamepadButtons: boolean[] = [];
  private padHeld = new Set<number>();
  private padAxisX = 0;
  private padAxisY = 0;
  private prevStickDirX: -1 | 0 | 1 = 0;
  private prevStickDirY: -1 | 0 | 1 = 0;
  private stickEdgeX: -1 | 0 | 1 = 0;
  private stickEdgeY: -1 | 0 | 1 = 0;

  pointer: PointerState = { x: 0, y: 0, clicked: false, inside: false };
  private queuedClick = false;
  private canvas: HTMLCanvasElement;
  private onUserGesture: () => void;
  private onInputTimestamp?: (timestampMs: number) => void;

  constructor(
    canvas: HTMLCanvasElement,
    onUserGesture: () => void,
    onInputTimestamp?: (timestampMs: number) => void
  ) {
    this.canvas = canvas;
    this.onUserGesture = onUserGesture;
    this.onInputTimestamp = onInputTimestamp;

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
      e.code === 'ArrowRight' ||
      e.code === 'F3' ||
      e.code === 'F4'
    ) {
      e.preventDefault();
    }
    if (!e.repeat) {
      this.queuedPresses.add(e.code);
      this.queuedCaptureKey = e.code;
      const now = performance.now();
      this.onInputTimestamp?.(normalizeInputTimestamp(e.timeStamp, now));
    }
    this.held.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.held.delete(e.code);
  };

  private handleBlur = (): void => {
    this.held.clear();
    this.queuedPresses.clear();
    this.gameplayJustPressed.clear();
    this.uiJustPressed.clear();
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
    const now = performance.now();
    this.onInputTimestamp?.(normalizeInputTimestamp(e.timeStamp, now));
  };

  /**
   * Called once at the start of every requestAnimationFrame callback.
   * Merges queued physical events into both UI and Gameplay edge sets so UI/Pause
   * respond immediately on every render frame while gameplay edges never get lost on
   * 0-tick high-refresh frames.
   */
  beginRenderFrame(): void {
    if (this.queuedPresses.size > 0) {
      for (const code of this.queuedPresses) {
        this.uiJustPressed.add(code);
        this.gameplayJustPressed.add(code);
      }
      this.queuedPresses.clear();
    }
    this.lastCapturedKey = this.queuedCaptureKey;
    this.queuedCaptureKey = null;
    this.pointer.clicked = this.queuedClick;
    this.queuedClick = false;
    this.pollGamepad();
  }

  /** Clears per-render-frame UI/menu/pause edges after the render frame handles UI. */
  consumeUiEdges(): void {
    this.uiJustPressed.clear();
    this.uiPadJustPressed.clear();
    this.stickEdgeX = 0;
    this.stickEdgeY = 0;
    this.pointer.clicked = false;
  }

  /**
   * Clears gameplay edge-triggered presses after the first simulation tick consumes them,
   * ensuring 2+ catch-up ticks in a frame never double-fire attacks or jumps.
   */
  consumeGameplayEdges(): void {
    this.gameplayJustPressed.clear();
    this.gameplayPadJustPressed.clear();
  }

  /** Backward-compatible single-step helper if invoked directly. */
  beginFrame(): void {
    this.consumeUiEdges();
    this.consumeGameplayEdges();
    this.beginRenderFrame();
  }

  private pollGamepad(): void {
    this.padHeld.clear();
    this.padAxisX = 0;
    this.padAxisY = 0;
    this.stickEdgeX = 0;
    this.stickEdgeY = 0;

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
      this.prevStickDirX = 0;
      this.prevStickDirY = 0;
      return;
    }

    const deadzone = 0.25;
    this.padAxisX = Math.abs(pad.axes[0] ?? 0) > deadzone ? (pad.axes[0] ?? 0) : 0;
    this.padAxisY = Math.abs(pad.axes[1] ?? 0) > deadzone ? (pad.axes[1] ?? 0) : 0;

    const menuThreshold = 0.55;
    const dirX: -1 | 0 | 1 =
      this.padAxisX < -menuThreshold ? -1 : this.padAxisX > menuThreshold ? 1 : 0;
    const dirY: -1 | 0 | 1 =
      this.padAxisY < -menuThreshold ? -1 : this.padAxisY > menuThreshold ? 1 : 0;
    if (dirX !== 0 && dirX !== this.prevStickDirX) this.stickEdgeX = dirX;
    if (dirY !== 0 && dirY !== this.prevStickDirY) this.stickEdgeY = dirY;
    this.prevStickDirX = dirX;
    this.prevStickDirY = dirY;

    let anyNewButton = false;
    for (let i = 0; i < pad.buttons.length; i++) {
      const pressed = Boolean(pad.buttons[i]?.pressed);
      if (pressed) {
        this.padHeld.add(i);
        if (!this.prevGamepadButtons[i]) {
          this.uiPadJustPressed.add(i);
          this.gameplayPadJustPressed.add(i);
          this.onUserGesture();
          anyNewButton = true;
        }
      }
      this.prevGamepadButtons[i] = pressed;
    }
    if (anyNewButton) {
      this.onInputTimestamp?.(performance.now());
    }
  }

  isHeld(code: string): boolean {
    return this.held.has(code);
  }

  wasPressed(code: string): boolean {
    return this.uiJustPressed.has(code);
  }

  anyKeyPressed(): boolean {
    return this.uiJustPressed.size > 0 || this.uiPadJustPressed.size > 0 || this.pointer.clicked;
  }

  capturedKey(): string | null {
    return this.lastCapturedKey;
  }

  menuUp(): boolean {
    return (
      this.wasPressed('ArrowUp') ||
      this.wasPressed('KeyW') ||
      this.uiPadJustPressed.has(12) ||
      this.stickEdgeY === -1
    );
  }

  menuDown(): boolean {
    return (
      this.wasPressed('ArrowDown') ||
      this.wasPressed('KeyS') ||
      this.uiPadJustPressed.has(13) ||
      this.stickEdgeY === 1
    );
  }

  menuLeft(): boolean {
    return (
      this.wasPressed('ArrowLeft') ||
      this.wasPressed('KeyA') ||
      this.uiPadJustPressed.has(14) ||
      this.stickEdgeX === -1
    );
  }

  menuRight(): boolean {
    return (
      this.wasPressed('ArrowRight') ||
      this.wasPressed('KeyD') ||
      this.uiPadJustPressed.has(15) ||
      this.stickEdgeX === 1
    );
  }

  menuConfirm(): boolean {
    return (
      this.wasPressed('Enter') ||
      this.wasPressed('Space') ||
      this.uiPadJustPressed.has(0)
    );
  }

  menuCancel(): boolean {
    return (
      this.wasPressed('Escape') ||
      this.wasPressed('Backspace') ||
      this.uiPadJustPressed.has(1)
    );
  }

  menuPause(): boolean {
    return (
      this.wasPressed('KeyP') ||
      this.wasPressed('Escape') ||
      this.uiPadJustPressed.has(9)
    );
  }

  sampleFighter(
    playerIndex: number,
    bindings: KeyBindings,
    isSinglePlayer: boolean
  ): { motion: PlayerIntent; combat: CombatIntent } {
    return sampleFighterInputFrame(
      playerIndex,
      bindings,
      isSinglePlayer,
      {
        held: this.held,
        justPressed: this.gameplayJustPressed,
      },
      {
        axisX: this.padAxisX,
        axisY: this.padAxisY,
        heldButtons: this.padHeld,
        justPressedButtons: this.gameplayPadJustPressed,
      }
    );
  }
}
