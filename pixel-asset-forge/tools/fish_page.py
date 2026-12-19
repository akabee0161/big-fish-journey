#!/usr/bin/env python3
"""魚の絵を、ゲームでの見え方 4 つで並べた HTML を作る（2026-12-11）。

    tools/fish_page.py --fish ../src/data/fish.json --area pond -o build/fish_pond.html
    tools/fish_page.py --fish ../src/data/fish.json --ids funa namazu -o build/x.html
    tools/fish_page.py types/fish/base/slim_n.txt --fish /tmp/types.json -o build/types.html

1 匹の行に並べるもの:
  1. 名前（カタカナ）と ID
  2. 釣れた画面の見え方（普通 4 倍・大物 3 倍）
  3. 図鑑の一覧の見え方（1 倍。ゲームの画面が 2 倍表示なので、CSS で 2 倍にして並べる）
  4. 影（釣る画面の見え方、2 倍。黒一色 #10202c、不透明な画素だけ）
ページの下に、影の違いの小さい順 10 組（tools/silhouette_check.py）を載せる。
終了コード: 0 作った、2 読めない・魚の表に無い ID・大きさが大物かどうかと合わない。
"""
from __future__ import annotations

import argparse
import base64
import html
import io
import json
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))

from gridfile import REPO_ROOT, Grid, GridError, check, find_grids, load_palette, parse  # noqa: E402
from render import to_image  # noqa: E402
from silhouette_check import pairs  # noqa: E402

SHADOW_RGB = (0x10, 0x20, 0x2C)  # ゲームの drawFish の影と同じ色
CAUGHT_SCALE = {False: 4, True: 3}  # 釣れた画面: 普通 4 倍・大物 3 倍（src/render/fish-sprites.ts の fishScale と同じ）
ZUKAN_SHOWN = 2  # 図鑑の一覧は 1 倍。ゲームの画面が 2 倍表示なので、ページでも 2 倍で見せる
SHADOW_SCALE = 2  # 釣る画面
SIZE_BY_BIG = {False: (32, 16), True: (48, 24)}


def data_uri(image: Image.Image) -> str:
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")


def shadow_image(image: Image.Image) -> Image.Image:
    """不透明な画素だけを影の色にする。"""
    rgba = image.convert("RGBA")
    out = Image.new("RGBA", rgba.size, (0, 0, 0, 0))
    src, dst = rgba.load(), out.load()
    for y in range(rgba.height):
        for x in range(rgba.width):
            if src[x, y][3] > 0:
                dst[x, y] = (*SHADOW_RGB, 255)
    return out


def img(cls: str, image: Image.Image, shown: int, alt: str) -> str:
    return (f'<img class="{cls}" alt="{html.escape(alt)}" src="{data_uri(image)}" '
            f'width="{image.width * shown}" height="{image.height * shown}">')


