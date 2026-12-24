# 魚の描画を並行にするための土台と、工程 1（今の 6 か所に 10 種） Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement the part assigned to your session. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 42 種の魚の絵を、ゲームの作業と切り離して複数のセッションで並行に描けるようにし、最初の 10 種をゲームに入れて 59 種にする。

**Architecture:** 描くセッション（描画の列）は `pixel-asset-forge/` の中の、魚ごと・列ごとのファイルだけを作る。ゲームの魚の表・書き出した PNG・声に入れるのは、本線のセッションだけ。足す 42 種の値は名簿 `docs/fish-roster.json` に置き、描画も組み込みもこれを読む。

**Tech Stack:** Python 3.14（forge の道具、PIL）、TypeScript・Vite・Vitest、VOICEVOX Engine

**Spec:** `docs/superpowers/specs/2026-12-24-more-places-and-fish-design.md`

## 全体の並び

```
本線   A 土台 ──→ B 図鑑を2段に ──→ C 10種を入れる ──→ 工程2 地図・みなと ──→ 工程3 船・おき ──→ …
           │                        ↑                     ↑                   ↑
描画       ├─ 列 now（10種）─────────┘                     │                   │
           ├─ 列 port（8種）───────────────────────────────┘                   │
           ├─ 列 offshore（8種）───────────────────────────────────────────────┘
           ├─ 列 coral（8種）  → 工程4
           └─ 列 deep（8種）   → 工程5
```

- 描画の列は、A が `develop` に入ったら始められる。列どうしは待たない。優先する順は now → port → offshore → coral → deep
- **同時に動かすのは、描画 2 列と本線 1 つまで。** サーバーは CPU 2・メモリ約 2GB で、これより増やすとテストと書き出しが詰まる。1 列終わったら次の列を始める
- 工程 2〜5 は、始めるときにそれぞれ計画を書く。この計画は A・B・C と、全部の列に共通の D を扱う

## Global Constraints

- 画面の文字は、ひらがなとカタカナだけ。魚の名前はカタカナ
- 絵の正は `pixel-asset-forge/assets/**/*.txt` の文字グリッド。PNG を直接描かない
- **形は実物に合わせる。影が似ることを避けるために、魚の形をゆがめない**（依頼者が決めた、2026-12-24。前の「全魚の影が別々の形」より優先する）。`silhouette_check.py` は似た組を知る道具として使い、しきい値 0.10 未満の組は、まず写真と見比べる。描き方が実物と違っていたら直し、実物も似ているなら理由を `checks/fish_similar.json` に書いて通す。依頼者には聞かず、列のページに書き添える
- コマは 12 コマ。止まった 1 コマは `c3`。頭が左・尾が右、光源は左上
- 大きさは、普通・珍しい魚 32×16、縦に長い魚 24×24、大物 48×24。どの魚がどれかは名簿の `frame`
- Python は `/home/ubuntu/workspace/illust-asset-forge/.venv/bin/python3.14`（以下 `PY`）
- 重いコマンド（forge のテスト・Vitest・ビルド・書き出し）は、ほかのセッションと重ならないよう `flock /home/ubuntu/.cache/bfj-heavy.lock <コマンド>` で流す
- YouTube は使わない。Pixabay のキーは読み上げない・書かない
- push・PR・マージは依頼者が頼むまでしない。コミットは可

## Review Focus

- 名簿に無い ID や、名簿と違う大きさの絵を描いたとき → 検査が魚の名前を挙げて落ちる（A-3）
- 同じ色の名前を 2 つの列が作ったとき → 読み込みが両方のファイル名を挙げて落ちる（A-1）
- 24×24 の魚が釣る画面で底に埋まる、糸が頭から離れる → 影の高さを絵に合わせる（A-4）
- 前のセーブで大物の波紋が出ていた場所で、魚が増えて条件に足りなくなる → 開いた場所は閉じず、釣り足せば波紋が戻る（C-2）
- 図鑑の進み具合の印を、上の段と下の段の境目で押す → 1 つの場所だけに飛ぶ（B-1）

---

## A. 土台（本線、最初に 1 人で）

ブランチ `feat/more-places`（worktree `/home/ubuntu/workspace/bfj-places`）で進め、`develop` への PR にする。

### A-1: 色の一覧を魚ごとのファイルに分けられるようにする

