"""声の設定（audio_query の応答）と WAV の加工。どれも元を書き換えない。"""

from __future__ import annotations

import array
import copy
import io
import math
import wave

from .errors import VoiceError
from .reading import normalize, parse_arrows
from .voiceset import Entry

SEMITONE = math.log(2) / 12  # Engine の高さは対数
STYLE_KEYS = {"speed": "speedScale", "pre": "prePhonemeLength", "post": "postPhonemeLength"}
PEAK_LIMIT = 0.95


def moras_of(query: dict) -> list[dict]:
    return [mora for phrase in query["accent_phrases"] for mora in phrase["moras"]]


def join_phrases(phrases: list[dict], accent: int) -> list[dict]:
    """1 つの句にする。割れて読まれた名前をつなげるために使う。高さは /mora_data で付け直す。"""
    moras = [copy.deepcopy(mora) for phrase in phrases for mora in phrase["moras"]]
    if accent > len(moras):
        raise VoiceError(f"accent {accent} が音の数 {len(moras)} を超えている")
    return [
        {
            "moras": moras,
            "accent": accent,
            "pause_mora": None,
            "is_interrogative": phrases[-1]["is_interrogative"],
        }
    ]


def apply_arrows(query: dict, pitch: str, step: float) -> dict:
    """矢印 1 つにつき step 半音、Engine の高さから動かす。"""
    arrows = parse_arrows(pitch)
    out = copy.deepcopy(query)
    moras = moras_of(out)
    texts = [mora["text"] for mora in moras]
    if len(arrows) != len(moras):
        written_as = "｜".join(
            text + ("↑" * count if count > 0 else "↓" * -count if count < 0 else "→") for text, count in arrows
        )
        raise VoiceError(
            f"矢印の直し（{written_as}）の音の数 {len(arrows)} が、読みの音の数 {len(moras)}（{''.join(texts)}）と違う"
        )
    pairs = zip(normalize([text for text, _ in arrows]), normalize(texts))
    for number, (written, read) in enumerate(pairs):
        if written != read:
            raise VoiceError(f"矢印の直しの {number + 1} 番目の字 {arrows[number][0]} が、読みの {texts[number]} と違う")
    for number, ((_, count), mora) in enumerate(zip(arrows, moras), 1):
        if not count:
            continue
        if mora["pitch"] <= 0:
            raise VoiceError(f"{number} 番目の {mora['text']} は声の無い音なので、↑↓ が効かない（→ にする）")
        mora["pitch"] += count * step * SEMITONE
    return out


def apply_style(query: dict, entry: Entry) -> dict:
    out = copy.deepcopy(query)
    for name, key in STYLE_KEYS.items():
        value = getattr(entry, name)
        if value is not None:
            out[key] = value
    return out


def normalize_wav(wav: bytes, target_db: float) -> bytes:
    """声のある部分（ピークの 5% を超える区間）の RMS を target_db（dBFS）にする。ピークが 95% を超えない範囲で上げる。
    1 字だけの声は、字によって音量が 20 dB ほど違うので、そろえる。16 ビット・モノの WAV だけ扱う。"""
    try:
        with wave.open(io.BytesIO(wav)) as w:
            if w.getsampwidth() != 2 or w.getnchannels() != 1:
                raise VoiceError("WAV が 16 ビット・モノラルでない")
            params = w.getparams()
            samples = array.array("h")
            samples.frombytes(w.readframes(w.getnframes()))
    except (wave.Error, EOFError, ValueError) as e:
        raise VoiceError(f"WAV として読めない（音量をそろえられない）: {e}") from e
    peak = max((abs(x) for x in samples), default=0)
    active = [x for x in samples if abs(x) > peak * 0.05]
    if not active:
        return wav
    rms_db = 20 * math.log10(math.sqrt(sum(x * x for x in active) / len(active)) / 32768)
    gain = min(10 ** ((target_db - rms_db) / 20), PEAK_LIMIT * 32768 / peak)
    out = array.array("h", (max(-32768, min(32767, int(round(x * gain)))) for x in samples))
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setparams(params)
        w.writeframes(out.tobytes())
    return buf.getvalue()
