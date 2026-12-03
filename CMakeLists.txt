cmake_minimum_required(VERSION 3.20)

project(EmberClash
    VERSION 0.1.0
    DESCRIPTION "Ember Clash - a 2D 1v1 platform fighter"
    LANGUAGES CXX
)

# -----------------------------------------------------------------------------
# Global compile settings
# -----------------------------------------------------------------------------
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

# Constrain floating-point evaluation only for Ember Clash simulation targets.
# Third-party SDL3/SDL_image targets must keep their own supported compiler flags.
# Passing D-002's replay matrix is still required before claiming determinism.
function(ember_apply_deterministic_fp target)
    if(MSVC)
        target_compile_options(${target} PRIVATE /fp:strict)
    else()
        target_compile_options(${target} PRIVATE -ffp-contract=off)
    endif()
endfunction()

set(CMAKE_EXPORT_COMPILE_COMMANDS ON)

if(MSVC)
    add_compile_options(
        /W4           # High warning level
        /permissive-  # Strict standards conformance
        /Zc:__cplusplus # Report correct __cplusplus value
        /utf-8        # Source files are UTF-8
        /EHsc         # Standard C++ exception handling
    )
    # SDL3 may emit noisy warnings on /W4. Keep them visible but contained.
    if(MSVC_VERSION GREATER_EQUAL 1929)
        add_compile_options(/Zc:preprocessor)
    endif()
endif()

if(NOT CMAKE_BUILD_TYPE AND NOT CMAKE_CONFIGURATION_TYPES)
    set(CMAKE_BUILD_TYPE Debug CACHE STRING "Build type" FORCE)
endif()

# -----------------------------------------------------------------------------
# Dependencies (prefer the exact system package; otherwise use pinned source)
# -----------------------------------------------------------------------------
set(EMBER_SDL3_SOURCE_DIR "" CACHE PATH
    "Path to an existing SDL3 3.2.10 source tree (for offline builds)")
option(EMBER_USE_SYSTEM_SDL3
    "Use an installed SDL3 3.2.10 CMake package before fetching source" ON)

set(SDL3_TAG "release-3.2.10" CACHE STRING "SDL3 tag/branch to fetch")
set(SDL3_REPO "https://github.com/libsdl-org/SDL.git")

# An explicit source tree always wins over an installed package. This is the
# reproducible offline path used by tools/build_with_verified_sdl.sh.
if(EMBER_SDL3_SOURCE_DIR)
    get_filename_component(_ember_sdl3_source_dir
        "${EMBER_SDL3_SOURCE_DIR}" REALPATH BASE_DIR "${CMAKE_SOURCE_DIR}")
    if(NOT EXISTS "${_ember_sdl3_source_dir}/CMakeLists.txt" OR
       NOT EXISTS "${_ember_sdl3_source_dir}/include/SDL3/SDL_version.h")
        message(FATAL_ERROR
            "EMBER_SDL3_SOURCE_DIR must point to an SDL3 source tree containing "
            "CMakeLists.txt and include/SDL3/SDL_version.h: "
            "${EMBER_SDL3_SOURCE_DIR}")
    endif()
    file(STRINGS "${_ember_sdl3_source_dir}/include/SDL3/SDL_version.h"
        _ember_sdl3_version_lines
        REGEX "^#define SDL_(MAJOR|MINOR|MICRO)_VERSION[ \t]+[0-9]+")
    set(_ember_sdl3_major "")
    set(_ember_sdl3_minor "")
    set(_ember_sdl3_micro "")
    foreach(_line IN LISTS _ember_sdl3_version_lines)
        if(_line MATCHES "SDL_MAJOR_VERSION[ \t]+([0-9]+)")
            set(_ember_sdl3_major "${CMAKE_MATCH_1}")
        elseif(_line MATCHES "SDL_MINOR_VERSION[ \t]+([0-9]+)")
            set(_ember_sdl3_minor "${CMAKE_MATCH_1}")
        elseif(_line MATCHES "SDL_MICRO_VERSION[ \t]+([0-9]+)")
            set(_ember_sdl3_micro "${CMAKE_MATCH_1}")
        endif()
    endforeach()
    if(NOT "${_ember_sdl3_major}.${_ember_sdl3_minor}.${_ember_sdl3_micro}" STREQUAL "3.2.10")
        message(FATAL_ERROR
            "Ember Clash requires SDL3 3.2.10; EMBER_SDL3_SOURCE_DIR reports "
            "${_ember_sdl3_major}.${_ember_sdl3_minor}.${_ember_sdl3_micro} "
            "(${_ember_sdl3_source_dir})")
    endif()
    set(FETCHCONTENT_SOURCE_DIR_SDL3 "${_ember_sdl3_source_dir}" CACHE PATH
        "SDL3 source tree used by FetchContent" FORCE)
