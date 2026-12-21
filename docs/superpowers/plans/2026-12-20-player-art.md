# 主人公の絵と男女の選択 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 主人公を男の子・女の子から選べるようにし、歩く画面と釣る画面の主人公を forge で描いた 32×32 のドット絵に替える。

**Architecture:** 選んだ男女はセーブの `look` に残す。タイトルから選ぶ画面（新しい場面 `choose`）へ進む規則は純粋な関数にする。ドット絵は forge の `unit` 型で部品から組み（`compose/player_<look>.json`）、`sheets/player_<look>.txt` で 12 行のシートにし、釣る画面用の 1 コマと一緒に `assets/player/` へ書き出す。`src/render/player-sprites.ts` が読み、`placeholder.ts` の `drawPlayer` が描く。PNG が無ければ今の仮の絵。

**Tech Stack:** Vite + TypeScript、Canvas2D、Vitest。絵は `pixel-asset-forge/`（`.venv/bin/python`）。見本のイラストは `illust-asset-forge/`。

**Spec:** `docs/superpowers/specs/2026-12-20-player-art-design.md`

## Global Constraints

- ブランチは `feat/player-art`（作成済み。origin/develop の a6960f6 から）。PR は依頼者が頼んだときだけ、向き先は `develop`
- **依頼者への確認で止まらず、Task 1〜6 と「仕上げ」を最後まで一気に進める**（依頼者が決めた、2026-12-20）。forge の `types/unit/SPEC.md` の「描く手順」の確認ポイント（CP0〜CP4）は、Artifact のページを作るだけで止まらない。決めた点・迷った点は `.superpowers/sdd/2026-12-20-player-art/decisions.md`（git 管理外）に 1 行ずつ書き、最後の報告で一覧にする
- 道具（テスト・`validate.py`・`check_colors.py`・`unit_rules.py` など）で落ちたら、例外（`exceptions`・`open_chars`）で通さず絵やコードを直す（`pixel-asset-forge/CLAUDE.md`）
- この計画のコミットと書き出し（`export.py`・illust-asset-forge の `export`）は依頼者が承認済み。push・PR・マージはしない。Modal は使わない（イラストは採用済み）
- コミットの前に `git branch --show-current` が `feat/player-art`、`git config user.name` が `akabee0161` であることを確かめる。Conventional Commits と日本語
- ゲームの画面の文字は、ひらがなとカタカナだけ
- 部品・設定の名前は ID（`player_boy`・`player_girl`）で付ける。人名を使わない
- 待機と歩きのコマには竿を描かない。竿は投げるの 3 コマだけ（依頼者が決めた）
- 女の子のスパッツは膝のすぐ上まで（依頼者の指定。全身絵は足首まであるが、指定が優先）
- 竿は武器と同じ扱いの部品で、竿専用の色で塗る
- forge を直したら `pixel-asset-forge/UPSTREAM.md` の「forge に戻す候補」に 1 行足す。forge の検査を足すときは TDD
- 描画コード（Canvas2D）にはユニットテストを書かない。規則（純粋な関数）にテストを書く
- `docs/fish-references.md` は git に入れない。秘密の値は読まない・出さない
- 残りの魚の塗りと動き、ブラックバスの口は別の作業。触らない

## Review Focus

1. **古いセーブ**: `look` の無い・知らない値のセーブ → 壊れず読め、男の子で描かれる。「つづきから」で選ぶ画面は出ない（Task 2 のテスト）
2. **選んで歩いただけのセーブ**: 魚を 1 匹も釣っていない（タイトルが「はじめる」を出す）が `look` はある → 選ぶ画面を出さず、そのまま歩く画面へ（Task 2 のテスト）
3. **投げるのコマの進み方**: 投げた直後に別の所を押して投げるのをやめた・また投げた → 振りかぶりからやり直し、待つコマで止まる（Task 5 のテスト）
4. **絵の読み込みに失敗**: シート・釣る画面のコマの PNG が無い → 仮の絵で描き、止まらない（Task 5 でブラウザで 1 枚外して確かめる）
5. **釣る画面の竿の根元**: 2 倍の主人公の手と、ゲームが描く竿の根元がずれる → 手の位置の定数から根元を求める（Task 5 のテスト）

