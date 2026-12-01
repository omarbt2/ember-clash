#pragma once

#include <map>
#include <string>
#include <string_view>
#include <vector>

namespace ember::gfx {

struct AnimationFrame {
    int x{0};
    int y{0};
    int width{0};
    int height{0};
    int duration_ticks{1};
    float anchor_x{0.0f};
    float anchor_y{0.0f};
    std::vector<std::string> events;
};

struct AnimationClip {
    std::string id;
    std::string move_id;
    std::vector<std::string> move_aliases;
    int fps{60};
    bool loop{false};
    int duration_ticks{0};
    std::vector<AnimationFrame> frames;

    const AnimationFrame* frame_at(int tick) const noexcept;
};

// Strict, value-only reader for the schema-v1 anim.json emitted by the
// deterministic P5 atlas generator. It owns no SDL resources and is safe to
// use in headless tests. Failed loads leave the previous catalog unchanged.
class AnimationCatalog {
public:
    bool load_json(std::string_view source, std::string& error);
    bool load_file(const std::string& path, std::string& error);

    const AnimationClip* find_clip(std::string_view id) const noexcept;
    const AnimationClip* resolve_move(std::string_view move_id) const noexcept;
    const AnimationFrame* frame_at(std::string_view clip_id, int tick) const noexcept;

    std::string_view atlas_id() const noexcept { return atlas_id_; }
    int texture_width() const noexcept { return texture_width_; }
    int texture_height() const noexcept { return texture_height_; }
    int cell_size() const noexcept { return cell_size_; }
    std::size_t clip_count() const noexcept { return clips_.size(); }
    bool empty() const noexcept { return clips_.empty(); }

private:
    std::string atlas_id_;
    int texture_width_{0};
    int texture_height_{0};
    int cell_size_{0};
    std::map<std::string, AnimationClip, std::less<>> clips_;
};

} // namespace ember::gfx