endif()

# Native package installs are useful on developer machines and CI caches. Keep
# the version exact: accepting another SDL3 release would silently change the
# tested dependency surface. Web builds continue to compile the pinned source
# with the Emscripten toolchain below.
if(EMBER_USE_SYSTEM_SDL3 AND NOT EMSCRIPTEN AND NOT EMBER_SDL3_SOURCE_DIR)
    find_package(SDL3 3.2.10 EXACT CONFIG QUIET)
endif()

include(FetchContent)

if(NOT TARGET SDL3::SDL3)

    # Disable SDL3 examples/tests/static analysis; we only need the runtime lib.
    set(SDL_EXAMPLES OFF CACHE BOOL "" FORCE)
    set(SDL_TESTS    OFF CACHE BOOL "" FORCE)
    set(SDL_STATIC_PIC OFF CACHE BOOL "" FORCE)

    FetchContent_Declare(
        SDL3
        GIT_REPOSITORY ${SDL3_REPO}
        GIT_TAG        ${SDL3_TAG}
        GIT_SHALLOW    TRUE
        GIT_SUBMODULES_RECURSE TRUE
    )

    FetchContent_MakeAvailable(SDL3)
endif()

if(NOT TARGET SDL3::SDL3)
    message(FATAL_ERROR
        "SDL3::SDL3 was not defined. Install SDL3 3.2.10, set SDL3_DIR to its "
        "CMake package, or set EMBER_SDL3_SOURCE_DIR to the SDL 3.2.10 source tree.")
endif()

# Pinned SDL_image version compatible with the project's SDL3 3.2.x baseline.
# The built-in stb decoder is used for PNG only; other codecs are disabled.
if(NOT TARGET SDL3_image::SDL3_image)
    find_package(SDL3_image 3.2.6 EXACT CONFIG QUIET)
endif()
if(NOT TARGET SDL3_image::SDL3_image)
    set(SDLIMAGE_SAMPLES OFF CACHE BOOL "" FORCE)
    set(SDLIMAGE_TESTS OFF CACHE BOOL "" FORCE)
    set(SDLIMAGE_INSTALL OFF CACHE BOOL "" FORCE)
    set(SDLIMAGE_BACKEND_STB ON CACHE BOOL "" FORCE)
    set(SDLIMAGE_AVIF OFF CACHE BOOL "" FORCE)
    set(SDLIMAGE_BMP OFF CACHE BOOL "" FORCE)
    set(SDLIMAGE_GIF OFF CACHE BOOL "" FORCE)
    set(SDLIMAGE_JPG OFF CACHE BOOL "" FORCE)
    set(SDLIMAGE_JXL OFF CACHE BOOL "" FORCE)
    set(SDLIMAGE_LBM OFF CACHE BOOL "" FORCE)
    set(SDLIMAGE_PCX OFF CACHE BOOL "" FORCE)
    set(SDLIMAGE_PNG ON CACHE BOOL "" FORCE)
    set(SDLIMAGE_PNM OFF CACHE BOOL "" FORCE)
    set(SDLIMAGE_QOI OFF CACHE BOOL "" FORCE)
    set(SDLIMAGE_SVG OFF CACHE BOOL "" FORCE)
    set(SDLIMAGE_TGA OFF CACHE BOOL "" FORCE)
    set(SDLIMAGE_TIF OFF CACHE BOOL "" FORCE)
    set(SDLIMAGE_WEBP OFF CACHE BOOL "" FORCE)
    set(SDLIMAGE_XCF OFF CACHE BOOL "" FORCE)
    set(SDLIMAGE_XPM OFF CACHE BOOL "" FORCE)
    set(SDLIMAGE_XV OFF CACHE BOOL "" FORCE)
    FetchContent_Declare(
        SDL3_image
        GIT_REPOSITORY https://github.com/libsdl-org/SDL_image.git
        GIT_TAG release-3.2.6
        GIT_SHALLOW TRUE
    )
    FetchContent_MakeAvailable(SDL3_image)
