"""Checks for tools/silhouette_check.py (同じ場所の魚の影の違い)."""
from __future__ import annotations

import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "tools"))

from gridfile import parse  # noqa: E402
from silhouette_check import difference, main, pairs  # noqa: E402


def fish_text(pixels: set[tuple[int, int]], size: str = "32x16") -> str:
    width, height = (int(n) for n in size.split("x"))
    rows = [["."] * width for _ in range(height)]
    for x, y in pixels:
        rows[y][x] = "o"
    return (f"# type: fish\n# size: {size}\n# light: upper-left\n# bg: transparent\n# map: o=contour\n"
            + "\n".join("".join(r) for r in rows) + "\n")


def block(x0: int, x1: int) -> set[tuple[int, int]]:
    return {(x, y) for x in range(x0, x1) for y in range(4, 10)}


class DifferenceTest(unittest.TestCase):
    def test_identical_shapes_difference_is_zero(self):
        self.assertEqual(difference(block(2, 20), block(2, 20)), 0.0)

    def test_disjoint_shapes_difference_is_one(self):
        self.assertEqual(difference(block(2, 6), block(10, 14)), 1.0)

    def test_partial_overlap_is_symmetric_difference_over_union(self):
        self.assertAlmostEqual(difference(block(2, 10), block(6, 14)), 8 / 12)


class PairsTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)

    def grid(self, name: str, pixels: set[tuple[int, int]], size: str = "32x16"):
        path = self.dir / f"{name}.txt"
        path.write_text(fish_text(pixels, size), encoding="utf-8")
        return parse(path)

    def grids_in_three_places(self):
        return [self.grid("a", block(2, 20)), self.grid("b", block(2, 18)),
                self.grid("c", block(2, 16)),  # 別の場所
                self.grid("d", block(2, 12), "48x24")]  # 別の大きさ

    AREAS = {"a": "pond", "b": "pond", "c": "beach", "d": "pond"}

    def test_pairs_compare_all_areas_by_default_but_only_same_size(self):
        result = pairs(self.grids_in_three_places(), self.AREAS)
        self.assertEqual(sorted((x, y) for x, y, _ in result), [("a", "b"), ("a", "c"), ("b", "c")])

    def test_tall_fish_are_compared_only_with_tall_fish(self):
        grids = [self.grid("a", block(2, 20), "24x24"), self.grid("b", block(2, 18), "24x24"), self.grid("c", block(2, 20))]
        result = pairs(grids, {"a": "pond", "b": "pond", "c": "pond"})
        self.assertEqual([(x, y) for x, y, _ in result], [("a", "b")])

    def test_pairs_within_area_only_when_asked(self):
        result = pairs(self.grids_in_three_places(), self.AREAS, across_areas=False)
        self.assertEqual([(x, y) for x, y, _ in result], [("a", "b")])

    def test_pairs_sorted_ascending(self):
        grids = [self.grid("a", block(2, 20)), self.grid("b", block(2, 19)), self.grid("c", block(2, 8))]
        result = pairs(grids, {"a": "pond", "b": "pond", "c": "pond"})
        self.assertEqual(len(result), 3)
        self.assertEqual([d for _, _, d in result], sorted(d for _, _, d in result))
        self.assertEqual(result[0][:2], ("a", "b"))

    def test_grid_without_area_is_ignored(self):
        grids = [self.grid("a", block(2, 20)), self.grid("zz", block(2, 18))]
        self.assertEqual(pairs(grids, {"a": "pond"}), [])


class MainTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)
        (self.dir / "fish").mkdir()
        for name, pixels in (("a", block(2, 20)), ("b", block(2, 19))):  # 違いは 1/18 で 0.10 未満
            (self.dir / "fish" / f"{name}.txt").write_text(fish_text(pixels), encoding="utf-8")
        self.areas = self.dir / "fish.json"
        self.areas.write_text(json.dumps([{"id": "a", "area": "pond"}, {"id": "b", "area": "pond"}]), encoding="utf-8")
        self.allow = self.dir / "fish_similar.json"

    def run_main(self) -> tuple[int, str]:
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            code = main([str(self.dir / "fish"), "--areas", str(self.areas), "--allow", str(self.allow)])
        return code, out.getvalue()

    def test_main_fails_below_min_unless_listed(self):
        self.allow.write_text("{}", encoding="utf-8")
        code, out = self.run_main()
        self.assertEqual(code, 1)
        self.assertIn("a+b", out)
        self.allow.write_text(json.dumps({"a+b": "実物も似ている"}), encoding="utf-8")
        self.assertEqual(self.run_main()[0], 0)

    def test_main_stops_on_an_allow_table_without_reasons(self):
        # 理由を付けたものだけ通す（types/fish/SPEC.md）。理由が空・形が違う・同じ 2 つの ID・知らない形は止める
        for table in ({"a+b": ""}, ["a+b"], {"a+a": "同じ"}, {"ab": "区切りが無い"}, {"a+b": 1}):
            with self.subTest(table=table):
                self.allow.write_text(json.dumps(table), encoding="utf-8")
                self.assertEqual(self.run_main()[0], 2)

    def test_main_stops_on_a_fish_whose_frames_lack_c3(self):
        frames = self.dir / "fish" / "c"
        frames.mkdir()
        (frames / "c_c1.txt").write_text(fish_text(block(22, 30)), encoding="utf-8")
        self.allow.write_text(json.dumps({"a+b": "実物も似ている"}), encoding="utf-8")
        code, out = self.run_main()
        self.assertEqual(code, 2)
        self.assertIn("c", out)

    def write_tables(self, first: list[dict], second: list[dict]) -> list[str]:
        paths = []
        for name, table in (("game.json", first), ("roster.json", second)):
            (self.dir / name).write_text(json.dumps(table), encoding="utf-8")
            paths.append(str(self.dir / name))
        return paths

    def run_tables(self, tables: list[str]) -> tuple[int, str]:
        self.allow.write_text("{}", encoding="utf-8")
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            code = main([str(self.dir / "fish"), "--allow", str(self.allow), "--areas", *tables])
        return code, out.getvalue()

    def test_main_compares_fish_that_are_in_different_tables(self):
        code, out = self.run_tables(self.write_tables([{"id": "a", "area": "pond"}], [{"id": "b", "area": "port"}]))
        self.assertEqual(code, 1)
        self.assertIn("a+b", out)

    def test_main_counts_an_id_in_both_tables_once_with_the_first_table(self):
        both = [{"id": "a", "area": "pond"}, {"id": "b", "area": "pond"}]
        code, out = self.run_tables(self.write_tables(both, [{"id": "a", "area": "port"}]))
        self.assertEqual(code, 1)
        self.assertEqual(out.count("FAIL a+b"), 1)
        self.assertIn("(pond)", out)

    def test_main_names_the_fish_whose_area_is_missing(self):
        code, out = self.run_tables(self.write_tables([{"id": "a", "area": "pond"}], [{"id": "b"}]))
        self.assertEqual(code, 2)
        self.assertRegex(out, r"error: .*b.*area")

    def test_main_stops_on_an_id_that_is_not_a_string(self):
        for fish in ({"id": 1}, {"id": 1, "area": "pond"}):
            with self.subTest(fish=fish):
                code, out = self.run_tables(self.write_tables([{"id": "a", "area": "pond"}], [fish]))
                self.assertEqual(code, 2)
                self.assertIn("roster.json", out)

    def test_main_fails_on_a_fish_that_is_in_no_table(self):
        code, out = self.run_tables(self.write_tables([{"id": "a", "area": "pond"}], []))
        self.assertEqual(code, 1)
        self.assertIn("FAIL b", out)

    def test_main_accepts_listed_pair_in_either_order(self):
        self.allow.write_text(json.dumps({"b+a": "実物も似ている"}), encoding="utf-8")
        self.assertEqual(self.run_main()[0], 0)

    def test_a_fish_of_frames_is_its_still_frame_c3(self):
        """部品から組んだ魚（assets/fish/<ID>/<ID>_<コマ>.txt）は、止まった 1 コマ c3 をその魚の影にする（2026-12-19）。"""
        (self.dir / "fish" / "a.txt").unlink()
        frames = self.dir / "fish" / "a"
        frames.mkdir()
        (frames / "a_c3.txt").write_text(fish_text(block(2, 20)), encoding="utf-8")   # b と似ている
        (frames / "a_c1.txt").write_text(fish_text(block(22, 30)), encoding="utf-8")  # b と似ていない
        (frames / "a_o3.txt").write_text(fish_text(block(22, 30)), encoding="utf-8")
        self.allow.write_text("{}", encoding="utf-8")
        code, out = self.run_main()
        self.assertEqual(code, 1)
        self.assertIn("a+b", out)
        self.assertNotIn("a_c", out)
        self.assertNotIn("a_o", out)


if __name__ == "__main__":
    unittest.main()
