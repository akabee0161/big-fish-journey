#!/usr/bin/env python3
"""灰色で描いた魚の絵（1 枚）を、体・ひれ・目などの部品に分ける（2026-12-19）。

    tools/fish_split.py SRC.txt --out DIR                                      # ひれの塊を左から番号付きで出すだけ
    tools/fish_split.py SRC.txt --out DIR --parts pectoral anal dorsal dorsal anal tail
    tools/fish_split.py SRC.txt --out DIR --parts antenna claw leg tail --rect claw:1,7,9,13

types/fish/SPEC.md の「部品から魚を作る手順」の 2（パーツ分け）で使う。元の絵は灰色の色（fish_gray_*）と
輪郭・目で描く。分け方:

- ひれの色（fish_gray_fin）のつながった塊を、左から（同じなら上から）f0, f1, … と数え、--parts の名前を順に当てる
  （同じ名前を何度書いてもよい。1 つの部品にまとまる）。body と名付けた塊（腹びれ）は体に残す
- 目の色（fish_eye_white・fish_eye_pupil）は目。--eye-box X1,X2,Y1,Y2 があれば、その四角の中だけを目にする
- 輪郭（contour）は、体の塗り（fish_gray_back・base・belly）に接しないで部品に接するものを、接する数の多い部品へ
- --rect 部品:X1,X2,Y1,Y2 は、その四角の中の透明でない画素を手でその部品に足す（はさみのように体の色を含むもの）。
  --cell 部品:X,Y は 1 画素
- 体は単品で成り立つように、取り除いた場所を左右（か上下）の体の塗りで埋め、埋められない所は輪郭で閉じる

DIR に <部品>.txt と order.list（奥→手前の並び。体が先、目が最後）を書く。部品を順に重ねると元の絵に戻ることを
確かめ、戻らなければ終了 1。--parts を省くと、ひれの塊の一覧を出すだけで何も書かない。
終了コード: 0 書いた（か一覧を出した）、1 重ねても元に戻らない、2 読めない・--parts の数が塊の数と違う。
"""
from __future__ import annotations

import argparse
import sys
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from gridfile import BACKGROUND, GridError, parse  # noqa: E402

FIN_USES = {"fish_gray_fin"}
FILL_USES = {"fish_gray_back", "fish_gray_base", "fish_gray_belly"}
EYE_USES = {"fish_eye_white", "fish_eye_pupil"}
CONTOUR = "contour"
ORDER_FILE = "order.list"  # 奥→手前の部品の並び
N8 = [(-1, -1), (0, -1), (1, -1), (-1, 0), (1, 0), (-1, 1), (0, 1), (1, 1)]
N4 = [(0, -1), (-1, 0), (1, 0), (0, 1)]

Cell = tuple[int, int]


class SplitError(Exception):
    pass


@dataclass
class Source:
    head: list[str]           # 元の絵のヘッダの行（部品にそのまま写す）
    width: int
    height: int
    cells: dict[Cell, str]    # 透明でない画素 → 文字
    fin: set[str]
    fill: set[str]
    eye: set[str]
    contour: set[str]


@dataclass
class Result:
    order: list[str]
    layers: dict[str, dict[Cell, str]]


def load(path: Path) -> Source:
    grid = parse(path)
    head = [line for line in path.read_text(encoding="utf-8").splitlines() if line.startswith("#")]
    cells = {(x, y): ch for y, row in enumerate(grid.rows) for x, ch in enumerate(row) if ch != BACKGROUND}
    chars = lambda uses: {ch for ch, name in grid.charmap.items() if name in uses}  # noqa: E731
    return Source(head, grid.width, grid.height, cells, chars(FIN_USES), chars(FILL_USES), chars(EYE_USES),
                  chars({CONTOUR}))