endif()
if(NOT TARGET SDL3_image::SDL3_image)
    message(FATAL_ERROR "SDL3_image 3.2.6 PNG target was not created")
endif()
# SDL_image builds disabled-format stubs alongside the stb PNG backend.
# Silence their unused-parameter warnings without changing project warning policy.
if(TARGET SDL3_image-shared AND CMAKE_C_COMPILER_ID MATCHES "GNU|Clang")
    target_compile_options(SDL3_image-shared PRIVATE -Wno-unused-parameter)
endif()

# Generate prototype atlases into the build tree; generated PNGs are not
# committed. Without Python/Pillow the procedural fallback remains available.
option(EMBER_GENERATE_FIGHTER_ATLASES "Generate prototype fighter atlases" ON)
set(EMBER_ART_ASSETS_AVAILABLE OFF)
if(EMBER_GENERATE_FIGHTER_ATLASES)
    find_package(Python3 COMPONENTS Interpreter QUIET)
    if(Python3_Interpreter_FOUND)
        execute_process(
            COMMAND ${Python3_EXECUTABLE} -c "import PIL"
            RESULT_VARIABLE EMBER_PILLOW_RESULT
            OUTPUT_QUIET ERROR_QUIET
        )
        if(EMBER_PILLOW_RESULT EQUAL 0)
            set(EMBER_ART_ROOT "${CMAKE_BINARY_DIR}/generated-art")
            set(EMBER_KAELEN_ATLAS "${EMBER_ART_ROOT}/assets/fighters/kaelen/atlas.png")
            set(EMBER_TORGA_ATLAS "${EMBER_ART_ROOT}/assets/fighters/torga/atlas.png")
            add_custom_command(
                OUTPUT
                    "${EMBER_KAELEN_ATLAS}"
                    "${EMBER_ART_ROOT}/assets/fighters/kaelen/anim.json"
                    "${EMBER_TORGA_ATLAS}"
                    "${EMBER_ART_ROOT}/assets/fighters/torga/anim.json"
                COMMAND ${CMAKE_COMMAND} -E make_directory "${EMBER_ART_ROOT}/assets/data"
                COMMAND ${CMAKE_COMMAND} -E copy_if_different
                    "${CMAKE_SOURCE_DIR}/assets/data/moves.json"
                    "${EMBER_ART_ROOT}/assets/data/moves.json"
                COMMAND ${Python3_EXECUTABLE}
                    "${CMAKE_SOURCE_DIR}/tools/art/generate_pixel_art_spike.py"
                    --root "${EMBER_ART_ROOT}"
                DEPENDS
                    "${CMAKE_SOURCE_DIR}/tools/art/generate_pixel_art_spike.py"
                    "${CMAKE_SOURCE_DIR}/tools/validate_art_assets.py"
                    "${CMAKE_SOURCE_DIR}/assets/data/moves.json"
                COMMENT "Generating deterministic Kaelen/Torga prototype atlases"
                VERBATIM
            )
            add_custom_target(ember_fighter_assets DEPENDS
                "${EMBER_KAELEN_ATLAS}"
                "${EMBER_ART_ROOT}/assets/fighters/kaelen/anim.json"
                "${EMBER_TORGA_ATLAS}"
                "${EMBER_ART_ROOT}/assets/fighters/torga/anim.json"
            )
            set(EMBER_ART_ASSETS_AVAILABLE ON)
        else()
            message(WARNING "Pillow unavailable: using procedural fighter sprites")
        endif()
    else()
        message(WARNING "Python3 unavailable: using procedural fighter sprites")
    endif()
endif()

