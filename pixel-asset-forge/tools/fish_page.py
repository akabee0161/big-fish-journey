#!/usr/bin/env python3
"""魚の絵を、ゲームでの見え方 4 つで並べた HTML を作る（2026-12-11）。

    tools/fish_page.py --fish ../src/data/fish.json --area pond -o build/fish_pond.html
    tools/fish_page.py --fish ../src/data/fish.json ../docs/fish-roster.json --ids suppon -o build/x.html
    tools/fish_page.py --fish ../src/data/fish.json --ids funa namazu -o build/x.html
    tools/fish_page.py assets/fish/koi/koi_c3.txt --fish ../src/data/fish.json -o build/koi.html

1 匹の行に並べるもの:
  1. 名前（カタカナ）と ID
  2. 釣れた画面の見え方（普通 4 倍・大物と隠しボス（legend）3 倍。表に caughtScale があればその値）
  3. 動き（部品から組んだ魚だけ。釣れた画面と同じ拡大で、tools/fish_sheet.py のシートを再生する。
     全部のコマを口を閉じて 1 周、伸ばして 1 周。止める・1 コマ送る・速さ 3 段。
     「ふつう」はゲームと同じ、4 コマの魚 120ms・12 コマの魚 150ms。2026-12-19）
  4. 図鑑の一覧の見え方（1 倍。ゲームの画面が 2 倍表示なので、CSS で 2 倍にして並べる）
  5. 影（釣る画面の見え方、2 倍。黒一色 #10202c、不透明な画素だけ）
ページの下に、影の違いの小さい順 10 組（tools/silhouette_check.py）を載せる。
部品から組んだ魚（<ID>/<ID>_<コマ>.txt）は、止まった 1 コマ c3 をその魚として載せる（tools/fish_frames.py）。
--fish には魚の表を並べて渡せる（ゲームの表と名簿。同じ ID は先の表を使う）。
終了コード: 0 作った、2 読めない・どの表にも無い ID・大きさが大物かどうか（表に frame があれば frame）と合わない・コマが足りない。
"""
from __future__ import annotations

import argparse
import base64
import html
import io
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))

import fish_sheet  # noqa: E402
from fish_frames import fish_id, still_of, still_paths  # noqa: E402
from gridfile import REPO_ROOT, Grid, GridError, check, load_palette, parse  # noqa: E402
from render import to_image  # noqa: E402
from silhouette_check import load_table, pairs  # noqa: E402

SHADOW_RGB = (0x10, 0x20, 0x2C)  # ゲームの drawFish の影と同じ色
CAUGHT_SCALE = {False: 4, True: 3}  # 釣れた画面: 普通 4 倍・大物と隠しボス 3 倍（src/render/fish-sprites.ts の fishScale と同じ）
ZUKAN_SHOWN = 2  # 図鑑の一覧は 1 倍。ゲームの画面が 2 倍表示なので、ページでも 2 倍で見せる
SHADOW_SCALE = 2  # 釣る画面
SIZES_BY_BIG = {False: ((32, 16), (24, 24)), True: ((48, 24),)}  # 普通・珍しい魚は、縦に長ければ 24x24
LEGEND_SIZES = ((80, 40),)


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


def swim(grid: Grid, fid: str, scale: int, palette) -> str:
    """部品から組んだ魚なら、コマのシートを再生する canvas。1 枚だけの魚は再生しない。"""
    if fid == grid.path.stem:
        return "<small>止まった 1 枚</small>"
    sheet = fish_sheet.build(fish_sheet.load_frames(grid.path.parent, palette))
    w, h = grid.width, grid.height
    columns = sheet.width // w
    return (f'<canvas class="swim" data-fish="{html.escape(fid)}" data-sheet="{data_uri(sheet)}" '
            f'data-columns="{columns}" data-ms="{fish_sheet.FRAME_MS[columns]}" data-w="{w}" data-h="{h}" data-scale="{scale}" width="{w * scale}" height="{h * scale}"></canvas>'
            '<div class="cap"></div>')


