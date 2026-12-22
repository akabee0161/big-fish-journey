"""Checks for tools/height_check.py (5 背丈 24〜26px)."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from height_check import main  # noqa: E402
from unit_fixture import UnitFixture, core, core48  # noqa: E402


class HeightCheckTest(unittest.TestCase):
    def setUp(self):
        self.fx = UnitFixture()
        self.addCleanup(self.fx.close)

    def test_24_to_26_pass(self):
        for top in (5, 6, 7):  # 26・25・24px
            with self.subTest(top=top):
                self.fx.frames["down_base"]["core"] = core(top)
                code, out = self.fx.run(main)
                self.assertEqual(code, 0, out)

    def test_27_and_23_fail(self):
        for top, height in ((4, 27), (8, 23)):
            with self.subTest(top=top):
                self.fx.frames["down_walk_a"]["core"] = core(top)
                code, out = self.fx.run(main)
                self.assertEqual(code, 1)
                self.assertIn(f"FAIL down_walk_a: 背丈 {height}px（芯の上端 y={top}。24〜26px にする）", out)


class HeightRangeInConfigTest(unittest.TestCase):
    """設定の height（[低い値, 高い値]）で、子供の背丈を書ける。"""

    def setUp(self):
        self.fx = UnitFixture()
        self.addCleanup(self.fx.close)
        self.fx.checks["height"] = [20, 22]

    def test_the_configured_range_passes(self):
        for top in (9, 10, 11):  # 22・21・20px
            with self.subTest(top=top):
                for frame in self.fx.frames.values():
                    frame["core"] = core(top)
                code, out = self.fx.run(main)
                self.assertEqual(code, 0, out)

    def test_outside_the_configured_range_fails(self):
        for frame in self.fx.frames.values():
            frame["core"] = core(10)
        for top, height in ((8, 23), (12, 19)):
            with self.subTest(top=top):
                self.fx.frames["down_walk_a"]["core"] = core(top)
                code, out = self.fx.run(main)
                self.assertEqual(code, 1)
                self.assertIn(f"FAIL down_walk_a: 背丈 {height}px（芯の上端 y={top}。20〜22px にする）", out)

    def test_a_malformed_range_stops(self):
        for value in ([22, 20], [20], [20, 22, 24], ["20", "22"], [True, 22], 21, [0, 22], [20, 27]):  # 上限は 32px の決まりの 26 まで
            with self.subTest(value=value):
                self.fx.checks["height"] = value
                code, out = self.fx.run(main)
                self.assertEqual(code, 2, out)


class HeightCheck48Test(unittest.TestCase):
    def setUp(self):
        self.fx = UnitFixture(size=48)
        self.addCleanup(self.fx.close)

    def test_48_36_to_39_pass(self):
        for top in (8, 9, 10, 11):  # 39・38・37・36px
            with self.subTest(top=top):
                self.fx.frames["down_base"]["core"] = core48(top)
                code, out = self.fx.run(main)
                self.assertEqual(code, 0, out)

    def test_48_40_and_35_fail(self):
        for top, height in ((7, 40), (12, 35)):
            with self.subTest(top=top):
                self.fx.frames["down_walk_a"]["core"] = core48(top)
                code, out = self.fx.run(main)
                self.assertEqual(code, 1)
                self.assertIn(f"FAIL down_walk_a: 背丈 {height}px（芯の上端 y={top}。36〜39px にする）", out)


if __name__ == "__main__":
    unittest.main()