# -----------------------------------------------------------------------------
# Sources
# -----------------------------------------------------------------------------
set(EMBER_SOURCES
    # Core / gameplay / platform-agnostic sources. Both the desktop binary and
    # the WebAssembly binary include this set. The desktop-only entry point
    # (src/main.cpp) and the web-only entry point (src/main_emscripten.cpp)
    # are NOT in this list; the if(EMSCRIPTEN) block below picks exactly one.
    src/Core/App.cpp
    src/Core/Logger.cpp
    src/Core/Settings.cpp
    src/Core/Time.cpp

    src/Gameplay/Attack.cpp
    src/Gameplay/AiController.cpp
    src/Gameplay/Animation.cpp
    src/Gameplay/Fighter.cpp
    src/Gameplay/Sprite.cpp
    src/Gameplay/InputMap.cpp
    src/Gameplay/Match.cpp
    src/Gameplay/MatchInputAdapter.cpp

    src/Data/ContentPaths.cpp
    src/Data/Json.cpp
    src/Data/MoveContent.cpp
    src/Data/HitboxEngine.cpp

    src/Audio/Audio.cpp

    src/Graphics/AnimationCatalog.cpp
    src/Graphics/Renderer.cpp
    src/Graphics/Window.cpp

    src/Input/Gamepad.cpp
    src/Input/Haptics.cpp
    src/Input/InputManager.cpp

    src/Physics/Motion.cpp

    src/UI/BitmapFont.cpp
    src/UI/Hud.cpp
    src/UI/Menu.cpp

    src/World/Arena.cpp
)

# Exactly one entry point per platform. Listing both in the same target
# breaks the Emscripten build (SDL_main.h is missing from the web toolchain)
# and would also confuse the linker on the desktop. We add the right one
# to EMBER_SOURCES per platform before add_executable().
set(EMBER_DESKTOP_ENTRY src/main.cpp)
set(EMBER_WEB_ENTRY     src/main_emscripten.cpp)

if(EMSCRIPTEN)
    set(EMBER_SOURCES ${EMBER_SOURCES} ${EMBER_WEB_ENTRY})
else()
    set(EMBER_SOURCES ${EMBER_SOURCES} ${EMBER_DESKTOP_ENTRY})
endif()

add_executable(EmberClash ${EMBER_SOURCES})
ember_apply_deterministic_fp(EmberClash)
target_compile_definitions(EmberClash PRIVATE EMBER_SOURCE_DIR="${CMAKE_SOURCE_DIR}")
target_link_libraries(EmberClash PRIVATE SDL3_image::SDL3_image)
if(EMBER_ART_ASSETS_AVAILABLE)
    add_dependencies(EmberClash ember_fighter_assets)
endif()