**Files:**
- Modify: `pixel-asset-forge/tools/palette.py`（`load`）
- Test: `pixel-asset-forge/tests/test_palette.py`

**Interfaces:**
- Produces: `palette/swatches/<魚の ID>.json`（`swatches.json` と同じ形）と `palette/uses/fish/<魚の ID>.json`（`uses/fish.json` と同じ形、型は `fish`）。どちらもフォルダが無くてよい

- [ ] **Step 1: 失敗するテストを書く。** `load(root)` について次の 4 つ
  - `swatches/suppon.json` の色見本と `uses/fish/suppon.json` の用途の色が、`rgb()` で引ける。用途の色の `type` は `fish`
  - 同じ色見本の名前が `swatches.json` と `swatches/a.json`、または `swatches/a.json` と `swatches/b.json` にあると `GridError`。文に両方のファイル名が入る
  - 同じ用途の色が `uses/fish.json` と `uses/fish/a.json` にあると `GridError`。文に両方のファイル名が入る
  - `uses/` の下に `TYPES` に無い名前のフォルダがあると `GridError`
- [ ] **Step 2:** `PY -m unittest discover -s tests -p "test_palette.py"` を流し、落ちるのを見る
- [ ] **Step 3: `load` を直す。** 色見本は `swatches.json`、`swatches/*.json` の名前順に読む。用途の色は `uses/<型>.json`、`uses/<型>/*.json` の順。今の `swatches.json`・`fish.json` の中身は動かさない
- [ ] **Step 4:** 同じテストが通り、`PY tools/validate.py` も通る
- [ ] **Step 5: コミット** `feat: 色の一覧を魚ごとのファイルに分けて置けるようにする`

### A-2: 24×24 のコマを forge で通す

**Files:**
- Modify: `pixel-asset-forge/tools/fish_sheet.py`（`FRAME_SIZES`）、`fish_check.py`（`SIZES`）、`fish_page.py`（`SIZE_BY_BIG`）、各ファイルの説明文
- Test: `tests/test_fish_sheet.py`・`test_fish_check.py`・`test_fish_page.py`・`test_silhouette_check.py`

**Interfaces:**
- Produces: 24×24 の魚のシートは 12 列 × 2 段で 288×48

- [ ] **Step 1: 失敗するテスト。** 24×24 のコマ 24 枚から 288×48 のシートができる／24×24 の絵が大きさの検査を通り、24×16 は落ちる／影の比較は 24×24 どうしだけで、32×16 とは比べない
- [ ] **Step 2:** 落ちるのを見る → **Step 3:** 大きさの組に `(24, 24)` を足す → **Step 4:** 通るのを見る
- [ ] **Step 5: コミット** `feat: 縦に長い魚の 24×24 のコマを forge で扱えるようにする`

### A-3: 名簿で検査できるようにする

**Files:**
- Existing: `docs/fish-roster.json`（この計画と一緒に置いた。42 種の ID・名前・場所・重み・暴れ方・色・`frame`・`mouth`・`lane`）
- Modify: `pixel-asset-forge/tools/silhouette_check.py`・`fish_page.py`・`fish_check.py`
- Create: `src/data/fish-roster.test.ts`
- Test: `tests/test_silhouette_check.py`・`test_fish_page.py`・`test_fish_check.py`

**Interfaces:**
- Produces: `silhouette_check.py --areas A.json [B.json ...]`（ゲームの表と名簿を並べて渡せる。同じ ID が両方にあれば先のものを使う）。`fish_page.py` も同じ渡し方で、名簿だけにある魚を描ける。`fish_check.py --roster <名簿>` は、名簿の魚の絵の大きさが `frame` と違えば落とす

- [ ] **Step 1: 失敗するテスト（forge）。** 2 つの表を渡すと、片方にだけある魚どうしも比べる／同じ ID は 1 回だけ数える／名簿の `frame` が `[24, 24]` の魚が 32×16 だと、ID を挙げて落ちる
- [ ] **Step 2: 失敗するテスト（ゲーム、`fish-roster.test.ts`）。** 名簿の ID と名前が重ならない／名前はカタカナ／`lane` は `now`・`port`・`offshore`・`coral`・`deep` のどれか／ゲームの表にも同じ ID があるときは、名前・場所・重み・`big`・`rare` が同じ／両方を合わせると 91 種（A-5 で数が変わったら、この数を直す）
- [ ] **Step 3:** 道具を直す → **Step 4:** 両方のテストが通る
- [ ] **Step 5: コミット** `feat: 足す魚の名簿と、名簿での検査を足す`

