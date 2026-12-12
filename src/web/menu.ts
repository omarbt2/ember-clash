import { arenaRegistry } from '../engine/index.ts';
import { renderArenaThumbnail } from './arena';
import {
  getArenaSelectList,
  resolveArenaSelectIndex,
  stepArenaSelect,
} from './arenaSelectState';
import {
  COLORS,
  CONFIG,
  createDefaultSettings,
  FIGHTER_ROSTER,
  getFighterProfile,
  rgbaStr,
} from './config';
import { formatKeyCode, InputManager } from './input';
import { spriteBank } from './sprites';
import { ArenaId, DifficultyName, FighterId, KeyBindings, Settings, SfxId } from './types';
import type { AudioEngine } from './audio';

export enum MenuState {
  Main = 0,
  FighterSelect = 1,
  Play = 2,
  Paused = 3,
  Rematch = 4,
  Settings = 5,
  Controls = 6,
  RemapCapture = 7,
  ArenaSelect = 8,
}

export enum MenuAction {
  None = 0,
  StartMatch = 1,
  RestartMatch = 2,
  ResumeMatch = 3,
  ReturnToMain = 4,
  SaveSettings = 5,
  PreviewArena = 6,
}

interface ClickRegion {
  x: number;
  y: number;
  w: number;
  h: number;
  onClick: () => void;
  hoverId?: string;
}

const BIND_KEYS: Array<{ key: keyof KeyBindings; label: string }> = [
  { key: 'moveLeft', label: 'MOVE LEFT' },
  { key: 'moveRight', label: 'MOVE RIGHT' },
  { key: 'jump', label: 'JUMP' },
  { key: 'fastFall', label: 'FAST FALL' },
  { key: 'jab', label: 'JAB' },
  { key: 'ftilt', label: 'FORWARD TILT' },
  { key: 'nair', label: 'NEUTRAL AIR' },
];

export class Menu {
  state: MenuState = MenuState.Main;
  selectedIndex = 0;
  private returnState: MenuState = MenuState.Main;
  private pendingAction: MenuAction = MenuAction.None;
  private pulseTick = 0;
  private clickRegions: ClickRegion[] = [];
  private hoveredId: string | null = null;

  // Remap capture state
  private remapPlayer: 0 | 1 = 0;
  private remapKey: keyof KeyBindings = 'moveLeft';
  private remapLabel = '';

  // Fighter select focus: 0 = P1, 1 = P2/CPU
  private selectSlot: 0 | 1 = 0;

  // Arena select focus (2x2 grid over registered arenas)
  private arenaSelectIndex = 0;

  blocksSimulation(): boolean {
    return this.state !== MenuState.Play;
  }

  consumeAction(): MenuAction {
    const a = this.pendingAction;
    this.pendingAction = MenuAction.None;
    return a;
  }

  openPause(): void {
    this.state = MenuState.Paused;
    this.selectedIndex = 0;
  }

  openRematch(): void {
    this.state = MenuState.Rematch;
    this.selectedIndex = 0;
  }

  enterPlay(): void {
    this.state = MenuState.Play;
    this.selectedIndex = 0;
  }

  update(input: InputManager, settings: Settings, audio: AudioEngine, dtSeconds = 1 / 60): void {
    this.pulseTick += Math.min(3, Math.max(0.1, dtSeconds * 60));

    if (this.state === MenuState.Play) {
      return;
    }

    // Handle pointer hover & click against current screen regions
    this.hoveredId = null;
    if (input.pointer.inside) {
      for (const r of this.clickRegions) {
        if (
          input.pointer.x >= r.x &&
          input.pointer.x <= r.x + r.w &&
          input.pointer.y >= r.y &&
          input.pointer.y <= r.y + r.h
        ) {
          this.hoveredId = r.hoverId ?? null;
          if (input.pointer.clicked) {
            r.onClick();
            return;
          }
          break;
        }
      }
    }

    if (this.state === MenuState.RemapCapture) {
      const cap = input.capturedKey();
      if (cap === 'Escape') {
        audio.play(SfxId.MenuCancel);
        this.state = MenuState.Settings;
        return;
      }
      if (cap) {
        if (this.remapPlayer === 0) {
          settings.p1Bindings[this.remapKey] = cap;
        } else {
          settings.p2Bindings[this.remapKey] = cap;
        }
        audio.play(SfxId.MenuConfirm);
        this.pendingAction = MenuAction.SaveSettings;
        this.state = MenuState.Settings;
      }
      return;
    }

    if (this.state === MenuState.FighterSelect) {
      this.updateFighterSelect(input, settings, audio);
      return;
    }

    if (this.state === MenuState.ArenaSelect) {
      this.updateArenaSelect(input, settings, audio);
      return;
    }

    if (this.state === MenuState.Controls) {
      if (input.menuCancel() || input.menuConfirm()) {
        audio.play(SfxId.MenuBack);
        this.state = this.returnState;
        this.selectedIndex = 0;
      }
      return;
    }

    if (this.state === MenuState.Settings) {
      this.updateSettings(input, settings, audio);
      return;
    }

    // Standard vertical list menus: Main, Paused, Rematch
    const count = this.getListCount();
    if (input.menuUp()) {
      this.selectedIndex = (this.selectedIndex + count - 1) % count;
      audio.play(SfxId.MenuMove);
    } else if (input.menuDown()) {
      this.selectedIndex = (this.selectedIndex + 1) % count;
      audio.play(SfxId.MenuMove);
    } else if (input.menuCancel()) {
      if (this.state === MenuState.Paused) {
        audio.play(SfxId.Unpause);
        this.pendingAction = MenuAction.ResumeMatch;
        this.state = MenuState.Play;
      } else if (this.state === MenuState.Rematch) {
        audio.play(SfxId.MenuBack);
        this.pendingAction = MenuAction.ReturnToMain;
        this.state = MenuState.Main;
        this.selectedIndex = 0;
      }
    } else if (input.menuConfirm()) {
      this.activateListEntry(this.selectedIndex, settings, audio);
    }
  }

