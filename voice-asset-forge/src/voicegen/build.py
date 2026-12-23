"""声のセットの声を作って書き出し、何から作ったかを記録する。"""

from __future__ import annotations

import hashlib
import io
import json
import os
import re
import wave
from collections.abc import Callable
from contextlib import contextmanager
from dataclasses import asdict, dataclass
from pathlib import Path

from .engine import Engine
from .errors import VoiceError
from .reading import same_reading
from .shape import apply_arrows, apply_style, join_phrases, moras_of, normalize_wav
from .voiceset import ID_PATTERN, Entry, VoiceSet

# これがあれば、1 単語ではなく文として読む（句に割れるのが普通）
SENTENCE_MARKS = re.compile(r"[\s、。,.！？!?・]")


@dataclass(frozen=True)
class BuildResult:
    written: list[Path]
    removed: list[Path]
    kept: int


def load_manifest(path: Path) -> dict:
    """前回の記録。無い・壊れていれば空の辞書。"""
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def spec_of(entry: Entry) -> dict:
    return {key: value for key, value in asdict(entry).items() if key != "id" and value is not None}


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _seconds(wav: bytes) -> float:
    try:
        with wave.open(io.BytesIO(wav)) as w:
            frames = w.getnframes()
            # getnframes() はヘッダーの宣言なので、実体が足りるかを読んで確かめる
            if len(w.readframes(frames)) != frames * w.getnchannels() * w.getsampwidth():
                raise VoiceError("Engine の返した WAV が途中で切れている")
            return round(frames / w.getframerate(), 2)
    except (wave.Error, EOFError) as e:
        raise VoiceError(f"Engine の返した WAV が読めない: {e}") from e


@contextmanager
def _naming(voice_set: VoiceSet, entry: Entry | None = None):
    """誤りに、セットのファイルと項目の名前を付ける。"""
    try:
        yield
    except VoiceError as e:
        name = f"{entry.id}: " if entry else ""
        raise VoiceError(f"{voice_set.path}: {name}{e}") from e


def has_moras(record: dict) -> bool:
    """記録の moras が [字, 高さ] の並びであること。試聴ページはこれを読む。"""
    moras = record.get("moras")
    return isinstance(moras, list) and all(
        isinstance(m, list) and len(m) == 2 and isinstance(m[0], str) and isinstance(m[1], (int, float))
        for m in moras
    )


def _unchanged(record: object, entry: Entry, wav_path: Path) -> bool:
    return (
        isinstance(record, dict)
        and record.get("spec") == spec_of(entry)
        and has_moras(record)
        and wav_path.is_file()
        and sha256(wav_path.read_bytes()) == record.get("sha256")
    )


def _queries(voice_set: VoiceSet, entries: list[Entry], engine: Engine) -> list[tuple[Entry, dict]]:
    """audio_query を作り、読みを確かめる。違うものは全部まとめて知らせる。"""
    queries, wrong = [], []
    for entry in entries:
        with _naming(voice_set, entry):
            query = engine.audio_query(entry.text, voice_set.speaker)
        read = [mora["text"] for mora in moras_of(query)]
        expected = entry.reading or entry.text
        try:
            if not same_reading(expected, read):
                wrong.append(f"{entry.id}: 読みが違う（正しくは {expected}、Engine は {''.join(read)}）")
        except VoiceError as e:
            hint = "reading にカナでない字がある" if entry.reading else "text にカナでない字があるときは reading を書く"
            wrong.append(f"{entry.id}: {e}（{hint}）")
        queries.append((entry, query))
    if wrong:
        raise VoiceError(f"{voice_set.path}: {'; '.join(wrong)}")
    return queries


