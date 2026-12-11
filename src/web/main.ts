import { FixedStepClock } from '../engine/core/clock.ts';
import { Match } from '../engine/core/match.ts';
import { ArenaRenderer } from './arena';
import { AudioEngine } from './audio';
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

  private cameraX = 0;
  private cameraY = 0;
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
      this.settings.gameMode
    );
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
          this.settings.gameMode
        );
        this.match.reset();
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
          this.settings.gameMode
        );
        this.match.reset();
        this.matchOverDelay = 0;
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
  }

  private updateCamera(worldScale: number): void {
    const f0 = this.match.fighters[0];
    const f1 = this.match.fighters[1];
    const f0Alive = !f0.dead;
    const f1Alive = !f1.dead;

    let focusX: number;
    let focusY: number;

    if (f0Alive && f1Alive) {
      focusX = (f0.body.x + f1.body.x) * 0.5 + 24;
      focusY = (f0.body.y + f1.body.y) * 0.5 + 32;
    } else if (f0Alive) {
      focusX = f0.body.x + 24;
      focusY = f0.body.y + 32;
    } else if (f1Alive) {
      focusX = f1.body.x + 24;
      focusY = f1.body.y + 32;
    } else {
      focusX = CONFIG.renderWidth * 0.5;
      focusY = CONFIG.renderHeight * 0.5;
    }

    // Vertical bias so floor sits cleanly in the lower third
    focusY += 40;

    const visibleW = CONFIG.renderWidth / worldScale;
    const visibleH = CONFIG.renderHeight / worldScale;
    const targetX = focusX - visibleW * 0.5;
    const targetY = focusY - visibleH * 0.5;

    this.cameraX += (targetX - this.cameraX) * 0.16;
    this.cameraY += (targetY - this.cameraY) * 0.16;

    const maxCamX = Math.max(0, CONFIG.renderWidth - visibleW);
    const maxCamY = Math.max(0, CONFIG.renderHeight - visibleH);
    this.cameraX = Math.max(0, Math.min(maxCamX, this.cameraX));
    this.cameraY = Math.max(0, Math.min(maxCamY, this.cameraY));
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.fillStyle = rgbaStr(COLORS.clear);
    ctx.fillRect(0, 0, CONFIG.renderWidth, CONFIG.renderHeight);

    const isPlaying = this.menu.state === MenuState.Play;
    const worldScale = isPlaying ? CONFIG.matchZoom : 1.0;

    if (isPlaying) {
      this.updateCamera(worldScale);
    } else {
      this.cameraX = 0;
      this.cameraY = 0;
    }

    const shakeX = this.settings.screenShake ? this.match.koShakeOffsetX : 0;
    const shakeY = this.settings.screenShake ? this.match.koShakeOffsetY : 0;

    // 1) World-space pass (Arena + Feline Fighters + Floating Damage + Hit Sparks)
    ctx.save();
    ctx.scale(worldScale, worldScale);
    ctx.translate(-(this.cameraX + shakeX), -(this.cameraY + shakeY));

    this.arenaRenderer.render(ctx, this.match.arena);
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
