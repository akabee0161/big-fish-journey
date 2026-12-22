# 会話の立ち絵 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 頼む人と話すときに、頼む人（左）と主人公（右）の立ち絵を出し、主人公もせりふを返す。

**Architecture:** 切り抜き済みの全身絵を illust-asset-forge の `cutouts` で余白なし・高さ 900px に書き出し、`assets/illust/` に置く。だれが何を言うか・何回押すと閉じるかは `src/game/talk-steps.ts`、置く位置は `src/render/portrait-layout.ts` の純粋な関数で決める。`src/render/illust-sprites.ts` が読み、`src/scenes/walk.ts` が文字の層に描く。

**Tech Stack:** Vite + TypeScript、Canvas2D、Vitest。イラストの書き出しは `illust-asset-forge/`（Python 3.14）。

**Spec:** `docs/superpowers/specs/2026-12-22-talk-portraits-design.md`（2026-12-22 に依頼者が承認。承認のときに加えた 2 点は下の Global Constraints の「会話中に押したとき」「返事の文字」）

## Global Constraints

- ブランチは `feat/requesters`（続き）。push・PR・マージは依頼者が頼んだときだけ。PR の向き先は `develop`
- コミットの前に `git branch --show-current` が `feat/requesters`、`git config user.name` が `akabee0161` であることを確かめる。Conventional Commits と日本語。この計画のコミットと書き出し（`artgen.export`）は承認済み
- せりふ（設計書のまま）: 頼むとき「（魚の名前）を つって きて！」→「うん！ まかせて！」／お礼 1 回目「ありがとう！ おおものは ここに いるよ」→「やったあ！」／2 回目以降「おおものは ここに いるよ」→ 返事なし
- 立ち絵の高さ（論理座標）: ぬま 280、かわ 225、けいりゅう 280、すなはま 270、ひがた 240、いそ 285、主人公 230
- 吹き出しは今の位置・大きさのまま。立ち絵の足元 15px は吹き出しに隠れる。話していない方は明るさ 50%。返事が無い場面でも主人公の立ち絵は暗くして出す
- 頼む魚の絵は、頼む人が頼むときだけ出す
- **会話中に押したとき**: 画面のどこを押しても、会話が 1 つ進む（または閉じる）だけ。図鑑は開かず、主人公も歩かない
- **返事の文字**: 今の吹き出しと同じ 18px の太字・中央
- 立ち絵の読み込みは起動時に始めるが、タイトルは待たない。読めなければ立ち絵なしで吹き出しだけを出す
- Modal は使わない（マスクは作成済み）。`source/`・`matte/`・`fullbody.png` は変えない
- 変えない: 立つ場所・頼む魚・ごほうび・話しかけ方・保存の形（`src/game/requests.ts` の `talkTo` も変えない）
- 描画コードにはユニットテストを書かない。規則（純粋な関数）に書き、見た目はヘッドレスブラウザで確かめる
- 道具やテストで落ちたら、条件をゆるめず絵・コードを直す。forge のテストは `illust-asset-forge/.venv/bin/python3.14` で流す
- `docs/fish-references.md` は git に入れない。`.superpowers/sdd/` は消さない。秘密の値は読まない・出さない
- 依頼者に見せて止まるのは、Task 3 の終わりの 1 回だけ

## Review Focus

1. **会話中に図鑑の枠を押す**: 図鑑へ移らず、会話が進む（Task 2 でブラウザで確かめる）
2. **立ち絵がまだ読めていない・1 枚読めない**: 吹き出しだけで会話が最後まで進む。後から読めたら、その時点で出る（Task 2 でブラウザで確かめる）
3. **男女を選んでいない古いセーブ**: 男の子の立ち絵が出る（Task 2 のテスト）
4. **立ち絵が吹き出しにかぶさる**: 文字の層はドット絵の層より手前に貼られるので、そのまま描くと足元が吹き出しの前に出る。吹き出しの上端で切る（Task 2 でブラウザで確かめる）
5. **お礼の返事を見ないで閉じる・再読み込みする**: 大物の印は、今と同じく話しかけた時点で保存されている（`talkTo` と保存の順を変えない。Task 2 でブラウザで確かめる）

