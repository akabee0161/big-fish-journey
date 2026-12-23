"""カナを音（モーラ）ごとに分ける・読みを比べる・矢印を読む。"""

from __future__ import annotations

from collections.abc import Sequence

from .errors import VoiceError

SMALL = frozenset("ャュョァィゥェォヮ")
SKIP = frozenset("、。！？・,.!?")
# 段ごとの、その母音で終わる字
VOWELS = {
    "ア": "アカサタナハマヤラワガザダバパァャヮ",
    "イ": "イキシチニヒミリギジヂビピィ",
    "ウ": "ウクスツヌフムユルグズヅブプヴゥュ",
    "エ": "エケセテネヘメレゲゼデベペェ",
    "オ": "オコソトノホモヨロヲゴゾドボポォョ",
}
VOWEL_OF = {char: vowel for vowel, chars in VOWELS.items() for char in chars}
SAME_SOUND = {"ヲ": "オ", "ヂ": "ジ", "ヅ": "ズ"}


def _katakana(char: str) -> str:
    return chr(ord(char) + 0x60) if "ぁ" <= char <= "ゖ" else char


def _is_kana(char: str) -> bool:
    return "ァ" <= char <= "ヺ" or char == "ー"


def _is_skipped(char: str) -> bool:
    return char.isspace() or char in SKIP


def split_moras(kana: str) -> list[str]:
    moras: list[str] = []
    for raw in kana:
        char = _katakana(raw)
        if _is_skipped(char):
            continue
        if not _is_kana(char):
            raise VoiceError(f"カナでない字がある: {raw}")
        if char in SMALL and moras:
            moras[-1] += char
        else:
            moras.append(char)
    return moras


def normalize(moras: Sequence[str]) -> tuple[str, ...]:
    """発音でそろえる。Engine はドジョウをドジョオ、ブルーギルをブルウギルと返す。"""
    out: list[str] = []
    vowel = None  # 前の音の母音
    for mora in moras:
        if mora == "ー" and vowel:
            mora = vowel
        elif (mora == "ウ" and vowel == "オ") or (mora == "イ" and vowel == "エ"):
            mora = vowel
        else:
            mora = SAME_SOUND.get(mora[:1], mora[:1]) + mora[1:]
        out.append(mora)
        vowel = VOWEL_OF.get(mora[-1:])
    return tuple(out)


def same_reading(expected: str, engine_moras: Sequence[str]) -> bool:
    return normalize(split_moras(expected)) == normalize(engine_moras)


def parse_arrows(pitch: str) -> list[tuple[str, int]]:
    """'コ↑↑イ↓' → [('コ', 2), ('イ', -1)]。矢印の無い字と → は 0。"""
    moras: list[list] = []  # [字, 付いた矢印]
    for raw in pitch:
        if raw in "→↑↓":
            if not moras:
                raise VoiceError(f"矢印 {raw} の前に字が無い: {pitch}")
            moras[-1][1] += raw
            continue
        char = _katakana(raw)
        if _is_skipped(char):
            continue
        if not _is_kana(char):
            raise VoiceError(f"矢印の直しに、カナでも矢印でもない字がある: {raw}")
        if char in SMALL and moras:
            if moras[-1][1]:
                raise VoiceError(f"小さい字 {raw} の前に矢印がある（矢印は 1 つの音の後ろに書く）: {pitch}")
            moras[-1][0] += char
        else:
            moras.append([char, ""])
    for mora, arrows in moras:
        if "↑" in arrows and "↓" in arrows:
            raise VoiceError(f"{mora} に ↑ と ↓ が混ざっている: {pitch}")
    return [(mora, arrows.count("↑") - arrows.count("↓")) for mora, arrows in moras]