### A-4: 24×24 の魚をゲームで描けるようにする

**Files:**
- Modify: `src/render/fish-sprites.ts`（`sheetLayout`）、`src/scenes/reel.ts`（`half` の決め方）、`src/world/shore.ts`
- Test: `src/render/fish-sprites.test.ts`・`src/world/shore.test.ts`

**Interfaces:**
- Produces: `sheetLayout(288, 48)` が `{ w: 24, h: 24, columns: 12 }`。今の 4 通り（128×32・192×48・384×32・576×48）の答えは変えない。`shadowHalf(big: boolean, frameH: number | null): number` を `shore.ts` に足し、大物は `BIG_HALF`、高さ 24 の普通の魚も `BIG_HALF`、ほかは `SMALL_HALF`、絵が無ければ `big` だけで決める

- [ ] **Step 1: 失敗するテスト。** 上の `sheetLayout` の 5 通りと、知らない大きさで Error。`shadowHalf(false, 24) === BIG_HALF`、`shadowHalf(false, 16) === SMALL_HALF`、`shadowHalf(true, null) === BIG_HALF`、`shadowHalf(false, null) === SMALL_HALF`
- [ ] **Step 2:** 落ちるのを見る → **Step 3:** 直す → **Step 4:** `npx vitest run src/render src/world` が通る
- [ ] **Step 5: コミット** `feat: 縦に長い魚のコマを、ゲームで描けるようにする`

### A-5: 資料で 42 種を確かめる

**Files:**
- Modify: `docs/fish-table.md`、`docs/fish-roster.json`

- [ ] **Step 1:** 42 種それぞれの、分布・いる深さ・位置の種類を図鑑で調べ、今の表と同じ列で「足す 42 種」の節に書く。確かめきれない項目は「未確認」と書く。Web は `web-content-extraction` で読む
- [ ] **Step 2:** 新しい 4 か所の珍しい魚を決める。一覧の中で、環境省の海洋生物レッドリストか IUCN で絶滅危惧（準絶滅危惧を含む）と確かめた種を 1 つずつ選び、名簿の `rare` を `true`、重みを 0.3 の 1 種類だけ、暴れ方を `interval [3,5]`・`duration [0.8,1.3]` に直す。大物は選ばない
- [ ] **Step 3:** 位置の種類が資料と合わない魚は、名簿の重みを直す。使ってよい位置は、その場所の水にある種類だけ（設計書 4 章）。どの位置にも、普通の魚が 1 種以上残ること
- [ ] **Step 4:** 当たる種が無い場所があれば、入れ替えか追加の案を 1 つにまとめて依頼者に聞く。**その場所の列は、答えが出るまで始めない。** ほかの列は始めてよい
- [ ] **Step 5: コミット** `docs: 足す 42 種を資料で確かめ、珍しい魚を決める`

### A-6: 描画の列の決まりを置く

**Files:**
- Modify: `pixel-asset-forge/types/fish/SPEC.md`・`pixel-asset-forge/UPSTREAM.md`・`README.md`「魚の絵」
- Create: `pixel-asset-forge/types/fish/moves/README.md`（1 列 1 ファイルで動きの表を書く所、と書くだけ）

- [ ] **Step 1:** SPEC.md に、24×24 の枠、色を魚ごとのファイルに置くこと、足で動く生き物の部品（`leg_*`・`claw_*`・`antenna_*`。手本はザリガニとテナガエビ）、影の決まり（「全魚の影が別々の形」を「形は実物に合わせ、似た組は理由を書いて通す」に直す。`silhouette_check.py` の説明文も）、動きの表を `moves/<列>.md` に書くことを足す
- [ ] **Step 2:** UPSTREAM.md の「forge に戻す候補」に、A-1〜A-3 の道具の直しと「足す 42 種の色・部品・組み方・動きの記録」の 2 行を先に書く。列はこのファイルに触らない
- [ ] **Step 3:** forge のテスト 3 つ、`npx vitest run --shard=1/3`〜`3/3`、`npm run build` を通し、`/verify pre-commit` → **コミット** `docs: 魚を並行で描くときの決まりを足す`
- [ ] **Step 4:** push と `develop` への PR をしてよいかを依頼者に聞く。**入ったら、描画の列を始められる**