def build(grids: list[Grid], fish: list[dict], others: list[Grid] | None = None) -> str:
    """HTML 全体。grids の名前（ファイルの stem）が魚の ID。others は載せないが影の比べ相手にする魚（他の場所）。"""
    table = {f["id"]: f for f in fish}
    palette = load_palette()
    rows = []
    for grid in grids:
        fid = fish_id(grid.path)
        f = table[fid]
        image = to_image(grid, palette)
        scale = f.get("caughtScale") or CAUGHT_SCALE[bool(f.get("big") or f.get("legend"))]
        rows.append(
            "<tr>"
            f'<th>{html.escape(f["name"])}<br><small>{html.escape(fid)}'
            f'{"・大物" if f.get("big") else ""}{"・珍しい" if f.get("rare") else ""}</small></th>'
            f'<td>{img("caught", image, scale, f["name"])}</td>'
            f'<td>{swim(grid, fid, scale, palette)}</td>'
            f'<td>{img("zukan", image, ZUKAN_SHOWN, f["name"])}</td>'
            f'<td>{img("shadow", shadow_image(image), SHADOW_SCALE, f["name"])}</td>'
            "</tr>"
        )
    areas = {f["id"]: f["area"] for f in fish}
    shown = {fish_id(g.path) for g in grids}
    # 載せた魚と、載せていない魚（他の場所）の組も含める。両方とも載せていない組は出さない
    compared = [(a, b, d) for a, b, d in pairs(grids + list(others or []), areas) if a in shown or b in shown]
    closest = "".join(
        f"<tr><td>{a}+{b}</td><td>{areas[a]}・{areas[b]}</td><td>{d:.3f}</td></tr>" for a, b, d in compared[:10]
    )
    return f"""<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>魚の絵</title>
<meta name="claude:search" content="ゲームに出す魚のドット絵を、釣れた画面・泳ぐ動き・図鑑の一覧・釣る画面の影の見え方で並べた確認ページ。動きは止める・1 コマ送る・速さを選んで再生できる。魚ごとに名前と ID、影が似た組の表がある。ドット絵のスプライト一覧のような見た目。">
<style>
body {{ font-family: sans-serif; background: #20202a; color: #e6e6ee; margin: 12px; }}
table {{ border-collapse: collapse; }}
th, td {{ padding: 6px 10px; border-bottom: 1px solid #44445a; text-align: left; vertical-align: middle; }}
img, canvas.swim {{ image-rendering: pixelated; background-color: #3a3a46;
  background-image: linear-gradient(45deg, #2c2c36 25%, transparent 25%, transparent 75%, #2c2c36 75%),
                    linear-gradient(45deg, #2c2c36 25%, transparent 25%, transparent 75%, #2c2c36 75%);
  background-size: 16px 16px; background-position: 0 0, 8px 8px; }}
img.shadow {{ background: #bcd4e6; }}
small, .cap {{ color: #9a9ab0; font-size: 13px; }}
canvas.swim {{ image-rendering: pixelated; display: block; }}
.bar {{ position: sticky; top: 0; z-index: 2; display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center;
  padding: 8px 10px; margin: 8px 0; background: #2a2a38; border: 1px solid #44445a; border-radius: 6px; }}
.bar button, .bar label {{ font: inherit; color: #e6e6ee; background: transparent; border: 1px solid #55556e; border-radius: 4px;
  min-height: 44px; padding: 6px 12px; cursor: pointer; display: inline-flex; align-items: center; }}
.bar input {{ position: absolute; opacity: 0; pointer-events: none; }}
.bar input:checked + label {{ background: #e6e6ee; color: #20202a; }}
.bar button:focus-visible, .bar input:focus-visible + label {{ outline: 2px solid #e2b54a; outline-offset: 2px; }}
</style></head><body>
<h1>魚の絵</h1>
<p>左から: 名前／釣れた画面（普通 4 倍・大物 3 倍、小さい魚の一部は 3 倍。止まった 1 コマ）／動き（釣れた画面と同じ拡大。全部のコマを口を閉じて 1 周、伸ばして 1 周）／図鑑の一覧（1 倍をゲームの 2 倍表示で）／釣る画面の影（2 倍）</p>
<div class="bar" role="toolbar" aria-label="動きの操作">
  <button id="play" type="button">止める</button>
  <button id="step" type="button">1 コマ送る</button>
  <span>速さ</span>
  <input type="radio" name="speed" id="s200" value="200"><label for="s200">ゆっくり</label>
  <input type="radio" name="speed" id="s120" value="120" checked><label for="s120">ふつう（ゲームと同じ）</label>
  <input type="radio" name="speed" id="s70" value="70"><label for="s70">はやい</label>
</div>
<table><tr><th>名前</th><th>釣れた画面</th><th>動き</th><th>図鑑の一覧</th><th>影</th></tr>
{''.join(rows)}
</table>
<h2>影の違いが小さい組（全魚のうち同じ大きさ。載せた魚を含む組）</h2>
<table><tr><th>組</th><th>場所</th><th>違い（0〜1）</th></tr>{closest}</table>
<script>{SWIM_SCRIPT}</script>
</body></html>
"""