def fin_components(src: Source) -> list[set[Cell]]:
    """ひれの色の 8 方向につながった塊。左から（同じなら上から）。"""
    seen: set[Cell] = set()
    comps = []
    for y in range(src.height):
        for x in range(src.width):
            if src.cells.get((x, y)) in src.fin and (x, y) not in seen:
                stack, comp = [(x, y)], set()
                seen.add((x, y))
                while stack:
                    cx, cy = stack.pop()
                    comp.add((cx, cy))
                    for dx, dy in N8:
                        n = (cx + dx, cy + dy)
                        if n not in seen and src.cells.get(n) in src.fin:
                            seen.add(n)
                            stack.append(n)
                comps.append(comp)
    comps.sort(key=lambda c: (min(x for x, _ in c), min(y for _, y in c)))
    return comps


def split(src: Source, names: list[str], extra: dict[str, set[Cell]] | None = None,
          eye_box: tuple[int, int, int, int] | None = None) -> Result:
    comps = fin_components(src)
    if len(names) != len(comps):
        raise SplitError(f"ひれの塊は {len(comps)} 個、--parts の名前は {len(names)} 個")
    extra = extra or {}
    part_of: dict[Cell, str] = {}
    for comp, name in zip(comps, names):
        if name == "body":  # 腹びれのように体に入れる塊は、体から抜かない
            continue
        for cell in comp:
            part_of[cell] = name
    for (x, y), ch in sorted(src.cells.items(), key=lambda item: (item[0][1], item[0][0])):
        if ch in src.eye and (eye_box is None or (eye_box[0] <= x <= eye_box[1] and eye_box[2] <= y <= eye_box[3])):
            part_of[(x, y)] = "eye"
    for name, cells in extra.items():
        for cell in cells:
            part_of[cell] = name
    keep_in_body = extra.get("body", set())  # 手で体に入れた画素は、体から抜かない
    for cell in keep_in_body:
        part_of.pop(cell, None)

    def next_to_fill(x: int, y: int) -> bool:
        return any(src.cells.get((x + dx, y + dy)) in src.fill and (x + dx, y + dy) not in part_of for dx, dy in N8)

    changed = True
    while changed:  # 輪郭: 体の塗りに接しないで部品に接するものは、接する数の多い部品へ
        changed = False
        for y in range(src.height):
            for x in range(src.width):
                if src.cells.get((x, y)) not in src.contour or (x, y) in part_of or next_to_fill(x, y):
                    continue
                votes: dict[str, int] = {}
                for dx, dy in N8:
                    p = part_of.get((x + dx, y + dy))
                    if p and p != "eye":
                        votes[p] = votes.get(p, 0) + 1
                if votes:
                    part_of[(x, y)] = max(votes, key=votes.get)
                    changed = True
    for name, cells in extra.items():  # 手で足した画素は、輪郭の振り分けより優先する
        for cell in cells:
            if name == "body":
                part_of.pop(cell, None)
            else:
                part_of[cell] = name

    layers: dict[str, dict[Cell, str]] = {}
    for cell, name in part_of.items():
        layers.setdefault(name, {})[cell] = src.cells[cell]
    body = {cell: ch for cell, ch in src.cells.items() if cell not in part_of}

    # 体を単品で成り立たせる: 取り除いた場所を体の塗りで埋める
    pending = sorted(part_of, key=lambda c: (c[1], c[0]))
    for _ in range(6):
        for (x, y) in pending:
            if (x, y) in body or src.cells[(x, y)] in src.contour:
                continue
            ch = None
            if part_of[(x, y)] == "eye":
                for n in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if body.get(n) in src.fill:
                        ch = body[n]
                        break
                if ch:
                    body[(x, y)] = ch
                continue
            left, right, up, down = body.get((x - 1, y)), body.get((x + 1, y)), body.get((x, y - 1)), body.get((x, y + 1))
            if left in src.fill and right in src.fill:
                ch = left
            elif up in src.fill and down in src.fill:
                ch = left if left in src.fill else (right if right in src.fill else up)
            if ch:
                body[(x, y)] = ch
    contour_char = min(src.contour) if src.contour else None
    for (x, y) in pending:  # 埋められなかった所は、体の塗りに接していれば輪郭で閉じる
        if (x, y) in body or src.cells[(x, y)] in src.contour or contour_char is None:
            continue
        if any(body.get((x + dx, y + dy)) in src.fill for dx, dy in N4):
            body[(x, y)] = contour_char
    layers["body"] = body
    order = ["body"] + [p for p in layers if p not in ("body", "eye")] + (["eye"] if "eye" in layers else [])
    return Result(order, layers)


