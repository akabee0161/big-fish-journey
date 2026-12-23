import base64
import json
import re

import pytest

from voicegen.__main__ import main
from voicegen.build import build
from voicegen.engine import Engine
from voicegen.errors import VoiceError
from voicegen.review import review_html
from voicegen.voiceset import load_voice_set

ENTRIES = [
    {"id": "koi", "text": "コイ", "pitch": "コ↑イ→"},
    {"id": "mark", "text": "<\"A&B\">", "reading": "マーク"},
    {"id": "hana", "text": "アブラハヤ"},
]


def make_set(tmp_path, entries=ENTRIES, speaker=1):
    path = tmp_path / "words.json"
    path.write_text(json.dumps({"speaker": speaker, "out": "voice", "entries": entries}, ensure_ascii=False), encoding="utf-8")
    return load_voice_set(path)


@pytest.fixture
def built(fake, tmp_path):
    fake.readings = {ENTRIES[1]["text"]: "マーク", "アブラハヤ": "アブラ/ハヤ"}
    vs = make_set(tmp_path)
    build(vs, Engine(fake.url))
    return vs


def rows(html):
    return re.findall(r'<li class="row".*?</li>', html, re.S)


def test_one_playable_row_per_entry(built):
    html = review_html(built)
    wavs = re.findall(r'data-wav="data:audio/wav;base64,([^"]+)"', html)
    assert [base64.b64decode(w) for w in wavs] == [(built.out / f"{e.id}.wav").read_bytes() for e in built.entries]
    assert len(rows(html)) == 3
    assert "VOICEVOX:テスト話者" in html


def test_current_reading_keeps_the_written_arrows(built):
    koi, mark, _ = rows(review_html(built))
    assert 'data-current="コ↑イ→"' in koi
    assert 'data-current="マ→ー→ク→"' in mark


def test_text_is_escaped(built):
    html = review_html(built)
    assert "&lt;&quot;A&amp;B&quot;&gt;" in html
    assert '<"A&B">' not in html


def test_split_is_marked(built):
    koi, _, hana = rows(review_html(built))
    assert "われている" in hana and "われている" not in koi


def test_only(built):
    html = review_html(built, ["hana", "koi"])
    assert [re.search(r'data-id="([^"]+)"', r).group(1) for r in rows(html)] == ["koi", "hana"]
    with pytest.raises(VoiceError, match="nope"):
        review_html(built, ["nope"])


def test_no_external_resources(built):
    assert not re.search(r"https?://|src=\"//|@import|url\(", review_html(built))


@pytest.mark.parametrize("damage", ["wav", "missing-wav", "manifest", "spec", "speaker"])
def test_stale_output_asks_for_build(built, tmp_path, damage):
    vs = built
    if damage == "wav":
        (vs.out / "koi.wav").write_bytes(b"other")
    elif damage == "missing-wav":
        (vs.out / "koi.wav").unlink()
    elif damage == "manifest":
        vs.manifest_path.unlink()
    elif damage == "spec":
        vs = make_set(tmp_path, [{**ENTRIES[0], "pitch": "コ→イ→"}, *ENTRIES[1:]])
    else:
        vs = make_set(tmp_path, speaker=2)
    with pytest.raises(VoiceError, match="build"):
        review_html(vs)


def test_command(built, tmp_path, monkeypatch, capsys):
    monkeypatch.chdir(tmp_path)
    assert main(["review", str(built.path)]) == 0
    assert (tmp_path / "local" / "words-review.html").read_text(encoding="utf-8").startswith("<!DOCTYPE html>")
    assert main(["review", str(built.path), "--out", "x/y.html", "--only", "koi,hana"]) == 0
    assert len(rows((tmp_path / "x" / "y.html").read_text(encoding="utf-8"))) == 2
    assert main(["review", str(built.path), "--only", "nope"]) == 1
    assert "nope" in capsys.readouterr().err


def test_only_accepts_spaces(built, tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    assert main(["review", str(built.path), "--only", "koi, hana,"]) == 0
    assert len(rows((tmp_path / "local" / "words-review.html").read_text(encoding="utf-8"))) == 2


def test_summary_of_fixes_names_the_id(built):
    assert 'lines.push(row.dataset.text + "（" + row.dataset.id + "）: " + value)' in review_html(built)
