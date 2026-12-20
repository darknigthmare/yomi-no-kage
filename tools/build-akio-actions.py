"""Prépare les actions 2D d'Akio à partir des planches originales 3 × 2."""

import argparse
import json
import math
from pathlib import Path

from PIL import Image

import build_hero_sheets_v2 as v2


ROOT = Path(__file__).resolve().parents[1] / v2.SIDE_ROOT
SOURCES = ROOT / "sources-actions"
WIDTH, HEIGHT = v2.SIDE_FRAME_SIZE
# Hauteur debout mesurée une fois par planche, pour conserver la taille
# des poses accroupies. Si les pieds bougent, suivre le bassin ou le centre
# des appuis en pixels de la cellule source.
ACTIONS = {
    "defense": {
        "guard": (409, None),
        "parry": (393, None),
        "dodge": (395, None),
        "counter": (389, None),
    },
    "movement": {
        "jump": (405, [260, 229, 193, 260, 230, 206]),
        "sprint": (400, [273, 212, 190, 290, 217, 186]),
        "heavy": (356, [244, 194, 183, 249, 194, 200]),
    },
    "combo": {
        "combo2": (366, None),
        "combo3": (360, None),
    },
    "reactions": {
        "stagger": (409, [276, 254, 232, 275, 255, 236]),
        "interact": (409, [276, 254, 232, 275, 255, 236]),
    },
    "swap": {
        "stow": (409, [276, 254, 232, 275, 255, 236]),
        "draw": (409, [276, 254, 232, 275, 255, 236]),
    },
}


def build(action, nominal_height, centers, palette):
    source = v2.chroma_to_alpha(Image.open(SOURCES / f"{action}.png"))
    if source.size != (1536, 1024):
        raise ValueError(f"{action} demande six cellules de 512 × 512 pixels")
    sheet = Image.new("RGBA", (6 * WIDTH, HEIGHT))
    scale = 131 / nominal_height
    for i in range(6):
        x, y = i % 3 * 512, i // 3 * 512
        cell = v2.keep_subject_components(source.crop((x, y, x + 512, y + 512)), "side")
        box = v2.alpha_bbox(cell)
        if not box or min(box[:2]) == 0 or max(box[2:]) == 512:
            raise ValueError(f"{action}/{i} absent ou coupé dans la source")
        if round((box[2] - box[0]) * scale) > WIDTH or round((box[3] - box[1]) * scale) > HEIGHT:
            raise ValueError(f"{action}/{i} dépasse la cellule cible")
        frame = v2.fit_side_cell(cell, action, scale)
        # Quand Akio replie les jambes en vol, conserver la hauteur du casque.
        lift = (13, 0, 34, 0, 0, 0)[i] if action == "jump" else 0
        if centers:
            left, top, right, _ = v2.alpha_bbox(frame)
            if top < lift:
                raise ValueError(f"{action}/{i} coupe le casque")
            target = round(WIDTH / 2 - (centers[i] - box[0]) * scale)
            dx = min(max(target - left, -left), WIDTH - right)
            anchored = Image.new("RGBA", frame.size)
            anchored.alpha_composite(frame, (dx, -lift))
            frame = anchored
        frame = v2.apply_side_palette(frame, palette)
        if v2.alpha_bbox(frame)[3] != HEIGHT - lift:
            raise ValueError(f"{action}/{i} perd son appui")
        sheet.alpha_composite(frame, (WIDTH * i, 0))
    return sheet


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--group", choices=ACTIONS, help="Limiter le traitement à un groupe")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Comparer sans écrire")
    mode.add_argument("--draft", action="store_true", help="Créer les planches avant d’annoter les mains")
    args = parser.parse_args()
    palette = v2.shared_palette([Image.open(ROOT / "sheets/idle.png")], v2.SIDE_PALETTE_COLORS)
    for group, actions in ACTIONS.items():
        if args.group and args.group != group:
            continue
        if not args.draft:
            grips = json.loads((SOURCES / f"{group}.json").read_text())
            if grips.keys() != actions.keys() or any(len(row) != 6 for row in grips.values()):
                raise ValueError(f"{group} demande six prises par action")
        for action, (height, centers) in actions.items():
            sheet = build(action, height, centers, palette)
            if not args.draft:
                for i, (x, y, angle) in enumerate(grips[action]):
                    if not (type(x) is int and type(y) is int and 0 <= x < WIDTH and 0 <= y < HEIGHT
                            and math.isfinite(angle)
                            and sheet.getpixel((i * WIDTH + x, y))[3] == 255):
                        raise ValueError(f"{action}/{i} présente une prise invalide")
            path = ROOT / "sheets" / f"{action}.png"
            if args.check:
                with Image.open(path) as actual:
                    if sheet.size != actual.size or sheet.tobytes() != actual.convert("RGBA").tobytes():
                        raise ValueError(f"{path} doit être régénéré")
            else:
                v2.save_png(sheet, path)
            print(f"{action}: 6 × {WIDTH}×{HEIGHT}")


if __name__ == "__main__":
    main()
