"""魚の部品を重ねてコマを組む道具（tools/fish_compose.py）。

    .venv/bin/python -m unittest tests.test_fish_compose
"""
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

import fish_compose  # noqa: E402
from gridfile import parse  # noqa: E402

HEADER = "# type: fish\n# size: 6x2\n# light: upper-left\n# bg: transparent\n# map: o=contour b=koi_back h=koi_belly e=koi_fin_belly f=koi_lip\n"

# 6x2 の小さな部品。体は全面、ほかは 1〜2 画素だけ。
PARTS = {
    "body": ["bbbbbb", "hhhhhh"],
    "dorsal": ["..o...", "......"],
    "tail_A": [".....e", "......"],
    "tail_B": ["......", ".....e"],
    "pectoral_mid": ["......", "..e..."],
    "pectoral_open": ["......", "...e.."],
    "eye": ["o.....", "......"],
    "mouth": ["......", "f....."],
}

CONFIG = {
    "fish": "tiny",
    "order": ["body", "dorsal", "pectoral", "tail", "eye", "mouth"],
    "frames": {
        "1": {"tail": "tail_A", "pectoral": "pectoral_mid"},
        "2": {"tail": "tail_B", "pectoral": "pectoral_open"},
        "3": {"tail": "tail_A", "pectoral": "pectoral_mid"},
        "4": {"tail": "tail_B", "pectoral": "pectoral_open"},
    },
    "mouth": "mouth",
}


class FishComposeTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        parts = self.root / "assets" / "part" / "fish" / "tiny"
        parts.mkdir(parents=True)
        for name, rows in PARTS.items():
            (parts / f"{name}.txt").write_text(HEADER + "\n".join(rows) + "\n", encoding="utf-8")
        self.config = self.write_config(CONFIG)

    def write_config(self, data) -> Path:
        path = self.root / "compose" / "fish" / "tiny.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        return path

    def frames(self):
        return fish_compose.compose(fish_compose.load_config(self.config, self.root))

    def rows(self, text: str) -> list[str]:
        return [line for line in text.splitlines() if not line.startswith("#")]

    def test_parts_stack_in_the_configured_order(self):
        frames = self.frames()
        self.assertEqual(sorted(frames), ["c1", "c2", "c3", "c4", "o1", "o2", "o3", "o4"])
        self.assertEqual(self.rows(frames["c1"]), ["obobbe", "hhehhh"])
        self.assertEqual(self.rows(frames["c2"]), ["obobbb", "hhhehe"])

    def test_a_fish_without_a_mouth_part_has_the_same_picture_in_both_rows(self):
        data = json.loads(json.dumps(CONFIG))
        data["order"].remove("mouth")
        data["mouth"] = None
        frames = fish_compose.compose(fish_compose.load_config(self.write_config(data), self.root))
        self.assertEqual(sorted(frames), sorted(f"{m}{n}" for m in "co" for n in "1234"))
        rows = {name: [r for r in text.splitlines() if not r.startswith("#")] for name, text in frames.items()}
        for n in "1234":
            self.assertEqual(rows[f"c{n}"], rows[f"o{n}"])
        self.assertNotEqual(rows["c1"], rows["c2"])

    def test_a_fish_without_a_mouth_part_must_not_list_the_mouth(self):
        data = json.loads(json.dumps(CONFIG))
        data["mouth"] = None
        with self.assertRaisesRegex(fish_compose.ComposeError, "口を動かさない"):
            fish_compose.load_config(self.write_config(data), self.root)

    def test_the_mouth_is_only_on_the_open_frames(self):
        frames = self.frames()
        self.assertEqual(self.rows(frames["c1"])[1][0], "h")
        self.assertEqual(self.rows(frames["o1"]), ["obobbe", "fhehhh"])
        self.assertEqual(self.rows(frames["o2"]), ["obobbb", "fhhehe"])

    def twelve(self) -> dict:
        """12 コマの設定。口は、開いた体（body_open）に差し替えるコマだけを書く。"""
        data = json.loads(json.dumps(CONFIG))
        data["order"].remove("mouth")
        data["frames"] = {str(n): CONFIG["frames"]["1" if n % 2 else "2"] for n in range(1, 13)}
        data["mouth"] = {"6": "body_open"}
        parts = self.root / "assets" / "part" / "fish" / "tiny"
        (parts / "body_open.txt").write_text(HEADER + "b.bbbb\nfhhhhh\n", encoding="utf-8")
        return data

    def test_twelve_frames_with_an_open_body_on_the_listed_frames(self):
        self.write_config(self.twelve())
        frames = self.frames()
        self.assertEqual(sorted(frames), sorted(f"{m}{n}" for m in "co" for n in range(1, 13)))
        self.assertEqual(self.rows(frames["c6"]), ["obobbb", "hhhehe"])
        # 体ごと差し替わり、ひれ・目は同じ。閉じた体に重ねただけなら、開いた体の透明な (1,0) に b が残る
        self.assertEqual(self.rows(frames["o6"]), ["o.obbb", "fhhehe"])
        self.assertEqual(self.rows(frames["o5"]), self.rows(frames["c5"]))  # 書いていないコマは閉じたまま

    def test_an_open_frame_can_also_replace_other_parts(self):
        """口を開くと目も動く魚。差し替えるのは、口を開く o のコマだけ。"""
        data = json.loads(json.dumps(CONFIG))
        data["order"].remove("mouth")
        data["mouth"] = {"1": {"body": "body_open", "eye": "eye_up"}}
        parts = self.root / "assets" / "part" / "fish" / "tiny"
        (parts / "body_open.txt").write_text(HEADER + "b.bbbb\nfhhhhh\n", encoding="utf-8")
        (parts / "eye_up.txt").write_text(HEADER + "...o..\n......\n", encoding="utf-8")
        frames = fish_compose.compose(fish_compose.load_config(self.write_config(data), self.root))
        self.assertEqual(self.rows(frames["c1"]), ["obobbe", "hhehhh"])
        self.assertEqual(self.rows(frames["o1"]), ["b.oobe", "fhehhh"])
        self.assertEqual(self.rows(frames["o2"]), self.rows(frames["c2"]))

    def test_replacing_parts_needs_the_body_and_known_slots(self):
        for slots, message in (({"eye": "eye"}, "body は必ず"), ({"body": "body", "horn": "eye"}, "horn"), ({"body": 1}, "body は必ず")):
            with self.subTest(slots=slots):
                data = json.loads(json.dumps(CONFIG))
                data["order"].remove("mouth")
                data["mouth"] = {"1": slots}
                with self.assertRaisesRegex(fish_compose.ComposeError, message):
                    fish_compose.load_config(self.write_config(data), self.root)

    def test_a_broken_open_body_list_stops_with_2(self):
        for change in (
            lambda d: d.update(mouth={}),                    # 1 コマも開かない
            lambda d: d.update(mouth={"13": "body_open"}),   # 無いコマ
            lambda d: d.update(mouth={"6": ""}),
            lambda d: d["order"].append("mouth"),            # 重ねる口が無いのに並びにある
            lambda d: d["frames"].pop("12"),                 # 12 コマに足りない
        ):
            data = self.twelve()
            change(data)
            with self.subTest(data=data):
                config = self.write_config(data)
                with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
                    self.assertEqual(fish_compose.main([str(config), "--root", str(self.root)]), 2)

    def test_a_frame_keeps_the_part_headers(self):
        grid_text = self.frames()["c1"]
        self.assertIn("# type: fish", grid_text)
        self.assertIn("# size: 6x2", grid_text)

    def test_main_writes_the_frames_and_check_finds_a_difference(self):
        out = self.root / "assets" / "fish" / "tiny"
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(fish_compose.main([str(self.config), "--root", str(self.root)]), 0)
            self.assertEqual(sorted(p.name for p in out.iterdir()),
                             [f"tiny_{m}{n}.txt" for m in "co" for n in "1234"])
            parse(out / "tiny_c1.txt")  # 書いたコマはグリッドとして読める
            self.assertEqual(fish_compose.main([str(self.config), "--root", str(self.root), "--check"]), 0)
            text = (out / "tiny_o2.txt").read_text(encoding="utf-8").replace("fhhehe", "hhhehe")
            (out / "tiny_o2.txt").write_text(text, encoding="utf-8")
            report = io.StringIO()
            with contextlib.redirect_stdout(report):
                self.assertEqual(fish_compose.main([str(self.config), "--root", str(self.root), "--check"]), 1)
            self.assertIn("tiny_o2", report.getvalue())

    def test_frames_left_from_a_longer_set_are_found_and_removed(self):
        """12 コマから 4 コマに減らしたとき、残った 5 コマ目からをシートが読まないように消す。"""
        out = self.root / "assets" / "fish" / "tiny"
        base = [str(self.write_config(self.twelve())), "--root", str(self.root)]
        report = io.StringIO()
        with contextlib.redirect_stdout(report):
            self.assertEqual(fish_compose.main(base), 0)
            self.assertEqual(len(list(out.iterdir())), 24)
            (out / "tiny_note.txt").write_text("コマでないファイル", encoding="utf-8")
            self.write_config(CONFIG)
            self.assertEqual(fish_compose.main([*base, "--check"]), 1)
            self.assertTrue((out / "tiny_c5.txt").exists())  # --check は消さない
            self.assertEqual(fish_compose.main(base), 0)
            self.assertEqual(fish_compose.main([*base, "--check"]), 0)
        self.assertIn("余り tiny_o12", report.getvalue())
        self.assertEqual(sorted(p.name for p in out.iterdir()),
                         sorted([f"tiny_{m}{n}.txt" for m in "co" for n in "1234"] + ["tiny_note.txt"]))

    def test_check_finds_a_missing_frame(self):
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(fish_compose.main([str(self.config), "--root", str(self.root), "--check"]), 1)

    def test_an_unknown_part_name_stops_with_2(self):
        broken = json.loads(json.dumps(CONFIG))
        broken["frames"]["2"]["tail"] = "tail_Z"
        config = self.write_config(broken)
        err = io.StringIO()
        with contextlib.redirect_stderr(err), contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(fish_compose.main([str(config), "--root", str(self.root)]), 2)
        self.assertIn("tail_Z", err.getvalue())
        self.assertFalse((self.root / "assets" / "fish" / "tiny").exists())  # 1 枚も書かない

    def test_a_broken_config_stops_with_2(self):
        for change in (
            lambda d: d.pop("mouth"),                                   # 口の部品が無い
            lambda d: d.update(extra=1),                                # 知らないキー
            lambda d: d["frames"]["1"].update(fin="tail_A"),            # 並びに無い部品の欄
            lambda d: d["frames"].update({"3": {"tail": "tail_A"}}),    # 欄が足りない（pectoral）
            lambda d: d["order"].remove("body"),                        # 体が無い
            lambda d: d["order"].remove("mouth"),                       # 口が並びに無い
            lambda d: d["frames"].update({"5": d["frames"].pop("3")}),  # コマの番号が 1〜4 でない
            lambda d: d["frames"].pop("4"),                             # コマが足りない
        ):
            data = json.loads(json.dumps(CONFIG))
            change(data)
            with self.subTest(data=data):
                config = self.write_config(data)
                with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
                    self.assertEqual(fish_compose.main([str(config), "--root", str(self.root)]), 2)


if __name__ == "__main__":
    unittest.main()