# -----------------------------------------------------------------------------
# Platform-specific source and build configuration.
# -----------------------------------------------------------------------------
# Emscripten: the entry point is src/main_emscripten.cpp (already selected
# in EMBER_SOURCES above). The web entry calls App::step() from
# emscripten_set_main_loop(); see src/main_emscripten.cpp. No other gameplay
# source is platform-specific.
if(EMSCRIPTEN)
    # The shared include path lives at the top so both branches can use it.
    # Without this, web builds see "Graphics/Renderer.h file not found" because
    # every gameplay .cpp includes via the "Module/Header.h" relative form.
    target_include_directories(EmberClash PRIVATE
        ${CMAKE_SOURCE_DIR}/src
    )
    # The Emscripten SDL3 port (pulled in by -sUSE_SDL=3 below) installs
    # headers as <SDL/SDL.h> - the SDL2 layout. Our code uses the SDL3
    # upstream layout <SDL3/SDL.h> (which is what FetchContent provides).
    # To keep ONE set of includes in the codebase, we link the SDL3
    # static library that the same FetchContent_MakeAvailable above
    # already built; this gives us the proper headers AND the proper
    # library. The Emscripten -sUSE_SDL=3 flag below is still required
    # for the JS <-> SDL event bridge glue (HTML5 keyboard, canvas,
    # audio, etc.), but we don't use its headers or its static lib.
    target_link_libraries(EmberClash PRIVATE SDL3::SDL3 SDL3_image::SDL3_image)
    # Replace the desktop .exe output with the Emscripten triple
    # (EmberClash.html + EmberClash.js + EmberClash.wasm). The empty
    # SUFFIX is what tells CMake to use the Emscripten output layout
    # (.html as the primary artifact, .js / .wasm as sidecars) instead
    # of the default .exe. We do not set RUNTIME_OUTPUT_NAME because
    # that would clobber all three artifacts.
    set_target_properties(EmberClash PROPERTIES
        RUNTIME_OUTPUT_DIRECTORY  ${CMAKE_BINARY_DIR}/bin
        SUFFIX                    ""
    )
    # Required Emscripten link flags for SDL3 + browser:
    #   -sUSE_SDL=3     Tells emcc to link against the SDL3 port; this
    #                   pulls in <emscripten.h> glue, the HTML5 shell, and
    #                   the JS <-> SDL event bridge.
    #   -sALLOW_MEMORY_GROWTH=1  Lets the WebAssembly heap grow on demand
    #                   instead of failing on a fixed-size bump allocator.
    #   -sEXIT_RUNTIME=1 Ensures SDL_Quit() and friends actually run on
    #                   page close (otherwise the browser just kills the
    #                   worker without unwinding the WASM heap).
    # We deliberately do NOT enable ASYNCIFY (-sASYNCIFY): the gameplay
    # loop is plain synchronous C++ that never blocks on a JS callback,
    # so the ASYNCIFY code-size cost would buy us nothing.
    target_link_options(EmberClash PRIVATE
        "-sUSE_SDL=3"
        "-sALLOW_MEMORY_GROWTH=1"
        "-sSTACK_SIZE=2097152"
        "-sEXIT_RUNTIME=1"
        "--embed-file=${CMAKE_SOURCE_DIR}/assets/data/moves.json@/assets/data/moves.json"
        "--embed-file=${CMAKE_SOURCE_DIR}/assets/data/fighters@/assets/data/fighters"
        $<$<BOOL:${EMBER_ART_ASSETS_AVAILABLE}>:--embed-file=${EMBER_ART_ROOT}/assets/fighters@/assets/fighters>
    )
    # The deploy bundle is the source-tree web/ directory: hand-maintained
    # web/index.html (the player-facing page) plus the emcc-built
    # EmberClash.js + EmberClash.wasm that emcc produced in
    # ${CMAKE_BINARY_DIR}/bin. Copy the artifacts next to the HTML so
    # `python -m http.server` (or any static host) can serve the page
    # without a separate "publish" step. The .html inside web/ IS the
    # production page; we are NOT using --shell-file (the M8 spec
    # deliberately ships the page as a static asset instead of an emcc
    # shell template, so future M10 release work can edit the page
    # without re-running the emcc shell-template pass).
    add_custom_command(
        TARGET EmberClash POST_BUILD
        COMMAND ${CMAKE_COMMAND}
            -DEMIT_JS=$<TARGET_FILE:EmberClash>
            -DEMIT_WASM=$<TARGET_FILE:EmberClash>.wasm
            -DWEB_DIR=${CMAKE_SOURCE_DIR}/web
            -P ${CMAKE_SOURCE_DIR}/cmake/CopyWebArtifacts.cmake
        COMMENT "Copying EmberClash.js + EmberClash.wasm to web/"
    )
    add_custom_command(
        TARGET EmberClash POST_BUILD
        COMMAND ${CMAKE_COMMAND}
            -DMOVE_CATALOG=${CMAKE_SOURCE_DIR}/assets/data/moves.json
            -DDESTINATION_ROOT=${CMAKE_SOURCE_DIR}/web
            -P ${CMAKE_SOURCE_DIR}/cmake/CopyMoveCatalog.cmake
        COMMENT "Copying move content to web/assets/data/"
    )
    add_custom_command(
        TARGET EmberClash POST_BUILD
        COMMAND ${CMAKE_COMMAND} -E copy_directory
            "${CMAKE_SOURCE_DIR}/assets/data/fighters"
            "${CMAKE_SOURCE_DIR}/web/assets/data/fighters"
        COMMENT "Copying fighter-specific move catalogs into web/assets/data/"
    )
    if(EMBER_ART_ASSETS_AVAILABLE)
        add_custom_command(
            TARGET EmberClash POST_BUILD
            COMMAND ${CMAKE_COMMAND} -E copy_directory
                "${EMBER_ART_ROOT}/assets/fighters"
                "${CMAKE_SOURCE_DIR}/web/assets/fighters"
            COMMENT "Copying prototype fighter atlases into web/"
        )
    endif()
    # Note: nothing in src/Core/Time.cpp needs an Emscripten-specific clock.
    # SDL_GetPerformanceCounter maps to emscripten_get_now() under the hood.
