import { AiController } from '../engine/ai/aiController.ts';
import { FixedStepClock } from '../engine/core/clock.ts';
import { Match } from '../engine/core/match.ts';
import { ArenaRenderer } from './arena';
import { AudioEngine } from './audio';
import { DynamicCamera } from './camera';
import { COLORS, CONFIG, rgbaStr } from './config';
import { renderFighter } from './fighter';
import { Hud } from './hud';
import { InputManager } from './input';
import { Menu, MenuAction, MenuState } from './menu';
import {
  drawPerfOverlay,
  ISOLATION_DESCRIPTIONS,
  ISOLATION_MODES,
  type IsolationMode,
  type PerfSnapshot,
  PerformanceMonitor,
} from './perfDiagnostics';
import { loadSettings, saveSettings } from './settings';
import { spriteBank } from './sprites';
import { type ArenaId, MatchPhase, SfxId } from './types';

const CLEAR_COLOR = rgbaStr(COLORS.clear);
let activeAppLoops = 0;

interface DiagReportRow {
  mode: IsolationMode;
  description: string;
  samples: number;
  renderFps: number;
  rafHz: number;
  avgFrameMs: number;
  medianFrameMs: number;
  p95FrameMs: number;
  p99FrameMs: number;
  maxFrameMs: number;
  stdDevMs: number;
  jsCallbackMs: number;
  outsideGapMs: number;
  arenaDrawMs: number;
  fighterDrawMs: number;
  simRateHz: number;
  clampedFrames: number;
  skippedTicks: number;
}

class EmberClashApp {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private allowHidpi = false;
  private settings = loadSettings();
  private audio = new AudioEngine();
  private input: InputManager;
  private menu = new Menu();
  private match: Match;
  private arenaRenderer = new ArenaRenderer();
  private camera: DynamicCamera;
  private perf: PerformanceMonitor;

  private clock = new FixedStepClock({
    ...CONFIG,
    vsyncSnapToleranceSeconds: 0.0012,
  });
  private lastTimestamp = 0;
  private lastCallbackEndMs = 0;
  private matchOverDelay = 0;

  private rafId: number | null = null;
  private loopRunning = false;

  // Per-frame temporary stage timers (zero allocation)
  private stageCamMs = 0;
  private stageArenaMs = 0;
  private stageFighterMs = 0;
  private stageHudMs = 0;
  private stageMenuDrawMs = 0;

  // Optional browser isolation suite runner state
  private suiteTimer: number | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = ctx;

    const search =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    this.allowHidpi = search?.get('hidpi') === '1';
    this.syncCanvasBackingScale();

    const perfParam = search?.get('perf') === '1';
    const rawIso = (search?.get('iso') ?? 'normal').toUpperCase();
    const initialIso: IsolationMode =
      ISOLATION_MODES.includes(rawIso as IsolationMode)
        ? (rawIso as IsolationMode)
        : 'normal';

    this.perf = new PerformanceMonitor(perfParam || initialIso === 'H');
    this.perf.isolationMode = initialIso;

    spriteBank.preloadAll();
    this.audio.applySettings(this.settings);
    this.input = new InputManager(
      canvas,
      () => this.audio.unlock(),
      (tsMs) => this.perf.recordInputEvent(tsMs)
    );

    this.match = new Match(
      this.settings.p1Fighter,
      this.settings.p2Fighter,
      this.settings.aiDifficulty,
      this.settings.gameMode,
      { arenaId: this.settings.arenaId }
    );
    this.camera = new DynamicCamera(this.match.arena.world);
    this.camera.snapTo({
      fighters: this.match.fighters,
      bounds: this.match.arena.cameraBounds,
      world: this.match.arena.world,
      activeMatch: false,
    });

    if (initialIso === 'F' || initialIso === 'G' || initialIso === 'H') {
      this.startActiveBenchmarkMatch();
    }

    this.bindVisibilityListeners();
    this.installDiagApi();

