"""Checks for tools/fish_page.py (魚の見せるページ)."""
from __future__ import annotations

import base64
import contextlib
import io
import re
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "tools"))

from fish_page import SHADOW_RGB, build, main  # noqa: E402
from gridfile import parse  # noqa: E402


def fish_text(size: str, extra: tuple[int, int] | None = None) -> str:
    width, height = (int(n) for n in size.split("x"))
    rows = [["."] * width for _ in range(height)]
    for x in range(4, width - 4):
        for y in range(4, height - 4):
            rows[y][x] = "o"
    if extra:
        rows[extra[1]][extra[0]] = "e"
    return (f"# type: fish\n# size: {size}\n# light: upper-left\n# bg: transparent\n# map: o=contour e=fish_eye_white\n"
            + "\n".join("".join(r) for r in rows) + "\n")


FISH = [
    {"id": "aaa", "name": "アア", "area": "pond", "big": False},
    {"id": "bbb", "name": "ビビ", "area": "pond", "big": True},
]


class FishPageTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)

    def write(self, name: str, text: str) -> Path:
        path = self.dir / f"{name}.txt"
        path.write_text(text, encoding="utf-8")
        return path

    def grids(self):
        return [parse(self.write("aaa", fish_text("32x16", (10, 8)))), parse(self.write("bbb", fish_text("48x24")))]

    def test_page_has_four_views_per_fish(self):
        page = build(self.grids(), FISH)
        for fish_id in ("aaa", "bbb"):
            self.assertIn(fish_id, page)
        for cls in ("caught", "zukan", "shadow"):
            self.assertEqual(len(re.findall(rf'<img class="{cls}"', page)), 2, cls)

    def test_big_fish_uses_scale_3(self):
        page = build(self.grids(), FISH)
        widths = re.findall(r'<img class="caught"[^>]*width="(\d+)"', page)
        self.assertEqual(widths, [str(32 * 4), str(48 * 3)])

    def test_zukan_is_one_times_shown_at_game_scale_two(self):
        page = build(self.grids(), FISH)
        widths = re.findall(r'<img class="zukan"[^>]*width="(\d+)"', page)
        self.assertEqual(widths, [str(32 * 2), str(48 * 2)])

    def test_shadow_is_opaque_pixels_only(self):
        grid = self.grids()[0]
        page = build([grid], FISH[:1])
        data = re.search(r'<img class="shadow"[^>]*src="data:image/png;base64,([^"]+)"', page).group(1)
        image = Image.open(io.BytesIO(base64.b64decode(data))).convert("RGBA")
        self.assertEqual(image.size, (32, 16))
        for y, row in enumerate(grid.rows):
            for x, ch in enumerate(row):
                pixel = image.getpixel((x, y))
                if ch == ".":
                    self.assertEqual(pixel[3], 0, (x, y))
                else:
                    self.assertEqual(pixel, (*SHADOW_RGB, 255), (x, y))
        self.assertEqual(SHADOW_RGB, (0x10, 0x20, 0x2C))

    def test_unknown_id_is_reported(self):
        path = self.write("zzz", fish_text("32x16"))
        out_file = self.dir / "out.html"
        table = self.dir / "fish.json"
        table.write_text('[{"id": "aaa", "name": "アア", "area": "pond", "big": false}]', encoding="utf-8")
        err = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
            code = main([str(path), "--fish", str(table), "-o", str(out_file)])
        self.assertEqual(code, 2)
        self.assertIn("zzz", err.getvalue())
        self.assertFalse(out_file.exists())

    def test_size_not_matching_big_flag_is_reported(self):
        path = self.write("aaa", fish_text("48x24"))  # aaa は普通の魚（32x16）のはず
        table = self.dir / "fish.json"
        table.write_text('[{"id": "aaa", "name": "アア", "area": "pond", "big": false}]', encoding="utf-8")
        err = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
            code = main([str(path), "--fish", str(table), "-o", str(self.dir / "out.html")])
        self.assertEqual(code, 2)
        self.assertIn("aaa", err.getvalue())

    def test_page_has_search_meta_right_after_title(self):
        page = build(self.grids(), FISH)
        self.assertRegex(page, r'</title>\s*<meta name="claude:search" content="[^"]{20,600}">')

    def test_page_lists_pairs_with_fish_of_other_areas_not_shown(self):
        shown = [parse(self.write("aaa", fish_text("32x16", (10, 8))))]
        other = parse(self.write("ccc", fish_text("32x16", (12, 8))))
        fish = FISH[:1] + [{"id": "ccc", "name": "シシ", "area": "beach", "big": False}]
        page = build(shown, fish, others=[other])
        self.assertIn("aaa+ccc", page)
        self.assertEqual(len(re.findall(r'<img class="caught"', page)), 1)  # 表示するのは aaa だけ

    def test_page_lists_closest_pairs(self):
        page = build(self.grids() + [parse(self.write("ccc", fish_text("32x16", (12, 8))))],
                     FISH + [{"id": "ccc", "name": "シシ", "area": "pond", "big": False}])
        self.assertIn("aaa+ccc", page)


if __name__ == "__main__":
    unittest.main()
