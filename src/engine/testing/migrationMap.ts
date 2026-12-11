export type MigrationStatus =
  | 'extracted_in_phase_0'
  | 'extracted_in_phase_1'
  | 'deferred_to_phase_2'
  | 'deferred_to_phase_3'
  | 'deferred_to_phase_4'
  | 'deferred_to_phase_5'
  | 'stays_in_web_layer';

export interface SubsystemMigrationEntry {
  readonly cppSource: string;
  readonly currentWebModule: string;
  readonly targetOwner: string;
  readonly status: MigrationStatus;
  readonly notes: string;
}

/**
 * Authoritative migration mapping between original C++/SDL3 reference sources,
 * src/web/ rendering/UI modules, and src/engine/ authoritative simulation.
 */
export const SUBSYSTEM_MIGRATION_MAP: readonly SubsystemMigrationEntry[] = [
  {
    cppSource: 'src/Core/Config.h, src/Core/Time.cpp',
    currentWebModule: 'src/web/config.ts, src/web/main.ts',
    targetOwner: 'src/engine/core/config.ts, src/engine/core/clock.ts',
    status: 'extracted_in_phase_0',
    notes: 'Fixed 60 Hz constants and FixedStepClock authoritative in src/engine/.',
  },
  {
    cppSource: 'src/Physics/PhysicsConfig.h, src/Physics/Motion.cpp',
    currentWebModule: 'src/web/config.ts, src/web/motion.ts',
    targetOwner: 'src/engine/physics/config.ts, src/engine/physics/motion.ts, src/engine/fighters/fighter.ts',
    status: 'extracted_in_phase_1',
    notes: 'Baseline PHYSICS_CONFIG preserved verbatim; Phase 1 ground accel/friction, walk/run, turnaround, short/full hop, 6f buffer, 5f coyote, air control, DI, landing lag, knockdown, and tech added.',
  },
  {
    cppSource: 'src/Gameplay/CombatConfig.h, src/Gameplay/Attack.cpp',
    currentWebModule: 'src/web/config.ts, src/web/attacks.ts',
    targetOwner: 'src/engine/combat/config.ts, src/engine/combat/attacks.ts',
    status: 'extracted_in_phase_1',
    notes: 'Single-hit and explicit multi-hit group support plus two-pass simultaneous hit resolution authoritative in src/engine/.',
  },
  {
    cppSource: 'src/World/Arena.cpp',
    currentWebModule: 'src/web/arena.ts (Canvas renderer + visual embers only)',
    targetOwner: 'src/engine/arenas/arena.ts',
    status: 'extracted_in_phase_1',
    notes: 'Headless Arena owns one-way platforms, fixed solid horizontal collision, 4-sided blast zones, safe spawn selection, and stage spatial classification. Visual ember particles live exclusively in src/web/arena.ts.',
  },
  {
    cppSource: 'src/Gameplay/Fighter.cpp',
    currentWebModule: 'src/web/fighter.ts (Canvas sprite renderer only)',
    targetOwner: 'src/engine/fighters/fighter.ts',
    status: 'extracted_in_phase_1',
    notes: 'Headless Fighter owns all physics, states, hitboxes, damage, stocks, and invulnerability. Zero spriteBank/Canvas/DOM dependencies.',
  },
  {
    cppSource: 'src/Gameplay/AiConfig.h, src/Gameplay/AiController.cpp',
    currentWebModule: 'src/web/ai.ts (re-export only)',
    targetOwner: 'src/engine/ai/aiController.ts',
    status: 'extracted_in_phase_1',
    notes: 'Full deterministic AI FSM extracted with fixed off-stage recovery jump direction and one-way platform navigation.',
  },
  {
    cppSource: 'src/Gameplay/Match.cpp',
    currentWebModule: 'src/web/match.ts (re-export only)',
    targetOwner: 'src/engine/core/match.ts',
    status: 'extracted_in_phase_1',
    notes: 'Full headless Match simulation extracted with deterministic Xorshift32 shake RNG, pause/resume, 4-sided blast zones, safe respawn, simultaneous hit resolution, and FNV-1a stateHash().',
  },
  {
    cppSource: 'src/Gameplay/InputMap.cpp, src/Input/InputManager.cpp',
    currentWebModule: 'src/web/input.ts (browser DOM/Gamepad collector)',
    targetOwner: 'src/engine/input/inputFrame.ts',
    status: 'extracted_in_phase_1',
    notes: 'Pure input-frame mapper expanded with jumpHeld, downPressed, runHeld, techPressed; Phase 5 adds dual gamepads and P2 Settings UI.',
  },
  {
    cppSource: 'src/Gameplay/Animation.cpp, src/Gameplay/Sprite.cpp',
    currentWebModule: 'src/web/sprites.ts, src/web/fighter.ts',
    targetOwner: 'src/engine/fighters/ (animation metadata) + src/web/sprites.ts',
    status: 'deferred_to_phase_4',
    notes: 'Approved base character images preserved; multi-frame pixel-art animation sheets belong to Phase 4.',
  },
  {
    cppSource: 'src/Graphics/*, src/Audio/*, src/UI/*, src/Core/Settings.cpp',
    currentWebModule: 'src/web/main.ts, audio.ts, hud.ts, menu.ts, settings.ts, sprites.ts',
    targetOwner: 'src/web/',
    status: 'stays_in_web_layer',
    notes: 'Browser Canvas rendering, WebAudio, menus, localStorage persistence, and DOM listeners remain in src/web/.',
  },
] as const;