def grid_text(src: Source, cells: dict[Cell, str]) -> str:
    rows = [[BACKGROUND] * src.width for _ in range(src.height)]
    for (x, y), ch in cells.items():
        rows[y][x] = ch
    return "\n".join(src.head + ["".join(r) for r in rows]) + "\n"


def _numbers(text: str, count: int, what: str) -> tuple[int, ...]:
    try:
        values = tuple(int(v) for v in text.split(","))
    except ValueError:
        values = ()
    if len(values) != count:
        raise SplitError(f"{what} は数を {count} つカンマでつなぐ: {text!r}")
    return values


def _named(text: str, count: int, what: str) -> tuple[str, tuple[int, ...]]:
    name, sep, numbers = text.partition(":")
    if not sep or not name:
        raise SplitError(f"{what} は「部品:数,…」: {text!r}")
    return name, _numbers(numbers, count, what)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("source", type=Path, help="灰色で描いた魚の絵（fish グリッド）")
    parser.add_argument("--out", type=Path, required=True, help="部品を書くフォルダ")
    parser.add_argument("--parts", nargs="+", help="ひれの塊 f0, f1, … に当てる部品の名前")
    parser.add_argument("--rect", action="append", default=[], help="部品:X1,X2,Y1,Y2 の四角の中を、その部品に足す")
    parser.add_argument("--cell", action="append", default=[], help="部品:X,Y の 1 画素を、その部品に足す")
    parser.add_argument("--eye-box", help="X1,X2,Y1,Y2 の四角の中の目の色だけを目にする")
    args = parser.parse_args(argv)

    try:
        src = load(args.source)
        if not args.parts:
            for i, comp in enumerate(fin_components(src)):
                xs, ys = [x for x, _ in comp], [y for _, y in comp]
                print(f"f{i}: x{min(xs)}-{max(xs)} y{min(ys)}-{max(ys)} {len(comp)} 画素")
            return 0
        extra: dict[str, set[Cell]] = {}
        for text in args.rect:
            name, (x1, x2, y1, y2) = _named(text, 4, "--rect")
            extra.setdefault(name, set()).update(
                (x, y) for y in range(y1, y2 + 1) for x in range(x1, x2 + 1) if (x, y) in src.cells)
        for text in args.cell:
            name, (x, y) = _named(text, 2, "--cell")
            if (x, y) not in src.cells:
                raise SplitError(f"--cell {text}: その画素は透明")
            extra.setdefault(name, set()).add((x, y))
        eye_box = _numbers(args.eye_box, 4, "--eye-box") if args.eye_box else None
        result = split(src, args.parts, extra, eye_box)  # type: ignore[arg-type]
    except (GridError, SplitError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2

    stacked: dict[Cell, str] = {}
    for part in result.order:
        stacked.update(result.layers[part])
    if stacked != src.cells:  # 戻らなければ 1 枚も書かない
        differ = sorted(set(stacked.items()) ^ set(src.cells.items()))
        print(f"重ねても元に戻らない: {differ[:12]}", file=sys.stderr)
        return 1
    args.out.mkdir(parents=True, exist_ok=True)
    for part in result.order:
        (args.out / f"{part}.txt").write_text(grid_text(src, result.layers[part]), encoding="utf-8")
    # 並びは .txt にしない（部品の置き場に書いても validate.py がグリッドとして読まないように）
    (args.out / ORDER_FILE).write_text(" ".join(result.order), encoding="utf-8")
    print(" ".join(f"{p}={len(result.layers[p])}" for p in result.order))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
