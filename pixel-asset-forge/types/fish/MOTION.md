# 魚の動きの資料を作る手順（2026-12-23。ライギョで決めた）

魚の絵に動きを付ける前に、実物の動画から「どこが・どの順に・何秒で動くか」を読み取って資料にする。
`SPEC.md`「部品から魚を作る手順」の 4（動き）の入力になる。ここでは絵を描かない。

道具は `tools/fish_motion.py`。できるもの:

| もの | 置き場 | コミット |
|---|---|---|
| 記録（出どころ・読み取ったこと） | `motion/fish/<魚の ID>.json` | する |
| 動画・コマ・一覧・資料のページ | `build/motion/fish/<魚の ID>/` | しない |

動画とコマは他人の著作物なので、リポジトリに入れず、ゲームにも使わない。記録があれば、`fetch` → `frames` → `page` で同じページを作り直せる。`tools/export.py` は `build/` を空にしてから作り直すので、書き出したあとに資料のページを見るときも、`fetch` からやり直す。

## 準備

ffmpeg が要る。無ければ、どちらかにする。

- 手元に ffmpeg があれば、環境変数 `FFMPEG` にその場所を入れる（`personal-video-maker` で `npm install` 済みなら `node_modules/@remotion/compositor-linux-x64-gnu/ffmpeg` が使える。ライギョはこれで作った）
- `uv pip install --python .venv/bin/python imageio-ffmpeg`（ffmpeg 本体が付いてくる。こちらはまだ試していない）

Pixabay の検索には無料のキーが要る（依頼者が https://pixabay.com/api/docs/ で取得）。`~/.config/fish-motion/pixabay.key` に 1 行で書くか、環境変数 `PIXABAY_KEY` に入れる。
キーはリポジトリ・記録・チャットに書かない。記録に入った動画を `fetch` し直すときは要らない。

## 1. 動画を探す

1 匹につき、次の 2 つを**別々に**探す。1 本で両方写っていることは少ない。

- `swim`: 泳ぎ。頭から尾まで横から写り、尾が 1 往復以上する
- `mouth`: 口。横から写り、口が開いて閉じる（食べる場面か、息をする場面）

探す場所:

| 場所 | 探し方 |
|---|---|
| Wikimedia Commons | 種の分類のページ `https://commons.wikimedia.org/wiki/Category:<学名>` を見る。無ければ属・科の分類。文字の検索は混雑でよく断られるので、分類を先に見る |
| Pixabay | `tools/fish_motion.py search <英語の一般名か学名>`。縮小画像の一覧と URL が出る。結果は 24 時間使い回す |
| Zenodo（研究データ） | `https://zenodo.org/api/records?q=<学名>&type=video` |

- Pixabay の検索は、1 種につき数語まで。並べて一気に検索したり、選ぶ前に何本も保存したりしない（API の決まりが、大量の自動検索と機械的な大量ダウンロードを禁じている）。クラウドで並列に進めるのは 3 から後だけにする
- Pixabay の札（tags）は投稿者が付けたもので、種が違うことがある。写っている魚の形で確かめる
- Pexels は使えない（2026-12-23 の時点で、キーの発行が止まっている）
- YouTube は使わない（規約が、自動の手段で見ることを原則として禁じているため）
- 利用条件が「非営利だけ（NC）」「改変禁止（ND）」のものと、書かれていないものは使わない（`fetch` が断る）
- 上の 3 つ以外の場所を足すときは、規約を読んでから `tools/fish_motion.py` の `resolve` に足す

## 2. 動画を選ぶ

上から順に当てはめ、最初に見つかったものを使う。

1. 本種を横から撮ったもの
2. 同じ属か科で、**体の形と泳ぎ方が同じ**ものを横から撮ったもの
3. どちらも無ければ「無し」とし、記録の `unread` に、探した場所と一緒に書く

題名と 1 コマの縮小画像だけで決めない。4 の一覧で全体を見てから決める。

