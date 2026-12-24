"""Read the palette split into swatches, kinds and uses.

    palette/swatches.json   {"<name>": {"hex": "#rrggbb", "note": "..."}}
    palette/kinds.json      {"<kind>": {"note": "..."}}
    palette/uses/<type>.json  {"<name>": {"swatch": "...", "kind": "...", "note": "..."}}

Swatches and uses may also be split into one file per asset, so that sessions
drawing different fish do not edit the same file: ``palette/swatches/*.json``
and ``palette/uses/<type>/*.json`` (same shape, read after the single files).

``<type>`` is one of ``TYPES``. A *use* is the name a grid actually refers to;
it points at a swatch (the colour value) and carries a kind.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

from gridfile import HEX_RE, REPO_ROOT, GridError, hex_to_rgb

PALETTE_DIR = REPO_ROOT / "palette"
TYPES = ("common", "unit", "tile", "face", "item", "fish", "scene", "stand")


@dataclass(frozen=True)
class Use:
    name: str
    swatch: str
    kind: str
    note: str
    type: str


@dataclass(frozen=True)
class Palette:
    swatches: dict[str, tuple[int, int, int]]
    swatch_notes: dict[str, str]
    kinds: dict[str, str]
    uses: dict[str, Use]

    def rgb(self, name: str) -> tuple[int, int, int]:
        return self.swatches[self.uses[name].swatch]

    def colours(self) -> dict[str, tuple[int, int, int]]:
        """用途の色と色見本をまとめた 名前 -> rgb。色替えしたコマ（色見本の名前を持つ）を描くときに使う。"""
        return {**self.swatches, **{name: self.rgb(name) for name in self.uses}}

    def kind_of(self, name: str) -> str:
        return self.uses[name].kind

    def names_of_kind(self, *kinds: str, type: str | None = None) -> frozenset[str]:
        return frozenset(
            n
            for n, u in self.uses.items()
            if u.kind in kinds and (type is None or u.type in (type, "common"))
        )

    def allowed(self, type: str) -> frozenset[str]:
        return frozenset(n for n, u in self.uses.items() if u.type in (type, "common"))


def _read_object(path: Path, name: str) -> dict:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise GridError(f"{name}: ファイルが見つかりません ({path})") from None
    except json.JSONDecodeError as exc:
        raise GridError(f"{name}: JSON として読めません: {exc}") from None
    if not isinstance(raw, dict):
        raise GridError(f"{name}: 名前をキーにしたオブジェクトである必要があります")
    return raw


def _entry(name: str, key: str, value, fields: tuple[str, ...]) -> dict:
    """Check ``value`` is an object whose ``fields`` are non-empty strings."""
    if not isinstance(value, dict):
        raise GridError(f"{name}: {key!r} はオブジェクトである必要があります")
    for f in fields:
        v = value.get(f)
        if not isinstance(v, str) or not v.strip():
            raise GridError(f"{name}: {key!r} に {f} がありません (空でない文字列が必要)")
    return value


def _label(path: Path, root: Path) -> str:
    """エラー文に出すファイル名（palette/ からの相対。分けたファイルはフォルダも分かる）。"""
    return path.relative_to(root).as_posix()


def _swatch_files(root: Path) -> list[Path]:
    split = root / "swatches"
    return [root / "swatches.json", *(sorted(split.glob("*.json")) if split.is_dir() else [])]


def _use_files(root: Path) -> list[tuple[str, Path]]:
    """(型, ファイル) の並び。型ごとのファイルを全部読んでから、型のフォルダのファイルを読む。"""
    uses_dir = root / "uses"
    if not uses_dir.is_dir():
        return []
    entries = [(path.stem, path) for path in sorted(uses_dir.glob("*.json"))]
    folders = sorted(path for path in uses_dir.iterdir() if path.is_dir())
    entries += [(folder.name, path) for folder in folders for path in sorted(folder.glob("*.json"))]
    for type_, name in [(t, _label(p, root)) for t, p in entries] + [(f.name, _label(f, root)) for f in folders]:
        if type_ not in TYPES:
            raise GridError(f"{name}: 型 {type_!r} は未定義です (使える型: {', '.join(TYPES)})")
    return entries


def load(root: Path = PALETTE_DIR) -> Palette:
    swatches: dict[str, tuple[int, int, int]] = {}
    swatch_notes: dict[str, str] = {}
    swatch_files: dict[str, str] = {}
    for path in _swatch_files(root):
        name = _label(path, root)
        for key, value in _read_object(path, name).items():
            e = _entry(name, key, value, ("hex", "note"))
            if not HEX_RE.fullmatch(e["hex"]):
                raise GridError(f"{name}: {key!r} の hex が '#rrggbb' ではありません ({e['hex']!r})")
            if key in swatches:
                raise GridError(f"{name}: {key!r} は {swatch_files[key]} にも書かれています (重複)")
            swatches[key] = hex_to_rgb(e["hex"])
            swatch_notes[key] = e["note"]
            swatch_files[key] = name

    kinds: dict[str, str] = {}
    path = root / "kinds.json"
    name = _label(path, root)
    for key, value in _read_object(path, name).items():
        kinds[key] = _entry(name, key, value, ("note",))["note"]

    uses: dict[str, Use] = {}
    use_files: dict[str, str] = {}
    files = _use_files(root)
    if not files:
        raise GridError(f"uses/: 用途の色のファイルがありません ({root / 'uses'}。uses/<型>.json が要ります)")
    for type_, path in files:
        name = _label(path, root)
        for key, value in _read_object(path, name).items():
            e = _entry(name, key, value, ("swatch", "kind", "note"))
            if e["swatch"] not in swatches:
                raise GridError(f"{name}: {key!r} の swatch {e['swatch']!r} は swatches.json にも swatches/ にもありません")
            if e["kind"] not in kinds:
                raise GridError(f"{name}: {key!r} の kind {e['kind']!r} は kinds.json にありません")
            if key in swatches:
                raise GridError(f"{name}: {key!r} は色見本と同じ名前です。用途の色は別の名前にしてください")
            if key in uses:
                raise GridError(f"{name}: {key!r} は {use_files[key]} にも書かれています (重複)")
            uses[key] = Use(key, e["swatch"], e["kind"], e["note"], type_)
            use_files[key] = name

    return Palette(swatches, swatch_notes, kinds, uses)