---

### Task 1: ブランチの下ごしらえ

**Files:**
- Commit: `docs/superpowers/specs/2026-12-20-player-art-design.md`、`docs/superpowers/plans/2026-12-20-player-art.md`
- Modify: `HANDOVER.md`（進捗の欄とメモ）
- Create: `illust-asset-forge/UPSTREAM.md`
- Modify: `illust-asset-forge/notebooks/run.ipynb`、`illust-asset-forge/tests/test_notebook.py`、`illust-asset-forge/tests/test_repo_configs.py`（必要なら）
- Add: `illust-asset-forge/` 全体（作業ツリーに写してあり未コミット。`.venv/`・`local/` は `.gitignore` 済み）

- [ ] **Step 1: 設計書と計画をコミットする**

```bash
git add docs/superpowers/specs/2026-12-20-player-art-design.md docs/superpowers/plans/2026-12-20-player-art.md
git commit -m "docs: 主人公の絵と男女の選択の設計書と実装計画"
```

- [ ] **Step 2: HANDOVER.md の進捗の欄を直す**

`~/.claude/rules/progress.md` の書式で、題の直後の `## 進捗` を次にする。

```markdown
## 進捗
作業: オオモノ釣りの旅 本番の絵と声
工程:
1. タイル（完了）
2. 主人公 ← 今ここ
3. 釣る画面の背景
4. 頼む人
5. 魚の名前の声
段階: 実装（6 タスク中 0）
次にやること:
- 主人公の実装計画 docs/superpowers/plans/2026-12-20-player-art.md を進める
```

メモに 1 行足す: 「M1〜M3・M5〜M11 と保留中の課題（細かいレビューの指摘 3 件・いそ・プレビューの URL の 302・git stash）は、本番の絵と声の工程が全部終わった後、公開の前に、まとめて 1 つの作業として直す（依頼者が決めた、2026-12-20）。ナマズのひげ・エイの口は魚の作業、iOS の声は声の工程」。マージ済みの PR #6 のレビューの行は消す。

- [ ] **Step 3: illust-asset-forge の写しを整える**

`UPSTREAM.md` を character-tactics の `illust-asset-forge/UPSTREAM.md` と同じ形で書く（コピー元 `https://github.com/akabee0161/illust-asset-forge.git`、commit `b7779c8`、コピーした日 2026-12-20、Modal のアプリ名とボリューム名を `big-fish-journey-illust`・`big-fish-journey-illust-models` に変えたこと）。README「8. コピーして使う」どおり、ノートブックの `REPO_URL` を `https://github.com/akabee0161/big-fish-journey.git`、`REPO_BRANCH` を `develop`、`SUBDIR` を `illust-asset-forge`、`DRIVE_DIR` を `/content/drive/MyDrive/big-fish-journey-illust` にし、`tests/test_notebook.py` の既定値を合わせる。

Run: `cd illust-asset-forge && .venv/bin/pytest -q`
Expected: 全部 PASS（`test_repo_does_not_mention_the_game` が落ちたら、README「8」の 3 のとおり `forbidden` の一覧を直す）

- [ ] **Step 4: コミット**

```bash
git add HANDOVER.md illust-asset-forge
git status --short   # .venv/ と local/ が入っていないこと
git commit -m "chore: illust-asset-forge を写し、主人公の見本のイラストを入れる"
```

---

### Task 2: 男女の選択（セーブと選ぶ画面）

**Files:**
- Modify: `src/save/save.ts`、`src/scenes/title.ts`、`src/scenes/context.ts`（`SceneName` に `'choose'`）、`src/main.ts`
- Create: `src/scenes/choose.ts`
- Test: `src/save/save.test.ts`、`src/scenes/title.test.ts`

**Interfaces:**
- Produces:

```ts
// src/save/save.ts
export type Look = 'boy' | 'girl';
// SaveData に足す: look: Look | null   （emptySave は null）

// src/scenes/title.ts
/** 「はじめる」「つづきから」を押した後の行き先。look が無ければ選ぶ画面 */
export function afterStart(save: Pick<SaveData, 'look'>): 'choose' | 'walk';
```

- [ ] **Step 1: テストを書く**

```ts
// save.test.ts
test('look が無い version 2 のセーブは look が null', () => expect(parseSave(JSON.stringify({ version: 2, caught: {} })).look).toBeNull());
test('look が girl なら girl', () => expect(parseSave(JSON.stringify({ version: 2, look: 'girl' })).look).toBe('girl'));
test('知らない look は null', () => expect(parseSave(JSON.stringify({ version: 2, look: 'cat' })).look).toBeNull());
test('version 1 のセーブは look が null', () => expect(parseSave(JSON.stringify({ version: 1, caught: {} })).look).toBeNull());
test('書いて読むと look が残る', () => { /* writeSave → loadSave で 'boy' が戻る */ });

// title.test.ts
test('look が null なら選ぶ画面', () => expect(afterStart({ look: null })).toBe('choose'));
test('look があれば歩く画面（魚を釣っていなくても）', () => expect(afterStart({ look: 'boy' })).toBe('walk'));
```

Run: `npx vitest run src/save src/scenes/title.test.ts`
Expected: FAIL

- [ ] **Step 2: セーブに `look` を足す**

- [ ] **Step 3: `afterStart` を書き、タイトルの「はじめる／つづきから」と「はじめから」の「けす」の後で使う**

- [ ] **Step 4: 選ぶ画面 `choose.ts` を書く**

男の子と女の子の絵を左右に大きく並べ（`drawPlayer` の待機のコマを 3 倍ほど。Task 5 の前は仮の絵）、押した方を `ctx.save.look` に入れて保存し、歩く画面へ。画面に文字を出すなら「どっちで あそぶ？」のように、ひらがなとカタカナだけ。

- [ ] **Step 5: テストとビルドを通し、ブラウザで流れを確かめる**

Run: `npm test && npm run build`
Expected: PASS

ヘッドレス Chromium で、セーブ無し → はじめる → 選ぶ → 歩く、と、選んだ後の再読み込みで選ぶ画面が出ないことを確かめる。

- [ ] **Step 6: コミット**

```bash
git add src/save src/scenes src/main.ts
git commit -m "feat: はじめに男の子と女の子を選べるようにする"
```

---

### Task 3: 設定シートと色（男女）

**Files:**
- Modify: `pixel-asset-forge/palette/swatches.json`、`pixel-asset-forge/palette/uses/unit.json`
- Create: `.superpowers/sdd/2026-12-20-player-art/setting.html`（設定シートのページ。git 管理外）
- Modify: `pixel-asset-forge/UPSTREAM.md`

**Interfaces:**
- Consumes: `illust-asset-forge/characters/player_<look>/fullbody.png`（見本）
- Produces: 用途の色の名前（`palette/uses/unit.json` のキー）。少なくとも: 麦わら帽子（明・中・暗）、帽子の帯（男 青・女 は全身絵の色）、男の服（シャツ・ズボン）、女の服（シャツ・スカート・スパッツ）、リュック（男 紺・女 は全身絵の色）、竿（竿専用）。髪・肌・輪郭は既存の用途の色を使う

- [ ] **Step 1: 設定シートを作る**

forge の `types/unit/SPEC.md`「入力がイラストのときの設定シート」の中身で 1 枚のページにする（入力の全身絵・手本のロランの立ち絵、依頼者が決めたこと、部品の分解、色と解釈、見えない側の部品、動きの方針）。**顔は画面に出ないので、食い違いは全身絵を正とする**（設計書 4 章。SPEC の「顔を正」の基本はこの作品では使わない）。動きの方針: 待機 2 コマ（2 コマ目で何が動くか）、歩き 4 コマ、投げる 3 コマ（振りかぶる → 投げる → 竿を構えて待つ）の向きごとの姿勢。

- [ ] **Step 2: 色を測ってから足す**

