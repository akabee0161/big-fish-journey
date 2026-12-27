#!/usr/bin/env python3
"""同じ大きさの魚どうしの影（不透明な画素の集合）の違いを、場所をまたいで全魚で測る（2026-12-11）。

    tools/silhouette_check.py --areas ../src/data/fish.json ../docs/fish-roster.json   # assets/fish のすべて
    tools/silhouette_check.py assets/fish --areas ... --min 0.10

--areas には魚の表を並べて渡せる（ゲームの表と名簿）。同じ ID が両方にあれば先の表を使う。
どの表にも無い ID の絵があれば終了コード 1（ID の打ち間違いを、比べずに黙って通さない）。
比べる組: 同じ大きさ（32x16 どうし・24x24 どうし・48x24 どうし・80x40 どうし）の全魚。--within-area で同じ場所だけに戻せる。
違い = 片方だけが不透明な画素 ÷ どちらかが不透明な画素（0〜1）。マスの位置のまま比べる
（向きと基準は型でそろえているので、位置合わせはしない）。
しきい値（--min、既定 0.10）未満の組が checks/fish_similar.json（{"<id1>+<id2>": "<理由>"}）に無ければ
終了コード 1。似た組が出たら写真と見比べ、描き方が実物と違えば直す。実物も似ている組は、理由付きでそこへ足す
（形は実物に合わせる。影が似ることを避けるためにゆがめない。types/fish/SPEC.md「影」）。
部品から組んだ魚（assets/fish/<ID>/<ID>_<コマ>.txt）は、止まった 1 コマ c3 をその魚の影にする（tools/fish_frames.py）。
終了コード: 0 すべて合格、1 似すぎた組か、どの表にも無い魚がある、2 読めない・fish でないファイルがある。
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from fish_frames import fish_id, still_paths  # noqa: E402
from gridfile import BACKGROUND, REPO_ROOT, Grid, GridError, parse  # noqa: E402

DEFAULT_DIR = REPO_ROOT / "assets" / "fish"
DEFAULT_ALLOW = REPO_ROOT / "checks" / "fish_similar.json"

Pixels = set[tuple[int, int]]


def shadow(grid: Grid) -> Pixels:
    return {(x, y) for y, row in enumerate(grid.rows) for x, ch in enumerate(row) if ch != BACKGROUND}


def difference(a: Pixels, b: Pixels) -> float:
    union = a | b
    return len(a ^ b) / len(union) if union else 0.0


def pairs(grids: list[Grid], areas: dict[str, str], *, across_areas: bool = True) -> list[tuple[str, str, float]]:
    """同じ大きさの組 (id1, id2, 違い)。違いの小さい順。魚の表に無い魚は除く。
    across_areas が True（既定。似た組を全魚から知るため）なら場所をまたいで比べ、
    False なら同じ場所の魚どうしだけ比べる。大きさの違う魚（32x16・24x24・48x24・80x40）は大きさで見分けられるので比べない。"""
    known = sorted((g for g in grids if fish_id(g.path) in areas), key=lambda g: fish_id(g.path))
    result = []
    for i, a in enumerate(known):
        for b in known[i + 1:]:
            if (across_areas or areas[fish_id(a.path)] == areas[fish_id(b.path)]) and (a.width, a.height) == (b.width, b.height):
                result.append((fish_id(a.path), fish_id(b.path), difference(shadow(a), shadow(b))))
    return sorted(result, key=lambda t: (t[2], t[0], t[1]))


def load_table(paths: list[Path]) -> dict[str, dict]:
    """魚の表（ゲームの表と名簿）を並べて読み、ID → 1 匹ぶん。同じ ID は先の表のものを使う。"""
    table: dict[str, dict] = {}
    for path in paths:
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            for f in data:
                if not isinstance(f["id"], str):
                    raise TypeError(f"id が文字列でない ({f['id']!r})")
                table.setdefault(f["id"], f)
        except (OSError, ValueError, KeyError, TypeError) as exc:
            raise GridError(f"{path}: 魚の表として読めない: {exc}") from None
    return table


def load_allowed(path: Path) -> set[frozenset[str]]:
    if not path.exists():
        return set()
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise GridError(f"{path}: 読めない: {exc}") from None
    if not isinstance(data, dict):
        raise GridError(f"{path}: {{\"<ID>+<ID>\": \"<理由>\"}} のオブジェクトである必要があります")
    allowed = set()
    for key, reason in data.items():
        ids = key.split("+")
        if len(ids) != 2 or not all(ids) or ids[0] == ids[1]:
            raise GridError(f"{path}: {key!r} は異なる 2 つの魚の ID を + でつないだもの")
        if not isinstance(reason, str) or not reason.strip():
            raise GridError(f"{path}: {key} に理由が無い（理由を付けたものだけ通す）")
        allowed.add(frozenset(ids))
    return allowed


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("paths", nargs="*", type=Path, help="fish のファイルかディレクトリ（省くと assets/fish）")
    parser.add_argument("--areas", type=Path, nargs="+", required=True,
                        help="魚の表（src/data/fish.json と docs/fish-roster.json を並べて渡せる）")
    parser.add_argument("--min", type=float, default=0.10, dest="minimum", help="これ未満の違いの組を不合格にする")
    parser.add_argument("--allow", type=Path, default=DEFAULT_ALLOW, help="似ていてよい組（既定 checks/fish_similar.json）")
    parser.add_argument("--top", type=int, default=10, help="違いの小さい順に出す組の数")
    parser.add_argument("--within-area", action="store_true", help="同じ場所の魚どうしだけ比べる（既定は全魚）")
    args = parser.parse_args(argv)

    try:
        table = load_table(args.areas)
        lacking = sorted(fid for fid, f in table.items() if "area" not in f)
        if lacking:
            raise GridError(f"魚の表の {', '.join(lacking)} に area が無い")
        areas = {fid: f["area"] for fid, f in table.items()}
        allowed = load_allowed(args.allow)
    except GridError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2

    grids: list[Grid] = []
    broken = 0
    for root in args.paths or [DEFAULT_DIR]:
        try:
            found = still_paths(root) if root.is_dir() else [root]
        except GridError as exc:  # コマがあるのに c3 が無い魚
            print(f"error: {exc}", file=sys.stderr)
            return 2
        for path in found:
            try:
                grid = parse(path)
            except GridError as exc:
                print(f"error: {exc}", file=sys.stderr)
                broken += 1
                continue
            if grid.type != "fish":
                print(f"error: {path.name}: type が fish でない（{grid.type}）", file=sys.stderr)
                broken += 1
                continue
            grids.append(grid)

    result = pairs(grids, areas, across_areas=not args.within_area)
    for a, b, d in result[: args.top]:
        print(f"{d:.3f}  {a}+{b}  ({areas[a]})")
    bad = [(a, b, d) for a, b, d in result if d < args.minimum and frozenset((a, b)) not in allowed]
    for a, b, d in bad:
        print(f"FAIL {a}+{b}: 影の違い {d:.3f} が {args.minimum} 未満")
    unknown = sorted({fish_id(g.path) for g in grids} - set(areas))
    for fid in unknown:
        print(f"FAIL {fid}: 魚の表・名簿のどれにも無い ID")
    return 2 if broken else 1 if bad or unknown else 0


if __name__ == "__main__":
    raise SystemExit(main())