---

## B. 図鑑を 2 段にする（本線）

### B-1: 進み具合を 5 か所 × 2 段にし、押すとその場所へ飛ぶ

**Files:**
- Modify: `src/scenes/zukan-layout.ts`・`src/scenes/zukan.ts`
- Test: `src/scenes/zukan-layout.test.ts`

**Interfaces:**
- Produces: `PROGRESS_W = LOGICAL_W / 5`（54）、`PROGRESS_H = 32`、`progressCell(areaIndex): { x; y; w; h }`（番号 0〜4 が上の段、5〜9 が下の段）、`progressMark(areaIndex, fishIndex)`（印は幅 3・間隔 4 のまま）、`progressAt(x, y, areaCount): number | null`、`VIEW = { y: 68, h: 372 }`

- [ ] **Step 1: 失敗するテスト。**
  - 番号 0〜9 の `progressCell` が画面の幅と `VIEW.y` より上に収まり、重ならない
  - 12 匹いる場所でも、印がその場所の枠に収まり、隣の印と離れている
  - `progressAt` が、枠の左上の角ではその番号、右端の外では隣の番号、段の境目では 1 つだけの番号、場所の数を超えた枠と枠の外では `null` を返す
- [ ] **Step 2:** 落ちるのを見る → **Step 3:** 直す。`zukan.ts` は、押した場所の `headerY` を `clampScroll` に通して `scroll` にする。詳しい画面を開いている間は効かない
- [ ] **Step 4:** テストが通り、ヘッドレスブラウザで図鑑を撮って、6 か所の今と、仮に 10 か所にしたときの両方で文字が重ならないことを見る
- [ ] **Step 5: コミット** `feat: 図鑑の進み具合を 2 段にし、押すとその場所へ飛ぶようにする`

---

## C. 10 種をゲームに入れる（本線。列 now の絵が `develop` に入ってから）

### C-1: 声を作る

**Files:** `voice-sets/fish.json`・`voice-sets/fish.manifest.json`・`public/voice/<ID>.wav`

- [ ] **Step 1:** 10 種を `voice-sets/fish.json` に足し、README「魚の名前の声」の手順で作る
- [ ] **Step 2:** 10 種だけの試聴ページを Artifact で見せ、**承認を待つ**。直しは矢印で受け取り、`pitch` に書く
- 声は絵を待たずに作れる。列 now が描いている間に進めてよい。コミットは C-2 と一緒にする（声だけ先に入れると、魚の表と合わずテストが落ちるため）

### C-2: 魚の表と絵を入れる

**Files:**
- Modify: `src/data/fish.json`・`src/data/fish.test.ts`・`src/render/fish-art.test.ts`・`fish-sprites.json`・`assets/fish/`・`README.md`・`CLAUDE.md`
- Test: `src/game/progress.test.ts`

- [ ] **Step 1: テストを直す。** 種類は 59、普通の魚は場所ごとに 5〜10 種類。`fish-art.test.ts` の 12 コマの一覧に 10 種を足し、大きさは名簿の `frame` があればそれ、無ければ今の決まりで見る。進み方のテストに「かわ の大物を釣ってあれば、かわ の魚が増えても けいりゅう は開いたまま」を足す
- [ ] **Step 2:** 落ちるのを見る
- [ ] **Step 3:** 名簿の `lane` が `now` の 10 種から、`frame`・`mouth`・`lane` を除いた値を `fish.json` の同じ場所の並びの後ろへ写す。`fish-sprites.json` に 10 行足し、`tools/export.py` で書き出す
- [ ] **Step 4:** Vitest 3 つ・ビルド・`fish_check.py`・`silhouette_check.py --areas ../src/data/fish.json ../docs/fish-roster.json` が通る
- [ ] **Step 5:** ゲームで、10 種の釣る画面（影・糸の位置）・釣れた画面・図鑑を撮り、Artifact で見せて**止まる**
- [ ] **Step 6:** README・CLAUDE.md の「49 種」と「岐阜県・愛知県の」の書き方を直し、`/verify pre-commit` → **コミット** `feat: 今の 6 か所に 10 種を足す`。push と PR をしてよいかを聞く

---