全身絵から代表色を点で取り、既存の色見本に近いものがあれば使う。新しい色は `probe_colors.py` で、隣り合う色（輪郭・肌・髪）と、地面（草・砂・泥・磯の岩）・水の色に対して測る。竿の色は木の色（`wood_*`）を流用せず竿専用にする。

Run: `.venv/bin/python tools/validate.py && .venv/bin/python tools/check_colors.py`
Expected: 終了コード 0

- [ ] **Step 3: Artifact のページを作る（待たない）とコミット**

設定シートを Artifact のページにする。`UPSTREAM.md` に「主人公の色（big-fish-journey）」を 1 行足す。

```bash
git add pixel-asset-forge/palette pixel-asset-forge/UPSTREAM.md
git commit -m "feat: 主人公の色を足す"
```

---

### Task 4: ドット絵（男の子、女の子）

**Files（男の子。女の子は boy → girl）:**
- Create: `pixel-asset-forge/assets/part/body/player_boy/core_<dir>_<frame>.txt`（体と服）
- Create: `pixel-asset-forge/assets/part/hair/player_boy/hair_player_boy_<dir>_<frame>.txt`
- Create: `pixel-asset-forge/assets/part/equip/backpack/player_boy/…`（リュック）
- Create（共通。男の子のときに作る）: `pixel-asset-forge/assets/part/equip/straw_hat/…`、`pixel-asset-forge/assets/part/equip/rod/…`、`pixel-asset-forge/assets/part/fist/player/…`
- Create: `pixel-asset-forge/compose/player_boy.json`、`pixel-asset-forge/checks/player_boy.json`、`pixel-asset-forge/sheets/player_boy.txt`
- Create: `pixel-asset-forge/assets/unit/player_boy/*.txt`（`compose.py` の出力 24 コマ + 釣る画面のコマ）

**Interfaces:**
- Consumes: Task 3 の用途の色
- Produces:
  - `sheets/player_<look>.txt`: `# frames: idle=2 walk=4 attack=3`、行は roran と同じ（attack の段が投げる。3 列目は竿を構えて待つコマ）。`sheet.py` が `build/sheets/player_<look>.png` を作る
  - 釣る画面のコマ `assets/unit/player_<look>/reel_hold.txt`（右向き・竿なし・両手を前に出す）。`build/unit/player_<look>/reel_hold.png` になる
  - 手の位置 `REEL_HAND = { x, y }`（`reel_hold` のコマの中の、竿の根元を握る画素。男女で同じ位置に描く）。Task 5 が使う

投げるの 3 列目（待つコマ）は `base` でなく、竿を持った別のコマ（例 `<dir>_cast_wait`）。待機・歩きのコマに竿の部品を入れない。

- [ ] **Step 1: 男の子の部品を描き、組む**

forge の `types/unit/SPEC.md` の「描く手順」の 1〜4 と「部品で組む規約」どおり。素体は `types/unit/base/` の `male_*`。部品は単品で完全に描く（体に隠れる所も）。確認ポイントは Artifact のページ（`unit_picker.py` の選ぶページ・組んだ絵・`compose_page.py`・動きのページ）を作るだけで、待たずに自分で一番よい組み合わせを選んで `decisions.md` に書く。

- [ ] **Step 2: 男の子の検査を通す**

Run:
```sh
.venv/bin/python tools/validate.py
.venv/bin/python tools/compose.py compose/player_boy.json --check
.venv/bin/python tools/unit_rules.py checks/player_boy.json
.venv/bin/python tools/sheet.py sheets/player_boy.txt
```
Expected: どれも終了コード 0。`sheet.py` のプレビューの赤い足元ライン（y=30）で、コマ間のずれが無いことを目で見る

- [ ] **Step 3: 女の子の部品を描き、組み、検査を通す**

素体は `female_*`。帽子・拳・竿は男の子の部品を使う。スパッツは膝のすぐ上まで。Step 2 と同じ検査を `player_girl` で通す。

- [ ] **Step 4: 釣る画面のコマを男女で描く**

