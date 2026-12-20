"""Régressions de silhouette et de détourage des planches FPS."""

import runpy
import unittest
from pathlib import Path

from PIL import Image
from sprite_pipeline import chroma_key, count_chroma_fringe


HERE = Path(__file__).resolve().parent
metrics = runpy.run_path(str(HERE / "validate-fps-enemies.py"))["silhouette_metrics"]


class SilhouetteTest(unittest.TestCase):
    def test_import_key_and_legacy_profiles(self):
        root = HERE.parent / "assets/modular/fps/characters/boss/new-cyber-shogun-zero/directions"
        self.assertEqual(chroma_key(root / "left/sheets/idle.png"), "magenta")
        self.assertEqual(chroma_key(root / "front-right/frames/idle/04.png"), "vert")
        sheet = root / "front-right/sheets/idle.png"
        with Image.open(sheet) as image:
            self.assertEqual(count_chroma_fringe(image, chroma_key(sheet)), 0)

    def test_key_boundaries_and_alpha(self):
        colors = bytes([
            205, 85, 170, 1, 204, 85, 170, 255, 255, 0, 255, 0,
            85, 205, 85, 1, 85, 204, 85, 255, 0, 255, 0, 0,
            0, 255, 0, 255,
        ])
        sample = Image.frombytes("RGBA", (7, 1), colors)
        self.assertEqual(count_chroma_fringe(sample), 1)
        self.assertEqual(count_chroma_fringe(sample, "vert"), 2)

    def test_raised_hand(self):
        sheet = HERE.parent / (
            "assets/modular/fps/characters/giant/giant-08-nuno-kyojin/"
            "directions/back-left/sheets/hurt.png"
        )
        with Image.open(sheet) as image:
            result = metrics(image.convert("RGBA").crop((480, 0, 576, 128)), False)
        self.assertEqual(result["headLobes"], 1)
        self.assertEqual(result["largeBodyComponents"], 1)

    def test_second_head_at_different_height(self):
        # Deux têtes décalées en hauteur sur un torse commun.
        alpha = bytes(
            255 if (20 <= x < 36 and y >= 32) or (60 <= x < 76 and y >= 42)
            or (20 <= x < 76 and y >= 64) else 0
            for y in range(128) for x in range(96)
        )
        mask = Image.frombytes("L", (96, 128), alpha)
        result = metrics(Image.merge("LA", (mask, mask)), False)
        self.assertEqual(result["headLobes"], 2)
        self.assertEqual(result["headCenterPixels"], 0)
        self.assertEqual(result["largeBodyComponents"], 1)


if __name__ == "__main__":
    unittest.main()