else()
    target_include_directories(EmberClash PRIVATE
        ${CMAKE_SOURCE_DIR}/src
    )
    target_link_libraries(EmberClash PRIVATE
        SDL3::SDL3 SDL3_image::SDL3_image
    )
    # Place runtime artifacts in a dedicated directory so we can ship the DLL
    # alongside the executable.
    set_target_properties(EmberClash PROPERTIES
        RUNTIME_OUTPUT_DIRECTORY ${CMAKE_BINARY_DIR}/bin
    )

    add_custom_command(
        TARGET EmberClash POST_BUILD
        COMMAND ${CMAKE_COMMAND}
            -DMOVE_CATALOG=${CMAKE_SOURCE_DIR}/assets/data/moves.json
            -DDESTINATION_ROOT=$<TARGET_FILE_DIR:EmberClash>
            -P ${CMAKE_SOURCE_DIR}/cmake/CopyMoveCatalog.cmake
        COMMENT "Copying move content beside EmberClash executable"
    )
    add_custom_command(
        TARGET EmberClash POST_BUILD
        COMMAND ${CMAKE_COMMAND} -E copy_directory
            "${CMAKE_SOURCE_DIR}/assets/data/fighters"
            "$<TARGET_FILE_DIR:EmberClash>/assets/data/fighters"
        COMMENT "Copying fighter-specific move catalogs beside EmberClash"
    )
    if(EMBER_ART_ASSETS_AVAILABLE)
        add_custom_command(
            TARGET EmberClash POST_BUILD
            COMMAND ${CMAKE_COMMAND} -E copy_directory
                "${EMBER_ART_ROOT}/assets/fighters"
                "$<TARGET_FILE_DIR:EmberClash>/assets/fighters"
            COMMENT "Copying generated fighter atlases beside EmberClash"
        )
    endif()

    # On Windows, copy SDL3.dll next to the executable after every successful
    # link of the main target (Debug and Release configurations both need it).
    if(WIN32)
        add_custom_command(
            TARGET EmberClash POST_BUILD
            COMMAND ${CMAKE_COMMAND}
                -DSDL3_DLL=$<TARGET_FILE:SDL3::SDL3>
                -DAPP_DIR=$<TARGET_FILE_DIR:EmberClash>
                -P ${CMAKE_SOURCE_DIR}/cmake/CopySDL3DLL.cmake
            COMMENT "Copying SDL3.dll next to EmberClash.exe"
        )
        add_custom_command(
            TARGET EmberClash POST_BUILD
            COMMAND ${CMAKE_COMMAND} -E copy_if_different
                "$<TARGET_FILE:SDL3_image::SDL3_image>"
                "$<TARGET_FILE_DIR:EmberClash>"
            COMMENT "Copying SDL3_image.dll next to EmberClash.exe"
        )
    endif()
endif()

