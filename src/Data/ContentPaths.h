#pragma once

#include <string>

namespace ember::data {

// Returns the directory containing the running executable, or an empty
// string when the platform cannot provide it. SDL allocation is released in
// the platform adapter; gameplay code sees only a standard string.
std::string executable_directory();

} // namespace ember::data
