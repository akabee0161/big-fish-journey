import hashlib
import io
import json
import math
import os
import subprocess
import sys
import wave
from pathlib import Path

import pytest
from conftest import make_wav

from voicegen.__main__ import main
from voicegen.build import build, load_manifest
from voicegen.engine import Engine
from voicegen.errors import VoiceError
from voicegen.review import review_html
from voicegen.voiceset import load_voice_set

SEMITONE = math.log(2) / 12
ENTRIES = [{"id": "koi", "text": "コイ"}, {"id": "funa", "text": "フナ"}, {"id": "ayu", "text": "アユ"}]


def make_set(tmp_path, entries=ENTRIES, speaker=1):
    path = tmp_path / "words.json"
    path.write_text(json.dumps({"speaker": speaker, "out": "voice", "entries": entries}, ensure_ascii=False), encoding="utf-8")
    return load_voice_set(path)


def run(fake, voice_set):
    fake.requests.clear()
    return build(voice_set, Engine(fake.url))


def snapshot(tmp_path):
    return {str(p.relative_to(tmp_path)): p.read_bytes() for p in sorted(tmp_path.rglob("*")) if p.is_file() and p.name != "words.json"}


def test_writes_wavs_and_manifest(fake, tmp_path):
    vs = make_set(tmp_path)
    result = run(fake, vs)
    assert [p.name for p in result.written] == ["koi.wav", "funa.wav", "ayu.wav"]
    assert (result.removed, result.kept) == ([], 0)
    manifest = load_manifest(vs.manifest_path)
    assert (manifest["speaker"], manifest["speaker_name"], manifest["engine_version"]) == (1, "テスト話者", "9.9.9")
    record = manifest["files"]["koi"]
    assert record["spec"] == {"text": "コイ", "step": 4}
    assert record["sha256"] == hashlib.sha256((vs.out / "koi.wav").read_bytes()).hexdigest()
    assert record["seconds"] == 0.5
    assert record["split"] is False
    assert record["moras"] == [["コ", 6.0], ["イ", 6.0]]


def test_second_run_makes_nothing(fake, tmp_path):
    vs = make_set(tmp_path)
    run(fake, vs)
    before = snapshot(tmp_path)
    result = run(fake, vs)
    assert fake.posts("/synthesis") == []
    assert (result.written, result.kept) == ([], 3)
    assert snapshot(tmp_path) == before


@pytest.mark.parametrize("change", ["spec", "wav", "missing"])
def test_rebuilds_only_the_changed_one(fake, tmp_path, change):
    vs = make_set(tmp_path)
    run(fake, vs)
    if change == "spec":
        vs = make_set(tmp_path, [{**ENTRIES[0], "pitch": "コ↑イ→"}, *ENTRIES[1:]])
    elif change == "wav":
        (vs.out / "koi.wav").write_bytes(b"broken")
    else:
        (vs.out / "koi.wav").unlink()
    result = run(fake, vs)
    assert [p.name for p in result.written] == ["koi.wav"]
    assert result.kept == 2
    assert len(fake.posts("/synthesis")) == 1


@pytest.mark.parametrize("change", ["speaker", "version"])
def test_rebuilds_all_for_another_voice(fake, tmp_path, change):
    vs = make_set(tmp_path)
    run(fake, vs)
    if change == "speaker":
        vs = make_set(tmp_path, speaker=2)
    else:
        fake.version = "9.9.10"
    assert len(run(fake, vs).written) == 3


def test_reports_every_wrong_reading(fake, tmp_path):
    fake.readings = {"コイ": "ゴイ", "アユ": "アイ"}
    vs = make_set(tmp_path)
    with pytest.raises(VoiceError) as error:
        run(fake, vs)
    message = str(error.value)
    assert "koi: " in message and "ゴイ" in message and "ayu: " in message
    assert "funa" not in message
    assert "\n" not in message
    assert fake.posts("/synthesis") == []
    assert not vs.out.exists()


def test_reading_is_compared_when_written(fake, tmp_path):
    fake.readings = {"鯉": "コイ"}
    assert len(run(fake, make_set(tmp_path, [{"id": "koi", "text": "鯉", "reading": "コイ"}])).written) == 1


def test_non_kana_text_needs_reading(fake, tmp_path):
    fake.readings = {"鯉": "コイ"}
    with pytest.raises(VoiceError, match="koi: .*reading"):
        run(fake, make_set(tmp_path, [{"id": "koi", "text": "鯉"}]))


@pytest.mark.parametrize("text, split", [("アブラ/ハヤ", True), ("アブラ、/ハヤ", False), ("アブラ /ハヤ", False), ("アブラハヤ", False)])
def test_split_mark(fake, tmp_path, text, split):
    vs = make_set(tmp_path, [{"id": "a", "text": text.replace("/", ""), "reading": "アブラハヤ"}])
    fake.readings = {text.replace("/", ""): text}
    run(fake, vs)
    assert load_manifest(vs.manifest_path)["files"]["a"]["split"] is split


