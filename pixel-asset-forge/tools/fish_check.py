#!/usr/bin/env python3
"""fish 型の大きさ・輪郭・余白を確かめる（2026-12-11）。

    tools/fish_check.py                          # assets/fish と types/fish/base のすべて
    tools/fish_check.py assets/fish/funa.txt     # 指定したファイル・ディレクトリ

types/fish/SPEC.md の規約のうち、機械で見られる 3 つ:
  1. 大きさが 32x16（普通・珍しい魚）か 48x24（大物）
  2. 輪郭以外の不透明な画素の上下左右に透明が無い（輪郭に穴が無い）
  3. 外周 1px が透明（余白）
終了コード: 0 すべて合格、1 不合格がある、2 読めない・fish でないファイルがある。
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from gridfile import BACKGROUND, REPO_ROOT, Grid, GridError, find_grids, parse  # noqa: E402

SIZES = {(32, 16), (48, 24)}
CONTOUR = "contour"
DEFAULT_DIRS = (REPO_ROOT / "assets" / "fish", REPO_ROOT / "types" / "fish" / "base")


class FishCheckError(Exception):
    """この検査の前提（fish 型で、行数・行幅が size と合う）に合わない。"""


def check(grid: Grid) -> list[str]:
    """問題の文のリスト。空なら合格。"""
    if grid.type != "fish":
        raise FishCheckError(f"{grid.path.name}: type が fish でない（{grid.type}）")
    if len(grid.rows) != grid.height or any(len(row) != grid.width for row in grid.rows):
        raise FishCheckError(f"{grid.path.name}: 行数・行の長さが {grid.width}x{grid.height} と合わない")

    problems: list[str] = []
    if (grid.width, grid.height) not in SIZES:
        problems.append(f"大きさが 32x16 でも 48x24 でもない（{grid.width}x{grid.height}）")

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
    return problems


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("paths", nargs="*", type=Path, help="fish のファイルかディレクトリ（省くと assets/fish と types/fish/base）")
    args = parser.parse_args(argv)
    roots = args.paths or [d for d in DEFAULT_DIRS if d.is_dir()]
    paths: list[Path] = []
    for root in roots:
        paths.extend(find_grids(root) if root.is_dir() else [root])

    bad = broken = 0
    for path in paths:  # 読めないファイルがあっても、残りの報告は出す
        try:
            problems = check(parse(path))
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
