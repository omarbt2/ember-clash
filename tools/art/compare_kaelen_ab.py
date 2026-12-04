#!/usr/bin/env python3
"""Validate that two Kaelen P5.1 exports share the same runtime contract.

This is a structural comparison only. It does not score visual quality or claim
that either export is production art.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import struct
import sys
from pathlib import Path
from typing import Any

PILOT_CLIPS = (
    "idle", "walk", "run", "jump", "jab", "ftilt", "fsmash", "hit_light", "ko"
)
ATTACK_CLIPS = {"jab": "jab", "ftilt": "ftilt", "fsmash": "fsmash"}
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


class ComparisonError(ValueError):
    pass


def read_png_size(path: Path) -> tuple[int, int]:
    with path.open("rb") as stream:
        header = stream.read(24)
    if len(header) != 24 or header[:8] != PNG_SIGNATURE or header[12:16] != b"IHDR":
        raise ComparisonError(f"{path}: invalid or truncated PNG header")
    width, height = struct.unpack(">II", header[16:24])
    if width < 1 or height < 1 or width > 4096 or height > 4096:
        raise ComparisonError(f"{path}: PNG dimensions outside 1..4096")
    return width, height


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def load_method(label: str, folder: Path, move_catalog_path: Path) -> dict[str, Any]:
    png_path = folder / "atlas.png"
    metadata_path = folder / "anim.json"
    if not png_path.is_file() or not metadata_path.is_file():
        raise ComparisonError(
            f"{label}: expected atlas.png and anim.json in {folder}"
        )

    width, height = read_png_size(png_path)
    try:
        metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
        moves = json.loads(move_catalog_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ComparisonError(f"{label}: cannot read JSON input: {exc}") from exc

    if metadata.get("version") != 1 or metadata.get("atlas_id") != "kaelen":
        raise ComparisonError(f"{label}: expected schema-v1 Kaelen animation metadata")
    if metadata.get("texture_size") != [width, height]:
        raise ComparisonError(f"{label}: PNG dimensions do not match anim.json")
    if metadata.get("cell_size") != 64:
        raise ComparisonError(f"{label}: P5.1 final frame cell must be 64x64")
    if not isinstance(metadata.get("clips"), dict):
        raise ComparisonError(f"{label}: clips must be an object")
    if not isinstance(moves.get("moves"), list):
        raise ComparisonError("Kaelen move catalog must contain a moves array")

    move_by_id = {item.get("id"): item for item in moves["moves"] if isinstance(item, dict)}
    clips: dict[str, Any] = {}
    total_frames = 0
    for clip_name in PILOT_CLIPS:
        clip = metadata["clips"].get(clip_name)
        if not isinstance(clip, dict):
            raise ComparisonError(f"{label}: missing pilot clip {clip_name}")
        frames = clip.get("frames")
        if not isinstance(frames, list) or not frames:
            raise ComparisonError(f"{label}: {clip_name} must have at least one frame")
        durations: list[int] = []
        anchors: list[tuple[int, int]] = []
        for index, frame in enumerate(frames):
            if not isinstance(frame, dict):
                raise ComparisonError(f"{label}: {clip_name}[{index}] must be an object")
            try:
                x, y = frame["x"], frame["y"]
                w, h = frame["w"], frame["h"]
                ticks = frame["duration_ticks"]
                anchor = frame["anchor"]
                ax, ay = anchor["x"], anchor["y"]
            except (KeyError, TypeError) as exc:
                raise ComparisonError(
                    f"{label}: {clip_name}[{index}] is missing frame/anchor fields"
                ) from exc
            values = (x, y, w, h, ticks, ax, ay)
            if any(type(value) is not int for value in values):
                raise ComparisonError(f"{label}: {clip_name}[{index}] fields must be integers")
            if w != 64 or h != 64 or ticks < 1:
                raise ComparisonError(f"{label}: {clip_name}[{index}] must be 64x64 with positive duration")
            if x < 0 or y < 0 or x + w > width or y + h > height:
                raise ComparisonError(f"{label}: {clip_name}[{index}] frame is outside the atlas")
            if not (0 <= ax <= 64 and 0 <= ay <= 64):
                raise ComparisonError(f"{label}: {clip_name}[{index}] anchor is outside its cell")
            durations.append(ticks)
            anchors.append((ax, ay))

        total_ticks = sum(durations)
        if clip_name in ATTACK_CLIPS:
            move_id = ATTACK_CLIPS[clip_name]
            move = move_by_id.get(move_id)
            if move is None:
                raise ComparisonError(f"Kaelen move catalog is missing {move_id}")
            expected = move.get("startup", 0) + move.get("active", 0) + move.get("recovery", 0)
            if total_ticks != expected:
                raise ComparisonError(
                    f"{label}: {clip_name} totals {total_ticks} ticks; move data requires {expected}"
                )
            if clip.get("move_id") != move_id:
                raise ComparisonError(f"{label}: {clip_name}.move_id must be {move_id}")

        clips[clip_name] = {
            "fps": clip.get("fps"),
            "loop": clip.get("loop"),
            "durations": durations,
            "anchors": anchors,
            "total_ticks": total_ticks,
            "frames": len(frames),
        }
        if type(clips[clip_name]["fps"]) is not int or type(clips[clip_name]["loop"]) is not bool:
            raise ComparisonError(f"{label}: {clip_name} needs integer fps and boolean loop")
        total_frames += len(frames)

    return {
        "method": label,
        "folder": str(folder),
        "atlas": {
            "width": width,
            "height": height,
            "bytes": png_path.stat().st_size,
            "sha256": sha256_file(png_path),
        },
        "metadata": {
            "bytes": metadata_path.stat().st_size,
            "sha256": sha256_file(metadata_path),
        },
        "pilot_clip_count": len(PILOT_CLIPS),
        "pilot_frame_count": total_frames,
        "clips": clips,
    }


def compare_exports(method_a: Path, method_b: Path, move_catalog: Path) -> dict[str, Any]:
    a = load_method("A_blender_3d", method_a, move_catalog)
    b = load_method("B_layered_2d", method_b, move_catalog)
    differences: list[str] = []
    for clip_name in PILOT_CLIPS:
        if a["clips"][clip_name] != b["clips"][clip_name]:
            differences.append(clip_name)
    if differences:
        raise ComparisonError(
            "A/B runtime contracts differ for: " + ", ".join(differences)
        )
    return {
        "schema": 1,
        "status": "STRUCTURAL_COMPARISON_PASSED",
        "visual_quality_scored": False,
        "production_method_selected": False,
        "shared_contract": "nine pilot clips; 64x64 cells; schema-v1; exact move timing and anchors",
        "methods": [a, b],
        "note": "Structural parity is not visual approval, hitbox approval, license clearance or G5 completion.",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--method-a", type=Path, required=True)
    parser.add_argument("--method-b", type=Path, required=True)
    parser.add_argument("--moves", type=Path, default=Path("assets/data/fighters/kaelen.json"))
    parser.add_argument("--output", type=Path, default=Path("kaelen-ab-report.json"))
    args = parser.parse_args()
    try:
        report = compare_exports(args.method_a, args.method_b, args.moves)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    except (ComparisonError, OSError) as exc:
        print(f"P5.1 A/B comparison failed: {exc}", file=sys.stderr)
        return 1
    print(f"P5.1 A/B structural comparison passed: {args.output}")
    print("Visual scoring and D-004 selection remain manual owner decisions.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