---

### Task 1: 立ち絵の書き出し

**Files:**
- Modify: `HANDOVER.md`（進捗の欄）
- Modify: `illust-asset-forge/characters/<8 人>/character.yaml`（`outputs` に 1 行ずつ足す）
- Create: `illust-asset-forge/characters/<8 人>/fullbody-talk.png`（書き出し。`params.json` も変わる）
- Create: `assets/illust/<名前>.png`（8 枚）
- Test: `src/render/illust-art.test.ts`

**Interfaces:**
- Produces: `assets/illust/` に `pond.png`・`brook.png`・`stream.png`・`beach.png`・`tideflat.png`・`rocky.png`・`player_boy.png`・`player_girl.png`。高さ 900px 前後、余白なし、RGBA

- [ ] **Step 1: 進捗の欄を直す** — `段階: 実装（3 タスク中 0）`。`次にやること:` は「会話の立ち絵（左に頼む人・右に主人公）をゲームに入れて、依頼者に見せる」「依頼者の指示で develop への PR を作る」「develop のプレビューで、6 か所の釣る画面を実機のスマホで確かめる」の 3 行。各 Task の終わりに M を増やす

- [ ] **Step 2: 失敗するテストを書く** — `src/render/illust-art.test.ts`。ファイルの読み方は `src/render/fish-art.test.ts` に合わせる

  ```ts
  const FILES: Record<string, string> = {
    pond: 'requester_pond', brook: 'requester_brook', stream: 'requester_stream',
    beach: 'requester_beach', tideflat: 'requester_tideflat', rocky: 'requester_rocky',
    player_boy: 'player_boy', player_girl: 'player_girl',
  };
  // test.each で 8 枚とも:
  // - assets/illust/<名前>.png が forge の characters/<ID>/fullbody-talk.png と同じ中身（Buffer.equals）
  // - PNG の色の種類が 6（RGBA）
  // - 高さが 899〜901
  ```

  Run: `npx vitest run src/render/illust-art.test.ts`　Expected: FAIL（ファイルが無い）

- [ ] **Step 3: `character.yaml` の `outputs` に足す** — 今の `{suffix: "", box: null, width: null}` は残し、その次に 1 行足す。`box` は切り抜き済みの絵の不透明な範囲を測った値、`width` は高さが 900 になる値

  | ID | 足す行 |
  |---|---|
  | requester_pond | `- {suffix: "-talk", box: [183, 48, 653, 1182], width: 373}` |
  | requester_brook | `- {suffix: "-talk", box: [173, 46, 700, 1187], width: 416}` |
  | requester_stream | `- {suffix: "-talk", box: [154, 52, 638, 1200], width: 379}` |
  | requester_beach | `- {suffix: "-talk", box: [200, 23, 620, 1201], width: 321}` |
  | requester_tideflat | `- {suffix: "-talk", box: [225, 50, 611, 1184], width: 306}` |
  | requester_rocky | `- {suffix: "-talk", box: [178, 75, 656, 1195], width: 384}` |
  | player_boy | `- {suffix: "-talk", box: [233, 166, 644, 1181], width: 364}` |
  | player_girl | `- {suffix: "-talk", box: [203, 38, 672, 1157], width: 377}` |

  範囲は余白を切るだけで絵を削らないので、forge の承認用ページは作らない（依頼者は Task 3 のゲームの画面で見る）

- [ ] **Step 4: 書き出してコピーする** — `illust-asset-forge/` で 8 人それぞれ `.venv/bin/python3.14 -m artgen.export <ID>`。その後 `fullbody-talk.png` を `assets/illust/<名前>.png` にコピーする。`git status` で、`source/`・`matte/`・`fullbody.png`・`face.png` に変更が無いことを確かめる