# -----------------------------------------------------------------------------
# Tests (CTest) - desktop only. Every tests/ember_test_*.cpp becomes one
# executable linked against a static library of the gameplay sources.
# Run: ctest --test-dir build --output-on-failure
# -----------------------------------------------------------------------------
if(NOT EMSCRIPTEN)
    option(EMBER_BUILD_TESTS "Build the CTest suites" ON)
    if(EMBER_BUILD_TESTS)
        enable_testing()
        set(EMBER_LIB_SOURCES ${EMBER_SOURCES})
        list(REMOVE_ITEM EMBER_LIB_SOURCES ${EMBER_DESKTOP_ENTRY})
        add_library(ember_lib STATIC ${EMBER_LIB_SOURCES})
        ember_apply_deterministic_fp(ember_lib)
        target_include_directories(ember_lib PUBLIC ${CMAKE_SOURCE_DIR}/src)
        target_compile_definitions(ember_lib PRIVATE EMBER_SOURCE_DIR="${CMAKE_SOURCE_DIR}")
        target_link_libraries(ember_lib PUBLIC SDL3::SDL3 SDL3_image::SDL3_image)
        file(GLOB EMBER_TEST_SOURCES CONFIGURE_DEPENDS ${CMAKE_SOURCE_DIR}/tests/ember_test_*.cpp)
        foreach(test_src ${EMBER_TEST_SOURCES})
            get_filename_component(test_name ${test_src} NAME_WE)
            add_executable(${test_name} ${test_src})
            target_link_libraries(${test_name} PRIVATE ember_lib)
            if(MSVC)
                target_compile_options(${test_name} PRIVATE /UNDEBUG)
            else()
                target_compile_options(${test_name} PRIVATE -UNDEBUG)
            endif()
            if(test_name STREQUAL "ember_test_move_content" OR
               test_name STREQUAL "ember_test_p3_move_scenarios")
                target_compile_definitions(${test_name} PRIVATE EMBER_SOURCE_DIR="${CMAKE_SOURCE_DIR}")
            endif()
            if(test_name STREQUAL "ember_test_p5_animation_catalog"
               AND EMBER_ART_ASSETS_AVAILABLE)
                add_dependencies(${test_name} ember_fighter_assets)
                target_compile_definitions(${test_name} PRIVATE
                    EMBER_GENERATED_ART_DIR="${EMBER_ART_ROOT}/assets/fighters")
            endif()
            set_target_properties(${test_name} PROPERTIES
                RUNTIME_OUTPUT_DIRECTORY ${CMAKE_BINARY_DIR}/bin)
            add_test(NAME ${test_name} COMMAND ${test_name})
            set_tests_properties(${test_name} PROPERTIES
                ENVIRONMENT "SDL_VIDEODRIVER=dummy;SDL_AUDIODRIVER=dummy")
        endforeach()

        # D-002 compiles the simulation independently at -O0 and -O2 as well
        # as the normal Release target above (typically -O3). The native replay
        # variants share the pinned SDL libraries but do not share game objects.
        foreach(variant IN ITEMS o0 o2)
            add_library(ember_lib_d002_${variant} STATIC ${EMBER_LIB_SOURCES})
            ember_apply_deterministic_fp(ember_lib_d002_${variant})
            target_include_directories(ember_lib_d002_${variant} PUBLIC
                ${CMAKE_SOURCE_DIR}/src
            )
            target_compile_definitions(ember_lib_d002_${variant} PRIVATE
                EMBER_SOURCE_DIR="${CMAKE_SOURCE_DIR}"
            )
            target_link_libraries(ember_lib_d002_${variant} PUBLIC
                SDL3::SDL3 SDL3_image::SDL3_image
            )
            add_executable(ember_test_d002_float_replay_${variant}
                tests/ember_test_d002_float_replay.cpp
            )
            target_link_libraries(ember_test_d002_float_replay_${variant} PRIVATE
                ember_lib_d002_${variant}
            )
            if(MSVC)
                target_compile_options(ember_test_d002_float_replay_${variant} PRIVATE /UNDEBUG)
                if(variant STREQUAL "o0")
                    target_compile_options(ember_lib_d002_${variant} PRIVATE /Od)
                    target_compile_options(ember_test_d002_float_replay_${variant} PRIVATE /Od)
                else()
                    target_compile_options(ember_lib_d002_${variant} PRIVATE /O2)
                    target_compile_options(ember_test_d002_float_replay_${variant} PRIVATE /O2)
                endif()
            else()
                target_compile_options(ember_test_d002_float_replay_${variant} PRIVATE -UNDEBUG)
                if(variant STREQUAL "o0")
                    target_compile_options(ember_lib_d002_${variant} PRIVATE -O0 -UNDEBUG)
                    target_compile_options(ember_test_d002_float_replay_${variant} PRIVATE -O0)
                else()
                    target_compile_options(ember_lib_d002_${variant} PRIVATE -O2)
                    target_compile_options(ember_test_d002_float_replay_${variant} PRIVATE -O2)
                endif()
            endif()
            set_target_properties(ember_test_d002_float_replay_${variant} PROPERTIES
                RUNTIME_OUTPUT_DIRECTORY ${CMAKE_BINARY_DIR}/bin
            )
        endforeach()

        # Deterministic AI-vs-AI matchup harness for P4 balance evidence.
        add_executable(ember_matchup_sim tools/matchup_sim/main.cpp)
        target_link_libraries(ember_matchup_sim PRIVATE ember_lib)
        target_include_directories(ember_matchup_sim PRIVATE ${CMAKE_SOURCE_DIR}/src)
        set_target_properties(ember_matchup_sim PROPERTIES
            RUNTIME_OUTPUT_DIRECTORY ${CMAKE_BINARY_DIR}/bin
        )
        add_test(NAME ember_matchup_smoke
            COMMAND ember_matchup_sim --matches 2 --max-ticks 1200 --seed 123456789)
        set_tests_properties(ember_matchup_smoke PROPERTIES
            ENVIRONMENT "SDL_VIDEODRIVER=dummy;SDL_AUDIODRIVER=dummy")
    endif()
endif()

