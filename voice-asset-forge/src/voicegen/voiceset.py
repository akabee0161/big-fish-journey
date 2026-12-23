"""声のセット（JSON）の読み込みと検査。"""

from __future__ import annotations

import json
import math
import re
from dataclasses import dataclass
from pathlib import Path

from .errors import VoiceError

DEFAULT_STEP = 4
ID_PATTERN = re.compile(r"[a-z0-9_-]+")


@dataclass(frozen=True)
class Entry:
    id: str
    text: str
    reading: str | None
    accent: int | None
    pitch: str | None
    step: float
    speed: float | None
    pre: float | None
    post: float | None
    loudness: float | None


@dataclass(frozen=True)
class VoiceSet:
    path: Path
    speaker: int
    out: Path
    entries: tuple[Entry, ...]

    @property
    def manifest_path(self) -> Path:
        return self.path.with_name(f"{self.path.stem}.manifest.json")


def _is_number(value: object) -> bool:
    if not isinstance(value, (int, float)) or isinstance(value, bool):
        return False
    try:
        return math.isfinite(value)
    except OverflowError:  # float にできないほど大きい整数
        return False


def _is_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _is_text(value: object) -> bool:
    return isinstance(value, str) and bool(value.strip())


# 項目の名前 → (確かめ方, 何であるべきか)
RULES = {
    "text": (_is_text, "空でない文字列"),
    "reading": (_is_text, "空でない文字列"),
    "accent": (lambda v: _is_int(v) and v >= 1, "1 以上の整数"),
    "pitch": (_is_text, "空でない文字列"),
    "step": (lambda v: _is_number(v) and v > 0, "正の数"),
    "speed": (lambda v: _is_number(v) and v > 0, "正の数"),
    "pre": (lambda v: _is_number(v) and v >= 0, "0 以上の数"),
    "post": (lambda v: _is_number(v) and v >= 0, "0 以上の数"),
    "loudness": (lambda v: _is_number(v) and v < 0, "0 より小さい数（dBFS）"),
}
# セット直下に書くと、全部の項目の既定になる
SHARED = ("step", "speed", "pre", "post", "loudness")
ENTRY_KEYS = ("id", *RULES)
SET_KEYS = ("speaker", "out", "entries", *SHARED)


def _no_duplicate_keys(pairs: list[tuple[str, object]]) -> dict:
    result: dict = {}
    for key, value in pairs:
        if key in result:
            raise VoiceError(f"キー '{key}' が重なっている")
        result[key] = value
    return result


def _check(data: dict, keys: tuple[str, ...], prefix: str) -> None:
    for key, value in data.items():
        if key not in keys:
            raise VoiceError(f"{prefix}知らない項目: {key}")
        if key in RULES:
            ok, expected = RULES[key]
            if not ok(value):
                raise VoiceError(f"{prefix}{key} が{expected}でない")


def _parse(data: object, path: Path) -> VoiceSet:
    if not isinstance(data, dict):
        raise VoiceError("オブジェクトでない")
    _check(data, SET_KEYS, "")
    speaker = data.get("speaker")
    if not (_is_int(speaker) and speaker >= 0):
        raise VoiceError("speaker が 0 以上の整数でない")
    if not _is_text(data.get("out")):
        raise VoiceError("out が空でない文字列でない")
    if "\x00" in data["out"]:
        raise VoiceError("out に NUL 文字がある")
    raw_entries = data.get("entries")
    if not isinstance(raw_entries, list) or not raw_entries:
        raise VoiceError("entries が空でない配列でない")

    shared = {key: data[key] for key in SHARED if key in data}
    entries: list[Entry] = []
    seen: set[str] = set()
    for number, raw in enumerate(raw_entries, 1):
        if not isinstance(raw, dict):
            raise VoiceError(f"entries の {number} 番目がオブジェクトでない")
        entry_id = raw.get("id")
        if not (isinstance(entry_id, str) and ID_PATTERN.fullmatch(entry_id)):
            raise VoiceError(f"{entry_id}: id が半角の英小文字・数字・_・- でない（entries の {number} 番目）")
        if entry_id in seen:
            raise VoiceError(f"{entry_id}: id が重なっている")
        seen.add(entry_id)
        _check(raw, ENTRY_KEYS, f"{entry_id}: ")
        if "text" not in raw:
            raise VoiceError(f"{entry_id}: text が無い")
        values = {"step": DEFAULT_STEP, **shared, **raw}
        entries.append(Entry(**{key: values.get(key) for key in ENTRY_KEYS}))
    return VoiceSet(path, speaker, (path.parent / data["out"]).resolve(), tuple(entries))


def load_voice_set(path: Path) -> VoiceSet:
    path = Path(path)
    try:
        text = path.read_text(encoding="utf-8")
        data = json.loads(text, object_pairs_hook=_no_duplicate_keys)
        return _parse(data, path)
    except (OSError, UnicodeDecodeError) as e:
        raise VoiceError(f"{path}: 読めない: {e}") from e
    except json.JSONDecodeError as e:
        raise VoiceError(f"{path}: JSON として読めない: {e}") from e
    except VoiceError as e:
        raise VoiceError(f"{path}: {e}") from e