def test_accent_joins_before_arrows(fake, tmp_path):
    fake.readings = {"アブラハヤ": "アブラ/ハヤ"}
    vs = make_set(tmp_path, [{"id": "a", "text": "アブラハヤ", "accent": 3, "pitch": "ア↑ブ→ラ→ハ→ヤ↓"}])
    run(fake, vs)
    (request,) = fake.posts("/mora_data")
    (joined,) = json.loads(request[3])
    assert joined["accent"] == 3 and len(joined["moras"]) == 5
    assert [r[1] for r in fake.requests if r[0] == "POST"] == ["/audio_query", "/mora_data", "/synthesis"]
    record = load_manifest(vs.manifest_path)["files"]["a"]
    assert record["split"] is False
    assert [p for _, p in record["moras"]] == pytest.approx([5.0 + 4 * SEMITONE, 5.0, 5.0, 5.0, 5.0 - 4 * SEMITONE], abs=1e-4)


def test_shape_errors_name_the_entry(fake, tmp_path):
    with pytest.raises(VoiceError, match=r"words\.json: koi: accent"):
        run(fake, make_set(tmp_path, [{"id": "koi", "text": "コイ", "accent": 9}]))


def test_style_and_loudness(fake, tmp_path):
    vs = make_set(tmp_path, [{"id": "koi", "text": "コイ", "speed": 0.8, "loudness": -10}])
    run(fake, vs)
    (request,) = fake.posts("/synthesis")
    assert json.loads(request[3])["speedScale"] == 0.8
    assert (vs.out / "koi.wav").read_bytes() != make_wav()


def test_failure_leaves_the_previous_result(fake, tmp_path):
    run(fake, make_set(tmp_path))
    before = snapshot(tmp_path)
    changed = [{**e, "speed": 2} for e in ENTRIES]
    fake.fail_on = {"フナ"}
    with pytest.raises(VoiceError, match="funa: .*500"):
        run(fake, make_set(tmp_path, changed))
    assert snapshot(tmp_path) == before
    fake.fail_on = set()
    assert len(run(fake, make_set(tmp_path, changed)).written) == 3


def test_failed_write_leaves_the_previous_result(fake, tmp_path, monkeypatch):
    run(fake, make_set(tmp_path))
    before = snapshot(tmp_path)
    real = os.replace

    def fail(src, dst):
        raise OSError("disk full")

    monkeypatch.setattr(os, "replace", fail)
    with pytest.raises(VoiceError, match="disk full"):
        run(fake, make_set(tmp_path, [{**e, "speed": 2} for e in ENTRIES]))
    monkeypatch.setattr(os, "replace", real)
    assert snapshot(tmp_path) == before


def test_removes_only_what_it_made(fake, tmp_path):
    vs = make_set(tmp_path)
    run(fake, vs)
    other = vs.out / "other.wav"
    other.write_bytes(b"mine")
    result = run(fake, make_set(tmp_path, ENTRIES[:1]))
    assert sorted(p.name for p in result.removed) == ["ayu.wav", "funa.wav"]
    assert sorted(p.name for p in vs.out.iterdir()) == ["koi.wav", "other.wav"]
    assert list(load_manifest(vs.manifest_path)["files"]) == ["koi"]


def test_keeps_a_removed_entry_whose_wav_was_replaced(fake, tmp_path):
    vs = make_set(tmp_path)
    run(fake, vs)
    (vs.out / "ayu.wav").write_bytes(b"mine")
    result = run(fake, make_set(tmp_path, ENTRIES[:2]))
    assert result.removed == []
    assert (vs.out / "ayu.wav").read_bytes() == b"mine"


def test_temp_file_does_not_follow_a_symlink(fake, tmp_path):
    vs = make_set(tmp_path)
    vs.out.mkdir()
    victim = tmp_path / "victim.txt"
    victim.write_bytes(b"keep")
    (vs.out / ".koi.wav.tmp").symlink_to(victim)
    run(fake, vs)
    assert victim.read_bytes() == b"keep"
    assert (vs.out / "koi.wav").read_bytes()[:4] == b"RIFF"
    assert not (vs.out / "koi.wav").is_symlink()


@pytest.mark.parametrize("content", [None, "{", "[]"])
def test_broken_manifest_is_empty(tmp_path, content):
    path = tmp_path / "m.json"
    if content is not None:
        path.write_text(content, encoding="utf-8")
    assert load_manifest(path) == {}


