#!/usr/bin/env python3
"""fish 型の大きさ・輪郭・余白を確かめる（2026-12-11）。

    tools/fish_check.py                          # assets/fish と types/fish/base のすべて
    tools/fish_check.py assets/fish/funa.txt     # 指定したファイル・ディレクトリ
    tools/fish_check.py --roster ../docs/fish-roster.json   # 名簿の魚は、大きさが名簿の frame どおりかも見る

types/fish/SPEC.md の規約のうち、機械で見られる 4 つ:
  1. 大きさが 32x16（普通・珍しい魚）か 24x24（縦に長い魚）か 48x24（大物）か 80x40（隠しボス）
  2. 輪郭以外の不透明な画素の上下左右に透明が無い（輪郭に穴が無い）
  3. 外周 1px が透明（余白）
  4. 口の線（体の内側の輪郭色の横線、2 画素以上）は、頭の先の輪郭から始まる
     （口を描かない生き物は checks/fish_no_mouth.json に名前と理由を書いて外す）
終了コード: 0 すべて合格、1 不合格がある、2 読めない・fish でないファイルがある。
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from gridfile import BACKGROUND, REPO_ROOT, Grid, GridError, find_grids, parse  # noqa: E402
from fish_frames import fish_id  # noqa: E402

SIZES = {(32, 16), (48, 24), (24, 24), (80, 40)}
CONTOUR = "contour"
DEFAULT_DIRS = (REPO_ROOT / "assets" / "fish", REPO_ROOT / "types" / "fish" / "base")


class FishCheckError(Exception):
    """この検査の前提（fish 型で、行数・行幅が size と合う）に合わない。"""


NO_MOUTH_FILE = REPO_ROOT / "checks" / "fish_no_mouth.json"


def load_no_mouth(path: Path = NO_MOUTH_FILE) -> dict[str, str]:
    """口の線の検査を外す生き物（エビ・ザリガニなど）。{"<魚の ID>": "<理由>"}。"""
    if not path.exists():
        return {}
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or not all(isinstance(v, str) and v.strip() for v in data.values()):
        raise FishCheckError(f"{path.name}: {{名前: 理由}} の形で、理由が空でないこと")
    return data


def check(grid: Grid, no_mouth: dict[str, str] | None = None) -> list[str]:
    """問題の文のリスト。空なら合格。no_mouth は口の線の検査を外す名前（省くと checks/fish_no_mouth.json）。"""
    if no_mouth is None:
        no_mouth = load_no_mouth()
    if grid.type != "fish":
        raise FishCheckError(f"{grid.path.name}: type が fish でない（{grid.type}）")
    if len(grid.rows) != grid.height or any(len(row) != grid.width for row in grid.rows):
        raise FishCheckError(f"{grid.path.name}: 行数・行の長さが {grid.width}x{grid.height} と合わない")

    problems: list[str] = []
    if (grid.width, grid.height) not in SIZES:
        problems.append(f"大きさが 32x16・48x24・24x24・80x40 のどれでもない（{grid.width}x{grid.height}）")

    def opaque(x: int, y: int) -> bool:
        return 0 <= x < grid.width and 0 <= y < grid.height and grid.rows[y][x] != BACKGROUND

    edge = [(x, y) for y in range(grid.height) for x in range(grid.width)
            if opaque(x, y) and (x in (0, grid.width - 1) or y in (0, grid.height - 1))]
    if edge:
        problems.append("外周 1px に余白が無い: " + " ".join(f"({x},{y})" for x, y in edge))

    holes = []
    for y in range(grid.height):
        for x in range(grid.width):
            if not opaque(x, y) or grid.charmap.get(grid.rows[y][x]) == CONTOUR:
                continue
            if any(not opaque(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                holes.append((x, y))
    if holes:
        problems.append("輪郭に穴（輪郭でない画素が透明に接している）: " + " ".join(f"({x},{y})" for x, y in holes))

    # 口の線: 体の内側にある輪郭色の横線（2 画素以上）は、頭の先の輪郭から始める。
    # 頭の先の手前で線が途切れると、口が顔の中の傷に見える（2026-12-12 依頼者）。
    def contour(x: int, y: int) -> bool:
        return opaque(x, y) and grid.charmap.get(grid.rows[y][x]) == CONTOUR

    def interior_contour(x: int, y: int) -> bool:
        return contour(x, y) and all(opaque(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))

    xs = [x for y in range(grid.height) for x in range(grid.width) if opaque(x, y)]
    if xs and fish_id(grid.path) not in no_mouth:  # 口の線は魚の検査。エビ・ザリガニなどは一覧で外す（コマは魚の ID で）
        head_end = min(xs) + (max(xs) - min(xs)) * 0.35  # 頭は左。左から 35% までを頭として見る
        floating = []
        for y in range(grid.height):
            row_xs = [x for x in range(grid.width) if opaque(x, y)]
            if not row_xs or min(row_xs) > min(xs) + 1:
                continue  # 頭の先の行（先端から 1 画素以内に画素がある行）だけ見る。ひれ・ひげの隙間の輪郭は対象外
            x = 0
            while x < grid.width:
                if not interior_contour(x, y):
                    x += 1
                    continue
                start = x
                while x < grid.width and interior_contour(x, y):
                    x += 1
                if x - start >= 2 and start <= head_end and not contour(start - 1, y):
                    floating.append((start, y))
        if floating:
            problems.append("口の線が頭の先の輪郭から始まっていない（線の左に体の色がある）: "
                            + " ".join(f"({x},{y})" for x, y in floating))
    return problems


def load_frames_of_roster(path: Path) -> dict[str, tuple[int, int]]:
    """名簿の魚の ID → 絵の大きさ（frame）。"""
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return {f["id"]: (int(f["frame"][0]), int(f["frame"][1])) for f in data}
    except (OSError, ValueError, KeyError, TypeError, IndexError) as exc:
        raise FishCheckError(f"{path.name}: 名簿として読めない（id と frame が要る）: {exc}") from None


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("paths", nargs="*", type=Path, help="fish のファイルかディレクトリ（省くと assets/fish と types/fish/base）")
    parser.add_argument("--roster", type=Path, help="足す魚の名簿（docs/fish-roster.json）。名簿の魚の大きさは frame どおり")
    args = parser.parse_args(argv)
    try:
        frames = load_frames_of_roster(args.roster) if args.roster else {}
    except FishCheckError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    roots = args.paths or [d for d in DEFAULT_DIRS if d.is_dir()]
    paths: list[Path] = []
    for root in roots:
        paths.extend(find_grids(root) if root.is_dir() else [root])

    try:
        no_mouth = load_no_mouth()
    except (OSError, ValueError, FishCheckError) as exc:
        print(f"error: {NO_MOUTH_FILE.name}: {exc}", file=sys.stderr)
        return 2
    bad = broken = 0
    for path in paths:  # 読めないファイルがあっても、残りの報告は出す
        try:
            grid = parse(path)
            problems = check(grid, no_mouth)
            fid = fish_id(grid.path)
            if fid in frames and (grid.width, grid.height) != frames[fid]:
                width, height = frames[fid]
                problems.insert(0, f"{fid} の大きさ {grid.width}x{grid.height} が、名簿の {width}x{height} と違う")
        except (GridError, FishCheckError) as exc:
            print(f"error: {exc}", file=sys.stderr)
            broken += 1
            continue
        if problems:
            bad += 1
            print(f"FAIL {path.name}: " + " / ".join(problems))
        else:
            print(f"ok   {path.name}")
    return 2 if broken else 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
