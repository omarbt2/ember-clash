# Ember Clash

Ember Clash is an original 2D platform-fighting game built in C++20 with SDL3 and CMake.

The project focuses on responsive movement, readable combat, damage-based knockback, platform recovery, and a deterministic computer-controlled opponent. It is developed without a traditional game engine.

## Technology

- C++20
- SDL3
- CMake
- Ninja or another supported CMake generator

## Requirements

- C++20 compiler (MSVC, Clang, or GCC)
- CMake 3.20 or newer
- Ninja (recommended)
- Windows 10+, Linux, or macOS
- On Windows, the Windows SDK and a supported MSVC toolchain

CMake looks for an installed **SDL3 3.2.10** package first on native builds. If it is not available, CMake fetches the pinned `release-3.2.10` source. The exact source version is intentionally kept fixed.

For an offline build, place the verified SDL 3.2.10 source tree on disk and pass its directory with `-DEMBER_SDL3_SOURCE_DIR=/path/to/SDL`. The directory must contain `CMakeLists.txt` and `include/SDL3/SDL_version.h`; CMake checks that the headers report version 3.2.10 before configuring. A system package can also be selected explicitly with `-DSDL3_DIR=/path/to/lib/cmake/SDL3`.

## Build on Windows

From an x64 Native Tools Command Prompt for Visual Studio:

```bat
cmake -S . -B build -G Ninja
cmake --build build
```

With Ninja (single-config), the executable is \`build\bin\EmberClash.exe\`. With Visual Studio (multi-config), use \`build\bin\Release\EmberClash.exe\`.

## Build with Visual Studio

```bat
cmake -S . -B build -G "Visual Studio 17 2022" -A x64
cmake --build build --config Release
```

## Build on Linux or macOS

```bash
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release
cmake --build build --parallel
./build/bin/EmberClash
```

## Run

On Windows with Ninja:

\`\`\`bat
build\bin\EmberClash.exe
\`\`\`

For Visual Studio Release:

\`\`\`bat
build\bin\Release\EmberClash.exe
\`\`\`

The default match is a human player against the computer opponent. Keyboard controls are shown below.

| Action | Player 1 |
|---|---|
| Move | A / D |
| Jump / double jump | W / Space |
| Run / dash modifier | Left Ctrl + A / D |
| Fast fall | S |
| Drop through one-way platform | Hold S + press W / Space |
| Jab | J |
| Forward tilt | K |
| Neutral air | L |
| Aim up | I |
| Special | U |
| Smash modifier | Left Shift |
| Shield / parry | O |
| Dodge | P |
| Ember Surge | Y |
| Pause | Esc / Gamepad Start |
| Rematch | R |
| Quit | Esc |

**Primary gamepad (P1):** Left Stick / D-pad = move; A (South) = jump / double jump; hold Down + press A = drop through; Down = fast fall; X (West) = jab; View/Back = forward tilt; Y (North) = neutral air; RB = special; LB or LT = shield; RT = smash modifier; B (East) = dodge; click Left Stick = run; click Right Stick = Ember Surge; Start = pause. Keyboard and gamepad inputs can be mixed.

All 13 keyboard fighter actions can be rebound per player in Settings. P2 remains the AI opponent in Versus CPU mode; local two-player uses the P2 keyboard profile.

## Tests

On Windows with the Visual Studio toolchain configured:

```bat
tests\verify_all_desktop_tests.bat
```

Individual regression harnesses are available in `tests/`.

## Project structure

- `src/Core/` — application lifecycle, timing, configuration, and settings
- `src/Gameplay/` — fighters, attacks, AI, match flow, and animation
- `src/Physics/` — movement and physics tuning
- `src/Graphics/` and `src/UI/` — rendering and interface
- `src/Audio/` — audio systems
- `tests/` — headless regression harnesses and Windows test runners
- `web/` — WebAssembly deployment files

## Development

Keep gameplay rules independent from platform-specific input and rendering. Changes to movement, combat, or match flow should include regression coverage. Build output and local diagnostic files should remain out of version control.

## Download a ready-to-run Windows build

Open the latest successful **Ember Clash CI** run in GitHub Actions and download the `ember-clash-windows-x64` artifact. Extract the complete ZIP, keep `SDL3.dll`, `SDL3_image.dll` and the `assets` folder beside `EmberClash.exe`, then launch the executable. The archive includes `RUN_GAME.txt` with the keyboard controls. Do not move the executable out of its folder.

The current playable mode is one human player versus the CPU. The primary gamepad is mapped to P1 in-match; P2 keyboard input is available in the selectable same-device local two-player mode. Multiple simultaneous gamepads and per-button gamepad rebinding remain future work.
