import json
import struct
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "art"))
from compare_kaelen_ab import ComparisonError, compare_exports


def write_png_header(path: Path, width: int = 64, height: int = 64) -> None:
    path.write_bytes(
        b"\x89PNG\r\n\x1a\n"
        + struct.pack(">I", 13) + b"IHDR"
        + struct.pack(">II", width, height)
        + bytes([8, 6, 0, 0, 0])
        + b"\x00\x00\x00\x00"
    )


def make_export(folder: Path, *, jab_ticks=(3, 2, 6), include_ko=True) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    write_png_header(folder / "atlas.png", 64, 64)
    clips = {}
    for name in ("idle", "walk", "run", "jump", "jab", "ftilt", "fsmash", "hit_light", "ko"):
        if name == "ko" and not include_ko:
            continue
        durations = list(jab_ticks) if name == "jab" else (
            [8, 3, 14] if name == "ftilt" else
            [16, 4, 26] if name == "fsmash" else [1]
        )
        clips[name] = {
            "fps": 60,
            "loop": name in ("idle", "walk", "run"),
            "move_id": name if name in ("jab", "ftilt", "fsmash") else None,
            "frames": [
                {"x": 0, "y": 0, "w": 64, "h": 64,
                 "duration_ticks": ticks, "anchor": {"x": 32, "y": 57}, "events": []}
                for ticks in durations
            ],
        }
    (folder / "anim.json").write_text(json.dumps({
        "version": 1, "atlas_id": "kaelen", "texture_size": [64, 64],
        "cell_size": 64, "anchor_space": "frame-local-pixels", "clips": clips,
    }), encoding="utf-8")


class KaelenAbComparisonTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.a = self.root / "A"
        self.b = self.root / "B"
        self.moves = self.root / "kaelen.json"
        make_export(self.a)
        make_export(self.b)
        move_ids = {
            "jab": (3, 2, 6),
            "ftilt": (8, 3, 14),
            "fsmash": (16, 4, 26),
        }
        self.moves.write_text(json.dumps({"moves": [
            {"id": name, "startup": v[0], "active": v[1], "recovery": v[2]}
            for name, v in move_ids.items()
        ]}), encoding="utf-8")

    def tearDown(self):
        self.temp.cleanup()

    def test_identical_exports_pass_structural_contract(self):
        report = compare_exports(self.a, self.b, self.moves)
        self.assertEqual(report["status"], "STRUCTURAL_COMPARISON_PASSED")
        self.assertFalse(report["visual_quality_scored"])
        self.assertEqual(report["methods"][0]["pilot_clip_count"], 9)

    def test_missing_clip_fails(self):
        make_export(self.b, include_ko=False)
        with self.assertRaisesRegex(ComparisonError, "missing pilot clip ko"):
            compare_exports(self.a, self.b, self.moves)

    def test_attack_timing_mismatch_fails(self):
        make_export(self.b, jab_ticks=(3, 3, 6))
        with self.assertRaisesRegex(ComparisonError, "jab totals 12 ticks"):
            compare_exports(self.a, self.b, self.moves)

    def test_runtime_contract_mismatch_fails(self):
        make_export(self.b, jab_ticks=(3, 2, 6))
        data = json.loads((self.b / "anim.json").read_text(encoding="utf-8"))
        data["clips"]["idle"]["frames"][0]["anchor"]["x"] = 31
        (self.b / "anim.json").write_text(json.dumps(data), encoding="utf-8")
        with self.assertRaisesRegex(ComparisonError, "runtime contracts differ for: idle"):
            compare_exports(self.a, self.b, self.moves)


if __name__ == "__main__":
    unittest.main()
