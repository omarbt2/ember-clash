#include "Graphics/AnimationCatalog.h"

#include <cassert>
#include <string>

using namespace ember::gfx;

int main() {
    constexpr std::string_view fixture = R"json({
      "version": 1,
      "atlas_id": "test-fighter",
      "texture_size": [128, 64],
      "cell_size": 64,
      "anchor_space": "frame-local-pixels",
      "clips": {
        "idle": {
          "fps": 60,
          "loop": true,
          "frames": [
            {"x":0,"y":0,"w":64,"h":64,"duration_ticks":3,
             "anchor":{"x":32,"y":57},"events":[]},
            {"x":64,"y":0,"w":64,"h":64,"duration_ticks":5,
             "anchor":{"x":32,"y":57},"events":[]}
          ]
        },
        "jab": {
          "fps": 60,
          "loop": false,
          "move_id": "jab",
          "move_aliases": ["jab2","jab3"],
          "frames": [
            {"x":0,"y":0,"w":64,"h":64,"duration_ticks":2,
             "anchor":{"x":32,"y":57},"events":[]},
            {"x":64,"y":0,"w":64,"h":64,"duration_ticks":4,
             "anchor":{"x":32,"y":57},
             "events":["hit_active_start","sfx_attack"]}
          ]
        }
      }
    })json";

    AnimationCatalog catalog;
    std::string error;
    assert(catalog.load_json(fixture, error));
    assert(error.empty());
    assert(catalog.atlas_id() == "test-fighter");
    assert(catalog.texture_width() == 128);
    assert(catalog.texture_height() == 64);
    assert(catalog.cell_size() == 64);
    assert(catalog.clip_count() == 2);

    const AnimationClip* idle = catalog.find_clip("idle");
    assert(idle != nullptr && idle->loop && idle->duration_ticks == 8);
    assert(idle->frame_at(0)->x == 0);
    assert(idle->frame_at(2)->x == 0);
    assert(idle->frame_at(3)->x == 64);
    assert(idle->frame_at(8)->x == 0); // Loop wraps deterministically.

    const AnimationClip* jab = catalog.resolve_move("jab2");
    assert(jab != nullptr && jab->id == "jab");
    assert(catalog.resolve_move("jab3") == jab);
    assert(catalog.resolve_move("jab") == jab);
    assert(jab->frame_at(0)->x == 0);
    assert(jab->frame_at(2)->x == 64);
    assert(jab->frame_at(999)->x == 64); // One-shot clips clamp at the last frame.
    assert(jab->frame_at(2)->events.size() == 2);
    assert(jab->frame_at(2)->events[0] == "hit_active_start");
    assert(jab->frame_at(2)->events[1] == "sfx_attack");
    assert(catalog.resolve_move("missing") == nullptr);
    assert(catalog.frame_at("jab2", 2)->x == 64);
    assert(catalog.frame_at("jab3", 2)->x == 64);
    assert(catalog.frame_at("missing", 0) == nullptr);

    const auto rejects = [](std::string_view source) {
        AnimationCatalog invalid;
        std::string failure;
        return !invalid.load_json(source, failure) && !failure.empty();
    };
    assert(rejects(R"json({"version":2})json"));
    assert(rejects(R"json({"version":1,"atlas_id":"x","texture_size":[64,64],"cell_size":64,"anchor_space":"frame-local-pixels","clips":{"bad":{"fps":60,"loop":false,"frames":[{"x":60,"y":0,"w":64,"h":64,"duration_ticks":1,"anchor":{"x":32,"y":57}}]}}})json"));
    assert(rejects(R"json({"version":1,"atlas_id":"x","texture_size":[64,64],"cell_size":64,"anchor_space":"frame-local-pixels","clips":{"bad":{"fps":60,"loop":false,"frames":[{"x":0,"y":0,"w":64,"h":64,"duration_ticks":0,"anchor":{"x":32,"y":57}}]}}})json"));

#ifdef EMBER_GENERATED_ART_DIR
    for (const char* fighter : {"kaelen", "torga"}) {
        const std::string path = std::string{EMBER_GENERATED_ART_DIR}
            + "/" + fighter + "/anim.json";
        AnimationCatalog generated;
        assert(generated.load_file(path, error));
        assert(generated.atlas_id() == fighter);
        assert(generated.texture_width() == 384);
        assert(generated.texture_height() == 1344);
        assert(generated.clip_count() == 47);
        assert(generated.resolve_move("jab2") != nullptr);
        assert(generated.resolve_move("jab3") != nullptr);
        assert(generated.resolve_move("special_d") != nullptr);

        bool saw_active_marker = false;
        bool saw_attack_sfx = false;
        bool saw_impact_vfx = false;
        for (const char* clip_id : {"jab", "ftilt", "fsmash", "special_n", "special_s",
                                    "special_u", "special_d", "grab"}) {
            const AnimationClip* clip = generated.find_clip(clip_id);
            if (clip == nullptr) continue;
            for (const AnimationFrame& frame : clip->frames) {
                for (const std::string& event : frame.events) {
                    saw_active_marker = saw_active_marker || event == "hit_active_start";
                    saw_attack_sfx = saw_attack_sfx || event == "sfx_attack";
                    saw_impact_vfx = saw_impact_vfx || event == "vfx_impact";
                }
            }
        }
        assert(saw_active_marker && saw_attack_sfx && saw_impact_vfx);
    }
#endif
    return 0;
}
