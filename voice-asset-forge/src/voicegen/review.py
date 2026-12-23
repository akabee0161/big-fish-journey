"""声を 1 ページで聞き、矢印で直しを返すための HTML を作る。"""

from __future__ import annotations

import base64
from collections.abc import Sequence
from html import escape

from .build import has_moras, load_manifest, sha256, spec_of
from .errors import VoiceError
from .reading import parse_arrows
from .voiceset import Entry, VoiceSet

BAR_MIN, BAR_MAX = 8, 40  # px


def _select(voice_set: VoiceSet, only: Sequence[str] | None) -> list[Entry]:
    if only is None:
        return list(voice_set.entries)
    known = {entry.id for entry in voice_set.entries}
    missing = [entry_id for entry_id in only if entry_id not in known]
    if missing:
        raise VoiceError(f"{voice_set.path}: {', '.join(missing)}: セットに無い id")
    return [entry for entry in voice_set.entries if entry.id in only]


def _load(voice_set: VoiceSet, entries: list[Entry]) -> tuple[str, list[tuple[Entry, dict, bytes]]]:
    """記録と WAV が、今のセットから作ったものであることを確かめて読む。"""

    def stale(reason: str) -> VoiceError:
        return VoiceError(f"{voice_set.path}: {reason}。先に python -m voicegen build {voice_set.path} を実行する")

    manifest = load_manifest(voice_set.manifest_path)
    records = manifest.get("files")
    if not isinstance(records, dict) or manifest.get("speaker") != voice_set.speaker:
        raise stale("今の話者で作った記録が無い")
    loaded = []
    for entry in entries:
        record = records.get(entry.id)
        path = voice_set.out / f"{entry.id}.wav"
        if not isinstance(record, dict) or record.get("spec") != spec_of(entry):
            raise stale(f"{entry.id}: セットと記録が違う")
        if not has_moras(record):
            raise stale(f"{entry.id}: 記録の moras が壊れている")
        if not path.is_file():
            raise stale(f"{entry.id}: WAV が無い")
        wav = path.read_bytes()
        if sha256(wav) != record.get("sha256"):
            raise stale(f"{entry.id}: WAV が記録と違う")
        loaded.append((entry, record, wav))
    return str(manifest.get("speaker_name", "")), loaded


def _current(entry: Entry, moras: list) -> str:
    """直しの欄に入る形。Engine の読みに、今の矢印（無い字は →）を付ける。"""
    counts = [count for _, count in parse_arrows(entry.pitch)] if entry.pitch else [0] * len(moras)
    return "".join(
        text + ("↑" * count if count > 0 else "↓" * -count if count < 0 else "→")
        for (text, _), count in zip(moras, counts)
    )


def _bars(moras: list, low: float, high: float) -> str:
    columns = []
    for text, pitch in moras:
        if pitch > 0:
            ratio = (pitch - low) / (high - low) if high > low else 0.5
            bar = f'<i style="height:{BAR_MIN + ratio * (BAR_MAX - BAR_MIN):.0f}px"></i>'
        else:
            bar = '<i class="mute"></i>'
        columns.append(f"<span>{bar}<b>{escape(text)}</b></span>")
    return "".join(columns)


def review_html(voice_set: VoiceSet, only: Sequence[str] | None = None) -> str:
    speaker_name, loaded = _load(voice_set, _select(voice_set, only))
    pitches = [pitch for _, record, _ in loaded for _, pitch in record["moras"] if pitch > 0]
    low, high = min(pitches, default=0), max(pitches, default=0)
    items = []
    for entry, record, wav in loaded:
        text = escape(entry.text)
        mark = '<em>⚠ われている</em>' if record.get("split") else ""
        data = base64.b64encode(wav).decode("ascii")
        items.append(
            f'<li class="row" data-id="{entry.id}" data-text="{text}" '
            f'data-current="{escape(_current(entry, record["moras"]))}">'
            f'<button type="button" class="play" aria-label="{text} を聞く" '
            f'data-wav="data:audio/wav;base64,{data}">▶</button>'
            f'<div class="body"><p class="name">{text}{mark}</p>'
            f'<div class="bars" aria-hidden="true">{_bars(record["moras"], low, high)}</div>'
            f'<label>直し<input type="text" autocomplete="off" autocapitalize="off" spellcheck="false"></label>'
            "</div></li>"
        )
    return PAGE.format(
        title=escape(f"{voice_set.path.stem} の声の試聴"),
        count=len(items),
        speaker=escape(speaker_name),
        items="\n".join(items),
        style=STYLE,
        script=SCRIPT,
    )


PAGE = """<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<style>{style}</style>
</head>
<body>
<main>
<h1>{title}</h1>
<p>{count} 件 ・ VOICEVOX:{speaker}</p>
<p class="help">直すときは「直し」の欄の矢印を書き換える（→ そのまま ／ ↑ 上げる ／ ↓ 下げる。2 つ重ねると 2 倍）。
下のまとめを写して返す。</p>
<button type="button" id="all">つづけて きく</button>
<ol>
{items}
</ol>
<h2>直しのまとめ</h2>
<textarea id="summary" rows="8" readonly></textarea>
<button type="button" id="copy">コピー</button>
<span id="copied" role="status"></span>
</main>
<script>{script}</script>
</body>
</html>
"""

