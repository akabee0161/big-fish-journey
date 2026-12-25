"""偽の VOICEVOX Engine。標準ライブラリだけで、本物に近い形を返す。"""

import io
import json
import threading
import wave
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse

import pytest

SMALL = "ャュョァィゥェォヮ"
SKIP = " 、。！？?!・　"


def _moras(chunk: str) -> list[dict]:
    """1 文字 1 mora（小さい字は前に付ける）。`*` の付いた字は、声の無い音（pitch 0）。"""
    moras: list[dict] = []
    for c in chunk:
        if c in SKIP:
            continue
        if c == "*":
            moras[-1]["pitch"] = 0.0
            continue
        if "ぁ" <= c <= "ゖ":
            c = chr(ord(c) + 0x60)
        if c in SMALL and moras:
            moras[-1]["text"] += c
            continue
        moras.append({"text": c, "consonant_length": None, "vowel_length": 0.1, "pitch": 6.0})
    return moras


def make_wav(seconds: float = 0.5, level: int = 3000, rate: int = 24000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        frame = level.to_bytes(2, "little", signed=True) + (-level).to_bytes(2, "little", signed=True)
        w.writeframes(frame * int(rate * seconds / 2))
    return buf.getvalue()


class FakeEngine:
    """受けた要求を requests に残す。

    文は `/` でアクセント句に割れる。readings で文ごとの読みを差し替え、fail_on の文は合成で 500、
    status はパスごとの失敗の番号。
    """

    def __init__(self):
        self.requests: list[tuple[str, str, dict, bytes]] = []
        self.version = "9.9.9"
        self.readings: dict[str, str] = {}
        self.fail_on: set[str] = set()
        self.status: dict[str, int] = {}
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def _send(self, data: bytes, ctype: str = "application/json"):
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def _json(self, value):
                self._send(json.dumps(value, ensure_ascii=False).encode())

            def do_GET(self):
                url = urlparse(self.path)
                outer.requests.append(("GET", url.path, parse_qs(url.query), b""))
                if url.path in outer.status:
                    self.send_error(outer.status[url.path])
                elif url.path == "/version":
                    self._json(outer.version)
                elif url.path == "/speakers":
                    styles = [{"id": 1, "name": "ノーマル"}, {"id": 2, "name": "あまあま"}]
                    self._json([{"name": "テスト話者", "styles": styles}])
                else:
                    self.send_error(404)

            def do_POST(self):
                url = urlparse(self.path)
                query = parse_qs(url.query)
                body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
                outer.requests.append(("POST", url.path, query, body))
                if url.path in outer.status:
                    self.send_error(outer.status[url.path])
                elif url.path == "/audio_query":
                    text = query["text"][0]
                    chunks = outer.readings.get(text, text).split("/")
                    phrases = [
                        {"moras": _moras(c), "accent": 1, "pause_mora": None, "is_interrogative": c.endswith("？")}
                        for c in chunks
                    ]
                    self._json(
                        {
                            "accent_phrases": phrases,
                            "speedScale": 1.0,
                            "prePhonemeLength": 0.1,
                            "postPhonemeLength": 0.1,
                            "outputSamplingRate": 24000,
                            "kana": text,
                        }
                    )
                elif url.path == "/mora_data":
                    phrases = json.loads(body)
                    for phrase in phrases:
                        for mora in phrase["moras"]:
                            mora["pitch"] = 5.0 if mora["pitch"] > 0 else 0.0
                    self._json(phrases)
                elif url.path == "/synthesis":
                    if json.loads(body)["kana"] in outer.fail_on:
                        self.send_error(500)
                    else:
                        self._send(make_wav(), "audio/wav")
                else:
                    self.send_error(404)

        self.server = HTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def posts(self, path: str) -> list[tuple[str, str, dict, bytes]]:
        return [r for r in self.requests if r[0] == "POST" and r[1] == path]

    def close(self):
        self.server.shutdown()
        self.server.server_close()


@pytest.fixture
def fake():
    engine = FakeEngine()
    yield engine
    engine.close()
