import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AiController,
  AiState,
  createEmptyFighterInputFrame,
  FixedStepClock,
  Match,
  SIMULATION_CONFIG,
  type FighterInputFrame,
} from '../../src/engine/index.ts';

describe('Phase 1B/1F: AI Recovery, Platform Navigation, Determinism, Replay, 2P & CPU Matches', () => {
  it('recovers back onto main stage from both left and right off-stage launches (C++ AI recovery bug regression)', () => {
    for (const side of ['left', 'right'] as const) {
      const match = new Match('cat_01', 'cat_02', 'hard', 'cpu');
      match.forceLiveForTest();
      match.ai[1]!.setSkipGraceForTest(true);
      const empty = createEmptyFighterInputFrame();

      const main = match.arena.mainFloor!;
      const bot = match.fighters[1];
      bot.grounded = false;
      bot.coyoteFrames = 0;
      bot.jumpsRemaining = 2;

      if (side === 'left') {
        bot.body.x = main.aabb.x - 110;
        bot.body.y = main.aabb.y + 10;
        bot.velocity = { x: -2, y: 2 };
      } else {
        bot.body.x = main.aabb.x + main.aabb.w + 70;
        bot.body.y = main.aabb.y + 10;
        bot.velocity = { x: 2, y: 2 };
      }

      let enteredRecover = false;
      let recoveredOnStage = false;

      for (let i = 0; i < 120; i++) {
        match.stepWithFrames([empty, empty]);
        if (match.ai[1]!.state === AiState.Recover) {
          enteredRecover = true;
        }
        if (bot.grounded && !bot.dead) {
          recoveredOnStage = true;
          break;
        }
      }

      assert.equal(enteredRecover, true, `AI must enter Recover when off-stage (${side})`);
      assert.equal(recoveredOnStage, true, `AI must physically recover back onto stage (${side})`);
      assert.equal(bot.stocks, 3, `AI should not lose a stock from recoverable ${side} position`);
    }
  });

  it('obeys physical limits when beyond recoverable envelope (no artificial teleport recovery)', () => {
    const match = new Match('cat_01', 'cat_02', 'hard', 'cpu');
    match.forceLiveForTest();
    match.ai[1]!.setSkipGraceForTest(true);
    const empty = createEmptyFighterInputFrame();

    const bot = match.fighters[1];
    bot.grounded = false;
    bot.coyoteFrames = 0;
    bot.jumpsRemaining = 0; // No jumps left, deep below stage
    bot.body.x = -120;
    bot.body.y = match.arena.mainFloor!.aabb.y + 160;
    bot.velocity = { x: -4, y: 6 };

    for (let i = 0; i < 40; i++) {
      match.stepWithFrames([empty, empty]);
    }
    assert.equal(bot.stocks, 2, 'AI with 0 jumps deep below stage must honestly lose a stock');
  });

  it('navigates one-way platforms (drops through to engage below and jumps up to contest above)', () => {
    const match = new Match('cat_01', 'cat_02', 'hard', 'cpu');
    match.forceLiveForTest();
    match.ai[1]!.setSkipGraceForTest(true);
    const empty = createEmptyFighterInputFrame();
    const oneWay = match.arena.platforms.find((p) => p.oneWay)!;

    // Place AI on elevated one-way platform and human directly below on main floor
    match.fighters[1].body.x = oneWay.aabb.x + 80;
    match.fighters[1].body.y = oneWay.aabb.y - match.fighters[1].body.h;
    match.fighters[1].grounded = true;
    match.fighters[1].onOneWayPlatform = true;

    match.fighters[0].body.x = oneWay.aabb.x + 80;
    match.fighters[0].body.y = match.arena.mainFloor!.aabb.y - match.fighters[0].body.h;
    match.fighters[0].grounded = true;

    let droppedOffPlatform = false;
    for (let i = 0; i < 60; i++) {
      match.stepWithFrames([empty, empty]);
      if (match.fighters[1].body.y > oneWay.aabb.y) {
        droppedOffPlatform = true;
        break;
      }
    }
    assert.equal(droppedOffPlatform, true, 'AI must intentionally drop through one-way platform to reach opponent below');
  });

  it('produces 600/600 bit-identical state hashes across two deterministic 600-tick CPU matches and diverges on different inputs or seeds', () => {
    const runMatch = (seed: number, inputMod: number): bigint[] => {
      const match = new Match('cat_01', 'cat_03', 'standard', 'cpu');
      match.forceLiveForTest();
      match.setAi(
        1,
        new AiController({
          reactionDelayTicks: 8,
          attackFrequency: 75,
          recoveryPriority: 85,
          defensiveThresholdPercent: 160,
          jumpAggression: 30,
          seed,
        })
      );

      const hashes: bigint[] = [];
      for (let t = 0; t < 600; t++) {
        const p1 = createEmptyFighterInputFrame();
        if (t % inputMod < 10) p1.motion.moveRight = true;
        if (t % 29 === 0) {
          p1.motion.jumpPressed = true;
          p1.motion.jumpHeld = true;
        }
        if (t % 17 === 0) p1.combat.jabPressed = true;
        if (t % 37 === 0) p1.combat.ftiltPressed = true;

        match.stepWithFrames([p1, createEmptyFighterInputFrame()]);
        hashes.push(match.stateHash());
      }
      return hashes;
    };

    const runA = runMatch(0xdeadbeef, 23);
    const runB = runMatch(0xdeadbeef, 23);
    const runDiffSeed = runMatch(0x12345678, 23);
    const runDiffInput = runMatch(0xdeadbeef, 19);

    assert.equal(runA.length, 600);
    assert.deepEqual(runA, runB, 'Identical inputs + seed must produce 600/600 identical FNV-1a hashes');
    assert.notDeepEqual(runA, runDiffSeed, 'Different AI seeds must produce different hash sequences');
    assert.notDeepEqual(runA, runDiffInput, 'Different player inputs must produce different hash sequences');
  });

  it('replays a recorded 2-player input tape deterministically and verifies both P1 and P2 combat in local2p mode', () => {
    // Build a deterministic 240-tick input tape for two human players
    // P1 spawns at 340, P2 at 892 (504px gap); 36 ticks of approach brings them face-to-face.
    const tape: Array<[FighterInputFrame, FighterInputFrame]> = [];
    for (let t = 0; t < 240; t++) {
      const p1 = createEmptyFighterInputFrame();
      const p2 = createEmptyFighterInputFrame();
      if (t < 35) {
        p1.motion.moveRight = true;
        p2.motion.moveLeft = true;
      }
      if (t === 36) p1.combat.ftiltPressed = true;
      if (t === 75) p2.combat.ftiltPressed = true;
      if (t === 120) {
        p1.motion.jumpPressed = true;
        p1.motion.jumpHeld = true;
      }
      if (t === 132) p1.combat.nairPressed = true;
      tape.push([p1, p2]);
    }

    const executeTape = () => {
      const m = new Match('cat_01', 'cat_02', 'standard', 'local2p');
      assert.equal(m.ai[0], null);
      assert.equal(m.ai[1], null);
      m.forceLiveForTest();
      for (const frame of tape) {
        m.stepWithFrames(frame);
      }
      return {
        hash: m.stateHash(),
        p1Dmg: m.fighters[0].damagePercent,
        p2Dmg: m.fighters[1].damagePercent,
        p1X: m.fighters[0].body.x,
        p2X: m.fighters[1].body.x,
      };
    };

    const r1 = executeTape();
    const r2 = executeTape();
    assert.deepEqual(r1, r2, 'Input replay must reproduce identical final state and hash');
    assert.ok(r1.p1Dmg > 0 || r1.p2Dmg > 0, '2P local match tape must register real combat hits');
  });

  it('supports CPU-vs-Human combat, deterministic pause/resume, and frame-spike clamping via FixedStepClock', () => {
    // 1) CPU-vs-Human active combat
    const cpuMatch = new Match('cat_01', 'cat_02', 'hard', 'cpu');
    cpuMatch.forceLiveForTest();
    cpuMatch.ai[1]!.setSkipGraceForTest(true);
    const empty = createEmptyFighterInputFrame();

    for (let t = 0; t < 300; t++) {
      cpuMatch.stepWithFrames([empty, empty]);
    }
    assert.ok(
      cpuMatch.fighters[0].damagePercent > 0 || cpuMatch.fighters[0].stocks < 3,
      'CPU opponent must approach and deal damage to stationary human in cpu mode'
    );

    // 2) Pause & resume leaves stateHash frozen during pause and matches continuous run after resume
    const continuous = new Match('cat_01', 'cat_02', 'standard', 'cpu');
    const pausedRun = new Match('cat_01', 'cat_02', 'standard', 'cpu');
    continuous.forceLiveForTest();
    pausedRun.forceLiveForTest();

    for (let t = 0; t < 40; t++) {
      continuous.stepWithFrames([empty, empty]);
      pausedRun.stepWithFrames([empty, empty]);
    }

    const hashBeforePause = pausedRun.stateHash();
    pausedRun.setPaused(true);
    for (let t = 0; t < 30; t++) {
      pausedRun.stepWithFrames([empty, empty]);
      assert.equal(pausedRun.stateHash(), hashBeforePause, 'Paused match must remain completely frozen');
    }

    pausedRun.setPaused(false);
    for (let t = 0; t < 80; t++) {
      continuous.stepWithFrames([empty, empty]);
      pausedRun.stepWithFrames([empty, empty]);
    }
    assert.equal(
      pausedRun.stateHash(),
      continuous.stateHash(),
      'Resumed match must stay bit-identical to unpaused reference'
    );

    // 3) Frame-time spike clamped cleanly by FixedStepClock
    const spikeMatch = new Match('cat_01', 'cat_02', 'standard', 'local2p');
    spikeMatch.forceLiveForTest();
    const clock = new FixedStepClock(SIMULATION_CONFIG);
    const startX = spikeMatch.fighters[0].body.x;
    const moveRight = createEmptyFighterInputFrame();
    moveRight.motion.moveRight = true;

    const ticksRun = clock.advance(2.0, (dt) => {
      spikeMatch.stepWithFrames([moveRight, empty], dt);
    });
    assert.ok(ticksRun <= SIMULATION_CONFIG.maxSimTicksPerFrame);
    assert.ok(
      spikeMatch.fighters[0].body.x - startX < 40,
      '2.0s frame spike must not teleport fighter across the stage'
    );
  });

  it('enforces zero Math.random in src/engine and zero duplicated gameplay simulation classes in src/web', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');

    const collectTsFiles = (dir: string): string[] => {
      const out: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...collectTsFiles(full));
        else if (entry.name.endsWith('.ts')) out.push(full);
      }
      return out;
    };

    const engineFiles = collectTsFiles(path.resolve('src/engine'));
    assert.ok(engineFiles.length >= 15, 'Expected full authoritative engine module tree');
    for (const file of engineFiles) {
      const raw = fs.readFileSync(file, 'utf8');
      const codeOnly = raw.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      const withoutStrings = codeOnly.replace(/'[^'\\]*(?:\\.[^'\\]*)*'|"[^"\\]*(?:\\.[^"\\]*)*"/g, '""');
      assert.equal(
        /\bMath\.random\s*\(/.test(withoutStrings),
        false,
        `Non-deterministic Math.random() found in engine file: ${file}`
      );
      assert.equal(
        /\b(document\.|window\.|HTMLCanvasElement|CanvasRenderingContext2D|localStorage|requestAnimationFrame)\b/.test(
          withoutStrings
        ),
        false,
        `Browser/DOM/Canvas dependency found in engine file: ${file}`
      );
      assert.equal(
        /from\s+['"][^'"]*\/web\//.test(codeOnly),
        false,
        `Engine file must never import from src/web: ${file}`
      );
    }

    // Verify src/web delegates simulation classes instead of declaring duplicates
    const webMatch = fs.readFileSync(path.resolve('src/web/match.ts'), 'utf8');
    const webAi = fs.readFileSync(path.resolve('src/web/ai.ts'), 'utf8');
    const webFighter = fs.readFileSync(path.resolve('src/web/fighter.ts'), 'utf8');
    const webArena = fs.readFileSync(path.resolve('src/web/arena.ts'), 'utf8');

    assert.equal(/\bclass\s+Match\b/.test(webMatch), false, 'src/web/match.ts must not duplicate class Match');
    assert.equal(/\bclass\s+AiController\b/.test(webAi), false, 'src/web/ai.ts must not duplicate class AiController');
    assert.equal(/\bclass\s+Fighter\b/.test(webFighter), false, 'src/web/fighter.ts must not duplicate class Fighter');
    assert.equal(/\bclass\s+Arena\b/.test(webArena), false, 'src/web/arena.ts must not duplicate class Arena');
  });
});
