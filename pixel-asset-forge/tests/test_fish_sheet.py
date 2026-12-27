"""魚のコマを 1 枚のシートにする道具（tools/fish_sheet.py）。

    .venv/bin/python -m unittest tests.test_fish_sheet
"""
from __future__ import annotations

import contextlib
import io
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "tools"))

import fish_sheet  # noqa: E402

NAMES = ("c1", "c2", "c3", "c4", "o1", "o2", "o3", "o4")


def frame(size: tuple[int, int], index: int) -> Image.Image:
    """左上の 1 画素だけに、コマごとに違う色を置いたコマ。"""
    image = Image.new("RGBA", size, (0, 0, 0, 0))
    image.putpixel((0, 0), (index * 20 % 256, 100, 200, 255))
    return image


def fish_grid(size: str, mark: int) -> str:
    width, height = (int(n) for n in size.split("x"))
    rows = [["."] * width for _ in range(height)]
    rows[2][2 + mark] = "o"
    return (f"# type: fish\n# size: {size}\n# light: upper-left\n# bg: transparent\n# map: o=contour\n"
            + "\n".join("".join(r) for r in rows) + "\n")


class BuildTest(unittest.TestCase):
    def test_four_columns_two_rows_closed_mouth_on_top(self):
        frames = {name: frame((32, 16), i) for i, name in enumerate(NAMES)}
        sheet = fish_sheet.build(frames)
        self.assertEqual(sheet.size, (128, 32))
        for i, name in enumerate(NAMES):
            x, y = (i % 4) * 32, (i // 4) * 16
            self.assertEqual(sheet.getpixel((x, y)), (i * 20, 100, 200, 255), name)

    def test_big_fish_sheet_is_192_by_48(self):
        frames = {name: frame((48, 24), i) for i, name in enumerate(NAMES)}
        self.assertEqual(fish_sheet.build(frames).size, (192, 48))

    def test_legend_fish_sheet_is_960_by_80(self):
        names = [f"{m}{n}" for m in "co" for n in range(1, 13)]
        frames = {name: frame((80, 40), i) for i, name in enumerate(names)}
        self.assertEqual(fish_sheet.build(frames).size, (960, 80))

    def test_twelve_columns_when_the_fish_has_twelve_frames(self):
        names = [f"{m}{n}" for m in "co" for n in range(1, 13)]
        frames = {name: frame((32, 16), i) for i, name in enumerate(names)}
        sheet = fish_sheet.build(frames)
        self.assertEqual(sheet.size, (384, 32))
        for i, name in enumerate(names):
            self.assertEqual(sheet.getpixel(((i % 12) * 32, (i // 12) * 16))[0], (i * 20) % 256, name)
        del frames["c12"]
        with self.assertRaises(fish_sheet.SheetError):
            fish_sheet.build(frames)

    def test_tall_fish_sheet_of_twelve_frames_is_288_by_48(self):
        names = [f"{m}{n}" for m in "co" for n in range(1, 13)]
        frames = {name: frame((24, 24), i) for i, name in enumerate(names)}
        self.assertEqual(fish_sheet.build(frames).size, (288, 48))

    def test_background_is_transparent(self):
        frames = {name: frame((32, 16), i) for i, name in enumerate(NAMES)}
        sheet = fish_sheet.build(frames)
        self.assertEqual(sheet.mode, "RGBA")
        self.assertEqual(sheet.getpixel((5, 5))[3], 0)
        self.assertEqual(sheet.getpixel((127, 31))[3], 0)

    def test_a_missing_frame_or_a_wrong_size_is_refused(self):
        frames = {name: frame((32, 16), i) for i, name in enumerate(NAMES)}
        missing = dict(frames)
        del missing["o4"]
        with self.assertRaises(fish_sheet.SheetError):
            fish_sheet.build(missing)
        mixed = dict(frames, c2=frame((48, 24), 1))
        with self.assertRaises(fish_sheet.SheetError):
            fish_sheet.build(mixed)
        odd = {name: frame((20, 10), i) for i, name in enumerate(NAMES)}
        with self.assertRaises(fish_sheet.SheetError):
            fish_sheet.build(odd)


class MainTest(unittest.TestCase):
    def test_main_writes_one_sheet_per_fish_folder(self):
        root = Path(tempfile.mkdtemp())
        fish = root / "fish"
        (fish / "tiny").mkdir(parents=True)
        for i, name in enumerate(NAMES):
            (fish / "tiny" / f"tiny_{name}.txt").write_text(fish_grid("32x16", i), encoding="utf-8")
        (fish / "single.txt").write_text(fish_grid("32x16", 0), encoding="utf-8")  # 1 枚だけの魚は対象外
        out = root / "build"
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(fish_sheet.main([str(fish), "--out", str(out)]), 0)
        self.assertEqual(sorted(p.name for p in out.iterdir()), ["tiny.png"])
        sheet = Image.open(out / "tiny.png")
        self.assertEqual(sheet.size, (128, 32))
        # コマ i の印は (2+i, 2)。o1（i=4）は下の段の 1 番目、o2（i=5）は下の段の 2 番目
        self.assertEqual(sheet.getpixel((2 + 4, 2 + 16))[3], 255)
        self.assertEqual(sheet.getpixel((32 + 2 + 5, 2 + 16))[3], 255)
        self.assertEqual(sheet.getpixel((3 * 32 + 2 + 3, 2))[3], 255)  # c4（i=3）は上の段の 4 番目

    def test_main_stops_on_a_fish_with_missing_frames(self):
        root = Path(tempfile.mkdtemp())
        (root / "fish" / "tiny").mkdir(parents=True)
        (root / "fish" / "tiny" / "tiny_c1.txt").write_text(fish_grid("32x16", 0), encoding="utf-8")
        err = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
            self.assertEqual(fish_sheet.main([str(root / "fish"), "--out", str(root / "build")]), 2)
        self.assertIn("tiny", err.getvalue())

    def test_main_stops_on_a_given_path_that_is_not_a_folder(self):
        root = Path(tempfile.mkdtemp())
        err = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
            self.assertEqual(fish_sheet.main([str(root / "kooi"), "--out", str(root / "build")]), 2)
        self.assertIn("kooi", err.getvalue())


if __name__ == "__main__":
    unittest.main()