  private openArenaSelect(returnTo: MenuState, settings: Settings): void {
    this.returnState = returnTo;
    this.arenaSelectIndex = resolveArenaSelectIndex(settings.arenaId);
    this.state = MenuState.ArenaSelect;
  }

  private getListCount(): number {
    if (this.state === MenuState.Main) return 5;
    if (this.state === MenuState.Paused) return 5;
    if (this.state === MenuState.Rematch) return 4;
    return 1;
  }

  private activateListEntry(index: number, settings: Settings, audio: AudioEngine): void {
    if (this.state === MenuState.Main) {
      if (index === 0) {
        audio.play(SfxId.MenuConfirm);
        this.openArenaSelect(MenuState.Main, settings);
      } else if (index === 1) {
        audio.play(SfxId.MenuConfirm);
        this.state = MenuState.FighterSelect;
        this.selectSlot = 0;
      } else if (index === 2) {
        audio.play(SfxId.MenuConfirm);
        this.openArenaSelect(MenuState.Main, settings);
      } else if (index === 3) {
        audio.play(SfxId.MenuConfirm);
        this.returnState = MenuState.Main;
        this.state = MenuState.Settings;
        this.selectedIndex = 0;
      } else if (index === 4) {
        audio.play(SfxId.MenuConfirm);
        this.returnState = MenuState.Main;
        this.state = MenuState.Controls;
      }
    } else if (this.state === MenuState.Paused) {
      if (index === 0) {
        audio.play(SfxId.Unpause);
        this.pendingAction = MenuAction.ResumeMatch;
        this.state = MenuState.Play;
      } else if (index === 1) {
        audio.play(SfxId.Rematch);
        this.pendingAction = MenuAction.RestartMatch;
        this.state = MenuState.Play;
      } else if (index === 2) {
        audio.play(SfxId.MenuConfirm);
        this.returnState = MenuState.Paused;
        this.state = MenuState.Settings;
        this.selectedIndex = 0;
      } else if (index === 3) {
        audio.play(SfxId.MenuConfirm);
        this.returnState = MenuState.Paused;
        this.state = MenuState.Controls;
      } else if (index === 4) {
        audio.play(SfxId.MenuBack);
        this.pendingAction = MenuAction.ReturnToMain;
        this.state = MenuState.Main;
        this.selectedIndex = 0;
      }
    } else if (this.state === MenuState.Rematch) {
      if (index === 0) {
        audio.play(SfxId.Rematch);
        this.pendingAction = MenuAction.RestartMatch;
        this.state = MenuState.Play;
      } else if (index === 1) {
        audio.play(SfxId.MenuConfirm);
        this.openArenaSelect(MenuState.Rematch, settings);
      } else if (index === 2) {
        audio.play(SfxId.MenuConfirm);
        this.state = MenuState.FighterSelect;
        this.selectSlot = 0;
      } else if (index === 3) {
        audio.play(SfxId.MenuBack);
        this.pendingAction = MenuAction.ReturnToMain;
        this.state = MenuState.Main;
        this.selectedIndex = 0;
      }
    }
  }

  private updateFighterSelect(
    input: InputManager,
    settings: Settings,
    audio: AudioEngine
  ): void {
    const cycleFighter = (slot: 0 | 1, delta: number) => {
      const current = slot === 0 ? settings.p1Fighter : settings.p2Fighter;
      const idx = FIGHTER_ROSTER.findIndex((f) => f.id === current);
      const next = FIGHTER_ROSTER[(idx + delta + FIGHTER_ROSTER.length) % FIGHTER_ROSTER.length];
      if (slot === 0) settings.p1Fighter = next.id;
      else settings.p2Fighter = next.id;
      this.pendingAction = MenuAction.SaveSettings;
      audio.play(SfxId.MenuMove);
    };

    if (input.menuLeft()) {
      cycleFighter(this.selectSlot, -1);
    } else if (input.menuRight()) {
      cycleFighter(this.selectSlot, 1);
    } else if (input.menuUp() || input.menuDown()) {
      this.selectSlot = this.selectSlot === 0 ? 1 : 0;
      audio.play(SfxId.MenuMove);
    } else if (input.menuConfirm()) {
      audio.play(SfxId.MenuConfirm);
      this.openArenaSelect(MenuState.FighterSelect, settings);
    } else if (input.menuCancel()) {
      audio.play(SfxId.MenuBack);
      this.state = MenuState.Main;
      this.selectedIndex = 0;
    }
  }

  private updateArenaSelect(
    input: InputManager,
    settings: Settings,
    audio: AudioEngine
  ): void {
    const res = stepArenaSelect(this.arenaSelectIndex, {
      left: input.menuLeft(),
      right: input.menuRight(),
      up: input.menuUp(),
      down: input.menuDown(),
      confirm: input.menuConfirm(),
      cancel: input.menuCancel(),
    });

    if (res.moved) {
      this.arenaSelectIndex = res.selectedIndex;
      settings.arenaId = res.arenaId;
      this.pendingAction = MenuAction.PreviewArena;
      audio.play(SfxId.MenuMove);
      return;
    }

    if (res.cancelled) {
      audio.play(SfxId.MenuBack);
      this.pendingAction = MenuAction.SaveSettings;
      this.state = this.returnState;
      this.selectedIndex = 0;
      return;
    }

    if (res.confirmed) {
      settings.arenaId = res.arenaId;
      audio.play(SfxId.MatchStart);
      this.pendingAction = MenuAction.StartMatch;
      this.state = MenuState.Play;
    }
  }

