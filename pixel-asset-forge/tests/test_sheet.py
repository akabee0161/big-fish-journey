"""Checks for the unit sheet tool.

    .venv/bin/python -m unittest discover -s tests
"""
from __future__ import annotations

import contextlib
import io
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "tools"))

from PIL import Image

import sheet  # noqa: E402

from gridfile import GridError, load_palette  # noqa: E402

FIXTURES = REPO_ROOT / "tests" / "fixtures"


def write_sheet(text: str) -> Path:
    handle = tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8")
    handle.write(text)
    handle.close()
    return Path(handle.name)


def definition(rows: list[str]) -> Path:
    return write_sheet("".join(f"{row}\n" for row in rows))


TWELVE = ["sheet_dot sheet_block . ."] * 12


class ReadSheetTest(unittest.TestCase):
    def test_twelve_rows_are_accepted(self):
        rows = sheet.read_sheet(definition(TWELVE))
        self.assertEqual(len(rows), 12)
        self.assertEqual(rows[0], ["sheet_dot", "sheet_block", None, None])

    def test_eleven_rows_are_rejected(self):
        with self.assertRaises(SystemExit):
            sheet.read_sheet(definition(TWELVE[:11]))

    def test_thirteen_rows_are_rejected(self):
        with self.assertRaises(SystemExit):
            sheet.read_sheet(definition(TWELVE + ["sheet_dot . . ."]))

    def test_comments_and_blank_lines_do_not_count_as_rows(self):
        rows = sheet.read_sheet(definition(["# a sheet", ""] + TWELVE))
        self.assertEqual(len(rows), 12)


WITH_ALL_STATES = (["a b . ."] * 4) + (["a c a d"] * 4) + (["e f a ."] * 4)


class FramesDeclarationTest(unittest.TestCase):
    def test_declaration_is_read(self):
        path = definition(["# frames: idle=2 walk=4 attack=3"] + WITH_ALL_STATES)
        self.assertEqual(sheet.read_frames_declaration(path), {"idle": 2, "walk": 4, "attack": 3})

    def test_no_declaration_is_none(self):
        self.assertIsNone(sheet.read_frames_declaration(definition(WITH_ALL_STATES)))

    def test_declaration_needs_every_state(self):
        with self.assertRaises(SystemExit):
            sheet.read_frames_declaration(definition(["# frames: idle=2 attack=3"] + WITH_ALL_STATES))

    def test_declaration_needs_positive_numbers(self):
        with self.assertRaises(SystemExit):
            sheet.read_frames_declaration(definition(["# frames: idle=2 walk=0 attack=3"] + WITH_ALL_STATES))

    def test_matching_definition_has_no_problems(self):
        rows = sheet.read_sheet(definition(WITH_ALL_STATES))
        self.assertEqual(sheet.check_columns(rows, {"idle": 2, "walk": 4, "attack": 3}), [])

    def test_a_state_using_fewer_columns_is_reported(self):
        rows = sheet.read_sheet(definition(WITH_ALL_STATES))
        problems = sheet.check_columns(rows, {"idle": 2, "walk": 4, "attack": 4})
        self.assertEqual(len(problems), 1)
        self.assertIn("attack", problems[0])

    def test_declaration_rejects_non_ascii_digits(self):
        # '²'.isdigit() は True だが int('²') は ValueError になる
        with self.assertRaises(SystemExit):
            sheet.read_frames_declaration(definition(["# frames: idle=² walk=4 attack=3"] + WITH_ALL_STATES))

    def test_a_missing_cell_in_one_direction_is_reported(self):
        # up の idle だけ2コマ目が抜けている。ほかの向きが2列目を使うので、列数だけでは見逃す
        rows = sheet.read_sheet(definition(["a b . .", "a . . .", "a b . .", "a b . ."] + WITH_ALL_STATES[4:]))
        problems = sheet.check_columns(rows, {"idle": 2, "walk": 4, "attack": 3})
        self.assertEqual(len(problems), 1)
        self.assertIn("idle", problems[0])
        self.assertIn("up", problems[0])

    def test_main_stops_when_the_definition_disagrees_with_the_declaration(self):
        path = definition(["# frames: idle=2 walk=4 attack=4"] + WITH_ALL_STATES)
        err = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
            code = sheet.main([str(path), "--unitdir", str(FIXTURES), "-o", tempfile.mkdtemp()])
        self.assertEqual(code, 1)
        self.assertIn("FAIL", err.getvalue())

    def test_a_definition_narrower_than_the_most_frames_is_reported(self):
        narrow = (["a b ."] * 4) + (["a c a"] * 4) + (["e f a"] * 4)
        rows = sheet.read_sheet(definition(narrow))
        problems = sheet.check_columns(rows, {"idle": 2, "walk": 4, "attack": 3})
        self.assertTrue(any("walk" in p for p in problems))
        self.assertTrue(any("4" in p and "3" in p for p in problems))


