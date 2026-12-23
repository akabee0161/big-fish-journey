"""VOICEVOX Engine との通信。"""

from __future__ import annotations

import http.client
import json
import os
import urllib.error
import urllib.parse
import urllib.request

from .errors import VoiceError

DEFAULT_URL = "http://127.0.0.1:50021"
TIMEOUT = 60
START_HINT = "VOICEVOX Engine を起動する（~/opt/voicevox_engine/run --host 127.0.0.1）"


def _phrases_ok(phrases: object) -> bool:
    return isinstance(phrases, list) and all(
        "is_interrogative" in phrase
        and all(
            isinstance(mora["text"], str) and isinstance(mora["pitch"], (int, float)) for mora in phrase["moras"]
        )
        for phrase in phrases
    )


class Engine:
    def __init__(self, base_url: str) -> None:
        self.base_url = base_url.rstrip("/")

    @classmethod
    def from_env(cls) -> "Engine":
        return cls(os.environ.get("VOICEVOX_URL", DEFAULT_URL))

    def _request(self, method: str, path: str, query: dict | None = None, body: object = None) -> bytes:
        url = self.base_url + path
        if query:
            url += "?" + urllib.parse.urlencode(query)
        headers = {}
        data = None
        if method == "POST":
            data = b""
            if body is not None:
                data = json.dumps(body, ensure_ascii=False).encode("utf-8")
                headers["Content-Type"] = "application/json"
        try:
            request = urllib.request.Request(url, data=data, headers=headers, method=method)
            with urllib.request.urlopen(request, timeout=TIMEOUT) as response:
                return response.read()
        except urllib.error.HTTPError as e:
            raise VoiceError(f"VOICEVOX Engine が {path} を拒んだ: HTTP {e.code}") from e
        except (OSError, ValueError, http.client.HTTPException) as e:
            raise VoiceError(f"VOICEVOX Engine（{self.base_url}）に繋がらない。{START_HINT}") from e

    def _json(self, method: str, path: str, query: dict | None = None, body: object = None):
        data = self._request(method, path, query, body)
        try:
            return json.loads(data)
        except ValueError as e:
            raise VoiceError(f"VOICEVOX Engine の {path} の応答が JSON でない") from e

    @staticmethod
    def _checked(path: str, value: object, ok) -> object:
        """応答の形を確かめる。違えば、あとで KeyError にせず、ここで止める。"""
        try:
            if ok(value):
                return value
        except (KeyError, TypeError):
            pass
        raise VoiceError(f"VOICEVOX Engine の {path} の応答の形がおかしい")

    def version(self) -> str:
        return str(self._json("GET", "/version"))

    def speakers(self) -> list[dict]:
        def ok(value):
            return isinstance(value, list) and all(
                isinstance(s["name"], str)
                and all(isinstance(t, dict) and "id" in t and "name" in t for t in s["styles"])
                for s in value
            )

        return self._checked("/speakers", self._json("GET", "/speakers"), ok)

    def speaker_name(self, speaker: int) -> str:
        for s in self.speakers():
            if any(style["id"] == speaker for style in s["styles"]):
                return s["name"]
        raise VoiceError(f"話者 {speaker} が Engine に無い（python -m voicegen speakers で一覧を見る）")

    def audio_query(self, text: str, speaker: int) -> dict:
        query = self._json("POST", "/audio_query", {"text": text, "speaker": speaker})
        return self._checked("/audio_query", query, lambda v: _phrases_ok(v["accent_phrases"]))

    def mora_data(self, phrases: list[dict], speaker: int) -> list[dict]:
        answer = self._json("POST", "/mora_data", {"speaker": speaker}, phrases)
        return self._checked("/mora_data", answer, _phrases_ok)

    def synthesis(self, query: dict, speaker: int) -> bytes:
        return self._request("POST", "/synthesis", {"speaker": speaker}, query)
