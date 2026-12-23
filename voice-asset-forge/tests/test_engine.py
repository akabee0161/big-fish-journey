import socket

import pytest

from voicegen.engine import Engine
from voicegen.errors import VoiceError


def test_version_and_speaker_name(fake):
    engine = Engine(fake.url)
    assert engine.version() == "9.9.9"
    assert engine.speaker_name(2) == "テスト話者"
    assert engine.speakers()[0]["styles"][0]["id"] == 1


def test_unknown_speaker(fake):
    with pytest.raises(VoiceError, match="99"):
        Engine(fake.url).speaker_name(99)


def test_query_and_synthesis(fake):
    engine = Engine(fake.url)
    query = engine.audio_query("コイ", 1)
    assert [m["text"] for m in query["accent_phrases"][0]["moras"]] == ["コ", "イ"]
    assert engine.mora_data(query["accent_phrases"], 1)[0]["moras"][0]["pitch"] == 5.0
    assert engine.synthesis(query, 1)[:4] == b"RIFF"


def test_unreachable_engine_says_how_to_start():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    with pytest.raises(VoiceError, match="voicevox_engine/run --host 127.0.0.1"):
        Engine(f"http://127.0.0.1:{port}").version()


def test_http_error_shows_status(fake):
    fake.status["/audio_query"] = 422
    with pytest.raises(VoiceError, match="422"):
        Engine(fake.url).audio_query("コイ", 1)


def test_from_env(monkeypatch):
    monkeypatch.delenv("VOICEVOX_URL", raising=False)
    assert Engine.from_env().base_url == "http://127.0.0.1:50021"
    monkeypatch.setenv("VOICEVOX_URL", "http://127.0.0.1:1")
    assert Engine.from_env().base_url == "http://127.0.0.1:1"


@pytest.mark.parametrize(
    "call, answer",
    [
        (lambda e: e.audio_query("コイ", 1), {"detail": "x"}),
        (lambda e: e.audio_query("コイ", 1), {"accent_phrases": [{"moras": [{"text": "コ"}]}]}),
        (lambda e: e.mora_data([], 1), {"detail": "x"}),
        (lambda e: e.speakers(), [{"name": "x"}]),
        (lambda e: e.speakers(), [{"name": "x", "styles": ["id name"]}]),
    ],
)
def test_unexpected_answer_shape(fake, monkeypatch, call, answer):
    engine = Engine(fake.url)
    monkeypatch.setattr(engine, "_json", lambda *args, **kwargs: answer)
    with pytest.raises(VoiceError, match="形"):
        call(engine)
