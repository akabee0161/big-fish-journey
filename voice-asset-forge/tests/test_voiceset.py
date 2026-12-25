import json

import pytest

from voicegen.errors import VoiceError
from voicegen.voiceset import load_voice_set


def write(tmp_path, data, name="fish.json"):
    path = tmp_path / "sets" / name
    path.parent.mkdir(exist_ok=True)
    path.write_text(data if isinstance(data, str) else json.dumps(data, ensure_ascii=False), encoding="utf-8")
    return path


def base(**top):
    return {"speaker": 3, "out": "../voice", "entries": [{"id": "koi", "text": "コイ"}], **top}


def test_load(tmp_path):
    path = write(tmp_path, base())
    vs = load_voice_set(path)
    assert vs.speaker == 3
    assert vs.out == tmp_path / "voice"
    assert vs.manifest_path == tmp_path / "sets" / "fish.manifest.json"
    (entry,) = vs.entries
    assert (entry.id, entry.text, entry.step) == ("koi", "コイ", 4)
    assert (entry.reading, entry.accent, entry.pitch, entry.speed, entry.pre, entry.post, entry.loudness) == (None,) * 7


def test_set_defaults_apply_and_entry_wins(tmp_path):
    entries = [{"id": "a", "text": "ア"}, {"id": "b", "text": "イ", "step": 1, "speed": 2, "pre": 0, "post": 0, "loudness": -10}]
    vs = load_voice_set(write(tmp_path, base(entries=entries, step=2, speed=1.5, pre=0.2, post=0.3, loudness=-20)))
    a, b = vs.entries
    assert (a.step, a.speed, a.pre, a.post, a.loudness) == (2, 1.5, 0.2, 0.3, -20)
    assert (b.step, b.speed, b.pre, b.post, b.loudness) == (1, 2, 0, 0, -10)


def entry(**kw):
    return base(entries=[{"id": "koi", "text": "コイ", **kw}])


@pytest.mark.parametrize(
    "data, needle",
    [
        (base(volume=1), "volume"),
        (entry(volume=1), "koi: 知らない項目: volume"),
        (base(entries=[{"id": "koi", "text": "コイ"}, {"id": "koi", "text": "フナ"}]), "koi: id が重なっている"),
        ('{"speaker": 3, "out": "o", "entries": [{"id": "koi", "text": "コイ", "text": "フナ"}]}', "text"),
        (entry(id="Koi!"), "Koi!"),
        (entry(text=""), "koi: text"),
        (base(entries=[]), "entries"),
        (entry(accent=0), "koi: accent"),
        (entry(accent=1.5), "koi: accent"),
        (entry(accent=True), "koi: accent"),
        (entry(speed=0), "koi: speed"),
        (entry(speed=True), "koi: speed"),
        (entry(pre=-0.1), "koi: pre"),
        (entry(post=-1), "koi: post"),
        (entry(loudness=0), "koi: loudness"),
        (entry(step=0), "koi: step"),
        (entry(pitch=""), "koi: pitch"),
        (entry(reading=3), "koi: reading"),
        (base(speed=0), "speed"),
        (base(speaker=True), "speaker"),
        (base(out=""), "out"),
        ("[]", "オブジェクト"),
        ("{", "JSON"),
    ],
)
def test_rejects(tmp_path, data, needle):
    path = write(tmp_path, data)
    with pytest.raises(VoiceError) as error:
        load_voice_set(path)
    assert str(error.value).startswith(f"{path}: ")
    assert needle in str(error.value)


def test_missing_file(tmp_path):
    with pytest.raises(VoiceError, match="読めない"):
        load_voice_set(tmp_path / "none.json")


@pytest.mark.parametrize(
    "data, needle",
    [
        (base(speed=10**400), "speed"),
        (base(out="a\x00b"), "out"),
    ],
)
def test_rejects_values_that_would_crash_later(tmp_path, data, needle):
    with pytest.raises(VoiceError, match=needle):
        load_voice_set(write(tmp_path, data))
