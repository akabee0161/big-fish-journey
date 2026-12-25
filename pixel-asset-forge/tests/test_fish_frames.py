"""部品から組んだ魚のコマの名前の決まり（tools/fish_frames.py）。"""
from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "tools"))

from fish_frames import STILL, fish_id, still_of, still_paths  # noqa: E402
from gridfile import GridError  # noqa: E402


class FishFramesTest(unittest.TestCase):
    def test_the_still_frame_is_c3(self):
        self.assertEqual(STILL, "c3")

    def test_a_frame_in_its_own_folder_is_named_by_the_folder(self):
        self.assertEqual(fish_id(Path("assets/fish/koi/koi_c3.txt")), "koi")
        self.assertEqual(fish_id(Path("assets/fish/koi/koi_o1.txt")), "koi")
        self.assertEqual(fish_id(Path("assets/fish/koi/koi_o12.txt")), "koi")
        self.assertEqual(fish_id(Path("assets/fish/koi/koi_o13.txt")), "koi_o13")  # コマは 12 まで

    def test_a_single_file_fish_keeps_its_name(self):
        self.assertEqual(fish_id(Path("assets/fish/funa.txt")), "funa")
        # フォルダの名前と合わなければコマとは見ない
        self.assertEqual(fish_id(Path("assets/fish/other/koi_c3.txt")), "koi_c3")

    def test_still_paths_keep_c3_and_single_files_only(self):
        root = Path(tempfile.mkdtemp())
        (root / "koi").mkdir()
        for name in ("koi/koi_c1.txt", "koi/koi_c3.txt", "koi/koi_c12.txt", "koi/koi_o3.txt", "funa.txt"):
            (root / name).write_text("", encoding="utf-8")
        self.assertEqual([p.relative_to(root).as_posix() for p in still_paths(root)], ["funa.txt", "koi/koi_c3.txt"])

    def test_a_fish_whose_frames_lack_c3_is_reported(self):
        # c3 だけが欠けた魚を黙って外さない（影の検査・見せるページがその魚を比べずに通ってしまう）
        root = Path(tempfile.mkdtemp())
        (root / "koi").mkdir()
        for name in ("koi/koi_c1.txt", "koi/koi_o3.txt"):
            (root / name).write_text("", encoding="utf-8")
        with self.assertRaises(GridError) as caught:
            still_paths(root)
        self.assertIn("koi", str(caught.exception))

    def test_a_given_frame_is_read_as_the_still_frame_of_its_fish(self):
        # コマを名前で渡しても、止まった 1 枚は同じ魚の c3（フォルダで渡したときと同じ）
        root = Path(tempfile.mkdtemp())
        (root / "koi").mkdir()
        for name in ("koi/koi_c1.txt", "koi/koi_c3.txt", "funa.txt"):
            (root / name).write_text("", encoding="utf-8")
        self.assertEqual(still_of(root / "koi/koi_c1.txt"), root / "koi/koi_c3.txt")
        self.assertEqual(still_of(root / "koi/koi_c3.txt"), root / "koi/koi_c3.txt")
        self.assertEqual(still_of(root / "funa.txt"), root / "funa.txt")

    def test_a_given_frame_of_a_fish_without_c3_is_reported(self):
        root = Path(tempfile.mkdtemp())
        (root / "koi").mkdir()
        (root / "koi/koi_c1.txt").write_text("", encoding="utf-8")
        with self.assertRaises(GridError) as caught:
            still_of(root / "koi/koi_c1.txt")
        self.assertIn("koi", str(caught.exception))


if __name__ == "__main__":
    unittest.main()
