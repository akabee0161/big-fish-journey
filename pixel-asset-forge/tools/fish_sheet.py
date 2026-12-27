#!/usr/bin/env python3
"""部品から組んだ魚のコマを、ゲームが読む 1 枚のシート（4 列か 12 列 × 2 段）にする（2026-12-19）。

    tools/fish_sheet.py                       # assets/fish/<ID>/ のすべて → build/fish/<ID>.png
    tools/fish_sheet.py assets/fish/koi --out /tmp/sheets

上の段がコマ c1〜（口を閉じる）、下の段が o1〜（口を伸ばすか開く）。背景は透明。
列の数は 4 か 12（5 以上の番号のコマがある魚は 12）。ゲームは列の数で 1 コマの長さを決める（FRAME_MS）。
大きさは普通・珍しい魚（32x16 のコマ）が 128×32、大物（48x24）が 192×48。12 列なら 384×32・576×48、隠しボス（80x40）は 960×80。
縦に長い魚（24x24）は 96×48、12 列なら 288×48。
コマは tools/fish_compose.py が書く assets/fish/<ID>/<ID>_<コマ>.txt。1 枚だけの魚（assets/fish/<ID>.txt）は対象外
（render.py が今までどおり build/fish/<ID>.png に描く）。
tools/export.py の組み立てで呼ばれるので、書き出しの対応表には "fish/<ID>.png" と書く。
終了コード: 0 書いた、2 コマが足りない・読めない。
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))

from gridfile import REPO_ROOT, GridError, check, display, load_palette, parse  # noqa: E402
from render import to_image  # noqa: E402

FRAME_MS = {4: 120, 12: 150}  # 列の数 → 1 コマの長さ（ミリ秒。src/render/fish-sprites.ts の FRAME_MS と同じ）
ROWS = ("c", "o")  # 上の段が口を閉じる、下の段が伸ばす
FRAME_SIZES = ((32, 16), (48, 24), (24, 24), (80, 40))


class SheetError(Exception):
    pass


def names(columns: int) -> list[str]:
    """シートに並べる順のコマの名前。"""
    return [f"{mouth}{n}" for mouth in ROWS for n in range(1, columns + 1)]


def columns_of(frames) -> int:
    """コマの名前から、シートの列の数。4 コマの組に収まらなければ 12。"""
    return min(FRAME_MS) if set(frames) <= set(names(min(FRAME_MS))) else max(FRAME_MS)


def build(frames: dict[str, Image.Image]) -> Image.Image:
    """コマの名前 → 絵 から、4 列か 12 列 × 2 段のシート。"""
    columns = columns_of(frames)
    order = names(columns)
    missing = [name for name in order if name not in frames]
    if missing:
        raise SheetError(f"コマが足りない: {', '.join(missing)}")
    sizes = {frames[name].size for name in order}
    if len(sizes) != 1:
        raise SheetError(f"コマの大きさがそろっていない: {sorted(sizes)}")
    (width, height), = sizes
    if (width, height) not in FRAME_SIZES:
        raise SheetError(f"コマの大きさ {width}x{height} が 32x16・48x24・24x24・80x40 のどれでもない")
    sheet = Image.new("RGBA", (width * columns, height * len(ROWS)), (0, 0, 0, 0))
    for i, name in enumerate(order):
        sheet.paste(frames[name].convert("RGBA"), ((i % columns) * width, (i // columns) * height))
    return sheet


def fish_folders(root: Path) -> list[Path]:
    """root の下の、コマの入った魚のフォルダ（フォルダの名前が魚の ID）。"""
    return sorted(p for p in root.iterdir() if p.is_dir() and any(p.glob(f"{p.name}_*.txt")))


def load_frames(folder: Path, palette) -> dict[str, Image.Image]:
    frames = {}
    for name in names(max(FRAME_MS)):
        path = folder / f"{folder.name}_{name}.txt"
        if not path.exists():
            continue
        grid = parse(path)
        errors = check(grid, palette)
        if errors:
            raise SheetError(f"{display(path)}: validate.py を通らない: {'; '.join(errors)}")
        frames[name] = to_image(grid, palette)
    return frames


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("paths", nargs="*", type=Path,
                        help="魚のフォルダか、魚のフォルダの入ったフォルダ（省くと assets/fish）")
    parser.add_argument("--out", type=Path, default=REPO_ROOT / "build" / "fish", help="書き出し先（既定 build/fish）")
    args = parser.parse_args(argv)

    folders: list[Path] = []
    for root in args.paths or [REPO_ROOT / "assets" / "fish"]:
        if not root.is_dir():
            if args.paths:  # 書いたパスの打ち間違いを黙って通さない（既定の assets/fish が無いのはよい）
                print(f"error: {root}: フォルダでない", file=sys.stderr)
                return 2
            continue
        folders.extend([root] if any(root.glob(f"{root.name}_*.txt")) else fish_folders(root))

    try:
        palette = load_palette()
    except GridError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    sheets = {}
    for folder in folders:  # 1 匹でも組めなければ 1 枚も書かない
        try:
            sheets[folder.name] = build(load_frames(folder, palette))
        except (GridError, SheetError) as exc:
            print(f"error: {folder.name}: {exc}", file=sys.stderr)
    if len(sheets) != len(folders):
        return 2

    for fish_id, sheet in sheets.items():
        args.out.mkdir(parents=True, exist_ok=True)
        target = args.out / f"{fish_id}.png"
        sheet.save(target)
        print(f"ok   {fish_id} -> {display(target)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