def test_commands(fake, tmp_path, monkeypatch, capsys):
    monkeypatch.setenv("VOICEVOX_URL", fake.url)
    vs = make_set(tmp_path)
    assert main(["speakers"]) == 0
    assert "テスト話者: ノーマル=1, あまあま=2" in capsys.readouterr().out
    assert main(["build", str(vs.path)]) == 0
    assert "作った 3" in capsys.readouterr().out
    assert main(["build", str(tmp_path / "none.json")]) == 1
    assert capsys.readouterr().err.count("\n") == 1


def test_module_entry_point_has_no_traceback(tmp_path):
    result = subprocess.run(
        [sys.executable, "-m", "voicegen", "build", str(tmp_path / "none.json")], capture_output=True, text=True
    )
    assert result.returncode == 1
    assert "Traceback" not in result.stderr and "none.json" in result.stderr


def test_wav_length_is_recorded(fake, tmp_path):
    vs = make_set(tmp_path)
    run(fake, vs)
    with wave.open(io.BytesIO((vs.out / "koi.wav").read_bytes())) as w:
        assert round(w.getnframes() / w.getframerate(), 2) == load_manifest(vs.manifest_path)["files"]["koi"]["seconds"]


def test_reading_with_non_kana_is_named_as_reading(fake, tmp_path):
    fake.readings = {"鯉": "コイ"}
    with pytest.raises(VoiceError, match="reading にカナでない字"):
        run(fake, make_set(tmp_path, [{"id": "koi", "text": "鯉", "reading": "鯉"}]))


def test_unknown_speaker_and_write_errors_name_the_set(fake, tmp_path):
    with pytest.raises(VoiceError, match=r"words\.json: 話者 99"):
        run(fake, make_set(tmp_path, speaker=99))
    vs = make_set(tmp_path)
    vs.out.write_bytes(b"not a directory")
    with pytest.raises(VoiceError, match=r"words\.json: 書き出せない"):
        run(fake, vs)


def test_failed_removal_is_retried_by_the_next_build(fake, tmp_path, monkeypatch):
    run(fake, make_set(tmp_path))
    vs = make_set(tmp_path, ENTRIES[:2])
    real = Path.unlink

    def fail(self, *args, **kwargs):
        if self.name == "ayu.wav":
            raise OSError("busy")
        real(self, *args, **kwargs)

    monkeypatch.setattr(Path, "unlink", fail)
    with pytest.raises(VoiceError, match="busy"):
        run(fake, vs)
    monkeypatch.setattr(Path, "unlink", real)
    assert [p.name for p in run(fake, vs).removed] == ["ayu.wav"]


def test_middle_dot_is_not_one_word(fake, tmp_path):
    fake.readings = {"コイ・フナ": "コイ/フナ"}
    vs = make_set(tmp_path, [{"id": "a", "text": "コイ・フナ"}])
    run(fake, vs)
    assert load_manifest(vs.manifest_path)["files"]["a"]["split"] is False


@pytest.mark.parametrize("loudness", [None, -20])
@pytest.mark.parametrize("cut", [44, 144])
def test_truncated_wav_is_rejected_before_anything_is_written(fake, tmp_path, monkeypatch, loudness, cut):
    path = tmp_path / "words.json"
    entry = {"id": "koi", "text": "コイ"}
    if loudness is not None:
        entry["loudness"] = loudness
    path.write_text(json.dumps({"speaker": 1, "out": "voice", "entries": [entry]}, ensure_ascii=False), encoding="utf-8")
    vs = load_voice_set(path)
    engine = Engine(fake.url)
    real = engine.synthesis
    monkeypatch.setattr(engine, "synthesis", lambda query, speaker: real(query, speaker)[:cut])
    with pytest.raises(VoiceError, match="koi"):
        build(vs, engine)
    assert not (vs.out / "koi.wav").exists()
    assert not vs.manifest_path.exists()


@pytest.mark.parametrize("moras", [None, "コイ", [["コ"]], [["コ", "高い"]], [[1, 6.0]]])
def test_record_with_broken_moras_is_made_again(fake, tmp_path, moras):
    path = tmp_path / "words.json"
    data = {"speaker": 1, "out": "voice", "entries": [{"id": "koi", "text": "コイ"}]}
    path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    vs = load_voice_set(path)
    build(vs, Engine(fake.url))
    manifest = json.loads(vs.manifest_path.read_text(encoding="utf-8"))
    if moras is None:
        del manifest["files"]["koi"]["moras"]
    else:
        manifest["files"]["koi"]["moras"] = moras
    vs.manifest_path.write_text(json.dumps(manifest, ensure_ascii=False), encoding="utf-8")
    with pytest.raises(VoiceError, match="koi"):
        review_html(vs)
    assert len(build(vs, Engine(fake.url)).written) == 1
    assert review_html(vs)
