"""Exporte les actions FPS d'Akio depuis leurs planches ImageGen 3 × 2."""

import argparse
import json
from pathlib import Path

from PIL import Image

import build_hero_sheets_v2 as hero


ROOT = Path(__file__).resolve().parents[1] / hero.FPS_ROOT
SOURCES = ROOT / "sources-actions"
WIDTH, HEIGHT = hero.FPS_FRAME_SIZE
# Creux de la prise dans chaque case source de 512 × 512 et angle en radians
# avant l'alignement du katana. Ordre de lecture de la planche, ligne par ligne.
GRIPS = {
    "guard": [
        (245, 220, -1.78), (257, 172, -2.02), (325, 117, -2.46),
        (328, 94, -2.73), (312, 107, -2.68), (309, 107, -2.66),
    ],
    "parry": [
        (333, 139, -2.66), (234, 95, -2.34), (113, 118, -1.86),
        (103, 157, -1.59), (201, 145, -2.11), (296, 136, -2.66),
    ],
    "dodge": [
        (242, 168, -1.78), (158, 203, -1.96), (92, 267, -2.20),
        (93, 298, -2.30), (146, 216, -2.04), (222, 164, -1.78),
    ],
    "counter": [
        (166, 173, -2.08), (64, 290, -1.28), (220, 168, -1.67),
        (349, 87, -2.56), (326, 132, -2.26), (217, 168, -1.78),
    ],
    "heavy": [
        (261, 146, -1.97), (249, 79, -2.58), (220, 193, -2.17),
        (229, 261, -1.47), (220, 307, -1.23), (217, 174, -1.78),
    ],
    "combo2": [
        (76, 136, -1.63), (79, 205, -1.36), (189, 241, -1.79),
        (384, 217, -2.72), (330, 244, -2.41), (209, 190, -1.83),
    ],
    "combo3": [
        (240, 186, -1.86), (240, 287, -1.69), (229, 133, -1.62),
        (256, 82, -1.62), (121, 185, -1.49), (156, 169, -1.76),
    ],
    "stagger": [
        (215, 164, -1.86), (310, 216, -2.13), (390, 142, -2.60),
        (332, 266, -2.85), (310, 194, -2.38), (201, 154, -1.86),
    ],
    "interact": [
        (329, 344, -2.34), (322, 344, -2.34), (317, 344, -2.34),
        (329, 344, -2.34), (322, 344, -2.34), (317, 344, -2.34),
    ],
    "stow": [
        (247, 221, -1.78), (166, 242, -2.30), (162, 263, -3.27),
        (193, 272, -4.11), (134, 346, -4.71), (106, 406, -4.84),
    ],
    "draw": [
        (134, 406, -4.84), (255, 325, -4.93), (295, 251, -4.23),
        (318, 159, -3.47), (307, 149, -2.12), (230, 181, -1.81),
    ],
}


def load_cells(action):
    with Image.open(SOURCES / f"{action}.png") as source:
        if source.size != (1536, 1024):
            raise ValueError(f"{action} demande six cellules de 512 × 512")
        sheet = hero.chroma_to_alpha(source)
    # Les deux manches traversent la ligne 438 de chaque pose. Couper ici
    # évite de caler le bas du cadre sur un pixel isolé du détourage.
    return [
        hero.keep_subject_components(sheet.crop((x, y, x + 512, y + 438)), "fps")
        for y in (0, 512) for x in (0, 512, 1024)
    ]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Comparer sans écrire")
    args = parser.parse_args()
    cells = {name: load_cells(name) for name in GRIPS}
    action_scale = hero.global_scale(
        (cell for row in cells.values() for cell in row), hero.FPS_FRAME_SIZE, (8, 8)
    )
    mounts = {}
    for action, poses in cells.items():
        # La pose de repos mesure 815 px dans l’export et 455 px
        # dans la première case de rangement. Garder ce rapport en dégainant.
        scale = 815 / 455 if action in ("stow", "draw") else action_scale
        sheet = Image.new("RGBA", (6 * WIDTH, HEIGHT))
        mounts[action] = []
        for index, (cell, grip) in enumerate(zip(poses, GRIPS[action], strict=True)):
            frame = hero.fit_fps_cell(cell, scale)
            # Même centrage horizontal et ancrage bas que fit_fps_cell.
            left, top, right, bottom = hero.alpha_bbox(cell)
            w, h = round((right - left) * scale), round((bottom - top) * scale)
            x, y, angle = grip
            u = (WIDTH - w) // 2 + round((x - left) * w / (right - left))
            v = HEIGHT - h + round((y - top) * h / (bottom - top))
            baseline = frame.getchannel("A").crop((0, HEIGHT - 1, WIDTH, HEIGHT))
            # Une seule manche large peut masquer l'absence de l'autre.
            sleeves = [baseline.crop((x0, 0, x0 + WIDTH // 2, 1)) for x0 in (0, WIDTH // 2)]
            if (frame.getpixel((u, v))[3] != 255 or baseline.histogram()[255] < 200
                    or any(sleeve.histogram()[255] < 64 for sleeve in sleeves)):
                raise ValueError(f"{action}/{index} prise ou manche sans contact")
            mounts[action].append([u, v, angle])
            sheet.alpha_composite(frame, (index * WIDTH, 0))
        path = ROOT / "body" / "sheets" / f"{action}.png"
        if args.check:
            with Image.open(path) as actual:
                if sheet.size != actual.size or sheet.tobytes() != actual.tobytes():
                    raise ValueError(f"{path} doit être régénéré")
        else:
            hero.save_png(sheet, path)
        print(f"{action} — 6 × {WIDTH}×{HEIGHT}")
    if mounts["stow"][-1] != mounts["draw"][0]:
        raise ValueError("Décalage de la prise au changement d’arme")
    path = SOURCES / "defense.json"
    if args.check:
        if mounts != json.loads(path.read_text(encoding="utf-8")):
            raise ValueError(f"{path} ne correspond plus aux poings")
    else:
        hero.write_json_atomic(path, mounts)


if __name__ == "__main__":
    main()
