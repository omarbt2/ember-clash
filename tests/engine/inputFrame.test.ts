import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  DEFAULT_P1_BINDINGS,
  DEFAULT_P2_BINDINGS,
  HeadlessKeyboardTracker,
  sampleFighterInputFrame,
  SUBSYSTEM_MIGRATION_MAP,
} from '../../src/engine/index.ts';

describe('Input frame consistency and headless engine boundary invariants', () => {
  it('keeps default P1 and P2 key bindings completely disjoint', () => {
    const p1Codes = new Set(Object.values(DEFAULT_P1_BINDINGS));
    const p2Codes = new Set(Object.values(DEFAULT_P2_BINDINGS));

    assert.equal(p1Codes.size, 7);
    assert.equal(p2Codes.size, 7);
    for (const code of p1Codes) {
      assert.equal(p2Codes.has(code), false, `Binding collision on ${code}`);
    }
  });

  it('fires edge-triggered presses on exactly one frame and ignores repeats', () => {
    const kb = new HeadlessKeyboardTracker();
    kb.keyDown('KeyJ', false);
    const f1 = kb.beginFrame();
    assert.equal(f1.held.has('KeyJ'), true);
    assert.equal(f1.justPressed.has('KeyJ'), true);

    // Held on next frame with repeat keydown -> no second edge
    kb.keyDown('KeyJ', true);
    const f2 = kb.beginFrame();
    assert.equal(f2.held.has('KeyJ'), true);
    assert.equal(f2.justPressed.has('KeyJ'), false);

    // Release and press again -> fresh edge
    kb.keyUp('KeyJ');
    const f3 = kb.beginFrame();
    assert.equal(f3.held.has('KeyJ'), false);
    assert.equal(f3.justPressed.has('KeyJ'), false);

    kb.keyDown('KeyJ', false);
    const f4 = kb.beginFrame();
    assert.equal(f4.justPressed.has('KeyJ'), true);
  });

  it('isolates P2 arrow keys in local2p mode while allowing P1 arrow convenience in cpu mode', () => {
    const kb = new HeadlessKeyboardTracker();
    kb.keyDown('ArrowRight', false);
    kb.keyDown('ArrowUp', false);
    const frame = kb.beginFrame();

    const p1Cpu = sampleFighterInputFrame(0, DEFAULT_P1_BINDINGS, true, frame);
    assert.equal(p1Cpu.motion.moveRight, true);
    assert.equal(p1Cpu.motion.jumpPressed, true);

    const p1Local2p = sampleFighterInputFrame(0, DEFAULT_P1_BINDINGS, false, frame);
    assert.equal(p1Local2p.motion.moveRight, false);
    assert.equal(p1Local2p.motion.jumpPressed, false);

    const p2Local2p = sampleFighterInputFrame(1, DEFAULT_P2_BINDINGS, false, frame);
    assert.equal(p2Local2p.motion.moveRight, true);
    assert.equal(p2Local2p.motion.jumpPressed, true);
  });

  it('enforces gamepad deadzones and button mappings cleanly for P1', () => {
    const emptyKb = new HeadlessKeyboardTracker().beginFrame();

    const withinDeadzone = sampleFighterInputFrame(0, DEFAULT_P1_BINDINGS, true, emptyKb, {
      axisX: 0.2,
      axisY: 0.3,
      heldButtons: new Set(),
      justPressedButtons: new Set(),
    });
    assert.equal(withinDeadzone.motion.moveLeft, false);
    assert.equal(withinDeadzone.motion.moveRight, false);
    assert.equal(withinDeadzone.motion.fastFallHeld, false);

    const activePad = sampleFighterInputFrame(0, DEFAULT_P1_BINDINGS, true, emptyKb, {
      axisX: -0.8,
      axisY: 0.6,
      heldButtons: new Set(),
      justPressedButtons: new Set([0, 2]),
    });
    assert.equal(activePad.motion.moveLeft, true);
    assert.equal(activePad.motion.fastFallHeld, true);
    assert.equal(activePad.motion.jumpPressed, true);
    assert.equal(activePad.combat.jabPressed, true);
  });

  it('verifies src/engine/ contains zero DOM, Canvas, window, document, or image asset imports', () => {
    const engineRoot = path.resolve(process.cwd(), 'src', 'engine');
    const files: string[] = [];

    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.isFile() && entry.name.endsWith('.ts')) files.push(full);
      }
    };
    walk(engineRoot);

    assert.ok(files.length >= 10, 'Expected headless engine modules to exist');
    const forbidden = /\b(window|document|HTMLCanvasElement|CanvasRenderingContext2D|localStorage|requestAnimationFrame)\b|\.(jpg|jpeg|png|webp)['"]/;

    for (const file of files) {
      // migrationMap.ts documents architecture notes as string literals, skip prose check there
      if (file.endsWith('migrationMap.ts')) continue;
      const content = fs.readFileSync(file, 'utf8');
      assert.equal(
        forbidden.test(content),
        false,
        `Headless boundary violated in ${path.relative(process.cwd(), file)}`
      );
    }

    assert.ok(SUBSYSTEM_MIGRATION_MAP.length >= 8);
  });
});