- [ ] **Step 5: 確かめる**

  Run: `npx vitest run src/render/illust-art.test.ts`　Expected: PASS
  Run: `illust-asset-forge/` で `.venv/bin/python3.14 -m pytest -q`　Expected: 失敗 0
  8 枚を Read で開き、体・持ち物が四辺で欠けていないことを目で見る。`assets/illust/` の合計は 2〜3MB の見込み（試しに縮めたときは約 2.2MB）

- [ ] **Step 6: Commit** — `feat: 会話の立ち絵 8 枚を書き出す`

---

### Task 2: 会話の順番と立ち絵の描画

**Files:**
- Create: `src/game/talk-steps.ts`、`src/render/portrait-layout.ts`、`src/render/illust-sprites.ts`
- Modify: `src/scenes/walk.ts`（`Bubble` の型・`arrive`・`draw` の吹き出し・`onPointer`）、`src/main.ts`（読み込み）
- Test: `src/game/talk-steps.test.ts`、`src/render/portrait-layout.test.ts`

**Interfaces:**
- Consumes: Task 1 の 8 枚。`TalkResult`（`src/game/requests.ts`）、`AreaId`・`Fish`（`src/core/types.ts`）、`Look`（`src/save/save.ts` が使っている型）、`LOGICAL_W`・`LOGICAL_H`（`src/render/viewport.ts`）、`spriteNameFromUrl`（`src/render/fish-sprites.ts`）
- Produces:

  ```ts
  // src/game/talk-steps.ts
  export type Speaker = 'requester' | 'player';
  export type TalkStep = { speaker: Speaker; lines: string[]; fish: Fish | null };
  export function talkSteps(result: TalkResult): TalkStep[];
  /** 次の番号。もう無ければ null（閉じる） */
  export function nextStep(steps: readonly TalkStep[], index: number): number | null;

  // src/render/portrait-layout.ts
  /** 吹き出しの上端（論理座標） */
  export const BUBBLE_TOP = LOGICAL_H - 150;
  export type PortraitName = AreaId | 'player_boy' | 'player_girl';
  export function playerPortrait(look: Look | null): PortraitName;
  export function portraitHeight(name: PortraitName): number;
  export function portraitRect(name: PortraitName, side: 'left' | 'right', imageW: number, imageH: number): { x: number; y: number; w: number; h: number };

  // src/render/illust-sprites.ts
  export function portrait(name: PortraitName, dimmed: boolean): CanvasImageSource | null;
  export function portraitSize(name: PortraitName): { w: number; h: number } | null;
  export function loadIllustSprites(): void;
  ```

- [ ] **Step 1: 会話の順番のテストを書く** — `src/game/talk-steps.test.ts`

  ```ts
  const funa = fishById('funa')!;
  test('頼むとき: 頼む人が魚の絵つきで頼み、主人公が返す', () => {
    expect(talkSteps({ kind: 'ask', fish: funa })).toEqual([
      { speaker: 'requester', lines: [`${funa.name}を`, 'つって きて！'], fish: funa },
      { speaker: 'player', lines: ['うん！ まかせて！'], fish: null },
    ]);
  });
  test('お礼の 1 回目: 主人公が喜ぶ', () => {
    expect(talkSteps({ kind: 'thanks', area: 'pond', firstTime: true })).toEqual([
      { speaker: 'requester', lines: ['ありがとう！', 'おおものは', 'ここに いるよ'], fish: null },
      { speaker: 'player', lines: ['やったあ！'], fish: null },
    ]);
  });
  test('2 回目以降: 返事なし', () => {
    expect(talkSteps({ kind: 'thanks', area: 'pond', firstTime: false })).toEqual([
      { speaker: 'requester', lines: ['おおものは', 'ここに いるよ'], fish: null },
    ]);
  });
  test('返事があれば 2 回、無ければ 1 回押すと閉じる', () => {
    const ask = talkSteps({ kind: 'ask', fish: funa });
    expect(nextStep(ask, 0)).toBe(1);
    expect(nextStep(ask, 1)).toBeNull();
    expect(nextStep(talkSteps({ kind: 'thanks', area: 'pond', firstTime: false }), 0)).toBeNull();
  });
  ```

