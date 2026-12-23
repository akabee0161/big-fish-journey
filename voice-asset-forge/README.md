# voice-asset-forge

読む文の一覧（声のセット）から VOICEVOX の声（WAV）をまとめて作り、1 ページで聞いて直す道具。

## 準備

```bash
uv venv --python 3.14 .venv
uv pip install --python .venv/bin/python -e '.[dev]'
```

VOICEVOX Engine（0.26.1 で確かめた）を `~/opt/voicevox_engine/` に置く。声を作る前に起動する。

```bash
~/opt/voicevox_engine/run --host 127.0.0.1
```

場所を変えるときは、環境変数 `VOICEVOX_URL`（既定は `http://127.0.0.1:50021`）。テストは Engine が無くても通る。

```bash
.venv/bin/pytest -q
```

## 声のセット（JSON 1 つ）

```json
{
  "speaker": 3,
  "out": "../public/voice",
  "entries": [
    { "id": "koi", "text": "コイ" },
    { "id": "tori", "text": "トリ", "pitch": "ト↑リ↓" },
    { "id": "aburahaya", "text": "アブラハヤ", "accent": 3 }
  ]
}
```

| 項目 | 書く場所 | 中身 |
|---|---|---|
| `speaker` | セット | VOICEVOX の話者（スタイル）の番号。3 はずんだもん（ノーマル） |
| `out` | セット | WAV を書くフォルダ（セットのファイルから見た場所） |
| `entries` | セット | 声の一覧 |
| `id` | 項目 | WAV の名前（`<id>.wav`）。半角の英小文字・数字・`_`・`-` |
| `text` | 項目 | 読む文 |
| `reading` | 項目 | 正しい読み（カナ）。`text` がカナだけなら省ける |
| `accent` | 項目 | 全体を 1 つのつながりにして、この番号の音で高さを下げる。名前が 2 つに割れて読まれるときに使う |
| `pitch` | 項目 | 矢印の直し。`accent` があれば、その後に足す |
| `step` | 両方 | 矢印 1 つの大きさ（半音）。既定は 4 |
| `speed`・`pre`・`post`・`loudness` | 両方 | 速さ・前後の間（秒）・音量のそろえ先（dBFS）。省けば Engine の既定 |

「両方」の項目は、セットに書くと全部の既定になり、項目に書いた値が勝つ。知らない項目や重なった `id` があると止まる。

## 矢印の書き方

読みの 1 音ごとに、後ろに矢印を付ける。Engine が付けた高さからの差を書く。

| 矢印 | 意味 |
|---|---|
| `→`（または無し） | そのまま |
| `↑` | 上げる（`step` 半音）。`↑↑` は 2 倍 |
| `↓` | 下げる |

例: `コ↑イ↓`。小さい字は前の字と 1 音（`ジョ→`）。声の無い音（消える「ツ」「ス」など）には ↑↓ を付けられない。

## 命令

```bash
.venv/bin/python -m voicegen speakers                 # 話者の一覧
.venv/bin/python -m voicegen build examples/words.json   # 声を作る
.venv/bin/python -m voicegen review examples/words.json  # 試聴ページを作る
```

- `build` は、`<セット>.manifest.json`（セットの隣）に、文・直し・話者・Engine の版・WAV の SHA-256 を記録する。前回と同じ声は作り直さない。セットから消えた声は、前回作った中身のままの WAV だけ消す
- `build` の前に読みを確かめ、違えば作らずに止まる。`text` に漢字などがあるときは `reading` を書く
- 読みの間違いや Engine の失敗では、何も書かない。書き出しの途中で失敗しても、記録は古いままなので、次の `build` で作り直す
- `review` は `local/<セットの名前>-review.html` を作る（`--out` で変える。`--only id,id` で絞る）。直しの欄に書いた内容が、下のまとめに出る

## ゲームで使う

このリポジトリを、ゲームの中の `voice-asset-forge/` に写す（`docs/` と `HANDOVER.md` は入れない）。写した commit を `voice-asset-forge/UPSTREAM.md` に書く。声のセットは写しの外（ゲームの `voice-sets/` など）に置く。

## クレジット

VOICEVOX の声を使うものには、話者の名前を必ず出す（ずんだもんなら「VOICEVOX:ずんだもん」）。禁止されている使い方は話者の規約にある。ずんだもんの規約は https://zunko.jp/con_ongen_kiyaku.html 。使う前に自分で読む。ほかの話者は、その話者の規約を見る。
