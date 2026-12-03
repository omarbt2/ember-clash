#include "Data/ContentPaths.h"

#include <SDL3/SDL_filesystem.h>
#include <SDL3/SDL_stdinc.h>

#include <string>

namespace ember::data {

std::string executable_directory() {
    char* base_path = SDL_GetBasePath();
    if (base_path == nullptr) return {};

    std::string result{base_path};
    SDL_free(base_path);
    return result;
}

} // namespace ember::data
