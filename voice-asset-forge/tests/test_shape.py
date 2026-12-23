import array
import copy
import io
import math
import wave

import pytest

from voicegen.errors import VoiceError
from voicegen.shape import apply_arrows, apply_style, join_phrases, moras_of, normalize_wav
from voicegen.voiceset import Entry

SEMITONE = math.log(2) / 12


def mora(text, pitch=6.0):
    return {"text": text, "consonant_length": None, "vowel_length": 0.1, "pitch": pitch}


def phrase(*moras, interrogative=False, pause=None):
    return {"moras": list(moras), "accent": 1, "pause_mora": pause, "is_interrogative": interrogative}


def query(*phrases):
    return {"accent_phrases": list(phrases), "speedScale": 1.0, "prePhonemeLength": 0.1, "postPhonemeLength": 0.1}


def pitches(q):
    return [m["pitch"] for m in moras_of(q)]


def test_arrows_move_pitch_without_touching_the_original():
    original = query(phrase(mora("コ"), mora("イ")))
    before = copy.deepcopy(original)
    out = apply_arrows(original, "コ↑↑イ↓", 4)
    assert original == before
    assert pitches(out) == pytest.approx([6.0 + 8 * SEMITONE, 6.0 - 4 * SEMITONE])


def test_arrows_count_across_phrases_and_accept_long_vowels():
    out = apply_arrows(query(phrase(mora("ド")), phrase(mora("ジョ"), mora("オ"))), "ド→ジョ→ウ↑", 1)
    assert pitches(out) == pytest.approx([6.0, 6.0, 6.0 + SEMITONE])


@pytest.mark.parametrize("pitch, needle", [("コ↑", "数"), ("コ↑イ↓ル", "数"), ("コ→ル↓", "ル")])
def test_arrows_must_match_the_reading(pitch, needle):
    with pytest.raises(VoiceError, match=needle):
        apply_arrows(query(phrase(mora("コ"), mora("イ"))), pitch, 4)


def test_arrow_on_a_voiceless_mora():
    q = query(phrase(mora("ア"), mora("ツ", 0.0)))
    with pytest.raises(VoiceError, match="ツ"):
        apply_arrows(q, "ア→ツ↑", 4)
    assert pitches(apply_arrows(q, "ア↑ツ→", 4)) == pytest.approx([6.0 + 4 * SEMITONE, 0.0])


def test_join_phrases():
    phrases = [phrase(mora("ナ"), pause=mora("、", 0.0)), phrase(mora("ヌ"), mora("カ"), interrogative=True)]
    before = copy.deepcopy(phrases)
    (joined,) = join_phrases(phrases, 3)
    assert phrases == before
    assert [m["text"] for m in joined["moras"]] == ["ナ", "ヌ", "カ"]
    assert (joined["accent"], joined["pause_mora"], joined["is_interrogative"]) == (3, None, True)
    with pytest.raises(VoiceError, match="accent"):
        join_phrases(phrases, 4)


def entry(**kw):
    values = dict.fromkeys(("reading", "accent", "pitch", "speed", "pre", "post", "loudness"))
    return Entry(id="a", text="ア", step=4, **{**values, **kw})


def test_style_changes_only_what_is_written():
    q = query(phrase(mora("ア")))
    assert apply_style(q, entry()) == q
    out = apply_style(q, entry(speed=0.8, pre=0.0))
    assert (out["speedScale"], out["prePhonemeLength"], out["postPhonemeLength"]) == (0.8, 0.0, 0.1)
    assert q["speedScale"] == 1.0
    assert apply_style(q, entry(post=0.3))["postPhonemeLength"] == 0.3


def make_wav(samples, rate=24000):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(array.array("h", samples).tobytes())
    return buf.getvalue()


def samples_of(wav):
    with wave.open(io.BytesIO(wav)) as w:
        s = array.array("h")
        s.frombytes(w.readframes(w.getnframes()))
    return s


def active_rms_db(wav):
    s = samples_of(wav)
    peak = max(abs(x) for x in s)
    active = [x for x in s if abs(x) > peak * 0.05]
    return 20 * math.log10(math.sqrt(sum(x * x for x in active) / len(active)) / 32768)


def test_normalize_wav_brings_the_voiced_part_to_the_target_loudness():
    quiet = make_wav([0, 300, -300, 280, -280, 0, 0] * 2000)
    assert abs(active_rms_db(normalize_wav(quiet, -20.0)) - (-20.0)) < 0.3


def test_normalize_wav_never_clips_a_wave_with_a_sharp_peak():
    out = normalize_wav(make_wav([0, 100, -100] * 3000 + [20000]), -10.0)
    assert max(abs(x) for x in samples_of(out)) <= 0.95 * 32768 + 1


def test_normalize_wav_rejects_something_that_is_not_a_wav():
    with pytest.raises(VoiceError, match="WAV"):
        normalize_wav(b"RIFFfakeWAVE", -20.0)


def test_voiceless_error_says_which_one():
    q = query(phrase(mora("ス"), mora("ス", 0.0)))
    with pytest.raises(VoiceError, match="2 番目の ス"):
        apply_arrows(q, "ス→ス↑", 4)


def test_count_error_shows_how_the_arrows_were_split():
    with pytest.raises(VoiceError, match="コ↑｜イ↓↓｜ル→"):
        apply_arrows(query(phrase(mora("コ"), mora("イ"))), "コ↑イ↓↓ル", 4)


def test_normalize_wav_rejects_pcm_cut_in_the_middle_of_a_sample():
    with pytest.raises(VoiceError, match="WAV"):
        normalize_wav(make_wav([1000, -1000])[:-1], -20)