- [ ] **Step 2: 位置のテストを書く** — `src/render/portrait-layout.test.ts`

  ```ts
  const HEIGHTS = { pond: 280, brook: 225, stream: 280, beach: 270, tideflat: 240, rocky: 285, player_boy: 230, player_girl: 230 } as const;
  test('高さは設計書のとおり');                       // 8 つとも portraitHeight(name) === HEIGHTS[name]
  test('未選択なら男の子');                           // playerPortrait(null) === 'player_boy'、'girl' → 'player_girl'、'boy' → 'player_boy'
  test('足元は吹き出しの上端より 15 下、縦横の比は変わらない', () => {
    const r = portraitRect('rocky', 'left', 384, 900);
    expect(r.h).toBe(285);
    expect(r.y + r.h).toBe(BUBBLE_TOP + 15);
    expect(r.w / r.h).toBeCloseTo(384 / 900, 5);
    expect(r.x).toBe(8);
  });
  test('右の立ち絵は右端から 8 空ける', () => {
    const r = portraitRect('player_girl', 'right', 377, 900);
    expect(r.x + r.w).toBeCloseTo(LOGICAL_W - 8, 5);
  });
  // Task 1 の実際の大きさ（幅 373・416・379・321・306・384 と主人公 364・377、高さ 900）で、
  // 6 人 × 主人公 2 人のどの組も、左の右端 <= 右の左端、かつ y >= 0
  test('どの組でも 2 人が重ならず、画面の上にはみ出さない');
  ```

  Run: `npx vitest run src/game/talk-steps.test.ts src/render/portrait-layout.test.ts`　Expected: FAIL（モジュールが無い）

- [ ] **Step 3: `talk-steps.ts` と `portrait-layout.ts` を書く** — Interfaces の形で。左右の空きは 8、足元の隠れは 15 を定数にする

  Run: 同じコマンド　Expected: PASS

- [ ] **Step 4: `illust-sprites.ts` を書く** — 読み方は `src/render/people-sprites.ts` と同じ（`import.meta.glob('/assets/illust/*.png', …)`、`onerror` は飛ばす、例外は出さない）。違いは 2 つ
  - 待つ必要が無いので、`loadIllustSprites` は読み込みを始めてすぐ戻る（5 秒の打ち切りは付けない。後から読めた絵も使う）
  - 暗い絵は、初めて求められたときに 1 度だけ作って覚える。元と同じ大きさの canvas に絵を描き、`globalCompositeOperation = 'source-atop'` で `rgba(0, 0, 0, 0.5)` を塗る（`ctx.filter` は古い iOS の Safari で効かないので使わない）

- [ ] **Step 5: `main.ts` で読み込みを始める** — `loadIllustSprites()` を、タイトルを待たせている `Promise.all` の**後ろ**（`.then` の中で `ctx.go('title')` の後）で呼ぶ。大きい絵が、ドット絵の読み込みを遅らせないため。そのことをコメントに書く

- [ ] **Step 6: `walk.ts` をつなぐ**
  - `Bubble` を `{ steps: TalkStep[]; index: number; area: AreaId }` にする。`arrive` では `talkTo` の結果を `talkSteps` に渡す（`talkTo` と保存の順は変えない）
  - `draw`: 吹き出しの枠は今のまま（`by` は `BUBBLE_TOP`）。文と魚は今の段（`steps[index]`）から描く
  - 立ち絵は `ui` 層に描く。`ui` 層はドット絵の層より手前に貼られるので、`save()` → `(0, 0, LOGICAL_W, BUBBLE_TOP)` で `clip()` → 2 人を描く → `restore()` とし、足元が吹き出しの前に出ないようにする。`imageSmoothingEnabled = true`・`imageSmoothingQuality = 'high'`。話していない方は `portrait(name, true)`。絵が `null` ならその人だけ描かない
  - `onPointer`: `bubble` があれば `nextStep` で進め、`null` なら閉じて、`return` する（図鑑の判定より前。今の順のまま）