class StandingSheetTest(unittest.TestCase):
    """`# frames:` に idle だけを書いた定義は、正面の 1 行だけのシート（歩かない人）。"""

    ROW = ["# frames: idle=2", "sheet_dot sheet_block"]

    def setUp(self):
        # 定義と出力の置き場。失敗しても消える
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)

    def definition(self, rows: list[str]) -> Path:
        path = self.tmp / "standing.txt"
        path.write_text("".join(f"{row}\n" for row in rows), encoding="utf-8")
        return path

    def test_one_row_is_accepted_when_only_idle_is_declared(self):
        self.assertEqual(sheet.read_sheet(self.definition(self.ROW)), [["sheet_dot", "sheet_block"]])

    def test_one_row_without_the_declaration_is_rejected(self):
        with self.assertRaises(SystemExit):
            sheet.read_sheet(self.definition(self.ROW[1:]))

    def test_two_rows_are_rejected(self):
        with self.assertRaises(SystemExit):
            sheet.read_sheet(self.definition(self.ROW + ["sheet_dot sheet_block"]))

    def test_main_writes_a_two_frame_sheet(self):
        out = self.tmp / "out"
        with contextlib.redirect_stdout(io.StringIO()):
            code = sheet.main([str(self.definition(self.ROW)), "--unitdir", str(FIXTURES), "-o", str(out), "--scale", "1"])
        self.assertEqual(code, 0)
        (png,) = out.glob("*.png")
        self.assertEqual(Image.open(png).size, (8, 4))

    def test_a_missing_frame_is_reported(self):
        rows = [["sheet_dot", None]]
        problems = sheet.check_columns(rows, {"idle": 2})
        self.assertTrue(problems)


class WalkingSheetTest(unittest.TestCase):
    """`# frames:` に idle と walk だけを書いた定義は、正面の止まる 1 行と、歩き 4 行のシート（戦わない人）。"""

    HEADER = "# frames: idle=4 walk=4"
    ROWS = ["a b c d", "a e a f", "g h g i", "j k j l", "m n m o"]

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)

    def definition(self, rows: list[str], header: str = HEADER) -> Path:
        path = self.tmp / "walking.txt"
        path.write_text("".join(f"{row}\n" for row in [header, *rows]), encoding="utf-8")
        return path

    def problems(self, rows: list[str], header: str = HEADER) -> list[str]:
        path = self.definition(rows, header)
        return sheet.check_columns(sheet.read_sheet(path), sheet.read_frames_declaration(path))

    def test_five_rows_are_accepted(self):
        self.assertEqual(len(sheet.read_sheet(self.definition(self.ROWS))), 5)
        self.assertEqual(self.problems(self.ROWS), [])

    def test_other_row_counts_are_rejected(self):
        for rows in (self.ROWS[:4], self.ROWS + ["a b c d"], self.ROWS[:1], ["a b c d"] * 12):
            with self.subTest(rows=len(rows)), self.assertRaises(SystemExit) as stopped:
                sheet.read_sheet(self.definition(rows))
            self.assertIn("expected 5", str(stopped.exception))

    def test_a_missing_walk_cell_names_the_state_and_the_direction(self):
        for index, direction in enumerate(("down", "up", "left", "right"), start=1):
            rows = list(self.ROWS)
            rows[index] = "a . b c"
            with self.subTest(direction=direction):
                (problem,) = self.problems(rows)
                self.assertIn("walk", problem)
                self.assertIn(direction, problem)

    def test_a_missing_idle_cell_is_reported(self):
        (problem,) = self.problems(["a . c d", *self.ROWS[1:]])
        self.assertIn("idle", problem)

    def test_a_wrong_walk_count_is_reported(self):
        (problem,) = self.problems(self.ROWS, "# frames: idle=4 walk=3")
        self.assertIn("walk", problem)

    def test_main_writes_a_four_by_five_sheet(self):
        out = self.tmp / "out"
        path = self.definition(["sheet_dot sheet_block sheet_dot sheet_block"] * 5)
        with contextlib.redirect_stdout(io.StringIO()):
            code = sheet.main([str(path), "--unitdir", str(FIXTURES), "-o", str(out), "--scale", "1"])
        self.assertEqual(code, 0)
        self.assertEqual(Image.open(out / "walking.png").size, (4 * 4, 5 * 4))


