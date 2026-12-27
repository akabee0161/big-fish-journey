"""Checks for tools/fish_page.py (魚の見せるページ)."""
from __future__ import annotations

import base64
import contextlib
import io
import json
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

    def test_legend_fish_uses_scale_3(self):
        grid = parse(self.write("ccc", fish_text("80x40")))
        page = build([grid], [{"id": "ccc", "name": "シシ", "area": "pond", "big": False, "legend": True}])
        widths = re.findall(r'<img class="caught"[^>]*width="(\d+)"', page)
        self.assertEqual(widths, [str(80 * 3)])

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

    def test_caught_scale_of_a_fish_is_used_only_for_the_caught_view(self):
        page = build(self.grids()[:1], [dict(FISH[0], caughtScale=3)])
        size = {cls: re.search(rf'<img class="{cls}"[^>]* width="(\d+)"', page).group(1) for cls in ("caught", "zukan", "shadow")}
        self.assertEqual(size, {"caught": "96", "zukan": "64", "shadow": "64"})

    def test_unknown_id_is_reported(self):
        path = self.write("zzz", fish_text("32x16"))
        out_file = self.dir / "out.html"
        table = self.dir / "fish.json"
        table.write_text('[{"id": "aaa", "name": "アア", "area": "pond", "big": false}]', encoding="utf-8")
        err = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
            code = main([str(path), "--fish", str(table), "-o", str(out_file), "--all-fish", str(self.dir)])
        self.assertEqual(code, 2)
        self.assertIn("zzz", err.getvalue())
        self.assertFalse(out_file.exists())

    def test_size_not_matching_big_flag_is_reported(self):
        path = self.write("aaa", fish_text("48x24"))  # aaa は普通の魚（32x16）のはず
        table = self.dir / "fish.json"
        table.write_text('[{"id": "aaa", "name": "アア", "area": "pond", "big": false}]', encoding="utf-8")
        err = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
            code = main([str(path), "--fish", str(table), "-o", str(self.dir / "out.html"), "--all-fish", str(self.dir)])
        self.assertEqual(code, 2)
        self.assertIn("aaa", err.getvalue())

    def test_a_tall_fish_is_accepted_for_a_regular_fish_but_not_for_a_big_one(self):
        self.write("aaa", fish_text("24x24"))
        table = self.dir / "fish.json"
        out_file = self.dir / "out.html"
        for big, expected in ((False, 0), (True, 2)):
            table.write_text(json.dumps([{"id": "aaa", "name": "アア", "area": "pond", "big": big}]), encoding="utf-8")
            err = io.StringIO()
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
                code = main([str(self.dir / "aaa.txt"), "--fish", str(table), "-o", str(out_file), "--all-fish", str(self.dir)])
            self.assertEqual(code, expected, err.getvalue())

    def test_a_fish_only_in_the_second_table_is_shown(self):
        self.write("zzz", fish_text("32x16"))
        game, roster = self.dir / "fish.json", self.dir / "roster.json"
        game.write_text(json.dumps([FISH[0]]), encoding="utf-8")
        roster.write_text(json.dumps([{"id": "zzz", "name": "ゼゼ", "area": "port", "big": False},
                                      dict(FISH[0], name="ニバンメ")]), encoding="utf-8")
        out_file = self.dir / "out.html"
        err = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
            code = main([str(self.dir / "zzz.txt"), str(self.write("aaa", fish_text("32x16"))),
                         "--fish", str(game), str(roster), "-o", str(out_file), "--all-fish", str(self.dir)])
        self.assertEqual(code, 0, err.getvalue())
        page = out_file.read_text(encoding="utf-8")
        self.assertIn("ゼゼ", page)
        self.assertIn("アア", page)  # 同じ ID は先の表を使う
        self.assertNotIn("ニバンメ", page)

    def test_a_size_differing_from_the_frame_of_the_table_is_reported(self):
        path = self.write("aaa", fish_text("32x16"))
        table = self.dir / "roster.json"
        table.write_text(json.dumps([dict(FISH[0], frame=[24, 24])]), encoding="utf-8")
        err = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
            code = main([str(path), "--fish", str(table), "-o", str(self.dir / "out.html"), "--all-fish", str(self.dir)])
        self.assertEqual(code, 2)
        self.assertIn("aaa", err.getvalue())

    def test_a_legend_fish_must_be_80x40_even_without_a_frame_in_the_table(self):
        table = self.dir / "fish.json"
        table.write_text(json.dumps([{"id": "ccc", "name": "シシ", "area": "pond", "big": False, "legend": True}]), encoding="utf-8")
        for size, expected in (("80x40", 0), ("32x16", 2)):
            path = self.write("ccc", fish_text(size))
            err = io.StringIO()
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
                code = main([str(path), "--fish", str(table), "-o", str(self.dir / "out.html"), "--all-fish", str(self.dir)])
            self.assertEqual(code, expected, err.getvalue())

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

    def test_a_fish_of_frames_is_shown_by_its_still_frame_c3(self):
        """部品から組んだ魚（<ID>/<ID>_<コマ>.txt）は、止まった 1 コマ c3 をその魚として載せる（2026-12-19）。
        ほかのコマ（c1・o3 など）は魚の表に無い ID として扱わない。"""
        self.write_frames("aaa")
        table = self.dir / "fish.json"
        table.write_text('[{"id": "aaa", "name": "アア", "area": "pond", "big": false}]', encoding="utf-8")
        out_file = self.dir / "out.html"
        err = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
            code = main([str(self.dir), "--fish", str(table), "-o", str(out_file), "--all-fish", str(self.dir)])
        self.assertEqual(code, 0, err.getvalue())
        page = out_file.read_text(encoding="utf-8")
        self.assertEqual(len(re.findall(r'<img class="caught"', page)), 1)
        self.assertIn("アア", page)
        self.assertNotIn("aaa_c3", page)

    def write_frames(self, fish: str, size: str = "32x16", count: int = 4) -> list[Path]:
        folder = self.dir / fish
        folder.mkdir(exist_ok=True)
        paths = []
        for i, name in enumerate(f"{m}{n}" for m in "co" for n in range(1, count + 1)):
            path = folder / f"{fish}_{name}.txt"
            path.write_text(fish_text(size, (6 + i % 20, 8)), encoding="utf-8")
            paths.append(path)
        return paths

    def test_a_fish_of_frames_gets_a_swimming_view_from_its_sheet(self):
        """部品から組んだ魚は、8 コマのシートを再生する欄を持つ（2026-12-19）。1 枚だけの魚は持たない。"""
        still = parse(self.write_frames("aaa")[2])  # aaa_c3
        single = parse(self.write("bbb", fish_text("48x24")))
        page = build([still, single], FISH)
        swims = re.findall(r'<canvas class="swim"[^>]*>', page)
        self.assertEqual(len(swims), 1)
        self.assertIn('data-fish="aaa"', swims[0])
        self.assertIn('data-scale="4"', swims[0])  # 釣れた画面と同じ拡大
        self.assertIn('data-columns="4" data-ms="120"', swims[0])
        uri = re.search(r'data-sheet="data:image/png;base64,([^"]+)"', swims[0]).group(1)
        sheet = Image.open(io.BytesIO(base64.b64decode(uri)))
        self.assertEqual(sheet.size, (128, 32))
        self.assertEqual(sheet.getpixel((32 + 7, 8))[3], 255)       # c2 の印（下の段でない）
        self.assertEqual(sheet.getpixel((32 + 11, 16 + 8))[3], 255)  # o2 の印は下の段

    def test_a_fish_of_twelve_frames_plays_twelve_columns_at_150ms(self):
        page = build([parse(self.write_frames("aaa", count=12)[2])], FISH[:1])
        swim = re.search(r'<canvas class="swim"[^>]*>', page).group(0)
        self.assertIn('data-columns="12" data-ms="150"', swim)
        self.assertIn('data-w="32" data-h="16"', swim)

    def test_a_fish_with_missing_frames_is_reported(self):
        paths = self.write_frames("aaa")
        paths[7].unlink()  # aaa_o4
        table = self.dir / "fish.json"
        table.write_text('[{"id": "aaa", "name": "アア", "area": "pond", "big": false}]', encoding="utf-8")
        out_file = self.dir / "out.html"
        err = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
            self.assertEqual(main([str(self.dir), "--fish", str(table), "-o", str(out_file), "--all-fish", str(self.dir)]), 2)
        self.assertIn("o4", err.getvalue())
        self.assertFalse(out_file.exists())

    def run_page(self) -> tuple[int, str, Path]:
        table = self.dir / "fish.json"
        table.write_text('[{"id": "aaa", "name": "アア", "area": "pond", "big": false}]', encoding="utf-8")
        out_file = self.dir / "out.html"
        err = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
            code = main([str(self.dir), "--fish", str(table), "-o", str(out_file), "--all-fish", str(self.dir)])
        return code, err.getvalue(), out_file

    def test_a_fish_whose_frames_lack_c3_is_reported(self):
        self.write_frames("aaa")[2].unlink()  # aaa_c3
        code, err, out_file = self.run_page()
        self.assertEqual(code, 2)
        self.assertIn("aaa", err)
        self.assertFalse(out_file.exists())

    def test_a_broken_frame_other_than_c3_is_reported(self):
        paths = self.write_frames("aaa")
        paths[7].write_text("# type: fish\n# size: 32x16\n", encoding="utf-8")  # aaa_o4 の格子が無い
        code, err, out_file = self.run_page()
        self.assertEqual(code, 2)
        self.assertIn("aaa_o4", err)
        self.assertFalse(out_file.exists())

    def test_a_frame_given_by_name_is_shown_by_its_still_frame_c3(self):
        """コマを名前で渡しても、載せるのは同じ魚の c3（フォルダで渡したときと同じ絵）。"""
        paths = self.write_frames("aaa")
        table = self.dir / "fish.json"
        table.write_text('[{"id": "aaa", "name": "アア", "area": "pond", "big": false}]', encoding="utf-8")
        out_file = self.dir / "out.html"
        err = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
            code = main([str(paths[0]), "--fish", str(table), "-o", str(out_file), "--all-fish", str(self.dir)])
        self.assertEqual(code, 0, err.getvalue())
        caught = r'<img class="caught"[^>]*src="([^"]+)"'
        expected = re.search(caught, build([parse(paths[2])], FISH[:1])).group(1)
        self.assertEqual(re.search(caught, out_file.read_text(encoding="utf-8")).group(1), expected)

    def test_a_frame_given_by_name_of_a_fish_without_c3_is_reported(self):
        paths = self.write_frames("aaa")
        paths[2].unlink()  # aaa_c3
        table = self.dir / "fish.json"
        table.write_text('[{"id": "aaa", "name": "アア", "area": "pond", "big": false}]', encoding="utf-8")
        out_file = self.dir / "out.html"
        err = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
            code = main([str(paths[0]), "--fish", str(table), "-o", str(out_file), "--all-fish", str(self.dir / "none")])
        self.assertEqual(code, 2)
        self.assertIn("aaa", err.getvalue())
        self.assertFalse(out_file.exists())

    def test_the_swimming_view_has_the_play_controls(self):
        page = build([parse(self.write_frames("aaa")[2])], FISH[:1])
        for control in ('id="play"', 'id="step"', 'name="speed"'):
            self.assertIn(control, page)
        self.assertRegex(page, r'<input[^>]*value="120"[^>]*checked')  # ふつう 120ms（再生ページと同じ）

    def test_the_mouth_closes_for_one_loop_then_opens_for_one(self):
        """口は、全部のコマを閉じて 1 周、伸ばして 1 周（12-19 依頼者）。シートの上の段が閉じる、下の段が伸ばす。"""
        page = build([parse(self.write_frames("aaa")[2])], FISH[:1])
        self.assertIn("const row = f.loop % 2;", page)

    def test_page_lists_closest_pairs(self):
        page = build(self.grids() + [parse(self.write("ccc", fish_text("32x16", (12, 8))))],
                     FISH + [{"id": "ccc", "name": "シシ", "area": "pond", "big": False}])
        self.assertIn("aaa+ccc", page)


if __name__ == "__main__":
    unittest.main()