  private updateSettings(
    input: InputManager,
    settings: Settings,
    audio: AudioEngine
  ): void {
    const totalRows = 16; // 7 core settings + 7 P1 bindings + restore defaults + back
    if (input.menuUp()) {
      this.selectedIndex = (this.selectedIndex + totalRows - 1) % totalRows;
      audio.play(SfxId.MenuMove);
    } else if (input.menuDown()) {
      this.selectedIndex = (this.selectedIndex + 1) % totalRows;
      audio.play(SfxId.MenuMove);
    } else if (input.menuCancel()) {
      audio.play(SfxId.MenuBack);
      this.pendingAction = MenuAction.SaveSettings;
      this.state = this.returnState;
      this.selectedIndex = 0;
    } else if (input.menuLeft() || input.menuRight() || input.menuConfirm()) {
      const dir = input.menuLeft() ? -1 : 1;
      this.applySettingsRow(this.selectedIndex, dir, settings, audio);
    }
  }

  private applySettingsRow(
    row: number,
    dir: -1 | 1,
    settings: Settings,
    audio: AudioEngine
  ): void {
    const diffs: DifficultyName[] = ['easy', 'standard', 'hard'];
    switch (row) {
      case 0:
        settings.masterVolume = Math.max(0, Math.min(100, settings.masterVolume + dir * 10));
        audio.applySettings(settings);
        audio.play(SfxId.MenuMove);
        this.pendingAction = MenuAction.SaveSettings;
        break;
      case 1:
        settings.sfxVolume = Math.max(0, Math.min(100, settings.sfxVolume + dir * 10));
        audio.applySettings(settings);
        audio.play(SfxId.MenuMove);
        this.pendingAction = MenuAction.SaveSettings;
        break;
      case 2:
        settings.masterMute = !settings.masterMute;
        audio.applySettings(settings);
        audio.play(SfxId.MenuConfirm);
        this.pendingAction = MenuAction.SaveSettings;
        break;
      case 3:
        settings.screenShake = !settings.screenShake;
        audio.play(SfxId.MenuConfirm);
        this.pendingAction = MenuAction.SaveSettings;
        break;
      case 4:
        settings.colorBlindPalette = !settings.colorBlindPalette;
        audio.play(SfxId.MenuConfirm);
        this.pendingAction = MenuAction.SaveSettings;
        break;
      case 5: {
        const idx = diffs.indexOf(settings.aiDifficulty);
        settings.aiDifficulty = diffs[(idx + dir + diffs.length) % diffs.length];
        audio.play(SfxId.MenuConfirm);
        this.pendingAction = MenuAction.SaveSettings;
        break;
      }
      case 6:
        settings.gameMode = settings.gameMode === 'cpu' ? 'local2p' : 'cpu';
        audio.play(SfxId.MenuConfirm);
        this.pendingAction = MenuAction.SaveSettings;
        break;
      case 14: {
        const def = createDefaultSettings();
        Object.assign(settings, def);
        audio.applySettings(settings);
        audio.play(SfxId.MenuConfirm);
        this.pendingAction = MenuAction.SaveSettings;
        break;
      }
      case 15:
        audio.play(SfxId.MenuBack);
        this.pendingAction = MenuAction.SaveSettings;
        this.state = this.returnState;
        this.selectedIndex = 0;
        break;
      default:
        if (row >= 7 && row < 14) {
          const bind = BIND_KEYS[row - 7];
          this.remapPlayer = 0;
          this.remapKey = bind.key;
          this.remapLabel = `P1 ${bind.label}`;
          this.state = MenuState.RemapCapture;
          audio.play(SfxId.MenuConfirm);
        }
        break;
    }
  }

  render(ctx: CanvasRenderingContext2D, settings: Settings, audio: AudioEngine): void {
    this.clickRegions = [];
    if (this.state === MenuState.Play) return;

    // Translucent dark backdrop over the live arena
    ctx.save();
    ctx.fillStyle = 'rgba(10, 14, 26, 0.78)';
    ctx.fillRect(0, 0, CONFIG.renderWidth, CONFIG.renderHeight);

    switch (this.state) {
      case MenuState.Main:
        this.renderMain(ctx, settings, audio);
        break;
      case MenuState.FighterSelect:
        this.renderFighterSelect(ctx, settings, audio);
        break;
      case MenuState.ArenaSelect:
        this.renderArenaSelect(ctx, settings, audio);
        break;
      case MenuState.Paused:
        this.renderSimpleList(
          ctx,
          'PAUSED',
          ['RESUME', 'RESTART MATCH', 'SETTINGS', 'CONTROLS', 'QUIT TO TITLE'],
          settings,
          audio
        );
        break;
      case MenuState.Rematch:
        this.renderSimpleList(
          ctx,
          'MATCH COMPLETE',
          ['REMATCH', 'STAGE SELECT', 'FIGHTER SELECT', 'MAIN MENU'],
          settings,
          audio
        );
        break;
      case MenuState.Settings:
        this.renderSettings(ctx, settings, audio);
        break;
      case MenuState.Controls:
        this.renderControls(ctx, settings, audio);
        break;
      case MenuState.RemapCapture:
        this.renderRemapCapture(ctx);
        break;
    }

    ctx.restore();
  }

