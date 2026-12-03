#include "Data/ContentPaths.h"

#include <SDL3/SDL_filesystem.h>
#include <SDL3/SDL_stdinc.h>

#include <string>

namespace ember::data {

std::string executable_directory() {
    const char* base_path = SDL_GetBasePath();
    if (base_path == nullptr) return {};

    // SDL3 caches this const string internally; do not free or retain it.
    return std::string{base_path};
}

} // namespace ember::data
