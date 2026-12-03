import json
import struct
import sys
import tempfile
import unittest
import zlib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from validate_art_assets import ValidationError, validate_manifest
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "art"))
from generate_pixel_art_spike import (
    EXPECTED_MOVE_IDS, EXTRA_CATALOG_MOVE_IDS, build_clip_specs, generate,
 )


def chunk(kind: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xffffffff)


def png(path: Path, rgba: bytes) -> None:
    rows = b"".join(b"\x00" + rgba[y * 8:(y + 1) * 8] for y in range(2))
    ihdr = struct.pack(">IIBBBBB", 2, 2, 8, 6, 0, 0, 0)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr)
                     + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b""))


class ArtV2Tests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        (self.root / "assets" / "data").mkdir(parents=True)
        (self.root / "assets" / "fighters").mkdir(parents=True)
        self.atlas = self.root / "assets" / "fighters" / "kaelen.png"
        self.anim = self.root / "assets" / "fighters" / "anim.json"
        self.manifest = self.root / "assets" / "manifest.json"
        self.moves = self.root / "assets" / "data" / "moves.json"
        self.rgba = bytes([220, 100, 40, 255] * 4)
        self._write()

    def tearDown(self) -> None:
        self.temp.cleanup()

    def _write(self, *, duration: int = 11, required=None, rgba=None, anchor=None) -> None:
        png(self.atlas, self.rgba if rgba is None else rgba)
        frame = {"x": 0, "y": 0, "w": 2, "h": 2,
                 "duration_ticks": duration, "anchor": anchor or {"x": 1, "y": 2},
                 "events": ["hit_active_start"]}
        animation = {"version": 1, "atlas_id": "kaelen", "texture_size": [2, 2],
                     "clips": {"jab": {"fps": 60, "loop": False,
                                       "move_id": "jab", "frames": [frame]}}}
        self.anim.write_text(json.dumps(animation), encoding="utf-8")
        self.moves.write_text(json.dumps({"schema": 1, "moves": [
            {"id": "jab", "startup": 3, "active": 2, "recovery": 6}]}), encoding="utf-8")
        atlas = {"id": "kaelen", "texture": "assets/fighters/kaelen.png",
                 "animation": "assets/fighters/anim.json",
                 "move_catalog": "assets/data/moves.json",
                 "required_clips": required or ["jab"],
                 "license": {"creator": "Test", "license": "internal", "source": "fixture"}}
        self.manifest.write_text(json.dumps({"version": 2, "atlases": [atlas]}), encoding="utf-8")

    def test_valid_rgba_v2_manifest(self) -> None:
        self.assertIn("RGBA8 premultiplied PNG", validate_manifest(self.manifest)[0])

    def test_rejects_non_premultiplied_alpha(self) -> None:
        self._write(rgba=bytes([220, 20, 20, 100] * 4))
        with self.assertRaisesRegex(ValidationError, "premultiplied"):
            validate_manifest(self.manifest)

    def test_rejects_frame_outside_texture(self) -> None:
        self._write()
        data = json.loads(self.anim.read_text())
        data["clips"]["jab"]["frames"][0]["x"] = 1
        self.anim.write_text(json.dumps(data))
        with self.assertRaisesRegex(ValidationError, "exceeds"):
            validate_manifest(self.manifest)

    def test_rejects_invalid_anchor(self) -> None:
        self._write(anchor={"x": 3, "y": 2})
        with self.assertRaisesRegex(ValidationError, "outside frame bounds"):
            validate_manifest(self.manifest)

    def test_rejects_empty_frame(self) -> None:
        self._write(rgba=bytes([0, 0, 0, 0] * 4))
        with self.assertRaisesRegex(ValidationError, "fully transparent"):
            validate_manifest(self.manifest)

    def test_move_duration_must_match_catalog(self) -> None:
        self._write(duration=10)
        with self.assertRaisesRegex(ValidationError, "requires 11"):
            validate_manifest(self.manifest)

    def test_attack_requires_active_event(self) -> None:
        self._write()
        data = json.loads(self.anim.read_text())
        data["clips"]["jab"]["frames"][0]["events"] = []
        self.anim.write_text(json.dumps(data))
        with self.assertRaisesRegex(ValidationError, "hit_active_start"):
            validate_manifest(self.manifest)

    def test_requires_requested_clip_set(self) -> None:
        self._write(required=["jab", "walk"])
        with self.assertRaisesRegex(ValidationError, "missing required clips"):
            validate_manifest(self.manifest)

    def test_generator_accepts_19_catalog_moves_and_preserves_47_clip_contract(self) -> None:
        expected_ids = EXPECTED_MOVE_IDS | EXTRA_CATALOG_MOVE_IDS
        timings = {"grab": (6, 3, 24), "jab2": (4, 2, 8), "jab3": (6, 3, 14)}
        moves = [
            {"id": move_id, "startup": timings.get(move_id, (3, 2, 6))[0],
             "active": timings.get(move_id, (3, 2, 6))[1],
             "recovery": timings.get(move_id, (3, 2, 6))[2]}
            for move_id in sorted(expected_ids)
        ]
        self.moves.write_text(json.dumps({"schema": 1, "moves": moves}), encoding="utf-8")
        specs = build_clip_specs(self.root)
        self.assertEqual(len(specs), 47)
        by_id = {spec[0]: spec for spec in specs}
        self.assertEqual(set(by_id), {spec[0] for spec in specs})
        self.assertEqual({key for key in by_id if key not in {
            "idle", "walk", "run", "turn", "jump", "double_jump", "fall",
            "fast_fall", "land", "ledge_hang", "ledge_getup", "fsmash_charge",
            "usmash_charge", "dsmash_charge", "shield", "parry", "dodge", "grab",
            "pummel", "throw_f", "throw_b", "throw_u", "throw_d", "hit_light",
            "hit_heavy", "knockback", "ko", "respawn", "victory", "defeat",
            "surge_activate",
        }}, EXPECTED_MOVE_IDS)
        for move_id in EXPECTED_MOVE_IDS:
            self.assertEqual(by_id[move_id][1], [3, 2, 6])
        self.assertEqual(by_id["grab"][1], [6, 3, 24])
        self.assertEqual(by_id["grab"][3], "grab")
        self.assertEqual(EXTRA_CATALOG_MOVE_IDS, {"grab", "jab2", "jab3"})

        moves.pop()
        self.moves.write_text(json.dumps({"schema": 1, "moves": moves}), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "Move catalog IDs do not match"):
            build_clip_specs(self.root)

    def test_generator_outputs_grab_timing_and_jab_string_aliases(self) -> None:
        expected_ids = EXPECTED_MOVE_IDS | EXTRA_CATALOG_MOVE_IDS
        timings = {"grab": (6, 3, 24), "jab2": (4, 2, 8), "jab3": (6, 3, 14)}
        moves = [
            {"id": move_id, "startup": timings.get(move_id, (3, 2, 6))[0],
             "active": timings.get(move_id, (3, 2, 6))[1],
             "recovery": timings.get(move_id, (3, 2, 6))[2]}
            for move_id in sorted(expected_ids)
        ]
        self.moves.write_text(json.dumps({"schema": 1, "moves": moves}), encoding="utf-8")
        generate(self.root)
        animation = json.loads(
            (self.root / "assets" / "fighters" / "kaelen" / "anim.json").read_text(encoding="utf-8"))
        clips = animation["clips"]
        self.assertEqual(len(clips), 47)
        self.assertEqual(sum(frame["duration_ticks"] for frame in clips["grab"]["frames"]), 33)
        self.assertEqual(clips["grab"]["move_id"], "grab")
        self.assertEqual(clips["jab"]["move_aliases"], ["jab2", "jab3"])
        self.assertEqual(len(json.loads(self.manifest.read_text(encoding="utf-8"))["atlases"]), 2)

    def test_move_aliases_must_exist_in_catalog(self) -> None:
        self._write()
        data = json.loads(self.anim.read_text(encoding="utf-8"))
        data["clips"]["jab"]["move_aliases"] = ["missing_move"]
        self.anim.write_text(json.dumps(data), encoding="utf-8")
        with self.assertRaisesRegex(ValidationError, "missing from move catalog"):
            validate_manifest(self.manifest)

    def test_release_requires_all_47_clips(self) -> None:
        self._write()
        manifest = json.loads(self.manifest.read_text(encoding="utf-8"))
        manifest["atlases"][0]["license"]["license"] = "CC0-1.0"
        manifest["atlases"][0]["license"]["approved"] = True
        self.manifest.write_text(json.dumps(manifest), encoding="utf-8")
        with self.assertRaisesRegex(ValidationError, "missing required clips"):
            validate_manifest(self.manifest, release=True)

    def test_release_rejects_unapproved_license_even_with_all_clips(self) -> None:
        self._write()
        names = [
            "idle", "walk", "run", "turn", "jump", "double_jump", "fall",
            "fast_fall", "land", "ledge_hang", "ledge_getup", "jab", "ftilt",
            "utilt", "dtilt", "fsmash_charge", "fsmash", "usmash_charge",
            "usmash", "dsmash_charge", "dsmash", "nair", "fair", "bair", "uair", "dair",
            "special_n", "special_s", "special_u", "special_d", "shield",
            "parry", "dodge", "grab", "pummel", "throw_f", "throw_b",
            "throw_u", "throw_d", "hit_light", "hit_heavy", "knockback",
            "ko", "respawn", "victory", "defeat", "surge_activate",
        ]
        frame = {"x": 0, "y": 0, "w": 2, "h": 2, "duration_ticks": 1,
                 "anchor": {"x": 1, "y": 2}, "events": []}
        animation = {"version": 1, "atlas_id": "kaelen", "texture_size": [2, 2],
                     "clips": {name: {"fps": 60, "loop": False, "frames": [frame]}
                               for name in names}}
        self.anim.write_text(json.dumps(animation), encoding="utf-8")
        with self.assertRaisesRegex(ValidationError, "license.approved"):
            validate_manifest(self.manifest, release=True)

    def test_rejects_png_crc_corruption(self) -> None:
        raw = bytearray(self.atlas.read_bytes())
        raw[29] ^= 0x01
        self.atlas.write_bytes(raw)
        with self.assertRaisesRegex(ValidationError, "CRC mismatch"):
            validate_manifest(self.manifest)


if __name__ == "__main__":
    unittest.main(verbosity=2)