# シートの列を順に、口はくり返しごとに 閉じる（上の段）→ 伸ばす（下の段）。
# 速さのボタンの値は 4 コマの魚（120ms）での長さ。ほかの魚は data-ms の比で変える。
SWIM_SCRIPT = """{
const st = { playing: !matchMedia('(prefers-reduced-motion: reduce)').matches, ms: 120 };
const swims = [...document.querySelectorAll('canvas.swim')].map(c => {
  const image = new Image();
  image.src = c.dataset.sheet;
  return { c, image, w: +c.dataset.w, h: +c.dataset.h, s: +c.dataset.scale, cap: c.nextElementSibling,
    columns: +c.dataset.columns, ms: +c.dataset.ms, index: 0, loop: 0, acc: 0 };
});
function draw() {
  for (const f of swims) {
    const row = f.loop % 2;
    const ctx = f.c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, f.c.width, f.c.height);
    if (f.image.complete) ctx.drawImage(f.image, f.index * f.w, row * f.h, f.w, f.h, 0, 0, f.w * f.s, f.h * f.s);
    f.cap.textContent = 'コマ ' + (row ? 'o' : 'c') + (f.index + 1) + '・口 ' + (row ? '開く周' : '閉じる周');
  }
}
function advance(f) { f.index = (f.index + 1) % f.columns; if (f.index === 0) f.loop += 1; }
const play = document.getElementById('play');
function label() { play.textContent = st.playing ? '止める' : '再生する'; }
play.addEventListener('click', () => { st.playing = !st.playing; label(); });
document.getElementById('step').addEventListener('click', () => { st.playing = false; label(); swims.forEach(advance); draw(); });
for (const r of document.querySelectorAll('input[name=speed]')) r.addEventListener('change', () => { st.ms = +r.value; });
for (const f of swims) f.image.addEventListener('load', draw);
let last = null;
function tick(now) {
  if (last !== null && st.playing) {
    for (const f of swims) {
      const ms = f.ms * st.ms / 120;
      f.acc += now - last;
      while (f.acc >= ms) { f.acc -= ms; advance(f); }
    }
    draw();
  }
  last = now;
  requestAnimationFrame(tick);
}
label(); draw(); requestAnimationFrame(tick);
}"""


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("paths", nargs="*", type=Path, help="fish のファイルかディレクトリ（省くと assets/fish）")
    parser.add_argument("--fish", type=Path, nargs="+", required=True,
                        help="魚の表（src/data/fish.json と docs/fish-roster.json を並べて渡せる）")
    parser.add_argument("--area", help="この場所の魚だけ")
    parser.add_argument("--ids", nargs="+", help="この ID の魚だけ")
    parser.add_argument("-o", "--output", type=Path, default=REPO_ROOT / "build" / "fish.html")
    parser.add_argument("--all-fish", type=Path, default=REPO_ROOT / "assets" / "fish",
                        help="影の比べ相手（載せない魚）を探すフォルダ（既定 assets/fish）")
    args = parser.parse_args(argv)

    try:
        table = load_table(args.fish)
    except GridError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    fish = list(table.values())

    paths: list[Path] = []
    try:
        for root in args.paths or [REPO_ROOT / "assets" / "fish"]:
            paths.extend(still_paths(root) if root.is_dir() else [still_of(root)])
        fish_dir = args.all_fish
        all_stills = still_paths(fish_dir) if fish_dir.is_dir() else []
    except GridError as exc:  # コマがあるのに c3 が無い魚
        print(f"error: {exc}", file=sys.stderr)
        return 2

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
        fid = fish_id(grid.path)
        if fid not in table:
            print(f"error: {fid}: 魚の表に無い ID", file=sys.stderr)
            problems += 1
            continue
        if args.ids and fid not in args.ids:
            continue
        if args.area and table[fid].get("area") != args.area:
            continue
        frame = table[fid].get("frame")
        big, legend = bool(table[fid].get("big")), bool(table[fid].get("legend"))
        expected = (tuple(frame),) if frame else LEGEND_SIZES if legend else SIZES_BY_BIG[big]
        kind = "隠しボス" if legend else "大物" if big else "普通・珍しい魚"
        if (grid.width, grid.height) not in expected:
            print(f"error: {fid}: 大きさ {grid.width}x{grid.height} が、"
                  f"{kind}の"
                  f" {'・'.join(f'{w}x{h}' for w, h in expected)} と違う", file=sys.stderr)
            problems += 1
            continue
        palette = palette or load_palette()
        errors = check(grid, palette)
        if errors:
            print(f"error: {fid}: {'; '.join(errors)}", file=sys.stderr)
            problems += 1
            continue
        grids.append(grid)

    if problems:
        return 2
    shown = {fish_id(g.path) for g in grids}
    others = []  # 載せない魚（他の場所）も、影の比べ相手にする
    for path in all_stills:
        try:
            other = parse(path)
        except GridError:
            continue
        if fish_id(other.path) in table and fish_id(other.path) not in shown:
            others.append(other)
    try:
        page = build(grids, fish, others)
    except (fish_sheet.SheetError, GridError) as exc:  # 部品から組んだ魚のコマが足りない・読めない
        print(f"error: {exc}", file=sys.stderr)
        return 2
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(page, encoding="utf-8")
    print(f"ok   {args.output}  {len(grids)} 匹")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