  private renderMain(
    ctx: CanvasRenderingContext2D,
    settings: Settings,
    audio: AudioEngine
  ): void {
    const W = CONFIG.renderWidth;

    // Show P1 and P2 feline fighters flanking the main menu!
    const p1Sprite = spriteBank.get(settings.p1Fighter);
    const p2Sprite = spriteBank.get(settings.p2Fighter);
    const bob = Math.sin(this.pulseTick * 0.06) * 5;

    if (p1Sprite) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      const h = 300;
      const w = h * (p1Sprite.width / Math.max(1, p1Sprite.height));
      ctx.drawImage(p1Sprite.canvas, 175 - w * 0.5, 220 + bob, w, h);
      ctx.restore();
    }
    if (p2Sprite) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      const h = 300;
      const w = h * (p2Sprite.width / Math.max(1, p2Sprite.height));
      ctx.translate(W - 175, 220 - bob);
      ctx.scale(-1, 1);
      ctx.drawImage(p2Sprite.canvas, -w * 0.5, 0, w, h);
      ctx.restore();
    }

    // Matchup labels under fighters
    const p1Prof = getFighterProfile(settings.p1Fighter);
    const p2Prof = getFighterProfile(settings.p2Fighter);
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = rgbaStr(COLORS.fighterP1);
    ctx.fillText(`P1 · ${p1Prof.name}`, 175, 548);
    ctx.fillStyle = rgbaStr(COLORS.fighterP2);
    ctx.fillText(
      `${settings.gameMode === 'cpu' ? 'CPU' : 'P2'} · ${p2Prof.name}`,
      W - 175,
      548
    );

    // Title Emblem
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 66px "JetBrains Mono", "Consolas", monospace';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.fillText('EMBER CLASH', W * 0.5 + 4, 152 + 4);
    ctx.fillStyle = '#f5cb5c';
    ctx.fillText('EMBER CLASH', W * 0.5, 152);

    const currentArena = arenaRegistry.tryGet(settings.arenaId);
    ctx.font = '600 15px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#a8b7d4';
    ctx.fillText(
      `2D PLATFORM FIGHTER  ·  ${settings.gameMode === 'cpu' ? `1P VS CPU (${settings.aiDifficulty.toUpperCase()})` : '2P LOCAL VERSUS'}  ·  ${currentArena ? currentArena.name : 'OBSIDIAN BRIDGE'}`,
      W * 0.5,
      204
    );

    const items = ['PLAY MATCH', 'FIGHTER SELECT', 'STAGE SELECT', 'SETTINGS', 'CONTROLS'];
    const btnW = 320;
    const btnH = 48;
    const startY = 252;
    const gap = 14;

    items.forEach((label, idx) => {
      const bx = (W - btnW) * 0.5;
      const by = startY + idx * (btnH + gap);
      const id = `main_${idx}`;
      const focused = this.selectedIndex === idx || this.hoveredId === id;

      this.drawButton(ctx, bx, by, btnW, btnH, label, focused, idx === 0);
      this.clickRegions.push({
        x: bx,
        y: by,
        w: btnW,
        h: btnH,
        hoverId: id,
        onClick: () => {
          this.selectedIndex = idx;
          this.activateListEntry(idx, settings, audio);
        },
      });
    });

    ctx.font = '500 13px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(180, 195, 222, 0.72)';
    ctx.textAlign = 'center';
    ctx.fillText(
      'Click any option or use W/S / Arrows + Enter  ·  Gamepad supported',
      W * 0.5,
      656
    );
  }

  private renderFighterSelect(
    ctx: CanvasRenderingContext2D,
    settings: Settings,
    audio: AudioEngine
  ): void {
    const W = CONFIG.renderWidth;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 36px "JetBrains Mono", monospace';
    ctx.fillStyle = '#f5cb5c';
    ctx.fillText('FIGHTER SELECT', W * 0.5, 58);

    // Mode & AI Difficulty quick toggle bar
    const modeLabel = settings.gameMode === 'cpu' ? 'MODE: 1P VS CPU' : 'MODE: 2P LOCAL';
    const diffLabel = `AI: ${settings.aiDifficulty.toUpperCase()}`;

    this.drawSmallChip(ctx, W * 0.5 - 230, 92, 210, 34, modeLabel, this.hoveredId === 'fs_mode');
    this.clickRegions.push({
      x: W * 0.5 - 230,
      y: 92,
      w: 210,
      h: 34,
      hoverId: 'fs_mode',
      onClick: () => {
        settings.gameMode = settings.gameMode === 'cpu' ? 'local2p' : 'cpu';
        this.pendingAction = MenuAction.SaveSettings;
        audio.play(SfxId.MenuConfirm);
      },
    });

    this.drawSmallChip(ctx, W * 0.5 + 20, 92, 210, 34, diffLabel, this.hoveredId === 'fs_diff');
    this.clickRegions.push({
      x: W * 0.5 + 20,
      y: 92,
      w: 210,
      h: 34,
      hoverId: 'fs_diff',
      onClick: () => {
        const order: DifficultyName[] = ['easy', 'standard', 'hard'];
        const next = order[(order.indexOf(settings.aiDifficulty) + 1) % order.length];
        settings.aiDifficulty = next;
        this.pendingAction = MenuAction.SaveSettings;
        audio.play(SfxId.MenuConfirm);
      },
    });

    // 3 Feline Fighter Roster Cards
    const cardW = 310;
    const cardH = 420;
    const gap = 36;
    const totalW = cardW * 3 + gap * 2;
    const startX = (W - totalW) * 0.5;
    const cardY = 152;

    FIGHTER_ROSTER.forEach((fighter, idx) => {
      const cx = startX + idx * (cardW + gap);
      const isP1 = settings.p1Fighter === fighter.id;
      const isP2 = settings.p2Fighter === fighter.id;
      const hoverP1 = this.hoveredId === `pick_p1_${fighter.id}`;
      const hoverP2 = this.hoveredId === `pick_p2_${fighter.id}`;

      ctx.fillStyle = 'rgba(18, 25, 44, 0.92)';
      ctx.fillRect(cx, cardY, cardW, cardH);

      ctx.strokeStyle = isP1
        ? rgbaStr(COLORS.fighterP1)
        : isP2
          ? rgbaStr(COLORS.fighterP2)
          : 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = isP1 || isP2 ? 3 : 1.5;
      ctx.strokeRect(cx + 1, cardY + 1, cardW - 2, cardH - 2);

      // Code & selection badges at top
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8b9ec2';
      ctx.fillText(fighter.code, cx + 16, cardY + 22);

      if (isP1) {
        ctx.fillStyle = rgbaStr(COLORS.fighterP1);
        ctx.fillRect(cx + cardW - 102, cardY + 11, 40, 22);
        ctx.fillStyle = '#0e1220';
        ctx.textAlign = 'center';
        ctx.fillText('P1', cx + cardW - 82, cardY + 23);
      }
      if (isP2) {
        ctx.fillStyle = rgbaStr(COLORS.fighterP2);
        ctx.fillRect(cx + cardW - 54, cardY + 11, 42, 22);
        ctx.fillStyle = '#0e1220';
        ctx.textAlign = 'center';
        ctx.fillText(settings.gameMode === 'cpu' ? 'CPU' : 'P2', cx + cardW - 33, cardY + 23);
      }

      // Full-body pixel art fighter preview
      const spr = spriteBank.get(fighter.id);
      if (spr) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        const maxH = 228;
        const maxW = 240;
        const scale = Math.min(maxW / spr.width, maxH / spr.height);
        const dw = spr.width * scale;
        const dh = spr.height * scale;
        ctx.drawImage(
          spr.canvas,
          cx + (cardW - dw) * 0.5,
          cardY + 42 + (maxH - dh),
          dw,
          dh
        );
        ctx.restore();
      }

      // Name + subtitle + weapon
      ctx.textAlign = 'center';
      ctx.font = '800 18px "JetBrains Mono", monospace';
      ctx.fillStyle = '#f4f6fc';
      ctx.fillText(fighter.name, cx + cardW * 0.5, cardY + 298);

      ctx.font = '500 13px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#a4b4d2';
      ctx.fillText(fighter.subtitle, cx + cardW * 0.5, cardY + 322);

      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillStyle = fighter.badgeColor;
      ctx.fillText(fighter.weapon.toUpperCase(), cx + cardW * 0.5, cardY + 344);

      // P1 / P2-CPU select buttons at bottom of card
      const halfW = (cardW - 36) * 0.5;
      const btnY = cardY + cardH - 50;

      this.drawMiniSelectBtn(
        ctx,
        cx + 14,
        btnY,
        halfW,
        36,
        'SET P1',
        isP1,
        hoverP1,
        rgbaStr(COLORS.fighterP1)
      );
      this.clickRegions.push({
        x: cx + 14,
        y: btnY,
        w: halfW,
        h: 36,
        hoverId: `pick_p1_${fighter.id}`,
        onClick: () => {
          settings.p1Fighter = fighter.id as FighterId;
          this.pendingAction = MenuAction.SaveSettings;
          audio.play(SfxId.MenuConfirm);
        },
      });

      const p2Text = settings.gameMode === 'cpu' ? 'SET CPU' : 'SET P2';
      this.drawMiniSelectBtn(
        ctx,
        cx + 22 + halfW,
        btnY,
        halfW,
        36,
        p2Text,
        isP2,
        hoverP2,
        rgbaStr(COLORS.fighterP2)
      );
      this.clickRegions.push({
        x: cx + 22 + halfW,
        y: btnY,
        w: halfW,
        h: 36,
        hoverId: `pick_p2_${fighter.id}`,
        onClick: () => {
          settings.p2Fighter = fighter.id as FighterId;
          this.pendingAction = MenuAction.SaveSettings;
          audio.play(SfxId.MenuConfirm);
        },
      });
    });

    // Bottom Action Row: BACK + START FIGHT
    const backX = W * 0.5 - 270;
    const fightX = W * 0.5 - 40;
    const actionY = 608;

    this.drawButton(ctx, backX, actionY, 200, 52, 'BACK', this.hoveredId === 'fs_back', false);
    this.clickRegions.push({
      x: backX,
      y: actionY,
      w: 200,
      h: 52,
      hoverId: 'fs_back',
      onClick: () => {
        audio.play(SfxId.MenuBack);
        this.state = MenuState.Main;
        this.selectedIndex = 0;
      },
    });

    this.drawButton(
      ctx,
      fightX,
      actionY,
      310,
      52,
      'SELECT STAGE',
      this.hoveredId === 'fs_start',
      true
    );
    this.clickRegions.push({
      x: fightX,
      y: actionY,
      w: 310,
      h: 52,
      hoverId: 'fs_start',
      onClick: () => {
        audio.play(SfxId.MenuConfirm);
        this.openArenaSelect(MenuState.FighterSelect, settings);
      },
    });
  }

  private renderArenaSelect(
    ctx: CanvasRenderingContext2D,
    settings: Settings,
    audio: AudioEngine
  ): void {
    const W = CONFIG.renderWidth;
    const arenas = getArenaSelectList();
    this.arenaSelectIndex = resolveArenaSelectIndex(settings.arenaId);
    const activeArena = arenas[this.arenaSelectIndex] ?? arenas[0];

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 36px "JetBrains Mono", monospace';
    ctx.fillStyle = '#f5cb5c';
    ctx.fillText('STAGE SELECT', W * 0.5, 50);

    const p1Prof = getFighterProfile(settings.p1Fighter);
    const p2Prof = getFighterProfile(settings.p2Fighter);
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillStyle = '#a8b7d4';
    ctx.fillText(
      `P1 ${p1Prof.name}  VS  ${settings.gameMode === 'cpu' ? `CPU (${settings.aiDifficulty.toUpperCase()})` : 'P2'} ${p2Prof.name}`,
      W * 0.5,
      82
    );

    // 2x2 Stage Card Grid
    const cardW = 470;
    const cardH = 198;
    const gapX = 36;
    const gapY = 22;
    const startX = (W - (cardW * 2 + gapX)) * 0.5;
    const startY = 108;

    arenas.forEach((arenaDef, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = startX + col * (cardW + gapX);
      const cy = startY + row * (cardH + gapY);
      const id = `arena_${arenaDef.id}`;
      const isSelected = idx === this.arenaSelectIndex;
      const isHovered = this.hoveredId === id;

      ctx.fillStyle = isSelected
        ? 'rgba(30, 38, 66, 0.96)'
        : isHovered
          ? 'rgba(24, 32, 56, 0.94)'
          : 'rgba(16, 22, 40, 0.9)';
      ctx.fillRect(cx, cy, cardW, cardH);

      ctx.strokeStyle = isSelected
        ? '#f5cb5c'
        : isHovered
          ? 'rgba(245, 203, 92, 0.65)'
          : 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = isSelected ? 3 : 1.5;
      ctx.strokeRect(cx + 1, cy + 1, cardW - 2, cardH - 2);

      // Visual miniature preview on left side of card
      const thumbX = cx + 14;
      const thumbY = cy + 14;
      const thumbW = 212;
      const thumbH = 128;
      renderArenaThumbnail(ctx, arenaDef, thumbX, thumbY, thumbW, thumbH);
      ctx.strokeStyle = isSelected ? 'rgba(245, 203, 92, 0.8)' : 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(thumbX + 0.5, thumbY + 0.5, thumbW - 1, thumbH - 1);

      // Right info column inside card
      const infoX = thumbX + thumbW + 16;
      const infoW = cardW - (thumbW + 44);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = '800 17px "JetBrains Mono", monospace';
      ctx.fillStyle = isSelected ? '#f5cb5c' : '#f0f4fc';
      ctx.fillText(arenaDef.name, infoX, cy + 16);

      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillStyle = '#8fa8d4';
      ctx.fillText(arenaDef.subtitle.toUpperCase(), infoX, cy + 40);

      // Layout metadata tag
      const tagLabel =
        arenaDef.metadata.layoutType === 'competitive_flat'
          ? 'TOURNAMENT FLAT'
          : arenaDef.metadata.layoutType === 'symmetrical'
            ? 'BALANCED SYMMETRICAL'
            : arenaDef.metadata.layoutType === 'asymmetrical'
              ? 'ASYMMETRICAL HEIGHTS'
              : 'VERTICAL MULTI-TIER';
      ctx.fillStyle = isSelected ? 'rgba(245, 203, 92, 0.2)' : 'rgba(130, 165, 220, 0.14)';
      ctx.fillRect(infoX, cy + 62, Math.min(infoW, 178), 22);
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = isSelected ? '#f5cb5c' : '#a8c2e8';
      ctx.fillText(tagLabel, infoX + 8, cy + 67);

      // Platform / recovery concise readout
      ctx.font = '500 12px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#c4d2ea';
      ctx.fillText(
        `Platforms: ${1 + arenaDef.elevatedPlatforms.length}  ·  Recovery: ${arenaDef.metadata.recoveryDifficulty}`,
        infoX,
        cy + 94
      );

      if (isSelected) {
        ctx.fillStyle = '#f5cb5c';
        ctx.fillRect(infoX, cy + 118, 96, 22);
        ctx.fillStyle = '#101524';
        ctx.font = '800 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('SELECTED', infoX + 48, cy + 123);
      }

      // Concise description strip along card bottom
      ctx.textAlign = 'left';
      ctx.font = '500 12px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = isSelected ? '#e8eef9' : '#9eb0d0';
      ctx.fillText(arenaDef.description, cx + 14, cy + 158, cardW - 28);

      this.clickRegions.push({
        x: cx,
        y: cy,
        w: cardW,
        h: cardH,
        hoverId: id,
        onClick: () => {
          if (this.arenaSelectIndex === idx) {
            settings.arenaId = arenaDef.id as ArenaId;
            audio.play(SfxId.MatchStart);
            this.pendingAction = MenuAction.StartMatch;
            this.state = MenuState.Play;
          } else {
            this.arenaSelectIndex = idx;
            settings.arenaId = arenaDef.id as ArenaId;
            this.pendingAction = MenuAction.PreviewArena;
            audio.play(SfxId.MenuMove);
          }
        },
      });
    });

    // Selected Arena Summary Bar + Action Buttons
    const backX = W * 0.5 - 270;
    const startBtnX = W * 0.5 - 40;
    const actionY = 568;

    this.drawButton(ctx, backX, actionY, 200, 52, 'BACK', this.hoveredId === 'as_back', false);
    this.clickRegions.push({
      x: backX,
      y: actionY,
      w: 200,
      h: 52,
      hoverId: 'as_back',
      onClick: () => {
        audio.play(SfxId.MenuBack);
        this.pendingAction = MenuAction.SaveSettings;
        this.state = this.returnState;
        this.selectedIndex = 0;
      },
    });

    this.drawButton(
      ctx,
      startBtnX,
      actionY,
      310,
      52,
      `FIGHT · ${activeArena.name}`,
      this.hoveredId === 'as_start',
      true
    );
    this.clickRegions.push({
      x: startBtnX,
      y: actionY,
      w: 310,
      h: 52,
      hoverId: 'as_start',
      onClick: () => {
        settings.arenaId = activeArena.id as ArenaId;
        audio.play(SfxId.MatchStart);
        this.pendingAction = MenuAction.StartMatch;
        this.state = MenuState.Play;
      },
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '500 13px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(186, 202, 228, 0.78)';
    ctx.fillText(
      'Arrows / WASD / D-Pad to browse stages  ·  Enter / Space / A to confirm  ·  Esc / B to go back',
      W * 0.5,
      656
    );
  }

  private renderSimpleList(
    ctx: CanvasRenderingContext2D,
    title: string,
    items: string[],
    settings: Settings,
    audio: AudioEngine
  ): void {
    const W = CONFIG.renderWidth;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 44px "JetBrains Mono", monospace';
    ctx.fillStyle = '#f5cb5c';
    ctx.fillText(title, W * 0.5, 190);

    const btnW = 320;
    const btnH = 52;
    const startY = 260;
    const gap = 16;

    items.forEach((label, idx) => {
      const bx = (W - btnW) * 0.5;
      const by = startY + idx * (btnH + gap);
      const id = `list_${idx}`;
      const focused = this.selectedIndex === idx || this.hoveredId === id;

      this.drawButton(ctx, bx, by, btnW, btnH, label, focused, idx === 0);
      this.clickRegions.push({
        x: bx,
        y: by,
        w: btnW,
        h: btnH,
        hoverId: id,
        onClick: () => {
          this.selectedIndex = idx;
          this.activateListEntry(idx, settings, audio);
        },
      });
    });
  }

  private renderSettings(
    ctx: CanvasRenderingContext2D,
    settings: Settings,
    audio: AudioEngine
  ): void {
    const W = CONFIG.renderWidth;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 34px "JetBrains Mono", monospace';
    ctx.fillStyle = '#f5cb5c';
    ctx.fillText('SETTINGS', W * 0.5, 56);

    const rows: Array<{ label: string; value: string }> = [
      { label: 'MASTER VOLUME', value: `${settings.masterVolume}%` },
      { label: 'SFX VOLUME', value: `${settings.sfxVolume}%` },
      { label: 'MUTE ALL AUDIO', value: settings.masterMute ? 'ON' : 'OFF' },
      { label: 'SCREEN SHAKE', value: settings.screenShake ? 'ON' : 'OFF' },
      { label: 'COLOR-BLIND HUD', value: settings.colorBlindPalette ? 'ON' : 'OFF' },
      { label: 'AI DIFFICULTY', value: settings.aiDifficulty.toUpperCase() },
      { label: 'GAME MODE', value: settings.gameMode === 'cpu' ? '1P VS CPU' : '2P LOCAL' },
      ...BIND_KEYS.map((b) => ({
        label: `P1 ${b.label}`,
        value: formatKeyCode(settings.p1Bindings[b.key]),
      })),
      { label: 'RESTORE DEFAULTS', value: '' },
      { label: 'SAVE & BACK', value: '' },
    ];

    const colLeftX = 110;
    const colRightX = 665;
    const rowW = 505;
    const rowH = 44;
    const startY = 104;
    const gap = 10;

    rows.forEach((r, idx) => {
      const col = idx < 8 ? 0 : 1;
      const rowInCol = idx < 8 ? idx : idx - 8;
      const rx = col === 0 ? colLeftX : colRightX;
      const ry = startY + rowInCol * (rowH + gap);
      const id = `set_${idx}`;
      const focused = this.selectedIndex === idx || this.hoveredId === id;

      ctx.fillStyle = focused ? 'rgba(245, 203, 92, 0.16)' : 'rgba(20, 28, 48, 0.85)';
      ctx.fillRect(rx, ry, rowW, rowH);
      ctx.strokeStyle = focused ? '#f5cb5c' : 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = focused ? 2 : 1;
      ctx.strokeRect(rx + 0.5, ry + 0.5, rowW - 1, rowH - 1);

      ctx.font = '700 15px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = focused ? '#f5cb5c' : '#e4eaf5';
      ctx.fillText(r.label, rx + 18, ry + rowH * 0.5);

      if (r.value) {
        ctx.textAlign = 'right';
        ctx.fillStyle = focused ? '#ffffff' : '#8fb7e8';
        ctx.fillText(r.value, rx + rowW - 18, ry + rowH * 0.5);
      }

      this.clickRegions.push({
        x: rx,
        y: ry,
        w: rowW,
        h: rowH,
        hoverId: id,
        onClick: () => {
          this.selectedIndex = idx;
          this.applySettingsRow(idx, 1, settings, audio);
        },
      });
    });

    ctx.font = '500 13px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#9aaac8';
    ctx.textAlign = 'center';
    ctx.fillText(
      'Click any row to adjust or rebind  ·  Arrow Left/Right to change values  ·  Esc to return',
      W * 0.5,
      668
    );
  }

  private renderControls(
    ctx: CanvasRenderingContext2D,
    settings: Settings,
    audio: AudioEngine
  ): void {
    const W = CONFIG.renderWidth;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 36px "JetBrains Mono", monospace';
    ctx.fillStyle = '#f5cb5c';
    ctx.fillText('CONTROLS', W * 0.5, 68);

    const drawColumn = (x: number, title: string, accent: string, rows: Array<[string, string]>) => {
      const colW = 470;
      ctx.fillStyle = 'rgba(18, 25, 44, 0.9)';
      ctx.fillRect(x, 120, colW, 440);
      ctx.fillStyle = accent;
      ctx.fillRect(x, 120, colW, 4);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.strokeRect(x + 0.5, 120.5, colW - 1, 439);

      ctx.font = '800 18px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = accent;
      ctx.fillText(title, x + 22, 154);

      rows.forEach(([action, key], idx) => {
        const ry = 186 + idx * 29;
        ctx.font = '600 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#d8e2f2';
        ctx.fillText(action, x + 22, ry);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#f5cb5c';
        ctx.fillText(key, x + colW - 22, ry);
      });
    };

    const p1Rows: Array<[string, string]> = [
      ...BIND_KEYS.map((b): [string, string] => [
        b.label,
        b.key === 'jump'
          ? `${formatKeyCode(settings.p1Bindings[b.key])} / SPACE`
          : formatKeyCode(settings.p1Bindings[b.key]),
      ]),
      ['UP AIM (UP TILT / AIR / SPEC)', 'I'],
      ['SPECIAL (NEUTRAL/SIDE/UP/DOWN)', 'U'],
      ['SMASH ATTACK (HEAVY FINISHER)', 'O'],
      ['SHIELD GUARD (HOLD)', 'H'],
      ['DODGE / ROLL / AIR DODGE', 'N'],
    ];
    const p2Rows: Array<[string, string]> = [
      ...BIND_KEYS.map((b): [string, string] => [
        b.label,
        formatKeyCode(settings.p2Bindings[b.key]),
      ]),
      ['UP AIM (UP TILT / AIR / SPEC)', 'NUM 8'],
      ['SPECIAL (NEUTRAL/SIDE/UP/DOWN)', 'NUM 4'],
      ['SMASH ATTACK (HEAVY FINISHER)', 'NUM 5'],
      ['SHIELD GUARD (HOLD)', 'NUM 6'],
      ['DODGE / ROLL / AIR DODGE', 'NUM 0'],
    ];

    drawColumn(140, 'PLAYER 1 (KEYBOARD / GAMEPAD)', rgbaStr(COLORS.fighterP1), p1Rows);
    drawColumn(670, 'PLAYER 2 (2P LOCAL MODE)', rgbaStr(COLORS.fighterP2), p2Rows);

    const bx = (W - 240) * 0.5;
    const by = 604;
    this.drawButton(ctx, bx, by, 240, 50, 'BACK', this.hoveredId === 'ctrl_back', false);
    this.clickRegions.push({
      x: bx,
      y: by,
      w: 240,
      h: 50,
      hoverId: 'ctrl_back',
      onClick: () => {
        audio.play(SfxId.MenuBack);
        this.state = this.returnState;
        this.selectedIndex = 0;
      },
    });
  }

  private renderRemapCapture(ctx: CanvasRenderingContext2D): void {
    const W = CONFIG.renderWidth;
    const boxW = 540;
    const boxH = 220;
    const bx = (W - boxW) * 0.5;
    const by = 240;

    ctx.fillStyle = 'rgba(16, 22, 38, 0.96)';
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeStyle = '#f5cb5c';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx + 1, by + 1, boxW - 2, boxH - 2);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 24px "JetBrains Mono", monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`REBIND ${this.remapLabel}`, W * 0.5, by + 64);

    const pulse = 0.65 + 0.35 * Math.sin(this.pulseTick * 0.14);
    ctx.font = '800 28px "JetBrains Mono", monospace';
    ctx.fillStyle = `rgba(245, 203, 92, ${pulse})`;
    ctx.fillText('PRESS ANY KEY...', W * 0.5, by + 124);

    ctx.font = '500 14px system-ui, sans-serif';
    ctx.fillStyle = '#9aaac8';
    ctx.fillText('Press ESC to cancel', W * 0.5, by + 178);
  }

  private drawButton(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    focused: boolean,
    primary: boolean
  ): void {
    ctx.fillStyle = focused
      ? primary
        ? '#f5cb5c'
        : 'rgba(245, 203, 92, 0.22)'
      : primary
        ? 'rgba(245, 203, 92, 0.88)'
        : 'rgba(22, 30, 52, 0.9)';
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = focused ? '#fff2bd' : primary ? '#f5cb5c' : 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = focused ? 2.5 : 1.5;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);

    ctx.font = '800 18px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = primary ? '#101524' : focused ? '#f5cb5c' : '#e6ecf7';
    ctx.fillText(label, x + w * 0.5, y + h * 0.5);
  }

  private drawSmallChip(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    hovered: boolean
  ): void {
    ctx.fillStyle = hovered ? 'rgba(245, 203, 92, 0.2)' : 'rgba(22, 31, 54, 0.9)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = hovered ? '#f5cb5c' : 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = hovered ? '#f5cb5c' : '#d6e1f4';
    ctx.fillText(label, x + w * 0.5, y + h * 0.5);
  }

  private drawMiniSelectBtn(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    active: boolean,
    hovered: boolean,
    accent: string
  ): void {
    ctx.fillStyle = active ? accent : hovered ? 'rgba(255,255,255,0.14)' : 'rgba(14, 20, 36, 0.9)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = active || hovered ? accent : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    ctx.font = '800 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = active ? '#0e1322' : '#dce6f8';
    ctx.fillText(label, x + w * 0.5, y + h * 0.5);
  }
}