右向き・竿なし・両手を前に出した 1 コマ。両方とも竿の根元を握る画素を同じ `REEL_HAND` にそろえる。`validate.py` を通す。

- [ ] **Step 5: 見せるページを作る（待たない）**

男女の 24 コマの動き（状態 × 4 方向の再生）と釣る画面のコマを、1 つの Artifact のページにする。`contact_sheet.py` を更新し、ロランと並べて絵柄のずれが無いかを自分で見る。

- [ ] **Step 6: コミット**

`UPSTREAM.md` に「主人公の部品（麦わら帽子・竿・リュック）と、attack の段を投げるに使う並び（big-fish-journey）」を 1 行足す。

```bash
git add pixel-asset-forge
git commit -m "feat: 主人公の男の子と女の子のドット絵を部品で組む"
```

---

### Task 5: ゲームに入れる

**Files:**
- Create: `player-sprites.json`（書き出しの対応表: `"sheets/player_boy.png": "boy.png"`、`"sheets/player_girl.png": "girl.png"`、`"unit/player_boy/reel_hold.png": "boy_reel.png"`、`"unit/player_girl/reel_hold.png": "girl_reel.png"`）
- Create: `assets/player/*.png`（`export.py` の生成物）
- Create: `src/render/player-sprites.ts`、`src/render/player-frame.ts`
- Test: `src/render/player-frame.test.ts`
- Modify: `src/render/placeholder.ts`（`drawPlayer`）、`src/scenes/walk.ts`、`src/scenes/reel.ts`、`src/scenes/choose.ts`、`src/main.ts`

**Interfaces:**
- Consumes: Task 2 の `Look`、Task 4 のシートと `REEL_HAND`
- Produces:

```ts
// src/render/player-frame.ts
export type Pose = 'stand' | 'walk' | 'cast';
/** シートの行（状態 × 4 + 向き。向きは down, up, left, right の順）と列 */
export function playerFrame(pose: Pose, dir: Dir, timeMs: number, castMs: number): { row: number; col: number };
/** 釣る画面のコマの手の位置（コマの中の画素） */
export const REEL_HAND: { x: number; y: number };
/** 釣る画面で、主人公を (x, foot) に scale 倍で描いたときの竿の根元 */
export function reelRodBase(x: number, foot: number, scale: number): { x: number; y: number };

// src/render/player-sprites.ts
export function loadPlayerSprites(): Promise<void>;
export function playerSheet(look: Look): CanvasImageSource | null;
export function playerReel(look: Look): CanvasImageSource | null;

// src/render/placeholder.ts（変更）
export function drawPlayer(ctx, look: Look, x, y, dir, pose: Pose, t?: number, castMs?: number): void;
export function drawPlayerReel(ctx, look: Look, x: number, foot: number, scale: number): void;
```

- [ ] **Step 1: テストを書く**

```ts
describe('playerFrame', () => {
  test('待機は 0〜3 行、向き down は 0 行', () => expect(playerFrame('stand', 'down', 0, 0).row).toBe(0));
  test('歩きの right は 7 行', () => expect(playerFrame('walk', 'right', 0, 0).row).toBe(7));
  test('投げるの left は 10 行', () => expect(playerFrame('cast', 'left', 0, 0).row).toBe(10));
  test('待機は 2 列を行き来する', () => { /* 時間で col が 0 と 1 */ });
  test('歩きは 4 列を回る', () => { /* col 0→1→2→3→0 */ });
  test('投げるは 振りかぶる→投げる→待つ で、待つ（2 列）で止まる', () => {
    expect(playerFrame('cast', 'down', 0, 0).col).toBe(0);
    expect(playerFrame('cast', 'down', 0, 10_000).col).toBe(2);
  });
});
test('reelRodBase は REEL_HAND を scale 倍した位置', () => { /* 足元中央が (x, foot)、コマの足元 y=30・左右中央 x=16 */ });
```

各コマの長さ（待機・歩き・振りかぶり・投げる）は作る人が決め、定数にする。

Run: `npx vitest run src/render/player-frame.test.ts`
Expected: FAIL