def build(grids: list[Grid], fish: list[dict], others: list[Grid] | None = None) -> str:
    """HTML 全体。grids の名前（ファイルの stem）が魚の ID。others は載せないが影の比べ相手にする魚（他の場所）。"""
    table = {f["id"]: f for f in fish}
    palette = load_palette()
    rows = []
    for grid in grids:
        f = table[grid.name]
        image = to_image(grid, palette)
        rows.append(
            "<tr>"
            f'<th>{html.escape(f["name"])}<br><small>{html.escape(grid.name)}'
            f'{"・大物" if f.get("big") else ""}{"・珍しい" if f.get("rare") else ""}</small></th>'
            f'<td>{img("caught", image, CAUGHT_SCALE[bool(f.get("big"))], f["name"])}</td>'
            f'<td>{img("zukan", image, ZUKAN_SHOWN, f["name"])}</td>'
            f'<td>{img("shadow", shadow_image(image), SHADOW_SCALE, f["name"])}</td>'
            "</tr>"
        )
    areas = {f["id"]: f["area"] for f in fish}
    shown = {g.name for g in grids}
    # 載せた魚と、載せていない魚（他の場所）の組も含める。両方とも載せていない組は出さない
    compared = [(a, b, d) for a, b, d in pairs(grids + list(others or []), areas) if a in shown or b in shown]
    closest = "".join(
        f"<tr><td>{a}+{b}</td><td>{areas[a]}・{areas[b]}</td><td>{d:.3f}</td></tr>" for a, b, d in compared[:10]
    )
    return f"""<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>魚の絵</title>
<meta name="claude:search" content="ゲームに出す魚のドット絵を、釣れた画面・図鑑の一覧・釣る画面の影の 3 通りの見え方で並べた確認ページ。魚ごとに名前と ID、同じ場所で影が似た組の表がある。ドット絵のスプライト一覧のような見た目。">
<style>
body {{ font-family: sans-serif; background: #20202a; color: #e6e6ee; margin: 12px; }}
table {{ border-collapse: collapse; }}
th, td {{ padding: 6px 10px; border-bottom: 1px solid #44445a; text-align: left; vertical-align: middle; }}
img {{ image-rendering: pixelated; background-color: #3a3a46;
  background-image: linear-gradient(45deg, #2c2c36 25%, transparent 25%, transparent 75%, #2c2c36 75%),
                    linear-gradient(45deg, #2c2c36 25%, transparent 25%, transparent 75%, #2c2c36 75%);
  background-size: 16px 16px; background-position: 0 0, 8px 8px; }}
img.shadow {{ background: #bcd4e6; }}
small {{ color: #9a9ab0; }}
</style></head><body>
<h1>魚の絵</h1>
<p>左から: 名前／釣れた画面（普通 4 倍・大物 3 倍）／図鑑の一覧（1 倍をゲームの 2 倍表示で）／釣る画面の影（2 倍）</p>
<table><tr><th>名前</th><th>釣れた画面</th><th>図鑑の一覧</th><th>影</th></tr>
{''.join(rows)}
</table>
<h2>影の違いが小さい組（全魚のうち同じ大きさ。載せた魚を含む組）</h2>
<table><tr><th>組</th><th>場所</th><th>違い（0〜1）</th></tr>{closest}</table>
</body></html>
"""


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("paths", nargs="*", type=Path, help="fish のファイルかディレクトリ（省くと assets/fish）")
    parser.add_argument("--fish", type=Path, required=True, help="魚の表（src/data/fish.json）")
    parser.add_argument("--area", help="この場所の魚だけ")
    parser.add_argument("--ids", nargs="+", help="この ID の魚だけ")
    parser.add_argument("-o", "--output", type=Path, default=REPO_ROOT / "build" / "fish.html")
    args = parser.parse_args(argv)

    try:
        fish = json.loads(args.fish.read_text(encoding="utf-8"))
        table = {f["id"]: f for f in fish}
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"error: {args.fish}: 魚の表として読めない: {exc}", file=sys.stderr)
        return 2

    paths: list[Path] = []
    for root in args.paths or [REPO_ROOT / "assets" / "fish"]:
        paths.extend(find_grids(root) if root.is_dir() else [root])

    grids: list[Grid] = []
    problems = 0
    palette = None
    for path in paths:
        try:
            grid = parse(path)
        except GridError as exc:
            print(f"error: {exc}", file=sys.stderr)
            problems += 1
            continue
        if grid.name not in table:
            print(f"error: {grid.name}: 魚の表に無い ID", file=sys.stderr)
            problems += 1
            continue
        if args.ids and grid.name not in args.ids:
            continue
        if args.area and table[grid.name].get("area") != args.area:
            continue
        expected = SIZE_BY_BIG[bool(table[grid.name].get("big"))]
        if (grid.width, grid.height) != expected:
            print(f"error: {grid.name}: 大きさ {grid.width}x{grid.height} が、"
                  f"{'大物' if table[grid.name].get('big') else '普通・珍しい魚'}の {expected[0]}x{expected[1]} と違う", file=sys.stderr)
            problems += 1
            continue
        palette = palette or load_palette()
        errors = check(grid, palette)
        if errors:
            print(f"error: {grid.name}: {'; '.join(errors)}", file=sys.stderr)
            problems += 1
            continue
        grids.append(grid)

    if problems:
        return 2
    args.output.parent.mkdir(parents=True, exist_ok=True)
    shown = {g.name for g in grids}
    others = []  # 載せない魚（他の場所）も、影の比べ相手にする
    fish_dir = REPO_ROOT / "assets" / "fish"
    for path in find_grids(fish_dir) if fish_dir.is_dir() else []:
        try:
            other = parse(path)
        except GridError:
            continue
        if other.name in table and other.name not in shown:
            others.append(other)
    args.output.write_text(build(grids, fish, others), encoding="utf-8")
    print(f"ok   {args.output}  {len(grids)} 匹")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
