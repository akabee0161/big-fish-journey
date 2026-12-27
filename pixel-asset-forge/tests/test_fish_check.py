"""Checks for tools/fish_check.py (fish 型の大きさ・輪郭・余白) と、fish 型のパレット。"""
from __future__ import annotations

import contextlib
import io
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "tools"))

import palette  # noqa: E402
from fish_check import check, main  # noqa: E402
from gridfile import parse  # noqa: E402


def fish_text(width: int = 32, height: int = 16, *, hole: bool = False, edge: bool = False) -> str:
    """楕円の魚。輪郭 o を全周 1px、内側を b で塗る。hole は輪郭の一部を抜く、edge は端まで広げる。"""
    rows = [["."] * width for _ in range(height)]
    cx, cy = (width - 1) / 2, (height - 1) / 2
    rx, ry = (width - 1) / 2 - 2, (height - 1) / 2 - 2

    def inside(x: int, y: int) -> bool:
        return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.0

    def inner(x: int, y: int) -> bool:
        return all(inside(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))

    for y in range(height):
        for x in range(width):
            if inside(x, y):
                rows[y][x] = "b" if inner(x, y) else "o"
    if edge:
        rows[0][width // 2] = "o"  # 画像の上端に輪郭が触れる
    if hole:
        # 左端の輪郭の 1 画素を体の色に替える（輪郭を介さず外の透明に接する）
        x0 = min(x for x in range(width) if rows[int(cy)][x] != ".")
        rows[int(cy)][x0] = "b"
    return (f"# type: fish\n# size: {width}x{height}\n# light: upper-left\n# bg: transparent\n"
            "# map: o=contour b=fish_eye_white\n" + "\n".join("".join(r) for r in rows) + "\n")


class FishCheckTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)

    def grid(self, text: str):
        path = self.dir / "fish.txt"
        path.write_text(text, encoding="utf-8")
        return parse(path)

    def test_good_normal_fish_passes(self):
        self.assertEqual(check(self.grid(fish_text())), [])

    def test_good_big_fish_passes(self):
        self.assertEqual(check(self.grid(fish_text(48, 24))), [])

    def test_good_legend_fish_passes(self):
        self.assertEqual(check(self.grid(fish_text(80, 40))), [])

    def test_good_tall_fish_passes(self):
        self.assertEqual(check(self.grid(fish_text(24, 24))), [])

    def test_24_by_16_fails(self):
        problems = check(self.grid(fish_text(24, 16)))
        self.assertTrue(any("大きさが" in p for p in problems), problems)

    def test_wrong_size_fails(self):
        problems = check(self.grid(fish_text(40, 20)))
        self.assertTrue(any("大きさが 32x16・48x24・24x24・80x40 のどれでもない" in p for p in problems), problems)

    def test_hole_in_outline_fails(self):
        problems = check(self.grid(fish_text(hole=True)))
        self.assertTrue(any("輪郭に穴" in p for p in problems), problems)

    def test_touching_edge_fails(self):
        problems = check(self.grid(fish_text(edge=True)))
        self.assertTrue(any("余白" in p for p in problems), problems)

    def mouth_text(self, start_offset: int, length: int = 2) -> str:
        """頭の先（最も左の輪郭）から start_offset 画素内側で、長さ length の口の線（輪郭色の横線）を引く。"""
        lines = fish_text().split("\n")
        header = [i for i, l in enumerate(lines) if l.startswith("#")]
        g0 = header[-1] + 1
        cy = 7  # 高さ 16 の中央の行
        row = list(lines[g0 + cy])
        x0 = min(x for x, ch in enumerate(row) if ch != ".")
        for x in range(x0 + start_offset, x0 + start_offset + length):
            row[x] = "o"
        lines[g0 + cy] = "".join(row)
        return "\n".join(lines)

    def test_mouth_line_from_head_tip_passes(self):
        # 口の線が頭の先の輪郭（x0）の隣（x0+1）から始まる
        self.assertEqual(check(self.grid(self.mouth_text(1))), [])

    def test_mouth_line_not_reaching_head_tip_fails(self):
        # 口の線の左に体の色が残る（頭の先から出ていない）
        problems = check(self.grid(self.mouth_text(2)))
        self.assertTrue(any("口の線" in p for p in problems), problems)

    def test_mouth_check_skipped_for_listed_non_fish(self):
        # 口を持たない生き物（エビ・ザリガニなど）は、名前を一覧に書けば口の線の検査を外せる
        grid = self.grid(self.mouth_text(2))  # ファイル名は fish.txt
        self.assertTrue(any("口の線" in p for p in check(grid)))
        self.assertEqual(check(grid, no_mouth={"fish": "甲殻類のため"}), [])
        self.assertTrue(any("口の線" in p for p in check(grid, no_mouth={"other": "別の魚"})))

    def test_mouth_check_skipped_for_frames_of_listed_non_fish(self):
        # 部品から組んだコマ（<ID>/<ID>_<コマ>.txt）は、魚の ID で一覧と照らす
        folder = self.dir / "crab"
        folder.mkdir()
        path = folder / "crab_c3.txt"
        path.write_text(self.mouth_text(2), encoding="utf-8")
        self.assertEqual(check(parse(path), no_mouth={"crab": "甲殻類のため"}), [])

    def test_no_mouth_list_file_is_valid_and_has_reasons(self):
        import json
        data = json.loads((REPO_ROOT / "checks" / "fish_no_mouth.json").read_text(encoding="utf-8"))
        self.assertIsInstance(data, dict)
        for name, reason in data.items():
            self.assertTrue(isinstance(reason, str) and reason.strip(), f"{name} に理由が無い")

    def test_single_contour_pixel_in_head_is_not_a_mouth_line(self):
        # えら・目の縁などの 1 画素は口の線として扱わない
        self.assertEqual(check(self.grid(self.mouth_text(3, length=1))), [])

    def test_palette_use_from_other_type_fails(self):
        allowed = palette.load().allowed("fish")
        self.assertIn("contour", allowed)
        self.assertIn("fish_eye_white", allowed)
        self.assertNotIn("blade_base", allowed)  # unit の色は fish に使えない

    def test_main_fails_a_size_differing_from_the_frame_of_the_roster(self):
        folder = self.dir / "tall"
        folder.mkdir()
        (folder / "tall_c3.txt").write_text(fish_text(32, 16), encoding="utf-8")
        other = self.dir / "old.txt"  # 名簿に無い（今の表の）魚は、今までどおり
        other.write_text(fish_text(), encoding="utf-8")
        roster = self.dir / "roster.json"
        roster.write_text('[{"id": "tall", "frame": [24, 24]}]', encoding="utf-8")

        def run(*args):
            out = io.StringIO()
            with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
                return main([str(a) for a in args]), out.getvalue()

        self.assertEqual(run(folder, other)[0], 0)
        code, out = run(folder, other, "--roster", roster)
        self.assertEqual(code, 1)
        self.assertIn("FAIL tall_c3.txt", out)
        self.assertIn("tall", out)
        self.assertIn("24x24", out)
        self.assertIn("ok   old.txt", out)
        (folder / "tall_c3.txt").write_text(fish_text(24, 24), encoding="utf-8")
        self.assertEqual(run(folder, "--roster", roster)[0], 0)
        roster.write_text('[{"id": "tall"}]', encoding="utf-8")
        self.assertEqual(run(folder, "--roster", roster)[0], 2)

    def test_main_exit_codes(self):
        good = self.dir / "good.txt"
        good.write_text(fish_text(), encoding="utf-8")
        bad = self.dir / "bad.txt"
        bad.write_text(fish_text(hole=True), encoding="utf-8")
        broken = self.dir / "broken.txt"
        broken.write_text("# type: fish\n", encoding="utf-8")

        def run(*paths):
            out = io.StringIO()
            with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
                return main([str(p) for p in paths]), out.getvalue()

        self.assertEqual(run(good)[0], 0)
        code, out = run(good, bad)
        self.assertEqual(code, 1)
        self.assertIn("FAIL bad.txt", out)
        self.assertEqual(run(broken, bad)[0], 2)


if __name__ == "__main__":
    unittest.main()
