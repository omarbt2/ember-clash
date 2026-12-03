#!/usr/bin/env python3
"""Validate Ember Clash sprite-atlas manifests without third-party packages.

Manifest v1:
{
  "version": 1,
  "atlases": [{
    "id": "kaelen",
    "texture": "assets/fighters/kaelen.png",
    "license": {"creator": "...", "license": "...", "source": "..."},
    "clips": {"idle": {"fps": 10, "loop": true,
      "frames": [{"x": 0, "y": 0, "w": 64, "h": 64}]}}
  }]
}

The validator checks PNG dimensions/alpha, frame bounds and metadata. It does
not claim that frames are visually correct or that a license is legally valid.
"""
from __future__ import annotations

import argparse
import json
import struct
import math
import zlib
import sys
from pathlib import Path
from typing import Any

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


class ValidationError(ValueError):
    pass


def _object(value: Any, context: str) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise ValidationError(f"{context}: expected an object")
    return value


def _nonempty_string(value: Any, context: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValidationError(f"{context}: expected a non-empty string")
    return value.strip()


def read_png_header(path: Path) -> tuple[int, int, int, int]:
    try:
        with path.open("rb") as file:
            header = file.read(29)
    except OSError as exc:
        raise ValidationError(f"cannot read texture {path}: {exc}") from exc
    if len(header) < 29 or header[:8] != PNG_SIGNATURE:
        raise ValidationError(f"{path}: missing or truncated PNG header")
    length = struct.unpack(">I", header[8:12])[0]
    chunk_type = header[12:16]
    if length < 13 or chunk_type != b"IHDR":
        raise ValidationError(f"{path}: malformed PNG IHDR")
    width, height, bit_depth, color_type, compression, filtering, interlace = struct.unpack(
        ">IIBBBBB", header[16:29]
    )
    if width <= 0 or height <= 0:
        raise ValidationError(f"{path}: invalid image dimensions")
    if color_type not in (4, 6):
        raise ValidationError(f"{path}: PNG must include alpha (color type 4 or 6)")
    if bit_depth not in (8, 16):
        raise ValidationError(f"{path}: alpha PNG bit depth must be 8 or 16")
    if compression != 0 or filtering != 0 or interlace not in (0, 1):
        raise ValidationError(f"{path}: unsupported PNG header settings")
    return width, height, bit_depth, color_type



def _safe_art_path(root: Path, value: Any, context: str) -> Path:
    relative = Path(_nonempty_string(value, context))
    if relative.is_absolute():
        raise ValidationError(f"{context}: absolute paths are forbidden")
    resolved_root = root.resolve()
    resolved = (resolved_root / relative).resolve()
    try:
        resolved.relative_to(resolved_root)
    except ValueError as exc:
        raise ValidationError(f"{context}: path escapes project root") from exc
    return resolved


def _read_rgba8_png(path: Path) -> tuple[int, int, bytes]:
    """Read and verify a non-interlaced or interlaced-free RGBA8 PNG.

    Atlas production uses non-interlaced RGBA8. CRCs, image data, PNG filters,
    and premultiplied-alpha invariants are checked without third-party modules.
    """
    try:
        payload = path.read_bytes()
    except OSError as exc:
        raise ValidationError(f"cannot read texture {path}: {exc}") from exc
    if len(payload) < 33 or payload[:8] != PNG_SIGNATURE:
        raise ValidationError(f"{path}: missing or truncated PNG signature/IHDR")
    offset = 8
    width = height = bit_depth = color_type = None
    idat = bytearray()
    saw_iend = False
    while offset < len(payload):
        if offset + 12 > len(payload):
            raise ValidationError(f"{path}: truncated PNG chunk")
        length = struct.unpack(">I", payload[offset:offset + 4])[0]
        kind = payload[offset + 4:offset + 8]
        end = offset + 12 + length
        if end > len(payload):
            raise ValidationError(f"{path}: truncated {kind.decode('latin1')} chunk")
        chunk = payload[offset + 8:offset + 8 + length]
        expected_crc = struct.unpack(">I", payload[offset + 8 + length:end])[0]
        if (zlib.crc32(kind + chunk) & 0xffffffff) != expected_crc:
            raise ValidationError(f"{path}: CRC mismatch in {kind.decode('latin1')} chunk")
        if kind == b"IHDR":
            if width is not None or offset != 8 or length != 13:
                raise ValidationError(f"{path}: malformed or duplicate IHDR")
            width, height, bit_depth, color_type, compression, filtering, interlace = struct.unpack(
                ">IIBBBBB", chunk)
            if width < 1 or height < 1:
                raise ValidationError(f"{path}: invalid image dimensions")
            if bit_depth != 8 or color_type != 6:
                raise ValidationError(f"{path}: production atlases must be 8-bit RGBA PNGs")
            if compression != 0 or filtering != 0 or interlace != 0:
                raise ValidationError(f"{path}: production atlases must use standard non-interlaced PNG")
        elif kind == b"IDAT":
            if width is None or saw_iend:
                raise ValidationError(f"{path}: IDAT outside image-data section")
            idat.extend(chunk)
        elif kind == b"IEND":
            if length != 0:
                raise ValidationError(f"{path}: malformed IEND")
            saw_iend = True
            offset = end
            if offset != len(payload):
                raise ValidationError(f"{path}: bytes found after IEND")
            break
        offset = end
    if not saw_iend or width is None or height is None or not idat:
        raise ValidationError(f"{path}: missing required PNG chunks")
    if width > 4096 or height > 4096:
        raise ValidationError(f"{path}: atlas exceeds 4096x4096")
    if width * height * 4 > 16 * 1024 * 1024:
        raise ValidationError(f"{path}: estimated RGBA VRAM exceeds 16 MiB")
    try:
        raw = zlib.decompress(bytes(idat))
    except zlib.error as exc:
        raise ValidationError(f"{path}: invalid compressed image data: {exc}") from exc
    stride = width * 4
    if len(raw) != height * (stride + 1):
        raise ValidationError(f"{path}: decoded image data length is inconsistent")
    pixels = bytearray(height * stride)
    source = 0
    for y in range(height):
        filter_type = raw[source]
        source += 1
        row = raw[source:source + stride]
        source += stride
        base = y * stride
        prev = pixels[base - stride:base] if y else None
        for x in range(stride):
            left = pixels[base + x - 4] if x >= 4 else 0
            up = prev[x] if prev is not None else 0
            up_left = prev[x - 4] if prev is not None and x >= 4 else 0
            if filter_type == 0:
                predictor = 0
            elif filter_type == 1:
                predictor = left
            elif filter_type == 2:
                predictor = up
            elif filter_type == 3:
                predictor = (left + up) // 2
            elif filter_type == 4:
                p = left + up - up_left
                pa, pb, pc = abs(p - left), abs(p - up), abs(p - up_left)
                predictor = left if pa <= pb and pa <= pc else (up if pb <= pc else up_left)
            else:
                raise ValidationError(f"{path}: unsupported PNG filter {filter_type}")
            pixels[base + x] = (row[x] + predictor) & 0xff
    for i in range(0, len(pixels), 4):
        red, green, blue, alpha = pixels[i:i + 4]
        if red > alpha or green > alpha or blue > alpha:
            raise ValidationError(
                f"{path}: RGB exceeds alpha at pixel {i // 4}; PNG is not premultiplied-alpha safe")
    return width, height, bytes(pixels)


def _validate_manifest_v2(root_data: dict[str, Any], manifest_path: Path,
                          *, release: bool) -> list[str]:
    project_root = manifest_path.resolve().parent.parent
    atlases = root_data.get("atlases")
    if not isinstance(atlases, list) or not atlases:
        raise ValidationError("manifest.atlases: expected a non-empty array")
    release_clips = {
        "idle", "walk", "run", "turn", "jump", "double_jump", "fall", "fast_fall",
        "land", "ledge_hang", "ledge_getup", "jab", "ftilt", "utilt", "dtilt",
        "fsmash_charge", "fsmash", "usmash_charge", "usmash", "dsmash_charge", "dsmash", "nair",
        "fair", "bair", "uair", "dair", "special_n", "special_s", "special_u",
        "special_d", "shield", "parry", "dodge", "grab", "pummel", "throw_f",
        "throw_b", "throw_u", "throw_d", "hit_light", "hit_heavy", "knockback",
        "ko", "respawn", "victory", "defeat", "surge_activate",
    }
    seen: set[str] = set()
    summaries: list[str] = []
    for index, entry in enumerate(atlases):
        ctx = f"atlases[{index}]"
        atlas = _object(entry, ctx)
        atlas_id = _nonempty_string(atlas.get("id"), f"{ctx}.id")
        if atlas_id in seen:
            raise ValidationError(f"{ctx}.id: duplicate atlas id {atlas_id!r}")
        seen.add(atlas_id)
        texture_path = _safe_art_path(project_root, atlas.get("texture"), f"{ctx}.texture")
        width, height, pixels = _read_rgba8_png(texture_path)
        license_data = _object(atlas.get("license"), f"{ctx}.license")
        for field in ("creator", "license", "source"):
            _nonempty_string(license_data.get(field), f"{ctx}.license.{field}")
        license_label = str(license_data["license"]).strip().lower()
        if release and license_data.get("approved") is not True:
            raise ValidationError(
                f"{ctx}.license.approved: release requires explicit owner/legal approval (true)")
        if release and any(x in license_label for x in
                           ("unlicensed", "pending", "owner approval", "unknown", "internal")):
            raise ValidationError(
                f"{ctx}.license.license: release cannot ship unapproved license {license_label!r}")

        animation_path = _safe_art_path(
            project_root, atlas.get("animation"), f"{ctx}.animation")
        try:
            animation = _object(
                json.loads(animation_path.read_text(encoding="utf-8")),
                f"{ctx}.animation")
        except (OSError, UnicodeError, json.JSONDecodeError) as exc:
            raise ValidationError(f"cannot load {ctx}.animation {animation_path}: {exc}") from exc
        if type(animation.get("version")) is not int or animation["version"] != 1:
            raise ValidationError(f"{ctx}.animation.version: expected integer 1")
        if animation.get("atlas_id") != atlas_id:
            raise ValidationError(f"{ctx}.animation.atlas_id: does not match {atlas_id!r}")
        if animation.get("texture_size") != [width, height]:
            raise ValidationError(f"{ctx}.animation.texture_size: expected [{width}, {height}]")
        clips = _object(animation.get("clips"), f"{ctx}.animation.clips")
        required = atlas.get("required_clips", [])
        if not isinstance(required, list) or any(not isinstance(x, str) for x in required):
            raise ValidationError(f"{ctx}.required_clips: expected an array of clip names")
        missing = sorted((release_clips if release else set(required)) - set(clips))
        if missing:
            raise ValidationError(
                f"{ctx}.animation.clips: missing required clips: {', '.join(missing)}")
        if not clips:
            raise ValidationError(f"{ctx}.animation.clips: expected at least one clip")

        catalog_path = _safe_art_path(
            project_root, atlas.get("move_catalog", "assets/data/moves.json"),
            f"{ctx}.move_catalog")
        moves: dict[str, dict[str, int]] = {}
        if catalog_path.exists():
            try:
                catalog = _object(json.loads(catalog_path.read_text(encoding="utf-8")),
                                  f"{ctx}.move_catalog")
            except (OSError, UnicodeError, json.JSONDecodeError) as exc:
                raise ValidationError(f"cannot load move catalog {catalog_path}: {exc}") from exc
            if type(catalog.get("schema")) is not int or not isinstance(catalog.get("moves"), list):
                raise ValidationError(f"{ctx}.move_catalog: invalid schema or moves array")
            for move_index, move_value in enumerate(catalog["moves"]):
                move = _object(move_value, f"{ctx}.move_catalog.moves[{move_index}]")
                move_id = _nonempty_string(move.get("id"), f"{ctx}.move_catalog.move.id")
                moves[move_id] = {
                    key: move.get(key) for key in ("startup", "active", "recovery")
                }
                for key, value in moves[move_id].items():
                    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
                        raise ValidationError(f"{ctx}.move_catalog.{move_id}.{key}: expected integer >= 0")

        frame_count = 0
        for clip_name, clip_value in clips.items():
            clip_ctx = f"{ctx}.animation.clips.{clip_name}"
            clip = _object(clip_value, clip_ctx)
            fps = clip.get("fps")
            if isinstance(fps, bool) or not isinstance(fps, (int, float)) or not (0 < fps <= 240):
                raise ValidationError(f"{clip_ctx}.fps: expected a number in (0, 240]")
            if not isinstance(clip.get("loop"), bool):
                raise ValidationError(f"{clip_ctx}.loop: expected true or false")
            frames = clip.get("frames")
            if not isinstance(frames, list) or not frames:
                raise ValidationError(f"{clip_ctx}.frames: expected a non-empty array")
            total_ticks = 0
            all_events: list[str] = []
            for frame_index, frame_value in enumerate(frames):
                frame_ctx = f"{clip_ctx}.frames[{frame_index}]"
                frame = _object(frame_value, frame_ctx)
                rect = {}
                for key in ("x", "y", "w", "h"):
                    value = frame.get(key)
                    if isinstance(value, bool) or not isinstance(value, int):
                        raise ValidationError(f"{frame_ctx}.{key}: expected an integer")
                    rect[key] = value
                if rect["x"] < 0 or rect["y"] < 0 or rect["w"] <= 0 or rect["h"] <= 0:
                    raise ValidationError(f"{frame_ctx}: coordinates must be non-negative and size positive")
                if rect["x"] + rect["w"] > width or rect["y"] + rect["h"] > height:
                    raise ValidationError(f"{frame_ctx}: frame rectangle exceeds {width}x{height}")
                duration = frame.get("duration_ticks")
                if isinstance(duration, bool) or not isinstance(duration, int) or duration < 1:
                    raise ValidationError(f"{frame_ctx}.duration_ticks: expected integer >= 1")
                total_ticks += duration
                anchor = _object(frame.get("anchor"), f"{frame_ctx}.anchor")
                for key, limit in (("x", rect["w"]), ("y", rect["h"])):
                    value = anchor.get(key)
                    if isinstance(value, bool) or not isinstance(value, (int, float)):
                        raise ValidationError(f"{frame_ctx}.anchor.{key}: expected a number")
                    if not math.isfinite(float(value)) or value < 0 or value > limit:
                        raise ValidationError(f"{frame_ctx}.anchor.{key}: outside frame bounds")
                events = frame.get("events", [])
                if not isinstance(events, list) or any(not isinstance(e, str) or not e.strip() for e in events):
                    raise ValidationError(f"{frame_ctx}.events: expected an array of event names")
                all_events.extend(events)
                has_alpha = False
                stride = width * 4
                for y in range(rect["y"], rect["y"] + rect["h"]):
                    row = y * stride
                    for x in range(rect["x"], rect["x"] + rect["w"]):
                        if pixels[row + x * 4 + 3]:
                            has_alpha = True
                            break
                    if has_alpha:
                        break
                if not has_alpha:
                    raise ValidationError(f"{frame_ctx}: frame rectangle is fully transparent")
            frame_count += len(frames)
            move_id = clip.get("move_id")
            if move_id is not None:
                move_id = _nonempty_string(move_id, f"{clip_ctx}.move_id")
                if move_id not in moves:
                    raise ValidationError(f"{clip_ctx}.move_id: {move_id!r} missing from move catalog")
                expected = sum(moves[move_id].values())
                if total_ticks != expected:
                    raise ValidationError(
                        f"{clip_ctx}: duration is {total_ticks}; move {move_id!r} requires {expected}")
                if "hit_active_start" not in all_events:
                    raise ValidationError(f"{clip_ctx}: attack clip must declare hit_active_start event")
            aliases = clip.get("move_aliases", [])
            if not isinstance(aliases, list):
                raise ValidationError(f"{clip_ctx}.move_aliases: expected an array")
            seen_aliases: set[str] = set()
            for alias_index, alias_value in enumerate(aliases):
                alias = _nonempty_string(alias_value, f"{clip_ctx}.move_aliases[{alias_index}]")
                if alias not in moves:
                    raise ValidationError(f"{clip_ctx}.move_aliases: {alias!r} missing from move catalog")
                if alias == move_id or alias in seen_aliases:
                    raise ValidationError(f"{clip_ctx}.move_aliases: duplicate or primary move id {alias!r}")
                seen_aliases.add(alias)
        summaries.append(
            f"{atlas_id}: {len(clips)} clips, {frame_count} frames, "
            f"{width}x{height} RGBA8 premultiplied PNG ({width * height * 4} bytes VRAM)")
    return summaries


def validate_manifest(manifest_path: Path, *, release: bool = False) -> list[str]:
    try:
        raw = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise ValidationError(f"cannot load manifest {manifest_path}: {exc}") from exc

    root = _object(raw, "manifest")
    version = root.get("version")
    if type(version) is not int or version not in (1, 2):
        raise ValidationError("manifest.version: expected integer 1 or 2")
    if version == 2:
        return _validate_manifest_v2(root, manifest_path, release=release)
    atlases = root.get("atlases")
    if not isinstance(atlases, list) or not atlases:
        raise ValidationError("manifest.atlases: expected a non-empty array")

    project_root = manifest_path.resolve().parent.parent
    seen_ids: set[str] = set()
    summaries: list[str] = []
    for atlas_index, item in enumerate(atlases):
        ctx = f"atlases[{atlas_index}]"
        atlas = _object(item, ctx)
        atlas_id = _nonempty_string(atlas.get("id"), f"{ctx}.id")
        if atlas_id in seen_ids:
            raise ValidationError(f"{ctx}.id: duplicate atlas id {atlas_id!r}")
        seen_ids.add(atlas_id)

        texture_value = _nonempty_string(atlas.get("texture"), f"{ctx}.texture")
        texture_rel = Path(texture_value)
        if texture_rel.is_absolute():
            raise ValidationError(f"{ctx}.texture: absolute paths are forbidden")
        texture = (project_root / texture_rel).resolve()
        try:
            texture.relative_to(project_root)
        except ValueError as exc:
            raise ValidationError(f"{ctx}.texture: path escapes project root") from exc
        width, height, _, _ = read_png_header(texture)

        license_data = _object(atlas.get("license"), f"{ctx}.license")
        for field in ("creator", "license", "source"):
            _nonempty_string(license_data.get(field), f"{ctx}.license.{field}")

        clips = _object(atlas.get("clips"), f"{ctx}.clips")
        if not clips:
            raise ValidationError(f"{ctx}.clips: expected at least one animation clip")
        frame_total = 0
        for clip_name, clip_value in clips.items():
            clip_ctx = f"{ctx}.clips.{clip_name}"
            _nonempty_string(clip_name, f"{ctx}.clips key")
            clip = _object(clip_value, clip_ctx)
            fps = clip.get("fps")
            if isinstance(fps, bool) or not isinstance(fps, (int, float)) or not (0 < fps <= 240):
                raise ValidationError(f"{clip_ctx}.fps: expected a number in (0, 240]")
            if not isinstance(clip.get("loop"), bool):
                raise ValidationError(f"{clip_ctx}.loop: expected true or false")
            frames = clip.get("frames")
            if not isinstance(frames, list) or not frames:
                raise ValidationError(f"{clip_ctx}.frames: expected a non-empty array")
            for frame_index, frame_value in enumerate(frames):
                frame_ctx = f"{clip_ctx}.frames[{frame_index}]"
                frame = _object(frame_value, frame_ctx)
                values: dict[str, int] = {}
                for key in ("x", "y", "w", "h"):
                    value = frame.get(key)
                    if isinstance(value, bool) or not isinstance(value, int):
                        raise ValidationError(f"{frame_ctx}.{key}: expected an integer")
                    values[key] = value
                if values["x"] < 0 or values["y"] < 0 or values["w"] <= 0 or values["h"] <= 0:
                    raise ValidationError(f"{frame_ctx}: coordinates must be non-negative and size positive")
                if values["x"] + values["w"] > width or values["y"] + values["h"] > height:
                    raise ValidationError(f"{frame_ctx}: frame rectangle exceeds {width}x{height} texture")
            frame_total += len(frames)
        summaries.append(f"{atlas_id}: {len(clips)} clips, {frame_total} frames, {width}x{height} alpha PNG")
    return summaries


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", nargs="?", default="assets/manifest.json", type=Path)
    parser.add_argument("--release", action="store_true", help="require all 47 clips and approved licenses")
    args = parser.parse_args(argv)
    try:
        summaries = validate_manifest(args.manifest, release=args.release)
    except ValidationError as exc:
        print(f"ART ASSET VALIDATION FAILED: {exc}", file=sys.stderr)
        return 1
    for summary in summaries:
        print(f"PASS {summary}")
    print(f"ART ASSET VALIDATION PASSED: {len(summaries)} atlas(es)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
