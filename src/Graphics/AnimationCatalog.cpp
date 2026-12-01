#include "Graphics/AnimationCatalog.h"

#include "Data/Json.h"

#include <cmath>
#include <fstream>
#include <limits>
#include <set>
#include <sstream>
#include <utility>

namespace ember::gfx {

namespace {

constexpr std::size_t kMaxAnimationJsonBytes = 4U * 1024U * 1024U;
constexpr std::size_t kMaxClips = 96U;
constexpr std::size_t kMaxFramesPerClip = 256U;
constexpr std::size_t kMaxEventsPerFrame = 16U;
constexpr int kMaxTextureDimension = 16384;

bool fail(std::string& error, std::string message) {
    error = std::move(message);
    return false;
}

const data::json::Value* member(const data::json::Value& value,
                                std::string_view key,
                                std::string_view context,
                                std::string& error) {
    const auto* object = value.as_object();
    if (object == nullptr) {
        fail(error, std::string(context) + ": expected object");
        return nullptr;
    }
    const data::json::Value* found = value.find(key);
    if (found == nullptr) {
        fail(error, std::string(context) + "." + std::string(key) + ": missing field");
        return nullptr;
    }
    return found;
}

bool read_integer(const data::json::Value& value, int minimum, int maximum,
                  int& output, std::string_view context, std::string& error) {
    const double* number = value.as_number();
    if (number == nullptr || !std::isfinite(*number)
        || std::floor(*number) != *number
        || *number < static_cast<double>(minimum)
        || *number > static_cast<double>(maximum)) {
        return fail(error, std::string(context) + ": expected bounded integer");
    }
    output = static_cast<int>(*number);
    return true;
}

bool required_integer(const data::json::Value& object, std::string_view key,
                      int minimum, int maximum, int& output,
                      std::string_view context, std::string& error) {
    const auto* value = member(object, key, context, error);
    return value != nullptr
        && read_integer(*value, minimum, maximum, output,
                        std::string(context) + "." + std::string(key), error);
}

bool required_string(const data::json::Value& object, std::string_view key,
                     std::string& output, std::string_view context,
                     std::string& error) {
    const auto* value = member(object, key, context, error);
    if (value == nullptr) return false;
    const std::string* string = value->as_string();
    if (string == nullptr || string->empty() || string->size() > 128U) {
        return fail(error, std::string(context) + "." + std::string(key)
                           + ": expected non-empty string (max 128 bytes)");
    }
    output = *string;
    return true;
}

bool optional_string(const data::json::Value& object, std::string_view key,
                     std::string& output, std::string_view context,
                     std::string& error) {
    const auto* value = object.find(key);
    if (value == nullptr) return true;
    const std::string* string = value->as_string();
    if (string == nullptr || string->empty() || string->size() > 128U) {
        return fail(error, std::string(context) + "." + std::string(key)
                           + ": expected non-empty string (max 128 bytes)");
    }
    output = *string;
    return true;
}

bool required_boolean(const data::json::Value& object, std::string_view key,
                      bool& output, std::string_view context,
                      std::string& error) {
    const auto* value = member(object, key, context, error);
    if (value == nullptr) return false;
    const bool* boolean = value->as_bool();
    if (boolean == nullptr) {
        return fail(error, std::string(context) + "." + std::string(key)
                           + ": expected boolean");
    }
    output = *boolean;
    return true;
}

bool required_pair(const data::json::Value& object, std::string_view key,
                   float& x, float& y, float minimum, float maximum,
                   std::string_view context, std::string& error) {
    const auto* value = member(object, key, context, error);
    if (value == nullptr) return false;
    const auto* array = value->as_array();
    if (array == nullptr || array->size() != 2U) {
        return fail(error, std::string(context) + "." + std::string(key)
                           + ": expected a two-number array");
    }
    const double* first = (*array)[0].as_number();
    const double* second = (*array)[1].as_number();
    if (first == nullptr || second == nullptr
        || !std::isfinite(*first) || !std::isfinite(*second)
        || *first < minimum || *first > maximum
        || *second < minimum || *second > maximum) {
        return fail(error, std::string(context) + "." + std::string(key)
                           + ": coordinates outside supported range");
    }
    x = static_cast<float>(*first);
    y = static_cast<float>(*second);
    return true;
}

bool read_string_array(const data::json::Value& value,
                       std::vector<std::string>& output,
                       std::string_view context, std::size_t maximum,
                       std::string& error) {
    const auto* array = value.as_array();
    if (array == nullptr || array->size() > maximum) {
        return fail(error, std::string(context) + ": expected bounded string array");
    }
    output.clear();
    output.reserve(array->size());
    for (std::size_t index = 0; index < array->size(); ++index) {
        const std::string* text = (*array)[index].as_string();
        if (text == nullptr || text->empty() || text->size() > 128U) {
            return fail(error, std::string(context) + "[" + std::to_string(index)
                               + "]: expected non-empty string");
        }
        output.push_back(*text);
    }
    return true;
}

} // namespace

const AnimationFrame* AnimationClip::frame_at(int tick) const noexcept {
    if (frames.empty() || duration_ticks <= 0) return nullptr;
    if (tick < 0) tick = 0;
    if (loop) tick %= duration_ticks;
    else if (tick >= duration_ticks) tick = duration_ticks - 1;

    int cursor = 0;
    for (const AnimationFrame& frame : frames) {
        cursor += frame.duration_ticks;
        if (tick < cursor) return &frame;
    }
    return &frames.back();
}

bool AnimationCatalog::load_json(std::string_view source, std::string& error) {
    if (source.size() > kMaxAnimationJsonBytes) {
        return fail(error, "animation JSON exceeds 4 MiB limit");
    }

    data::json::Value root;
    data::json::ParseError parse_error;
    if (!data::json::parse(source, root, parse_error)) {
        return fail(error, "animation JSON parse error at "
                           + std::to_string(parse_error.line) + ":"
                           + std::to_string(parse_error.column) + ": "
                           + parse_error.message);
    }

    const auto* root_object = root.as_object();
    if (root_object == nullptr) return fail(error, "animation root must be an object");

    AnimationCatalog candidate;
    const auto* version_value = member(root, "version", "$", error);
    int version = 0;
    if (version_value == nullptr
        || !read_integer(*version_value, 1, 1, version, "$.version", error)) {
        return false;
    }
    if (!required_string(root, "atlas_id", candidate.atlas_id_, "$", error)) return false;
    if (!required_integer(root, "cell_size", 1, 256, candidate.cell_size_, "$", error))
        return false;
    std::string anchor_space;
    if (!required_string(root, "anchor_space", anchor_space, "$", error)) return false;
    if (anchor_space != "frame-local-pixels") {
        return fail(error, "$.anchor_space: unsupported anchor coordinate space");
    }

    const auto* texture_size = member(root, "texture_size", "$", error);
    if (texture_size == nullptr) return false;
    const auto* dimensions = texture_size->as_array();
    if (dimensions == nullptr || dimensions->size() != 2U
        || !read_integer((*dimensions)[0], 1, kMaxTextureDimension,
                         candidate.texture_width_, "$.texture_size[0]", error)
        || !read_integer((*dimensions)[1], 1, kMaxTextureDimension,
                         candidate.texture_height_, "$.texture_size[1]", error)) {
        if (error.empty()) fail(error, "$.texture_size: expected [width,height]");
        return false;
    }

    const auto* clips_value = member(root, "clips", "$", error);
    if (clips_value == nullptr) return false;
    const auto* clips_object = clips_value->as_object();
    if (clips_object == nullptr || clips_object->empty()
        || clips_object->size() > kMaxClips) {
        return fail(error, "$.clips: expected 1..96 clips");
    }

    std::set<std::string, std::less<>> names_and_moves;
    for (const auto& [clip_name, clip_value] : *clips_object) {
        if (clip_name.empty() || clip_name.size() > 128U) {
            return fail(error, "$.clips: invalid clip name");
        }
        AnimationClip clip;
        clip.id = clip_name;
        const std::string context = "$.clips." + clip_name;
        if (!required_integer(clip_value, "fps", 1, 240, clip.fps, context, error)
            || !required_boolean(clip_value, "loop", clip.loop, context, error)) {
            return false;
        }
        if (!optional_string(clip_value, "move_id", clip.move_id, context, error))
            return false;

        if (const auto* aliases = clip_value.find("move_aliases")) {
            if (!read_string_array(*aliases, clip.move_aliases,
                                   context + ".move_aliases", 32U, error)) return false;
        }

        const auto* frames_value = member(clip_value, "frames", context, error);
        if (frames_value == nullptr) return false;
        const auto* frames = frames_value->as_array();
        if (frames == nullptr || frames->empty()
            || frames->size() > kMaxFramesPerClip) {
            return fail(error, context + ".frames: expected 1..256 frames");
        }

        clip.frames.reserve(frames->size());
        int total_duration = 0;
        for (std::size_t frame_index = 0; frame_index < frames->size(); ++frame_index) {
            const data::json::Value& frame_value = (*frames)[frame_index];
            const std::string frame_context = context + ".frames["
                + std::to_string(frame_index) + "]";
            AnimationFrame frame;
            if (!required_integer(frame_value, "x", 0, candidate.texture_width_ - 1,
                                  frame.x, frame_context, error)
                || !required_integer(frame_value, "y", 0, candidate.texture_height_ - 1,
                                     frame.y, frame_context, error)
                || !required_integer(frame_value, "w", 1, candidate.cell_size_,
                                     frame.width, frame_context, error)
                || !required_integer(frame_value, "h", 1, candidate.cell_size_,
                                     frame.height, frame_context, error)
                || !required_integer(frame_value, "duration_ticks", 1, 36000,
                                     frame.duration_ticks, frame_context, error)) {
                return false;
            }
            if (frame.x + frame.width > candidate.texture_width_
                || frame.y + frame.height > candidate.texture_height_) {
                return fail(error, frame_context + ": frame rectangle exceeds atlas bounds");
            }

            const auto* anchor_value = member(frame_value, "anchor", frame_context, error);
            if (anchor_value == nullptr) return false;
            if (!required_pair(*anchor_value, "point", frame.anchor_x, frame.anchor_y,
                               -1024.0f, 1024.0f, frame_context + ".anchor", error)) {
                // Schema-v1 stores the anchor directly as {x,y}, not as a pair.
                const auto* anchor_x = member(*anchor_value, "x",
                                              frame_context + ".anchor", error);
                if (anchor_x == nullptr) return false;
                const auto* anchor_y = member(*anchor_value, "y",
                                              frame_context + ".anchor", error);
                if (anchor_y == nullptr) return false;
                const double* x = anchor_x->as_number();
                const double* y = anchor_y->as_number();
                if (x == nullptr || y == nullptr || !std::isfinite(*x)
                    || !std::isfinite(*y) || *x < -1024.0 || *x > 1024.0
                    || *y < -1024.0 || *y > 1024.0) {
                    return fail(error, frame_context + ".anchor: invalid x/y values");
                }
                frame.anchor_x = static_cast<float>(*x);
                frame.anchor_y = static_cast<float>(*y);
                error.clear();
            }

            if (const auto* events = frame_value.find("events")) {
                if (!read_string_array(*events, frame.events,
                                       frame_context + ".events",
                                       kMaxEventsPerFrame, error)) return false;
            }
            if (total_duration > 36000 - frame.duration_ticks) {
                return fail(error, context + ": total clip duration exceeds 36000 ticks");
            }
            total_duration += frame.duration_ticks;
            clip.frames.push_back(std::move(frame));
        }
        clip.duration_ticks = total_duration;
        if (!names_and_moves.insert(clip.id).second) {
            return fail(error, context + ": duplicate clip identifier");
        }
        if (!clip.move_id.empty()) {
            if (!names_and_moves.insert(clip.move_id).second) {
                return fail(error, context + ": duplicate move_id alias");
            }
        }
        for (const std::string& alias : clip.move_aliases) {
            if (!names_and_moves.insert(alias).second) {
                return fail(error, context + ": duplicate move alias " + alias);
            }
        }
        candidate.clips_.emplace(clip.id, std::move(clip));
    }

    atlas_id_.swap(candidate.atlas_id_);
    texture_width_ = candidate.texture_width_;
    texture_height_ = candidate.texture_height_;
    cell_size_ = candidate.cell_size_;
    clips_.swap(candidate.clips_);
    error.clear();
    return true;
}

bool AnimationCatalog::load_file(const std::string& path, std::string& error) {
    std::ifstream file(path, std::ios::binary);
    if (!file) return fail(error, "cannot open animation metadata: " + path);
    file.seekg(0, std::ios::end);
    const std::streamoff length = file.tellg();
    if (length < 0 || static_cast<std::uint64_t>(length) > kMaxAnimationJsonBytes) {
        return fail(error, "animation metadata file size is invalid: " + path);
    }
    file.seekg(0, std::ios::beg);
    std::string source(static_cast<std::size_t>(length), '\0');
    if (!source.empty()) file.read(source.data(), static_cast<std::streamsize>(source.size()));
    if (!file && !source.empty()) return fail(error, "cannot read animation metadata: " + path);
    return load_json(source, error);
}

const AnimationClip* AnimationCatalog::find_clip(std::string_view id) const noexcept {
    const auto found = clips_.find(id);
    return found == clips_.end() ? nullptr : &found->second;
}

const AnimationClip* AnimationCatalog::resolve_move(std::string_view move_id) const noexcept {
    if (const AnimationClip* direct = find_clip(move_id)) return direct;
    for (const auto& [name, clip] : clips_) {
        (void)name;
        if (clip.move_id == move_id) return &clip;
        for (const std::string& alias : clip.move_aliases) {
            if (alias == move_id) return &clip;
        }
    }
    return nullptr;
}

const AnimationFrame* AnimationCatalog::frame_at(std::string_view clip_id,
                                                 int tick) const noexcept {
    const AnimationClip* clip = find_clip(clip_id);
    return clip == nullptr ? nullptr : clip->frame_at(tick);
}

} // namespace ember::gfx