def _voice(entry: Entry, query: dict, engine: Engine, speaker: int) -> tuple[bytes, dict]:
    split = (
        entry.accent is None
        and len(query["accent_phrases"]) > 1
        and not SENTENCE_MARKS.search(entry.text.strip())
    )
    if entry.accent is not None:
        joined = join_phrases(query["accent_phrases"], entry.accent)
        query = {**query, "accent_phrases": engine.mora_data(joined, speaker)}
    if entry.pitch is not None:
        query = apply_arrows(query, entry.pitch, entry.step)
    query = apply_style(query, entry)
    wav = engine.synthesis(query, speaker)
    seconds = _seconds(wav)  # 音量をそろえると WAV を作り直すので、Engine の返したままを先に確かめる
    if entry.loudness is not None:
        wav = normalize_wav(wav, entry.loudness)
    record = {
        "spec": spec_of(entry),
        "sha256": sha256(wav),
        "seconds": seconds,
        "split": split,
        "moras": [[mora["text"], round(mora["pitch"], 4)] for mora in moras_of(query)],
    }
    return wav, record


def _write(files: list[tuple[Path, bytes]], before_last: Callable[[], None]) -> None:
    """全部を一時ファイルに書いてから置き換える。一時ファイルを書けなければ、何も変わらない。

    before_last は最後の 1 つ（記録）を置き換える直前に呼ぶ。失敗すれば記録が古いまま残り、次の build でやり直せる。
    """
    temps: list[tuple[Path, Path]] = []
    try:
        for path, data in files:
            path.parent.mkdir(parents=True, exist_ok=True)
            temp = path.with_name(f".{path.name}.tmp")
            temp.unlink(missing_ok=True)
            # "x" は新しく作るときだけ開くので、同じ名前のリンクの先を書き換えない
            with temp.open("xb") as f:
                temps.append((temp, path))
                f.write(data)
        for temp, path in temps[:-1]:
            os.replace(temp, path)
        before_last()
        os.replace(*temps[-1])
    except OSError as e:
        raise VoiceError(f"書き出せない: {e}") from e
    finally:
        for temp, _ in temps:
            temp.unlink(missing_ok=True)


def build(voice_set: VoiceSet, engine: Engine) -> BuildResult:
    with _naming(voice_set):
        version = engine.version()
        speaker_name = engine.speaker_name(voice_set.speaker)
    previous = load_manifest(voice_set.manifest_path)
    old = previous.get("files") if isinstance(previous.get("files"), dict) else {}
    same_voice = previous.get("speaker") == voice_set.speaker and previous.get("engine_version") == version

    records: dict[str, dict] = {}
    pending: list[Entry] = []
    for entry in voice_set.entries:
        record = old.get(entry.id)
        if same_voice and _unchanged(record, entry, voice_set.out / f"{entry.id}.wav"):
            records[entry.id] = record
        else:
            pending.append(entry)
    kept = len(records)

    wavs: list[tuple[Path, bytes]] = []
    for entry, query in _queries(voice_set, pending, engine):
        with _naming(voice_set, entry):
            wav, records[entry.id] = _voice(entry, query, engine, voice_set.speaker)
        wavs.append((voice_set.out / f"{entry.id}.wav", wav))

    manifest = {
        "speaker": voice_set.speaker,
        "speaker_name": speaker_name,
        "engine_version": version,
        "files": {entry.id: records[entry.id] for entry in voice_set.entries},
    }
    text = json.dumps(manifest, ensure_ascii=False, indent=2) + "\n"
    removed: list[Path] = []

    def remove_stale() -> None:
        for file_id, record in old.items():
            path = voice_set.out / f"{file_id}.wav"
            if file_id in records or not ID_PATTERN.fullmatch(file_id):
                continue
            # この道具が作ったままの中身のときだけ消す（人が置き換えたファイルは残す）
            if isinstance(record, dict) and path.is_file() and sha256(path.read_bytes()) == record.get("sha256"):
                path.unlink()
                removed.append(path)

    # 記録は最後に置き換える
    with _naming(voice_set):
        _write([*wavs, (voice_set.manifest_path, text.encode("utf-8"))], remove_stale)
    return BuildResult([path for path, _ in wavs], removed, kept)