- [ ] **Step 2: `player-frame.ts` を書く**

- [ ] **Step 3: 書き出し、`player-sprites.ts` を書く**

Run: `cd pixel-asset-forge && .venv/bin/python tools/export.py ../player-sprites.json ../assets/player`

`player-sprites.ts` は `fish-sprites.ts` と同じ形（`import.meta.glob('/assets/player/*.png', …)`）。`main.ts` は魚・タイルと一緒に読み込みを待つ。

- [ ] **Step 4: `drawPlayer` と場面を替える**

- `drawPlayer`: シートがあれば `playerFrame` のコマを足元中央 (x, y) に等倍で描く。無ければ今の仮の絵（`look` が `girl` なら服の色だけ変える）。`look` が `null` なら `boy`
- `walk.ts`: 投げ始めの時刻を持ち、`castMs` を渡す。投げるのをやめたら消す
- `reel.ts`: `drawPlayerReel(p, look, 42, SURFACE_Y, 2)`、竿の根元を `reelRodBase(42, SURFACE_Y, 2)` から取る。竿の先・しなりは今の考え方のまま、根元に合わせて直す
- `choose.ts`: 男女の待機のコマを大きく描く

- [ ] **Step 5: 確かめる**

Run: `npm test && npm run build`
Expected: PASS・ビルド成功

ヘッドレス Chromium で、男女それぞれ 4 方向の待機・歩き・投げる、釣る画面、選ぶ画面を撮る（`deviceScaleFactor: 1`）。`assets/player/` から 1 枚を一時的に外して、仮の絵で描かれ止まらないことも確かめる（確かめたら戻す）。

- [ ] **Step 6: 見せるページを作る（待たない）とコミット**

撮った画面を Artifact のページにする。

```bash
git add player-sprites.json assets/player src/render src/scenes src/main.ts
git commit -m "feat: 主人公を本番のドット絵で描く"
```

---

### Task 6: 正典を直す

**Files:**
- Modify: `README.md`（「今の状態」・遊び方に男女を選ぶこと・セーブに `look`・新しい節「主人公の絵」（作り方・書き出しのコマンド・見本のイラストの置き場）・構成の表に `player-frame.ts`・`player-sprites.ts`・`choose.ts`・`illust-asset-forge/`）
- Modify: `CLAUDE.md`（「絵」の節: 主人公は本番の絵、`player-frame.ts` がコマを選び `drawPlayer` が描く。illust-asset-forge の写しがあること）
- Modify: `HANDOVER.md`（進捗の欄: 工程 2 を完了、工程 3「釣る画面の背景」を今ここ、段階は設計の相談）

- [ ] **Step 1: 書く**
- [ ] **Step 2: `npm test && npm run build` が通ることを確かめる**
- [ ] **Step 3: コミット**

```bash
git add README.md CLAUDE.md HANDOVER.md
git commit -m "docs: 主人公の絵と男女の選択を正典に書く"
```

---

### 仕上げ: ブランチ全体のレビューと最後の報告

- [ ] **Step 1: ブランチ全体をレビューする**

新しいサブエージェント 1 体に、`git diff origin/develop...feat/player-art` を設計書とこの計画に照らしてレビューさせる。Critical・Important と、絵が変わらない Minor は直してコミットする。絵が変わる Minor は直さず `decisions.md` に書く。

- [ ] **Step 2: `npm test && npm run build`、forge の `validate.py`・`check_colors.py`・`unit_rules.py checks/player_boy.json`・`unit_rules.py checks/player_girl.json`、illust-asset-forge の `pytest` が通ることを確かめる**

- [ ] **Step 3: 依頼者に最後の報告をする**

日本語で、次をまとめる。
1. できたこと（タスクごとに 1 行）
2. 作った Artifact のページの URL（設定シート・動き・ゲームの画面）
3. 実装者が決めた点・迷った点（`decisions.md` の一覧。依頼者に判断が要るものを先に）
4. 走らせた検査とその結果
5. 残したもの

push・PR はしない。依頼者が頼んだら、PR は `develop` へ向ける。