    if (search?.get('autorun') === 'iso') {
      const secParam = Number(search.get('sec') ?? '20');
      const sec = Number.isFinite(secParam) && secParam >= 1 && secParam <= 120 ? secParam : 20;
      void this.runIsolationSuite(sec);
    }
  }

  private bindVisibilityListeners(): void {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityOrFocus);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', this.handleVisibilityOrFocus);
      window.addEventListener('blur', this.handleVisibilityOrFocus);
    }
  }

  private handleVisibilityOrFocus = (): void => {
    const visible = typeof document === 'undefined' ? true : document.visibilityState === 'visible';
    const focused = typeof document === 'undefined' ? true : document.hasFocus();
    this.perf.recordVisibilityChange(visible, focused);
  };

  private syncCanvasBackingScale(): void {
    // Keep 1:1 logical 1280x720 backing store by default (921,600 px) so Retina/200% DPI
    // displays do not pay a 4x fill-rate penalty for crisp pixelated Canvas 2D art.
    const rawDpr =
      this.allowHidpi && typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const nextDpr = Math.max(1, Math.min(1.5, rawDpr));
    const targetW = Math.round(CONFIG.renderWidth * nextDpr);
    const targetH = Math.round(CONFIG.renderHeight * nextDpr);
    if (this.dpr !== nextDpr || this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.dpr = nextDpr;
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
  }

  start(): void {
    if (this.loopRunning) return;
    this.loopRunning = true;
    activeAppLoops += 1;
    this.perf.activeLoopCount = activeAppLoops;
    this.lastTimestamp = performance.now();
    this.lastCallbackEndMs = 0;
    this.rafId = requestAnimationFrame(this.loop);
  }

  stop(): void {
    if (!this.loopRunning) return;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.suiteTimer !== null) {
      window.clearTimeout(this.suiteTimer);
      this.suiteTimer = null;
    }
    this.loopRunning = false;
    activeAppLoops = Math.max(0, activeAppLoops - 1);
    this.perf.activeLoopCount = activeAppLoops;
  }

  startActiveBenchmarkMatch(arenaId?: ArenaId): void {
    if (arenaId) {
      this.settings.arenaId = arenaId;
    }
    this.match.configure(
      this.settings.p1Fighter,
      this.settings.p2Fighter,
      this.settings.aiDifficulty,
      this.settings.gameMode,
      this.settings.arenaId
    );
    this.match.reset();
    this.match.forceLiveForTest();
    this.camera.snapTo({
      fighters: this.match.fighters,
      bounds: this.match.arena.cameraBounds,
      world: this.match.arena.world,
      activeMatch: true,
    });
    this.matchOverDelay = 0;
    this.menu.enterPlay();
  }

  setIsolationMode(mode: IsolationMode, autoStartMatch = true): void {
    this.perf.isolationMode = mode;
    if (mode === 'H') {
      this.perf.enabled = true;
    } else if (mode !== 'normal') {
      this.perf.enabled = false;
    }
    if (autoStartMatch && (mode === 'F' || mode === 'G' || mode === 'H')) {
      this.startActiveBenchmarkMatch();
    }
    this.perf.reset();
  }

  async runIsolationSuite(secondsPerMode = 20): Promise<DiagReportRow[]> {
    const modesToTest: IsolationMode[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    const results: DiagReportRow[] = [];

    for (const mode of modesToTest) {
      this.setIsolationMode(mode, true);
      await new Promise<void>((resolve) => {
        this.suiteTimer = window.setTimeout(resolve, secondsPerMode * 1000);
      });
      const snap = this.perf.snapshot();
      results.push({
        mode,
        description: ISOLATION_DESCRIPTIONS[mode],
        samples: snap.frameStats.sampleCount,
        renderFps: Number(snap.frameStats.renderFps.toFixed(1)),
        rafHz: Number(snap.frameStats.rafCallbackHz.toFixed(1)),
        avgFrameMs: Number(snap.frameStats.avgFrameMs.toFixed(2)),
        medianFrameMs: Number(snap.frameStats.medianFrameMs.toFixed(2)),
        p95FrameMs: Number(snap.frameStats.p95FrameMs.toFixed(2)),
        p99FrameMs: Number(snap.frameStats.p99FrameMs.toFixed(2)),
        maxFrameMs: Number(snap.frameStats.maxFrameMs.toFixed(2)),
        stdDevMs: Number(snap.frameStats.stdDevMs.toFixed(2)),
        jsCallbackMs: Number(snap.stages.totalCallbackMs.toFixed(2)),
        outsideGapMs: Number(snap.stages.outsideCallbackGapMs.toFixed(2)),
        arenaDrawMs: Number(snap.stages.arenaDrawMs.toFixed(2)),
        fighterDrawMs: Number(snap.stages.fighterDrawMs.toFixed(2)),
        simRateHz: Number(snap.simTicksPerSecond.toFixed(1)),
        clampedFrames: snap.clampedFrames,
        skippedTicks: snap.skippedSimTicks,
      });
    }

    this.setIsolationMode('normal', false);
    this.perf.enabled = true;
    if (typeof window !== 'undefined') {
      (window as unknown as { __EMBER_ISO_REPORT__?: DiagReportRow[] }).__EMBER_ISO_REPORT__ =
        results;
      console.table(results);
    }
    return results;
  }

  private installDiagApi(): void {
    if (typeof window === 'undefined') return;
    (window as unknown as Record<string, unknown>).__EMBER_DIAG__ = {
      setMode: (mode: IsolationMode, autoPlay = true) => this.setIsolationMode(mode, autoPlay),
      getSnapshot: (): PerfSnapshot => this.perf.snapshot(),
      resetStats: () => this.perf.reset(),
      startBenchmarkMatch: (arenaId?: ArenaId) => this.startActiveBenchmarkMatch(arenaId),
      runIsolationSuite: (secondsPerMode = 20) => this.runIsolationSuite(secondsPerMode),
      getActiveLoopCount: () => activeAppLoops,
    };
  }

  private loop = (rafTimestamp: number): void => {
    if (!this.loopRunning) return;

    const callbackStartMs = performance.now();
    const outsideGapMs =
      this.lastCallbackEndMs > 0 ? Math.max(0, callbackStartMs - this.lastCallbackEndMs) : 0;

    const frameDeltaMs =
      this.lastTimestamp > 0 ? Math.max(0, rafTimestamp - this.lastTimestamp) : 0;
    const rawDt = frameDeltaMs / 1000;
    this.lastTimestamp = rafTimestamp;

    const mode = this.perf.isolationMode;

    // Mode A: Pure empty rAF callback to isolate browser compositor / VSync cadence
    if (mode === 'A') {
      const endMs = performance.now();
      this.lastCallbackEndMs = endMs;
      this.perf.recordFrame({
        frameDeltaMs,
        simTicks: 0,
        workMs: 0,
        renderMs: 0,
        alpha: 1,
        wasClamped: false,
        droppedAccumulator: false,
        renderDoneMs: endMs,
        outsideCallbackGapMs: outsideGapMs,
        totalCallbackMs: endMs - callbackStartMs,
        isGameplayActive: false,
      });
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }

    this.syncCanvasBackingScale();

    // 1) Input Polling Stage
    const tIn0 = performance.now();
    this.input.beginRenderFrame();
    this.perf.markInputPolled(performance.now());

    if (this.input.wasPressed('F3') || this.input.wasPressed('Backquote')) {
      if (this.input.isHeld('ShiftLeft') || this.input.isHeld('ShiftRight')) {
        this.perf.reset();
      } else {
        this.perf.toggle();
      }
    }
    if (this.perf.enabled && this.input.wasPressed('F4')) {
      const idx = ISOLATION_MODES.indexOf(this.perf.isolationMode);
      const next = ISOLATION_MODES[(idx + 1) % ISOLATION_MODES.length];
      this.setIsolationMode(next, true);
    }

    if (mode === 'normal' || mode === 'F' || mode === 'G' || mode === 'H') {
      if (this.menu.state === MenuState.Play && this.input.menuPause()) {
        this.audio.play(SfxId.Pause);
        this.menu.openPause();
      }
    }
    const tIn1 = performance.now();
    const inputPollMs = tIn1 - tIn0;

    // 2) Menu Update Stage
    const tMenu0 = performance.now();
    this.menu.update(
      this.input,
      this.settings,
      this.audio,
      Math.min(rawDt, CONFIG.maxDeltaSeconds)
    );
    this.handleMenuActions();
    const tMenu1 = performance.now();
    const menuUpdateMs = tMenu1 - tMenu0;

    const isRenderOnlyMode = mode === 'B' || mode === 'C' || mode === 'D' || mode === 'E';
    const isGameplayActive = !isRenderOnlyMode && !this.menu.blocksSimulation();
    this.perf.clearPendingInputIfPaused(isGameplayActive);

    // 3 & 4) Simulation & Camera Fixed-Step Stage
    let simTicksThisFrame = 0;
    this.stageCamMs = 0;
    let simTotalMs = 0;
    let particleUpdateMs = 0;

    if (!isRenderOnlyMode) {
      const blocked = this.menu.blocksSimulation();
      this.match.setPaused(blocked);

      const tSim0 = performance.now();
      this.clock.advance(rawDt, (fixedDt) => {
        if (simTicksThisFrame === 0) {
          this.perf.markInputConsumedInTick(performance.now());
        }
        this.tick(fixedDt, mode === 'F');
        if (simTicksThisFrame === 0) {
          this.input.consumeGameplayEdges();
        }
        simTicksThisFrame += 1;
      });
      simTotalMs = performance.now() - tSim0;

      // 5) Particle / Visual Drift Update Stage
      const tPart0 = performance.now();
      this.arenaRenderer.tickVisuals(Math.min(rawDt, CONFIG.maxDeltaSeconds));
      particleUpdateMs = performance.now() - tPart0;
    } else if (mode === 'E') {
      const tPart0 = performance.now();
      this.arenaRenderer.tickVisuals(Math.min(rawDt, CONFIG.maxDeltaSeconds));
      particleUpdateMs = performance.now() - tPart0;
    }

    const simStepMs = Math.max(0, simTotalMs - this.stageCamMs);
    const workMs = inputPollMs + menuUpdateMs + simTotalMs + particleUpdateMs;

    // Use direct latest step (alpha = 1) on locked 60 Hz for minimum latency,
    // and sub-frame fractional interpolation on >60 Hz / variable cadence displays.
    const renderAlpha = this.clock.isVsyncLocked60Hz ? 1 : this.clock.interpolationAlpha;

    // 6-9) Canvas Render Passes
    this.stageArenaMs = 0;
    this.stageFighterMs = 0;
    this.stageHudMs = 0;
    this.stageMenuDrawMs = 0;

    const renderStartMs = performance.now();
    this.render(renderAlpha, mode);
    const renderEndMs = performance.now();

    // 10) Perf Overlay Pass (only when enabled)
    let perfOverlayMs = 0;
    if (this.perf.enabled) {
      const tOvl0 = performance.now();
      this.ctx.save();
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      drawPerfOverlay(this.ctx, this.perf);
      this.ctx.restore();
      perfOverlayMs = performance.now() - tOvl0;
    }

    this.input.consumeUiEdges();
    const callbackEndMs = performance.now();
    this.lastCallbackEndMs = callbackEndMs;

    this.perf.recordFrame({
      frameDeltaMs,
      simTicks: simTicksThisFrame,
      workMs,
      renderMs: renderEndMs - renderStartMs,
      alpha: renderAlpha,
      wasClamped: this.clock.wasLastDeltaClamped,
      droppedAccumulator: this.clock.droppedAccumulatorOnLastAdvance,
      droppedSimMs: this.clock.droppedSimulationSecondsOnLastAdvance * 1000,
      skippedSimTicks: this.clock.skippedSimTicksOnLastAdvance,
      pendingBacklogMs: this.clock.pendingAccumulator * 1000,
      vsyncSnapped: this.clock.vsyncSnappedOnLastAdvance,
      renderDoneMs: renderEndMs,
      outsideCallbackGapMs: outsideGapMs,
      totalCallbackMs: callbackEndMs - callbackStartMs,
      inputPollMs,
      menuUpdateMs,
      simStepMs,
      cameraUpdateMs: this.stageCamMs,
      particleUpdateMs,
      arenaDrawMs: this.stageArenaMs,
      fighterDrawMs: this.stageFighterMs,
      hudDrawMs: this.stageHudMs,
      menuDrawMs: this.stageMenuDrawMs,
      perfOverlayMs,
      isGameplayActive,
    });

    this.rafId = requestAnimationFrame(this.loop);
  };

  private handleMenuActions(): void {
    const action = this.menu.consumeAction();
    switch (action) {
      case MenuAction.StartMatch:
      case MenuAction.RestartMatch:
        saveSettings(this.settings);
        this.audio.applySettings(this.settings);
        this.match.configure(
          this.settings.p1Fighter,
          this.settings.p2Fighter,
          this.settings.aiDifficulty,
          this.settings.gameMode,
          this.settings.arenaId
        );
        this.match.reset();
        this.camera.snapTo({
          fighters: this.match.fighters,
          bounds: this.match.arena.cameraBounds,
          world: this.match.arena.world,
          activeMatch: true,
        });
        this.matchOverDelay = 0;
        this.menu.enterPlay();
        break;
      case MenuAction.ResumeMatch:
        this.menu.enterPlay();
        break;
      case MenuAction.ReturnToMain:
        this.match.configure(
          this.settings.p1Fighter,
          this.settings.p2Fighter,
          this.settings.aiDifficulty,
          this.settings.gameMode,
          this.settings.arenaId
        );
        this.match.reset();
        this.matchOverDelay = 0;
        break;
      case MenuAction.PreviewArena:
        saveSettings(this.settings);
        this.match.configure(
          this.settings.p1Fighter,
          this.settings.p2Fighter,
          this.settings.aiDifficulty,
          this.settings.gameMode,
          this.settings.arenaId
        );
        this.match.reset();
        break;
      case MenuAction.SaveSettings:
        saveSettings(this.settings);
        this.audio.applySettings(this.settings);
        break;
      case MenuAction.None:
        break;
    }
  }

  private tick(dt: number, disableAi = false): void {
    const blocked = this.menu.blocksSimulation();
    this.match.setPaused(blocked);

    if (!blocked) {
      // Mode F disables CPU AI without altering normal gameplay settings
      if (disableAi && this.match.ai[1] !== null) {
        this.match.setAi(1, null);
      } else if (!disableAi && this.settings.gameMode === 'cpu' && this.match.ai[1] === null) {
        this.match.setAi(1, new AiController(this.settings.aiDifficulty));
      }

      const isSinglePlayer = !disableAi && this.settings.gameMode === 'cpu';
      this.match.update(
        (playerIdx) =>
          this.input.sampleFighter(
            playerIdx,
            playerIdx === 0 ? this.settings.p1Bindings : this.settings.p2Bindings,
            isSinglePlayer
          ),
        dt,
        {
          onSfx: (id) => this.audio.play(id),
        }
      );

      if (this.match.phase === MatchPhase.MatchOver) {
        this.matchOverDelay += dt;
        const quickRematch = this.input.wasPressed('KeyR');
        if (this.matchOverDelay >= 2.2 || quickRematch) {
          if (quickRematch) {
            this.audio.play(SfxId.Rematch);
            this.match.reset();
            this.matchOverDelay = 0;
          } else {
            this.menu.openRematch();
          }
        }
      }
    }

    const tCam0 = performance.now();
    this.camera.update({
      fighters: this.match.fighters,
      bounds: this.match.arena.cameraBounds,
      world: this.match.arena.world,
      activeMatch: this.menu.state === MenuState.Play,
      dt,
    });
    this.stageCamMs += performance.now() - tCam0;
  }

  private render(alpha: number, mode: IsolationMode): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = CLEAR_COLOR;
    ctx.fillRect(0, 0, CONFIG.renderWidth, CONFIG.renderHeight);

    // Mode B: Canvas clear only
    if (mode === 'B') {
      return;
    }

    const isPlaying = this.menu.state === MenuState.Play;
    const cam = this.camera.getInterpolatedView(alpha);
    const shakeX = this.settings.screenShake ? this.match.koShakeOffsetX : 0;
    const shakeY = this.settings.screenShake ? this.match.koShakeOffsetY : 0;

    // 1) World-space pass
    ctx.save();
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-(cam.x + shakeX), -(cam.y + shakeY));

    const tArena0 = performance.now();
    if (mode === 'C') {
      this.arenaRenderer.render(ctx, this.match.arena, cam, { backgroundOnly: true });
      this.stageArenaMs = performance.now() - tArena0;
      ctx.restore();
      return;
    }
    if (mode === 'D') {
      this.arenaRenderer.render(ctx, this.match.arena, cam, { skipParticles: true });
      this.stageArenaMs = performance.now() - tArena0;
      ctx.restore();
      return;
    }

    this.arenaRenderer.render(ctx, this.match.arena, cam);
    this.stageArenaMs = performance.now() - tArena0;

    // Mode E: Full arena rendering without fighters
    if (mode === 'E') {
      ctx.restore();
      return;
    }

    const tFighter0 = performance.now();
    renderFighter(ctx, this.match.fighters[0], this.settings.colorBlindPalette, alpha);
    renderFighter(ctx, this.match.fighters[1], this.settings.colorBlindPalette, alpha);
    Hud.drawWorldOverlays(ctx, this.match, this.settings.colorBlindPalette, alpha);
    this.stageFighterMs = performance.now() - tFighter0;
    ctx.restore();

    // 2) Screen-space HUD pass
    if (isPlaying || this.menu.state === MenuState.Paused || this.menu.state === MenuState.Rematch) {
      const tHud0 = performance.now();
      Hud.drawScreenHud(
        ctx,
        this.match,
        this.settings.colorBlindPalette,
        mode !== 'F' && this.settings.gameMode === 'cpu'
      );
      this.stageHudMs = performance.now() - tHud0;
    }

    // 3) Menu overlay pass
    if (this.menu.state !== MenuState.Play) {
      const tMenuDraw0 = performance.now();
      this.menu.render(ctx, this.settings, this.audio);
      this.stageMenuDrawMs = performance.now() - tMenuDraw0;
    }
  }
}

const showBootError = (detail: string): void => {
  const win = window as unknown as { __EMBER_SHOW_BOOT_ERROR__?: (msg: string) => void };
  if (typeof win.__EMBER_SHOW_BOOT_ERROR__ === 'function') {
    win.__EMBER_SHOW_BOOT_ERROR__(detail);
  }
};

const canvas = document.getElementById('ember-canvas') as HTMLCanvasElement | null;
if (!canvas) {
  const msg = 'Canvas element "#ember-canvas" was not found in the document.';
  console.error(msg);
  showBootError(msg);
} else {
  try {
    const existing = (window as unknown as { __EMBER_APP__?: EmberClashApp }).__EMBER_APP__;
    if (existing) {
      existing.stop();
    }
    const app = new EmberClashApp(canvas);
    (window as unknown as { __EMBER_APP__?: EmberClashApp }).__EMBER_APP__ = app;
    app.start();
    canvas.focus();
  } catch (err) {
    const msg = err instanceof Error ? err.stack || err.message : String(err);
    console.error('Failed to initialize Ember Clash:', err);
    showBootError(msg);
  }
}