- [ ] **Step 7: 全体のテストとビルド**

  Run: `npm test`　Expected: 失敗 0
  Run: `npm run build`　Expected: 成功。`out/` に立ち絵 8 枚が入る

- [ ] **Step 8: ブラウザで確かめる** — `playwright-core` は `NODE_PATH=/home/ubuntu/workspace/mml-fm-audio/node_modules`、ブラウザは `~/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome`（`--no-sandbox`）。スクリプトは作業用フォルダにファイルで置く。自分が起動した開発サーバーは、終わったら止める。確かめること:
  - 頼む → 返事 → 閉じる、お礼 → 返事 → 閉じる、2 回目以降は 1 回で閉じる
  - 会話中に図鑑の枠・地面を押しても、会話が進むだけ
  - 足元が吹き出しの後ろに隠れて見える。吹き出しの文字と魚に立ち絵がかぶらない
  - `assets/illust/` の応答を 1 枚だけ失敗させる → その人だけ出ず、会話は最後まで進む。全部を遅らせる → タイトルは遅れない
  - お礼の返事の途中で再読み込みする → 大物の印が出ている
  - コンソールにエラーが出ない

- [ ] **Step 9: Commit** — `feat: 会話に立ち絵と主人公の返事を出す`

---

### Task 3: 文書と、依頼者に見せる画面

**Files:**
- Modify: `README.md`（「頼まれごと」・新しい節「会話の立ち絵」・「構成」の表）、`CLAUDE.md`（「絵」）、`HANDOVER.md`

- [ ] **Step 1: 正典を直す**
  - README「頼まれごと」: 話すと立ち絵が出て、主人公も返事をすること
  - README「会話の立ち絵」（「頼む人の絵」の次）: 絵の元（`illust-asset-forge/characters/<ID>/`）、書き出し（`cutouts` の `-talk` → `artgen.export` → `assets/illust/<名前>.png` へコピー。中身が同じことを `src/render/illust-art.test.ts` が見る）、高さを決める所（`portrait-layout.ts`）、せりふを決める所（`talk-steps.ts`）、読めないときは吹き出しだけになること
  - README「構成」: `assets/illust/` と、足した 3 つのファイル
  - CLAUDE.md「絵」: 立ち絵の 1 行。文字の層に描くので、吹き出しの上端で切ることも書く
  - HANDOVER.md: 進捗の欄を `段階: 実装（3 タスク中 3）` にし、`次にやること:` の先頭を「会話の立ち絵を依頼者が確かめて、develop への PR を作る」にする

- [ ] **Step 2: Commit** — `docs: 会話の立ち絵を正典に書く`

- [ ] **Step 3: ブランチ全体のレビュー** — 立ち絵の追加分（この計画のコミットから先）を対象に、新しいレビュー担当を 1 回走らせる。指摘は Minor も直してコミットする。絵の見た目が変わる直しだけは、直さずに一覧に残す。直した後に `npm test` と `npm run build` を流し直す

- [ ] **Step 4: 会話の画面を撮って見せ、止まる** — 実際のゲームの画面を `deviceScaleFactor: 2` で撮る。6 人それぞれの「頼むとき」と「主人公の返事」（男の子 3 人分・女の子 3 人分に分ける）、お礼の 1 回目と返事、2 回目以降を、PNG を data URI で埋めた HTML に並べ、Artifact で公開してリンクを渡す（スマホの幅で見やすく）。あわせて、決めた点・迷った点と、直していない粗（いその人の髪の上の薄い縁、主人公の女の子の靴底が少し平ら）を短い一覧で書く。**ここで止まり、依頼者の返事を待つ。push・PR はしない**