class ComposeTest(unittest.TestCase):
    def setUp(self):
        self.palette = load_palette()

    def rows(self, first: list[str | None]) -> list[list[str | None]]:
        return [list(first)] + [[None] * len(first) for _ in range(11)]

    def frames(self, rows: list[list[str | None]]) -> dict:
        return sheet.load_frames(rows, self.palette, FIXTURES)

    def test_size_is_columns_by_twelve_frames(self):
        rows = self.rows(["sheet_dot", "sheet_block", None, None])
        canvas = sheet.compose_sheet(rows, self.frames(rows))
        self.assertEqual(canvas.size, (4 * 4, 12 * 4))

    def test_empty_cells_stay_transparent(self):
        rows = self.rows(["sheet_block", None])
        canvas = sheet.compose_sheet(rows, self.frames(rows))
        self.assertEqual(canvas.getpixel((1, 1))[3], 255)
        self.assertEqual(canvas.getpixel((6, 1))[3], 0)

    def test_mixed_frame_sizes_are_rejected(self):
        with self.assertRaises(GridError):
            self.frames(self.rows(["sheet_dot", "sheet_big"]))

    def test_an_opaque_background_is_rejected(self):
        with self.assertRaises(GridError):
            self.frames(self.rows(["sheet_opaque"]))

    def test_an_empty_definition_is_rejected(self):
        with self.assertRaises(GridError):
            self.frames(self.rows([None, None]))

    def test_columns_per_state_counts_used_columns(self):
        rows = [["a", "b", None, None]] * 4 + [["a", "b", "c", "d"]] * 4 + [["a", "b", "c", None]] * 4
        self.assertEqual(
            sheet.columns_per_state(rows), {"idle": 2, "walk": 4, "attack": 3}
        )


class MeasureTest(unittest.TestCase):
    def setUp(self):
        self.palette = load_palette()

    # 測るのは足元（一番下の不透明な行）だけ。左右の中心は、武器を含む絵全体の幅では体の中心にならないので測らない。
    # 体の中心がそろっているかは unit_check.py が芯の脚で確かめる（2026-11-08 依頼者）
    def test_a_single_pixel_reports_its_row(self):
        image = sheet.load_frame(FIXTURES / "sheet_dot.txt", self.palette)
        self.assertEqual(sheet.measure(image), 2)

    def test_a_full_block_reports_the_bottom_row(self):
        image = sheet.load_frame(FIXTURES / "sheet_block.txt", self.palette)
        self.assertEqual(sheet.measure(image), 3)

    def test_an_empty_frame_reports_nothing(self):
        self.assertIsNone(sheet.measure(Image.new("RGBA", (4, 4))))


class PreviewTest(unittest.TestCase):
    def setUp(self):
        self.palette = load_palette()

    def test_the_preview_is_scaled_and_opaque(self):
        rows = [["sheet_block"] + [None] * 3] + [[None] * 4 for _ in range(11)]
        canvas = sheet.compose_sheet(rows, sheet.load_frames(rows, self.palette, FIXTURES))
        out = sheet.preview(canvas, frame=4, scale=4)
        self.assertEqual(out.size, (canvas.width * 4, canvas.height * 4))
        # 背景を敷くので、透明だった領域も不透明になる
        self.assertEqual(out.getpixel((out.width - 2, out.height - 2))[3], 255)


def frame48() -> Image.Image:
    """足元 y=46、左右中央（x=20〜27）の 48px のコマ。"""
    image = Image.new("RGBA", (48, 48))
    for y in range(8, 47):
        for x in range(20, 28):
            image.putpixel((x, y), (200, 100, 50, 255))
    return image


class Size48Test(unittest.TestCase):
    def test_48_report_expects_foot_46(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            sheet.report({"down_base": frame48()}, 48)
        self.assertIn("expected foot_y=46", out.getvalue())
        self.assertNotIn("<-- off", out.getvalue())

    def test_report_does_not_measure_the_centre(self):
        # 剣と盾が片側へ張り出して絵全体の中心が外れても、足元が合っていれば印を付けない
        image = frame48()
        for y in range(10, 40):
            for x in range(2, 8):
                image.putpixel((x, y), (180, 180, 190, 255))
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            sheet.report({"down_base": image}, 48)
        self.assertNotIn("center", out.getvalue())
        self.assertNotIn("<-- off", out.getvalue())

    def test_report_marks_a_frame_whose_feet_are_off(self):
        image = frame48()
        for x in range(20, 28):
            image.putpixel((x, 47), (200, 100, 50, 255))  # 足元が y=47
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            sheet.report({"down_base": image}, 48)
        self.assertIn("<-- off", out.getvalue())

    def test_48_preview_draws_foot_line_at_46(self):
        scale = 2
        out = sheet.preview(Image.new("RGBA", (48, 48)), frame=48, scale=scale)
        red = out.getpixel((5 * scale, 46 * scale))
        plain = out.getpixel((5 * scale, 30 * scale))
        self.assertGreater(red[0] - red[2], 60, red)    # 赤い足元の線
        self.assertLess(abs(plain[0] - plain[2]), 30, plain)  # 32px の足元の行には線が無い