STYLE = """
:root { --bg:#fbfaf7; --fg:#1d2330; --sub:#5b6374; --card:#fff; --line:#d8d5cc; --accent:#1f7a5c; --on:#fff; --warn:#a4531a; }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { --bg:#14171d; --fg:#e8e9ec; --sub:#a3a9b6; --card:#1d222b; --line:#363d4a; --accent:#58c29c; --on:#0f1a16; --warn:#f0a868; }
}
:root[data-theme="dark"] { --bg:#14171d; --fg:#e8e9ec; --sub:#a3a9b6; --card:#1d222b; --line:#363d4a; --accent:#58c29c; --on:#0f1a16; --warn:#f0a868; }
* { box-sizing:border-box; }
body { margin:0; background:var(--bg); color:var(--fg); font:16px/1.6 system-ui, sans-serif; }
main { max-width:640px; margin:0 auto; padding:16px; }
h1 { font-size:20px; margin:0; } h2 { font-size:17px; }
p { margin:4px 0; } .help { color:var(--sub); font-size:14px; }
button { font:inherit; border:1px solid var(--accent); border-radius:10px; background:var(--card); color:var(--fg); min-height:48px; padding:0 16px; cursor:pointer; }
ol { list-style:none; padding:0; }
.row { display:flex; gap:12px; background:var(--card); border:1px solid var(--line); border-radius:12px; padding:12px; margin-bottom:10px; }
.row.playing { border-color:var(--accent); box-shadow:0 0 0 2px var(--accent); }
.play { flex:0 0 56px; height:56px; padding:0; font-size:22px; background:var(--accent); color:var(--on); }
.body { flex:1; min-width:0; }
.name { margin:0; font-weight:700; overflow-wrap:anywhere; }
em { color:var(--warn); font-style:normal; font-size:13px; margin-left:8px; white-space:nowrap; }
.bars { display:flex; flex-wrap:wrap; align-items:flex-end; gap:3px; margin:6px 0; }
.bars span { display:flex; flex-direction:column; align-items:center; min-width:20px; }
.bars i { width:12px; border-radius:3px 3px 0 0; background:var(--accent); }
.bars i.mute { height:8px; background:none; border:1px dashed var(--sub); }
.bars b { font-size:12px; font-weight:400; color:var(--sub); }
label { display:flex; align-items:center; gap:8px; font-size:14px; color:var(--sub); white-space:nowrap; }
input, textarea { width:100%; min-width:0; font:16px/1.6 system-ui, sans-serif; color:var(--fg); background:var(--bg); border:1px solid var(--line); border-radius:8px; padding:6px 8px; }
textarea { margin-bottom:8px; }
"""

SCRIPT = """
(function () {
  var rows = Array.prototype.slice.call(document.querySelectorAll(".row"));
  var audio = new Audio();  // 1 つを使い回すので、前の声は止まる
  var summary = document.getElementById("summary");
  var chain = -1;  // つづけて きく の、今の行。-1 は 1 つだけ鳴らしている

  function mark(row) {
    rows.forEach(function (r) { r.classList.toggle("playing", r === row); });
  }
  function play(row) {
    mark(row);
    audio.src = row.querySelector(".play").dataset.wav;
    var started = audio.play();
    if (started) started.catch(function () {});
  }
  audio.addEventListener("ended", function () {
    if (chain >= 0 && chain + 1 < rows.length) {
      chain += 1;
      rows[chain].scrollIntoView({ block: "nearest" });
      play(rows[chain]);
    } else {
      chain = -1;
      mark(null);
    }
  });
  rows.forEach(function (row) {
    row.querySelector(".play").addEventListener("click", function () { chain = -1; play(row); });
    var input = row.querySelector("input");
    input.addEventListener("focus", function () {
      if (!input.value) input.value = row.dataset.current;
    });
    input.addEventListener("input", update);
  });
  document.getElementById("all").addEventListener("click", function () {
    if (!rows.length) return;
    chain = 0;
    play(rows[0]);
  });

  function update() {
    var lines = [];
    rows.forEach(function (row) {
      var value = row.querySelector("input").value.trim();
      if (value && value !== row.dataset.current) lines.push(row.dataset.text + "（" + row.dataset.id + "）: " + value);
    });
    summary.value = lines.join("\\n");
  }
  document.getElementById("copy").addEventListener("click", function () {
    var status = document.getElementById("copied");
    function manual() {
      summary.select();
      status.textContent = "欄を長押しして写してください";
    }
    if (!navigator.clipboard) return manual();
    navigator.clipboard.writeText(summary.value).then(function () { status.textContent = "コピーしました"; }, manual);
  });
  update();
})();
"""
