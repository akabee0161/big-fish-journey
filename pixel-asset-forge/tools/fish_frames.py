"""部品から組んだ魚のコマの名前の決まり（2026-12-19）。

組んだコマは assets/fish/<魚の ID>/<魚の ID>_<コマ>.txt（コマは c1〜c4・o1〜o4 か、c1〜c12・o1〜o12。tools/fish_compose.py が書く）。
1 匹 1 枚の止まった絵として扱う道具（影の検査・見せるページ）は、止まった 1 コマ c3 をその魚として読む。
1 枚だけの魚（assets/fish/<魚の ID>.txt）は、今までどおりファイルの名前がその魚の ID。
"""
from __future__ import annotations

import re
from pathlib import Path

from gridfile import GridError, find_grids

STILL = "c3"  # 止まった 1 コマ（口を閉じる 3 コマめ。4 コマの魚も 12 コマの魚も同じ）
_FRAME = re.compile(r"^(?P<id>.+)_[co](?:[1-9]|1[0-2])$")


def _frame_of(path: Path) -> re.Match | None:
    """自分の魚のフォルダに入ったコマなら、その一致。"""
    match = _FRAME.match(path.stem)
    return match if match and match["id"] == path.parent.name else None


def fish_id(path: Path) -> str:
    """ファイルの魚の ID。コマならフォルダの名前、1 枚だけの魚ならファイルの名前。"""
    match = _frame_of(path)
    return match["id"] if match else path.stem


def is_still(path: Path) -> bool:
    """止まった 1 枚として読むファイルか（コマなら c3 だけ、1 枚だけの魚はそのまま）。"""
    return _frame_of(path) is None or path.stem.endswith(f"_{STILL}")


def still_of(path: Path) -> Path:
    """名前で渡されたファイルの、止まった 1 枚。コマなら同じ魚の c3（無ければ GridError）、1 枚だけの魚はそのまま。"""
    match = _frame_of(path)
    if match is None:
        return path
    still = path.with_name(f"{match['id']}_{STILL}{path.suffix}")
    if not still.is_file():
        raise GridError(f"止まった 1 コマ {STILL} が無い魚: {match['id']}（{path}）")
    return still


def still_paths(root: Path) -> list[Path]:
    """root の下の、魚ごとの止まった 1 枚。コマがあるのに c3 が無い魚があれば GridError（黙って外さない）。"""
    paths = find_grids(root)
    framed = {fish_id(path) for path in paths if _frame_of(path)}
    stills = {fish_id(path) for path in paths if _frame_of(path) and is_still(path)}
    missing = sorted(framed - stills)
    if missing:
        raise GridError(f"止まった 1 コマ {STILL} が無い魚: {', '.join(missing)}（{root}）")
    return [path for path in paths if is_still(path)]