近い仲間を手本にしてよいのは動きだけ。形・色・模様は本種の写真に合わせる。近い仲間でも、ひれの長さや尾の形が違う部分（例: フナの代わりの金魚の尾）は手本にしない。

## 3. 保存してコマに分ける

```sh
.venv/bin/python tools/fish_motion.py fetch raigyo swim https://commons.wikimedia.org/wiki/File:Channa_aurantimaculata.ogv \
  --name ライギョ --species "Channa aurantimaculata"
.venv/bin/python tools/fish_motion.py frames raigyo swim
```

長い動画（3000 コマを超えるもの）は、`frames` に `--start 秒 --seconds 秒` を付けて範囲を決める。

## 4. 一覧を見て場面を絞る

粗いほうから細かいほうへ、3 回見る。

```sh
.venv/bin/python tools/fish_motion.py sheet raigyo swim                                  # 1 秒おきに全体。横を向いている区間を探す
.venv/bin/python tools/fish_motion.py sheet raigyo swim --from 426 --to 525 --step 4 --cols 5 --width 380 --box 60,130,820,440
.venv/bin/python tools/fish_motion.py sheet raigyo swim --from 434 --to 549 --step 4 --cols 10 --width 190 --box 80,210,300,400
```

2 回目は魚の全身、3 回目は尾・胸びれ・口をそれぞれ拡大する。`--box` は元の動画の画素で 左,上,右,下。
速い動き（口・急な泳ぎ）は、1 コマおき（`--step 1`）で見る。間隔が粗いと、別の往復のコマをつないで読み違える。

## 5. 動きを読む

部品ごとに、次を読む。

- **1 往復:** 同じ形に、**同じ向きへ動きながら**戻るまで。細い → 広い → 細い のように、途中で 1 度だけ別の形を通ることを確かめる（反対側に振れた半分を 1 往復と数えない）
- **形の並び:** 両端と、その間の形。横から見た長さ・高さ・縁の向きがどう変わるか
- **動かないところ:** 体の前半など。動かさない部品も絵には大事なので書く

気をつけること:

- 魚が向きを変えている間とカメラが動いている間の、形の変化を読まない
- スロー再生の動画は、形だけを読み、秒数は読まない。`fetch` に `--slow` を付けるか、記録の `videos.<名前>` に `"slow": true` を書くと、ページに秒数が出ない
- 見えないものを推測で埋めない。読めなかった部品は `unread` に理由を書く

## 6. 記録に書いてページを作る

`motion/fish/<魚の ID>.json` の `videos` は道具が書く。`note`・`parts`・`unread` を手で書く（手本は `motion/fish/raigyo.json`）。

| 項目 | 中身 |
|---|---|
| `note` | 手本の種類が本種か、どんな場面か、写っていないもの |
| `parts[].name`・`video`・`summary` | 部品の名前、使った動画の名前、動き |
| `parts[].loop` | ちょうど 1 往復の `[最初, 最後, 間隔]`（コマの番号）。1 往復の秒数はここから計算される。最後のコマの次が最初のコマにつながるようにする |
| `parts[].box` | 再生する絵の切り抜き |
| `parts[].stills` | 形の並びが分かる 4〜6 コマの `[番号, 説明]`。切り抜きを変えるときは `still_box` |
| `unread[]` | 読めなかった部品の `name` と `reason` |

```sh
.venv/bin/python tools/fish_motion.py page raigyo   # build/motion/fish/raigyo/index.html
```

## 7. 自分で合否を決める

ページを開いて再生し、次を全部満たせば合格。依頼者に全部を見せて判断を頼まない。見せるのは、迷うものだけ。

- 尾の再生が、つなぎ目で跳ばずに回る（跳ぶなら `loop` を直す）
- `stills` の説明が、その絵と合っている
- 再生中に、魚の向きもカメラも大きく変わらない
- 手本が本種でないとき、違うところが `note` に書いてある
- 尾が読めている（口・胸びれは `unread` でもよい。尾が読めなければ、別の動画を探す）