# The native D-002 replay test is part of the normal CTest glob above. Build the
# exact same 100,000-tick harness for Node so the CI jobs can compare the
# authoritative simulation digest across Linux, Windows and WebAssembly.
if(EMSCRIPTEN)
    set(EMBER_D002_REPLAY_SOURCES ${EMBER_SOURCES})
    list(REMOVE_ITEM EMBER_D002_REPLAY_SOURCES ${EMBER_WEB_ENTRY})
    add_executable(ember_test_d002_float_replay
        ${EMBER_D002_REPLAY_SOURCES}
        tests/ember_test_d002_float_replay.cpp
    )
    ember_apply_deterministic_fp(ember_test_d002_float_replay)
    target_include_directories(ember_test_d002_float_replay PRIVATE
        ${CMAKE_SOURCE_DIR}/src
    )
    target_compile_definitions(ember_test_d002_float_replay PRIVATE
        EMBER_SOURCE_DIR="${CMAKE_SOURCE_DIR}"
    )
    target_link_libraries(ember_test_d002_float_replay PRIVATE
        SDL3::SDL3 SDL3_image::SDL3_image
    )
    target_link_options(ember_test_d002_float_replay PRIVATE
        "-sENVIRONMENT=node"
        "-sEXIT_RUNTIME=1"
        "-sALLOW_MEMORY_GROWTH=1"
        "-sSTACK_SIZE=2097152"
        "-sASSERTIONS=2"
        "-sSTACK_OVERFLOW_CHECK=2"
        "-sUSE_SDL=3"
        "--embed-file=${CMAKE_SOURCE_DIR}/assets/data/moves.json@/assets/data/moves.json"
        "--embed-file=${CMAKE_SOURCE_DIR}/assets/data/fighters@/assets/data/fighters"
    )
    set_target_properties(ember_test_d002_float_replay PROPERTIES
        RUNTIME_OUTPUT_DIRECTORY ${CMAKE_BINARY_DIR}/bin
        SUFFIX ".js"
    )

    foreach(variant IN ITEMS o0 o2)
        add_executable(ember_test_d002_float_replay_${variant}
            ${EMBER_D002_REPLAY_SOURCES}
            tests/ember_test_d002_float_replay.cpp
        )
        ember_apply_deterministic_fp(ember_test_d002_float_replay_${variant})
        target_include_directories(ember_test_d002_float_replay_${variant} PRIVATE
            ${CMAKE_SOURCE_DIR}/src
        )
        target_compile_definitions(ember_test_d002_float_replay_${variant} PRIVATE
            EMBER_SOURCE_DIR="${CMAKE_SOURCE_DIR}"
        )
        target_link_libraries(ember_test_d002_float_replay_${variant} PRIVATE
            SDL3::SDL3 SDL3_image::SDL3_image
        )
        if(variant STREQUAL "o0")
            target_compile_options(ember_test_d002_float_replay_${variant} PRIVATE -O0 -UNDEBUG)
        else()
            target_compile_options(ember_test_d002_float_replay_${variant} PRIVATE -O2 -UNDEBUG)
        endif()
        target_link_options(ember_test_d002_float_replay_${variant} PRIVATE
            "-sENVIRONMENT=node"
            "-sEXIT_RUNTIME=1"
            "-sALLOW_MEMORY_GROWTH=1"
        "-sSTACK_SIZE=2097152"
        "-sASSERTIONS=2"
        "-sSTACK_OVERFLOW_CHECK=2"
            "-sUSE_SDL=3"
            "--embed-file=${CMAKE_SOURCE_DIR}/assets/data/moves.json@/assets/data/moves.json"
            "--embed-file=${CMAKE_SOURCE_DIR}/assets/data/fighters@/assets/data/fighters"
        )
        set_target_properties(ember_test_d002_float_replay_${variant} PROPERTIES
            RUNTIME_OUTPUT_DIRECTORY ${CMAKE_BINARY_DIR}/bin
            SUFFIX ".js"
        )
    endforeach()
endif()

# -----------------------------------------------------------------------------
# Installation (basic layout for future distribution)
# -----------------------------------------------------------------------------
include(GNUInstallDirs)
install(TARGETS EmberClash
    RUNTIME DESTINATION ${CMAKE_INSTALL_BINDIR}
)
install(FILES assets/data/moves.json
    DESTINATION ${CMAKE_INSTALL_BINDIR}/assets/data
)
install(DIRECTORY assets/data/fighters/
    DESTINATION ${CMAKE_INSTALL_BINDIR}/assets/data/fighters
)
if(EMBER_ART_ASSETS_AVAILABLE)
    install(DIRECTORY "${EMBER_ART_ROOT}/assets/fighters/"
        DESTINATION "${CMAKE_INSTALL_BINDIR}/assets/fighters")
endif()