## D. 描画の列（1 列 1 セッション。5 列に共通）

| 列 | ブランチ | worktree | 魚 |
|---|---|---|---|
| now | `feat/fish-now` | `/home/ubuntu/workspace/bfj-fish-now` | スッポン・モクズガニ・ギギ・サワガニ・ホウボウ・クルマエビ・ガザミ・イセエビ・オニオコゼ・コブダイ |
| port | `feat/fish-port` | `…/bfj-fish-port` | クサフグ・マサバ・サヨリ・アカカマス・ゴンズイ・コウイカ・タツノオトシゴ・タチウオ |
| offshore | `feat/fish-offshore` | `…/bfj-fish-offshore` | マダイ・カツオ・シイラ・トビウオ・バショウカジキ・アカシュモクザメ・マンボウ・クロマグロ |
| coral | `feat/fish-coral` | `…/bfj-fish-coral` | カクレクマノミ・ナンヨウハギ・ツノダシ・ハナミノカサゴ・ハリセンボン・モンガラカワハギ・チンアナゴ・メガネモチノウオ |
| deep | `feat/fish-deep` | `…/bfj-fish-deep` | チョウチンアンコウ・メンダコ・リュウグウノツカイ・タカアシガニ・オオグソクムシ・キンメダイ・デメニギス・ダイオウイカ |

`origin/develop` から worktree を作る。描くだけなら `npm ci` は要らない（1 つ約 400MB を使わずに済む）。

**書いてよいファイル（これ以外は変えない）**

- `pixel-asset-forge/assets/part/fish/<ID>/`・`compose/fish/<ID>.json`・`assets/fish/<ID>/`・`motion/fish/<ID>.json`
- `pixel-asset-forge/palette/swatches/<ID>.json`・`palette/uses/fish/<ID>.json`。色の名前は、色見本も用途の色も `<ID>` で始める（色見本 `<ID>_sw_*`、用途の色 `<ID>_*`）
- `pixel-asset-forge/types/fish/moves/<列>.md`
- 例外として、理由付きで足すときだけ `checks/fish_similar.json`・`colour_touch_ok.json`・`fish_no_mouth.json`。衝突したら両方の行を残す

ゲームの `src/`・`assets/`・`fish-sprites.json`・`voice-sets/`・名簿・SPEC.md・UPSTREAM.md には触らない。直したい所を見つけたら、PR の説明に書いて本線に渡す。

**手順（1 列）**

- [ ] **Step 1:** SPEC.md・MOTION.md と、近い形の手本を読む（カニ・エビはザリガニ・テナガエビ、イカはアオリイカ、タコはマダコ、サメはナヌカザメ、細長い魚はウツボ・アナゴ）
- [ ] **Step 2:** 1 種ずつ、動きの手本を探して記録し、形 → 部品 → 塗り → 動き の順に描く。口を動かすのは名簿の `mouth` が `true` の魚だけ。動きの手本が無ければ、近い仲間を手本にし、それも無ければ「推測」と `moves/<列>.md` に書く
- [ ] **Step 3:** 1 種ごとに `validate.py`・`check_colors.py`・`fish_check.py --roster ../docs/fish-roster.json`・`silhouette_check.py --areas ../src/data/fish.json ../docs/fish-roster.json` を通してコミットする
- [ ] **Step 4:** 列の全部を描いたら、止まった絵・影・釣れた画面の大きさでの動きを `fish_page.py` のページにまとめ、Artifact で**一度に**見せて返事を待つ。迷った所だけを書き添える
  - 例外: 列 port は最初に タツノオトシゴ（24×24 の 1 匹目）、列 now は最初に モクズガニ（カニの 1 匹目）を描いて見せ、返事をもらってから残りへ進む。列 offshore・coral・deep の 24×24 の魚と、列 deep の タカアシガニ は、この 2 匹が承認されてから描く。それまではほかの魚を描く
- [ ] **Step 5:** 直しが済んだら `origin/develop` を取り込み、Step 3 の検査と forge のテストをもう一度流す。先に入った列の魚と影が似ていたら、後から入る列が写真と見比べ、上の決まりどおりに扱う
- [ ] **Step 6:** push と `develop` への PR をしてよいかを依頼者に聞く

PR が入っても、本線が組み込むまでゲームには出ない。描き終えた列から順に、どの順で入れてもよい。
