#!/usr/bin/env python3
"""Build deterministic, frame-accurate weapon rigs for modular characters.

The source sprites are intentionally weaponless.  This tool derives one
normalized grip per animation frame from the declared frame PNG and keeps the
weapon as a separate interchangeable sprite.
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from statistics import median
import subprocess
from typing import Any

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
CHARACTER_ROOT = ROOT / "assets" / "modular" / "characters"
FPS_CHARACTER_ROOT = ROOT / "assets" / "modular" / "fps" / "characters"
FPS_PLAYER_SPRITE = (
    ROOT / "assets" / "modular" / "fps" / "player" / "akio" / "body" / "sprite.json"
)
ANIMATIONS = ("idle", "move", "attack", "hurt", "death")
LIVE_LAYERS = {"behind-body", "front-body"}
REAR_DIRECTIONS = {"back-left", "back", "back-right"}

# Targets are expressed inside the opaque character bounds.  The nearest
# contour pixel is then selected, so different silhouettes get different
# hand positions while identical inputs always produce identical output.
ENEMY_TARGETS: dict[str, tuple[tuple[float, float], tuple[float, float]]] = {
    "idle": ((0.72, 0.52), (0.43, 0.52)),
    "move": ((0.10, 0.50), (0.42, 0.50)),
    "attack": ((0.05, 0.43), (0.34, 0.47)),
    "hurt": ((0.10, 0.52), (0.40, 0.51)),
    "death": ((0.50, 0.52), (0.58, 0.52)),
}

# Each FPS direction owns a different grip profile.  These are authored target
# regions, not render-time offsets.  The builder resolves them against each
# actual frame contour and serializes the resulting sockets frame by frame.
FPS_DIRECTION_TARGETS: dict[
    str,
    dict[str, tuple[tuple[float, float], tuple[float, float]]],
] = {
    "left": ENEMY_TARGETS,
    "right": {
        animation: (
            (1.0 - primary[0], primary[1]),
            (1.0 - secondary[0], secondary[1]),
        )
        for animation, (primary, secondary) in ENEMY_TARGETS.items()
    },
    "front": {
        "idle": ((0.72, 0.50), (0.28, 0.50)),
        "move": ((0.69, 0.49), (0.31, 0.49)),
        "attack": ((0.78, 0.43), (0.22, 0.47)),
        "hurt": ((0.70, 0.51), (0.30, 0.51)),
        "death": ((0.58, 0.54), (0.42, 0.54)),
    },
    "back": {
        "idle": ((0.69, 0.51), (0.31, 0.51)),
        "move": ((0.67, 0.50), (0.33, 0.50)),
        "attack": ((0.75, 0.45), (0.25, 0.48)),
        "hurt": ((0.68, 0.52), (0.32, 0.52)),
        "death": ((0.57, 0.55), (0.43, 0.55)),
    },
}
FPS_DIRECTIONS = (
    "front",
    "front-left",
    "left",
    "back-left",
    "back",
    "back-right",
    "right",
    "front-right",
)
for _diagonal, (_axial, _side) in {
    "front-left": ("front", "left"),
    "back-left": ("back", "left"),
    "back-right": ("back", "right"),
    "front-right": ("front", "right"),
}.items():
    FPS_DIRECTION_TARGETS[_diagonal] = {
        animation: (
            (
                round(
                    (
                        FPS_DIRECTION_TARGETS[_axial][animation][0][0]
                        + FPS_DIRECTION_TARGETS[_side][animation][0][0]
                    )
                    / 2,
                    4,
                ),
                round(
                    (
                        FPS_DIRECTION_TARGETS[_axial][animation][0][1]
                        + FPS_DIRECTION_TARGETS[_side][animation][0][1]
                    )
                    / 2,
                    4,
                ),
            ),
            (
                round(
                    (
                        FPS_DIRECTION_TARGETS[_axial][animation][1][0]
                        + FPS_DIRECTION_TARGETS[_side][animation][1][0]
                    )
                    / 2,
                    4,
                ),
                round(
                    (
                        FPS_DIRECTION_TARGETS[_axial][animation][1][1]
                        + FPS_DIRECTION_TARGETS[_side][animation][1][1]
                    )
                    / 2,
                    4,
                ),
            ),
        )
        for animation in ANIMATIONS
    }
FRAME_Y_NUDGES: dict[str, tuple[float, ...]] = {
    "idle": (0.01, 0.00, -0.01, 0.00, 0.01, 0.00),
    "move": (0.04, 0.01, -0.02, 0.03, 0.00, 0.04),
    "attack": (0.04, 0.00, -0.07, 0.07, -0.02, 0.04),
    "hurt": (0.07, 0.02, 0.06, 0.00, -0.03, 0.05),
    "death": (0.00,) * 6,
}
BASE_SCALE = {
    "idle": 0.58,
    "move": 0.60,
    "attack": 0.66,
    "hurt": 0.54,
    "death": 0.0,
}

# Percentage of the opaque crop where the red ropes cross the withers.
# Right-facing views are measured from the right. Only the two profiles
# use identical art, the three-quarter paintings have distinct poses.
AKA_USHI_NECK_ANCHORS = {
    "side": {
        "idle": [(33, 14), (33, 11), (30, 16), (39, 29), (32, 16), (34, 12)],
        "move": [(30, 18), (29, 15), (30, 15), (30, 14), (28, 15), (28, 19)],
        "attack": [(32, 22), (34, 21), (33, 10), (32, 18), (32, 22), (37, 12)],
        "hurt": [(31, 21), (39, 24), (34, 12), (33, 23), (32, 15), (33, 16)],
        "death": [(31, 48), (32, 52), (34, 56), (35, 68), (36, 74), (36, 78)],
    },
    "front-left": {
        "idle": [(39, 15), (39, 12), (40, 10), (37, 9), (39, 12), (39, 12)],
        "move": [(35, 18), (37, 13), (33, 17), (33, 18), (32, 15), (33, 18)],
        "attack": [(33, 25), (37, 17), (41, 10), (36, 12), (31, 25), (37, 9)],
        "hurt": [(33, 21), (43, 12), (35, 10), (38, 11), (35, 14), (33, 10)],
    },
    "front-right": {
        "idle": [(34, 11), (34, 11), (33, 11), (33, 9), (34, 11), (33, 11)],
        "move": [(35, 13), (34, 13), (32, 11), (32, 11), (33, 10), (33, 14)],
        "attack": [(33, 23), (34, 23), (36, 12), (36, 16), (32, 19), (32, 9)],
        "hurt": [(31, 19), (33, 25), (31, 7), (37, 9), (32, 16), (33, 12)],
    },
    "back-left": {
        "idle": [(32, 13), (34, 13), (34, 12), (26, 13), (34, 12), (34, 13)],
        "move": [(30, 8), (33, 11), (28, 7), (27, 7), (31, 7), (34, 8)],
        "attack": [(31, 7), (32, 8), (29, 9), (31, 28), (35, 13), (31, 9)],
        "hurt": [(34, 5), (30, 14), (35, 12), (28, 12), (32, 11), (32, 12)],
    },
    "back-right": {
        "idle": [(38, 12), (34, 14), (29, 14), (31, 17), (31, 13), (39, 14)],
        "move": [(40, 12), (33, 13), (36, 12), (37, 12), (34, 12), (35, 11)],
        "attack": [(38, 8), (37, 9), (34, 13), (36, 6), (37, 6), (41, 8)],
        "hurt": [(35, 8), (28, 17), (25, 12), (31, 11), (35, 11), (36, 11)],
    },
    "front": {
        "idle": [(50, 26), (50, 26), (50, 26), (50, 21), (50, 25), (50, 25)],
        "move": [(50, 27), (49, 25), (51, 25), (49, 26), (50, 24), (49, 25)],
        "attack": [(49, 30), (51, 31), (50, 24), (51, 31), (49, 30), (50, 25)],
        "hurt": [(50, 29), (50, 32), (50, 23), (50, 23), (50, 27), (50, 25)],
    },
    "back": {
        "idle": [(50, 15), (50, 16), (50, 17), (50, 19), (50, 16), (50, 15)],
        "move": [(50, 14), (50, 14), (50, 13), (50, 13), (50, 15), (50, 15)],
        "attack": [(50, 14), (50, 15), (50, 27), (50, 30), (50, 20), (50, 14)],
        "hurt": [(50, 15), (50, 17), (50, 15), (50, 14), (50, 14), (50, 16)],
    },
}


def aka_ushi_attachment_rigs() -> dict[str, Any]:
    animations = {
        animation: [
            {
                "anchor": [x / 100, y / 100],
                "angle": 0.0,
                "scale": 0.0 if animation == "death" else 1.1,
                "layer": "hidden" if animation == "death" else "front-body",
            }
            for x, y in anchors
        ]
        for animation, anchors in AKA_USHI_NECK_ANCHORS["side"].items()
    }
    return {
        "neckRig": {
            "schema": 1,
            "coordinateSpace": "frame-normalized",
            "facing": "left",
            "renderOrder": ["body", "attachment"],
            "animations": animations,
            "directionalAnchors": {
                view: {
                    action: [[x / 100, y / 100] for x, y in anchors]
                    for action, anchors in poses.items()
                }
                for view, poses in AKA_USHI_NECK_ANCHORS.items()
                if view != "side"
            },
        },
    }


def read_json(path: Path) -> dict[str, Any]:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        if not path.exists() or path.stat().st_size != 0:
            raise
        relative = path.relative_to(ROOT).as_posix()
        restored = subprocess.run(
            ["git", "show", f"HEAD:{relative}"],
            cwd=ROOT,
            check=True,
            capture_output=True,
            text=True,
            encoding="utf-8",
        )
        return json.loads(restored.stdout)


def rounded(value: float) -> float:
    return round(float(value), 4)


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def opaque_geometry(
    frame_path: Path,
    sheet_path: Path | None = None,
    frame_index: int | None = None,
    frame_rect: list[int] | tuple[int, int, int, int] | None = None,
) -> tuple[int, int, tuple[int, int, int, int], list[tuple[int, int]]]:
    """Read a declared frame or crop it losslessly from its canonical sheet.

    Individual ``frames/`` PNGs are a regenerable cache and are intentionally
    git-ignored.  Rig generation must therefore remain deterministic when only
    the six-frame ``sheets/<animation>.png`` source is present.
    """

    if frame_path.exists():
        with Image.open(frame_path) as source:
            image = source.convert("RGBA")
    elif sheet_path is not None and sheet_path.exists() and frame_index is not None:
        with Image.open(sheet_path) as source:
            sheet = source.convert("RGBA")
        if frame_index < 0 or frame_index >= 6:
            raise ValueError(f"invalid frame index {frame_index}")
        if frame_rect is not None and len(frame_rect) == 4:
            x, y, frame_width, frame_height = map(int, frame_rect)
            # Per-animation sheets retain the master-atlas rect in metadata;
            # their local row always starts at y=0.
            local_y = y if y + frame_height <= sheet.height else 0
            if (
                x < 0
                or local_y < 0
                or frame_width <= 0
                or frame_height <= 0
                or x + frame_width > sheet.width
                or local_y + frame_height > sheet.height
            ):
                raise ValueError(
                    f"{sheet_path.relative_to(ROOT)} cannot crop {frame_rect}"
                )
            crop_box = (
                x,
                local_y,
                x + frame_width,
                local_y + frame_height,
            )
        else:
            if sheet.width % 6:
                raise ValueError(
                    f"{sheet_path.relative_to(ROOT)} cannot provide frame {frame_index}"
                )
            frame_width = sheet.width // 6
            crop_box = (
                frame_index * frame_width,
                0,
                (frame_index + 1) * frame_width,
                sheet.height,
            )
        image = sheet.crop(crop_box)
        sheet.close()
    else:
        raise FileNotFoundError(
            f"{frame_path.relative_to(ROOT)} missing and no canonical sheet fallback"
        )

    try:
        width, height = image.size
        alpha = image.getchannel("A")
        bounds = alpha.getbbox()
        if bounds is None:
            raise ValueError(f"{frame_path.relative_to(ROOT)} has no opaque pixels")
        pixels = alpha.load()
        x0, y0, x1, y1 = bounds
        contour: list[tuple[int, int]] = []
        for y in range(y0, y1):
            for x in range(x0, x1):
                if pixels[x, y] < 48:
                    continue
                if (
                    x == 0
                    or y == 0
                    or x == width - 1
                    or y == height - 1
                    or pixels[x - 1, y] < 48
                    or pixels[x + 1, y] < 48
                    or pixels[x, y - 1] < 48
                    or pixels[x, y + 1] < 48
                ):
                    contour.append((x, y))
        if not contour:
            raise ValueError(f"{frame_path.relative_to(ROOT)} has no opaque contour")
        return width, height, bounds, contour
    finally:
        image.close()


def target_in_bounds(
    bounds: tuple[int, int, int, int],
    target: tuple[float, float],
    y_nudge: float,
) -> tuple[float, float]:
    x0, y0, x1, y1 = bounds
    return (
        x0 + (x1 - x0) * target[0],
        y0 + (y1 - y0) * clamp(target[1] + y_nudge, 0.18, 0.75),
    )


def snap_contour(
    contour: list[tuple[int, int]],
    target: tuple[float, float],
    dimensions: tuple[int, int],
    avoid: tuple[float, float] | None = None,
) -> tuple[float, float]:
    width, height = dimensions
    target_x, target_y = target
    normalizer = max(1.0, min(width, height))

    def score(point: tuple[int, int]) -> float:
        px, py = point
        distance = math.hypot(px - target_x, py - target_y) / normalizer
        separation_penalty = 0.0
        if avoid is not None:
            separation = math.hypot(px - avoid[0], py - avoid[1]) / normalizer
            if separation < 0.08:
                separation_penalty = (0.08 - separation) * 4.0
        return distance + separation_penalty

    selected = min(contour, key=score)
    return float(selected[0]), float(selected[1])


def normalized_point(point: tuple[float, float], width: int, height: int) -> list[float]:
    # Half a pixel places the anchor inside the selected contour cell.
    return [
        rounded((point[0] + 0.5) / max(1, width)),
        rounded((point[1] + 0.5) / max(1, height)),
    ]


def rig_from_enemy_frame(
    frame_path: Path,
    animation: str,
    frame_index: int,
    category: str,
    direction: str = "left",
    sheet_path: Path | None = None,
    frame_rect: list[int] | tuple[int, int, int, int] | None = None,
) -> dict[str, Any]:
    width, height, bounds, contour = opaque_geometry(
        frame_path,
        sheet_path,
        frame_index,
        frame_rect,
    )
    target_profile = FPS_DIRECTION_TARGETS.get(direction, ENEMY_TARGETS)
    primary_target, secondary_target = target_profile[animation]
    y_nudge = FRAME_Y_NUDGES[animation][frame_index]
    primary_pixel = snap_contour(
        contour,
        target_in_bounds(bounds, primary_target, y_nudge),
        (width, height),
    )
    secondary_pixel = snap_contour(
        contour,
        target_in_bounds(bounds, secondary_target, y_nudge * 0.45),
        (width, height),
        avoid=primary_pixel,
    )
    primary = normalized_point(primary_pixel, width, height)
    secondary = normalized_point(secondary_pixel, width, height)
    delta_x = primary[0] - secondary[0]
    delta_y = primary[1] - secondary[1]
    angle = math.atan2(delta_y, delta_x)
    hand_span = math.hypot(delta_x, delta_y)
    category_scale = {
        "miniboss": 1.03,
        "boss": 1.05,
        "giant": 1.10,
    }.get(category, 1.0)
    span_scale = clamp(0.88 + hand_span * 1.35, 0.88, 1.18)
    scale = BASE_SCALE[animation] * category_scale * span_scale
    hidden = animation == "death"
    live_layer = (
        "behind-body" if direction in REAR_DIRECTIONS else "front-body"
    )
    return {
        "primaryHand": primary,
        "secondaryHand": secondary,
        "angle": rounded(angle if not hidden else 0.0),
        "scale": 0.0 if hidden else rounded(scale),
        "layer": "hidden" if hidden else live_layer,
    }


def legacy_mount_for_animation(sprite: dict[str, Any], animation: str) -> list[Any]:
    frame_entries = sprite.get("animations", {}).get(animation)
    if isinstance(frame_entries, list):
        frame_mounts = [
            frame.get("weaponMount")
            for frame in frame_entries
            if isinstance(frame, dict) and isinstance(frame.get("weaponMount"), list)
        ]
        if len(frame_mounts) == len(frame_entries) and frame_mounts:
            return frame_mounts
    weapon_mount = sprite.get("weaponMount") or {}
    animated = weapon_mount.get("animations")
    if isinstance(animated, dict):
        value = animated.get(animation)
        return value if isinstance(value, list) else []
    value = weapon_mount.get(animation)
    if isinstance(value, list) and value and isinstance(value[0], (int, float)):
        return [value] * 6
    return value if isinstance(value, list) else []


def rig_from_declared_mount(
    mount: list[Any],
    default_layer: str = "front-body",
) -> dict[str, Any]:
    x = float(mount[0]) if len(mount) > 0 else 0.5
    y = float(mount[1]) if len(mount) > 1 else 0.5
    angle = float(mount[2]) if len(mount) > 2 else 0.0
    scale = float(mount[3]) if len(mount) > 3 else 1.0
    alpha = float(mount[4]) if len(mount) > 4 else 1.0
    hand_span = 0.105
    secondary = [
        clamp(x - math.cos(angle) * hand_span, 0.0, 1.0),
        clamp(y - math.sin(angle) * hand_span, 0.0, 1.0),
    ]
    return {
        "primaryHand": [rounded(x), rounded(y)],
        "secondaryHand": [rounded(secondary[0]), rounded(secondary[1])],
        "angle": rounded(angle),
        "scale": rounded(scale if alpha > 0 else 0.0),
        "layer": default_layer if alpha > 0 else "hidden",
    }


def player_weapon_rig(sprite: dict[str, Any]) -> dict[str, Any]:
    default_layer = "front-body"
    animations: dict[str, list[dict[str, Any]]] = {}
    for animation in ANIMATIONS:
        mounts = legacy_mount_for_animation(sprite, animation)
        frames: list[dict[str, Any]] = []
        for index in range(6):
            mount = mounts[index] if index < len(mounts) else []
            frames.append(rig_from_declared_mount(mount, default_layer))
        animations[animation] = frames
    return {
        "schema": 1,
        "coordinateSpace": "frame-normalized",
        "facing": "right",
        "authorship": "declared-per-frame-mounts",
        "renderOrder": ["body", "weapon"],
        "animations": animations,
    }


def fps_enemy_rig_source(folder: Path, sprite: dict[str, Any]) -> dict[str, Any]:
    source = dict(sprite)
    source["animations"] = {
        animation: [
            {"file": f"frames/{animation}/{index:02d}.png"}
            for index in range(6)
        ]
        for animation in ANIMATIONS
    }
    return source


def enemy_weapon_rig(
    folder: Path,
    sprite: dict[str, Any],
    category: str,
    direction: str = "left",
) -> dict[str, Any]:
    animations: dict[str, list[dict[str, Any]]] = {}
    for animation in ANIMATIONS:
        declared_frames = sprite.get("animations", {}).get(animation, [])
        frames: list[dict[str, Any]] = []
        for index, frame in enumerate(declared_frames):
            if not isinstance(frame, dict) or not frame.get("file"):
                raise ValueError(
                    f"{folder.relative_to(ROOT)}/{animation}/{index}: frame file missing"
                )
            frames.append(
                rig_from_enemy_frame(
                    folder / frame["file"],
                    animation,
                    index,
                    category,
                    direction,
                    folder / "sheets" / f"{animation}.png",
                    frame.get("rect"),
                )
            )
        if len(frames) != 6:
            raise ValueError(
                f"{folder.relative_to(ROOT)}/{animation}: expected 6 frames, got {len(frames)}"
            )
        animations[animation] = frames
    return {
        "schema": 1,
        "coordinateSpace": "frame-normalized",
        "facing": direction,
        "authorship": "authored-direction-profile+frame-contour-snap",
        "renderOrder": ["body", "weapon"],
        "animations": animations,
    }


def fps_directional_weapon_rigs(
    fps_sprite: dict[str, Any],
    category: str,
) -> dict[str, Any]:
    directions = fps_sprite.get("fpsDirections")
    if not isinstance(directions, dict):
        return {}
    result: dict[str, Any] = {}
    for direction in FPS_DIRECTIONS:
        bank = directions.get(direction)
        if not isinstance(bank, dict):
            continue
        animations = bank.get("frames")
        if not isinstance(animations, dict):
            continue
        rig_animations: dict[str, list[dict[str, Any]]] = {}
        for animation in ANIMATIONS:
            paths = animations.get(animation)
            if not isinstance(paths, list) or len(paths) != 6:
                raise ValueError(
                    f"fpsDirections.{direction}.{animation}: expected 6 frame paths"
                )
            sheet_value = bank.get("animations", {}).get(animation)
            sheet_path = ROOT / str(sheet_value) if sheet_value else None
            rig_animations[animation] = [
                rig_from_enemy_frame(
                    ROOT / str(frame_path),
                    animation,
                    index,
                    category,
                    direction,
                    sheet_path,
                )
                for index, frame_path in enumerate(paths)
            ]
        result[direction] = {
            "schema": 1,
            "coordinateSpace": "frame-normalized",
            "facing": direction,
            "authorship": "authored-direction-profile+frame-contour-snap",
            "renderOrder": ["body", "weapon"],
            "animations": rig_animations,
        }
    return result


def apply_fps_weapon_grips(folder: Path, sprite: dict[str, Any], rig: dict[str, Any]) -> None:
    """Optional per-pose hand pixels when the outline follows a sleeve or belt.

    weapon-grips.json maps animation -> view -> six [x, y, x2, y2, pitch?].
    Coordinates are local to the original sheet cell. Pitch is in radians
    for one-handed weapons whose axis is independent of the free hand.
    """
    path = folder / "weapon-grips.json"
    if not path.is_file():
        return
    for animation, views in read_json(path).items():
        for direction, poses in views.items():
            label = f"{path.relative_to(ROOT)}: {animation}/{direction}"
            if animation not in ANIMATIONS or direction not in rig["directions"] or len(poses) != 6:
                raise ValueError(f"{label}: expected six poses in a declared direction")
            sheet_path = sprite["fpsDirections"][direction]["animations"][animation]
            with Image.open(ROOT / sheet_path) as sheet:
                alpha = sheet.convert("RGBA").getchannel("A")
            width, height = alpha.width // 6, alpha.height
            frames = rig["directions"][direction]["animations"][animation]
            for i, pose in enumerate(poses):
                if len(pose) not in (4, 5) or any(type(v) is not int for v in pose[:4]):
                    raise ValueError(f"{label}/{i}: expected two hand pixels and optional pitch")
                hands = [(pose[0], pose[1]), (pose[2], pose[3])]
                for x, y in hands:
                    if (not 0 <= x < width or not 0 <= y < height
                            or alpha.getpixel((i * width + x, y)) < 48):
                        raise ValueError(f"{label}/{i}: hand outside sprite at {x},{y}")
                primary, secondary = (normalized_point(hand, width, height) for hand in hands)
                frames[i].update(
                    primaryHand=primary,
                    secondaryHand=secondary,
                    angle=rounded(math.atan2(primary[1] - secondary[1], primary[0] - secondary[0])),
                )
                if len(pose) == 5:
                    if type(pose[4]) not in (int, float) or not math.isfinite(pose[4]):
                        raise ValueError(f"{label}/{i}: invalid pitch")
                    frames[i]["pitch"] = pose[4]
            if direction == "left":
                rig["animations"][animation] = frames


def lateral_render_scales(sprite: dict[str, Any]) -> dict[str, list[float]]:
    """Match the two preserved profiles to the six independently drawn poses.

    Scale the body and its hand coordinates around the ground anchor. The
    renderer preserves the weapon's projected length. Previously harmonized
    banks do not need a second adjustment.
    """
    banks = sprite.get("fpsDirections", {})
    views = [d for d in FPS_DIRECTIONS if d not in ("left", "right")]
    if not all(banks.get(d, {}).get("authoredDirection") for d in views):
        return {}

    def heights(direction: str, animation: str) -> list[int]:
        with Image.open(ROOT / banks[direction]["animations"][animation]) as sheet:
            alpha = sheet.convert("RGBA").getchannel("A")
            width = sheet.width // 6
            result = []
            for index in range(6):
                box = alpha.crop((index * width, 0, (index + 1) * width, sheet.height)).getbbox()
                if not box:
                    raise ValueError(f"Empty pose: {direction}/{animation}/{index}")
                result.append(box[3] - box[1])
            return result

    factors = {}
    for animation in ANIMATIONS:
        reference = list(zip(*(heights(d, animation) for d in views)))
        lateral = zip(heights("left", animation), heights("right", animation))
        factors[animation] = [
            rounded(min(1.0, median(poses) / median(profiles)))
            for poses, profiles in zip(reference, lateral)
        ]
    return factors


def character_sprite_paths() -> list[tuple[str, Path]]:
    result: list[tuple[str, Path]] = []
    for category_folder in sorted(path for path in CHARACTER_ROOT.iterdir() if path.is_dir()):
        for character_folder in sorted(path for path in category_folder.iterdir() if path.is_dir()):
            sprite_path = character_folder / "sprite.json"
            if sprite_path.exists():
                result.append((category_folder.name, sprite_path))
    return result


def write_or_check(
    path: Path,
    source: dict[str, Any],
    rig: dict[str, Any],
    check: bool,
    attachment_rigs: dict[str, Any] | None = None,
) -> bool:
    if check:
        return (
            source.get("weaponRig") == rig
            and (
                attachment_rigs is None
                or source.get("attachmentRigs") == attachment_rigs
            )
        )
    source["weaponRig"] = rig
    if attachment_rigs is not None:
        source["attachmentRigs"] = attachment_rigs
    path.write_text(
        json.dumps(source, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return True


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--check",
        action="store_true",
        help="Verify that every committed rig matches a clean deterministic rebuild.",
    )
    parser.add_argument(
        "--categories",
        nargs="*",
        default=[],
        help="Optional exact category folders for a parallel-safe partial rebuild.",
    )
    parser.add_argument(
        "--ids",
        nargs="*",
        default=[],
        help="Optional exact character IDs.",
    )
    args = parser.parse_args()

    stale: list[str] = []
    enemy_count = 0
    enemy_frames = 0
    enemy_fps_count = 0
    enemy_fps_frames = 0
    player_frames = 0
    for category, sprite_path in character_sprite_paths():
        if args.categories and category not in set(args.categories):
            continue
        if args.ids and sprite_path.parent.name not in set(args.ids):
            continue
        sprite = read_json(sprite_path)
        if category == "player":
            rig = player_weapon_rig(sprite)
            player_frames += sum(len(frames) for frames in rig["animations"].values())
        else:
            rig = enemy_weapon_rig(sprite_path.parent, sprite, category)
            enemy_count += 1
            enemy_frames += sum(len(frames) for frames in rig["animations"].values())
        attachment_rigs = (
            aka_ushi_attachment_rigs()
            if sprite_path.parent.name == "giant-02-aka-ushi"
            else None
        )
        if not write_or_check(
            sprite_path,
            sprite,
            rig,
            args.check,
            attachment_rigs,
        ):
            stale.append(str(sprite_path.relative_to(ROOT)).replace("\\", "/"))

        if category != "player":
            fps_sprite_path = (
                FPS_CHARACTER_ROOT / category / sprite_path.parent.name / "sprite.json"
            )
            if fps_sprite_path.exists():
                fps_sprite = read_json(fps_sprite_path)
                fps_rig = enemy_weapon_rig(
                    fps_sprite_path.parent,
                    fps_enemy_rig_source(fps_sprite_path.parent, fps_sprite),
                    category,
                )
                directional_rigs = fps_directional_weapon_rigs(
                    fps_sprite,
                    category,
                )
                if directional_rigs:
                    fps_rig["directions"] = directional_rigs
                    apply_fps_weapon_grips(fps_sprite_path.parent, fps_sprite, fps_rig)
                pristine = fps_sprite_path.parent / "sources-authored-six-way-v1" / "lateral-pristine-v1"
                if not pristine.is_dir():
                    factors = lateral_render_scales(fps_sprite)
                    if factors:
                        fps_rig["lateralRenderScales"] = factors
                enemy_fps_count += 1
                enemy_fps_frames += sum(
                    len(frames) for frames in fps_rig["animations"].values()
                )
                if not write_or_check(
                    fps_sprite_path,
                    fps_sprite,
                    fps_rig,
                    args.check,
                ):
                    stale.append(
                        str(fps_sprite_path.relative_to(ROOT)).replace("\\", "/")
                    )

    include_player = (
        not args.categories
        and not args.ids
    ) or "player" in set(args.categories) or "akio" in set(args.ids)
    if include_player:
        fps_player = read_json(FPS_PLAYER_SPRITE)
        fps_rig = player_weapon_rig(fps_player)
        player_frames += sum(len(frames) for frames in fps_rig["animations"].values())
        if not write_or_check(FPS_PLAYER_SPRITE, fps_player, fps_rig, args.check):
            stale.append(str(FPS_PLAYER_SPRITE.relative_to(ROOT)).replace("\\", "/"))

    report = {
        "mode": "check" if args.check else "write",
        "enemies": enemy_count,
        "enemyRigFrames": enemy_frames,
        "fpsEnemies": enemy_fps_count,
        "fpsEnemyRigFrames": enemy_fps_frames,
        "playerRigFrames": player_frames,
        "stale": stale,
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 1 if stale else 0


if __name__ == "__main__":
    raise SystemExit(main())
