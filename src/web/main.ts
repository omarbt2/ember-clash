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
import { loadSettings, saveSettings } from './settings';
import { spriteBank } from './sprites';
import { MatchPhase, SfxId } from './types';

class EmberClashApp {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private settings = loadSettings();
  private audio = new AudioEngine();
  private input: InputManager;
  private menu = new Menu();
  private match: Match;
  private arenaRenderer = new ArenaRenderer();
  private camera: DynamicCamera;

  private clock = new FixedStepClock(CONFIG);
  private lastTimestamp = 0;
  private matchOverDelay = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.canvas.width = CONFIG.renderWidth;
    this.canvas.height = CONFIG.renderHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = ctx;

    spriteBank.preloadAll();
    this.audio.applySettings(this.settings);
    this.input = new InputManager(canvas, () => this.audio.unlock());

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
  }

  start(): void {
    this.lastTimestamp = performance.now();
    requestAnimationFrame(this.loop);
  }

  private loop = (now: number): void => {
    const rawDt = Math.max(0, (now - this.lastTimestamp) / 1000);
    this.lastTimestamp = now;
    this.clock.advance(rawDt, (fixedDt) => this.tick(fixedDt));

    this.render();
    requestAnimationFrame(this.loop);
  };

  private tick(dt: number): void {
    this.input.beginFrame();

    // Pause trigger during active play
    if (this.menu.state === MenuState.Play && this.input.menuPause()) {
      this.audio.play(SfxId.Pause);
      this.menu.openPause();
    }

    // Update menu
    this.menu.update(this.input, this.settings, this.audio);

    // Handle menu actions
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

    // Visual background particles always drift smoothly (decoupled from simulation)
    this.arenaRenderer.tickVisuals();

    // Sync engine pause state with menu blocking
    const blocked = this.menu.blocksSimulation();
    this.match.setPaused(blocked);

    // Step authoritative engine simulation only when not paused by menu
    if (!blocked) {
      const isSinglePlayer = this.settings.gameMode === 'cpu';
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

      // Transition into Rematch menu smoothly after KO banner has displayed
      if (this.match.phase === MatchPhase.MatchOver) {
        this.matchOverDelay += dt;
        if (this.matchOverDelay >= 2.2 || this.input.wasPressed('KeyR')) {
          if (this.input.wasPressed('KeyR')) {
            this.audio.play(SfxId.Rematch);
            this.match.reset();
            this.matchOverDelay = 0;
          } else {
            this.menu.openRematch();
          }
        }
      }
    }

    // Update dynamic camera smoothly at fixed 60 Hz (never mutates engine state)
    this.camera.update({
      fighters: this.match.fighters,
      bounds: this.match.arena.cameraBounds,
      world: this.match.arena.world,
      activeMatch: this.menu.state === MenuState.Play,
      dt,
    });
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.fillStyle = rgbaStr(COLORS.clear);
    ctx.fillRect(0, 0, CONFIG.renderWidth, CONFIG.renderHeight);

    const isPlaying = this.menu.state === MenuState.Play;
    const cam = this.camera.state;
    const shakeX = this.settings.screenShake ? this.match.koShakeOffsetX : 0;
    const shakeY = this.settings.screenShake ? this.match.koShakeOffsetY : 0;

    // 1) World-space pass (Dynamic Camera + Arena + Feline Fighters + Floating Damage + Hit Sparks)
    ctx.save();
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-(cam.x + shakeX), -(cam.y + shakeY));

    this.arenaRenderer.render(ctx, this.match.arena, cam);
    renderFighter(ctx, this.match.fighters[0], this.settings.colorBlindPalette);
    renderFighter(ctx, this.match.fighters[1], this.settings.colorBlindPalette);
    Hud.drawWorldOverlays(ctx, this.match, this.settings.colorBlindPalette);
    ctx.restore();

    // 2) Screen-space HUD pass (always crisp 1:1 logical resolution)
    if (isPlaying || this.menu.state === MenuState.Paused || this.menu.state === MenuState.Rematch) {
      Hud.drawScreenHud(
        ctx,
        this.match,
        this.settings.colorBlindPalette,
        this.settings.gameMode === 'cpu'
      );
    }

    // 3) Menu overlay pass
    if (this.menu.state !== MenuState.Play) {
      this.menu.render(ctx, this.settings, this.audio);
    }
  }
}

const canvas = document.getElementById('ember-canvas') as HTMLCanvasElement | null;
if (canvas) {
  const app = new EmberClashApp(canvas);
  app.start();
}
