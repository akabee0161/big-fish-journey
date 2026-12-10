# big-fish-journey 仕組み Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 仮の魚と仮の絵で、歩く画面・釣り上げる画面・釣れたとき・図鑑・大物・頼まれごと・セーブ・クリアまでが遊べる釣りゲームを作り、develop のプレビューに出す。

**Architecture:** Vite + TypeScript + Canvas2D（character-tactics と同じ作り）。規則（釣れる魚の抽選・糸の張り・大物の条件・道探し・セーブ）は描画から切り離した純粋な関数にし、Vitest で確かめる。描画は、ドット絵の層（論理解像度の小さな canvas を拡大）と、文字の層（画面の解像度で描く）の 2 層にする。

**Tech Stack:** TypeScript 5.6、Vite 5、Vitest 2、Canvas2D、Web Audio、Cloudflare Workers Static Assets（wrangler）

**Spec:** `docs/superpowers/specs/2026-12-09-big-fish-journey-design.md`（以下「設計書」）。実装の前に必ず読む。

## Global Constraints

- リポジトリ: `/home/ubuntu/workspace/big-fish-journey`、slug `big-fish-journey`、公開先 `ankardo.com/play/big-fish-journey/`。Vite の `base: '/play/big-fish-journey/'`、`build.outDir: 'out/play/big-fish-journey'`
- Node 22 以上。依存は character-tactics の `package.json` と同じ版（typescript ^5.6.0、vite ^5.4.0、vitest ^2.1.0、vite-node ^2.1.9、@types/node、wrangler）。ゲームのライブラリ（Phaser など）は入れない
- 画面は縦向き。論理解像度 `LOGICAL_W = 270`、`LOGICAL_H = 480`（9:16）。1 マス `TILE = 16` 論理 px。ドット絵の層は `imageSmoothingEnabled = false` で拡大する
- 画面の文字は、ひらがなとカタカナだけ（漢字を使わない）。魚の名前はカタカナ（設計書 7 章）
- 遊び方に要る情報は、文字がなくても絵・色・動き・音で分かる。糸の張りに文字や数字を出さない（設計書 4.2）
- 失敗に罰はない。糸が切れても魚が逃げるだけ
- 入れないもの: お金・店・竿やエサ・経験値・季節・時間帯・天気・船・地図からの移動・魚の大きさ（設計書 3 章）
- 絵は仮。コードで描く色の四角と簡単な形でよい。本番の絵は「本番の絵と声」の工程で差し替える（描画は絵の差し替えで済む形にする: 魚・タイル・主人公は ID で描き分ける関数を 1 か所に置く）
- コミット: Conventional Commits ＋ 日本語の要約（例: `feat: 釣れる魚の抽選を足す`）。author は akabee0161（`git config user.name` を最初に確かめる）
- テスト方針: 描画コード（Canvas2D）にユニットテストを書かない。見た目はヘッドレスブラウザで確かめる（character-tactics の README の CDP 手順）

## 決めた値（設計書が作る人に任せたもの）

| 項目 | 値 |
|---|---|
| 場所の ID と表示名・開く順 | `pond` いけ → `brook` おがわ → `stream` けいりゅう → `beach` すなはま → `tideflat` ひがた → `rocky` いそ |
| 地理 | 北（上）が渓流、中ほどに池（始まりの村のそば）と小川、小川は南へ流れて海へ。南の海岸に砂浜・干潟・磯が並ぶ |
| 開く条件 | `pond` は最初から開いている。ほかは、1 つ前の場所の大物を釣ると開く |
| 大物が出る条件 | その場所の「普通の魚」（大物でも珍しい魚でもない魚）の種類数 × 0.5 を切り上げた数を釣る。珍しい魚は数えない（運で左右されないように） |
| 大物の位置 | 場所ごとに水のマス 1 つ（`bigSpot`）。そのマスから 1 マス以内に投げると対象 |
| 大物が釣れる確率 | 出るようになった後、大物の位置に投げたとき `BIG_CHANCE = 0.4` |
| 投げる位置の種類 | `shore` 岸の近く・`deep` 深いところ・`weed` 草のそば・`rock` 岩のかげ・`current` 流れ |
| 投げられる距離 | 立つマスの中心から `CAST_RANGE = 5` マス以内 |
| ウキが沈むまで | 2〜5 秒の一様乱数 |
| 歩く速さ | 毎秒 4 マス |
| マップの大きさ | 横 48 × 縦 120 マス（作る人が多少変えてよい） |
| 頼まれる魚 | `pond` の人は `pond` の魚を頼む（その前に開いている場所が無いため。設計書の「別の場所の魚」の例外）。ほかの人は、その場所より前に開く場所の魚を頼む |
| 仮の魚 | 場所ごとに普通の魚 3 種類＋大物 1 匹。`stream` と `tideflat` に珍しい魚を 1 種類ずつ足す。全部で 26 種類 |
| セーブの置き場 | localStorage のキー `big-fish-journey:save:v1` |

## Review Focus

1. **届かない水を押したとき** — 島の中の池や、岸から 5 マスより遠い水を押したら、主人公はいちばん近い歩ける岸まで歩くだけで、投げない。止まったり変な所へ投げたりしない → Task 5 のテスト `findCastSpot returns walk-only when no stand tile is in range`
2. **壊れた・古いセーブ** — localStorage に壊れた JSON、版の違うデータ、知らない魚の ID があっても起動する。読める部分は残す → Task 3 のテスト
3. **巻いている途中で指が画面の外へ出る・2 本目の指が触れる** — 指が外へ出たら離したことにする。どれか 1 本でも押していれば巻く → Task 10 の Step 1 で `pointercancel`・`pointerleave` を扱う
4. **巻いている途中で別のアプリへ切り替える** — 戻ったときに一気に時間が進んで糸が切れない。1 フレームの時間を 0.05 秒で打ち切り、画面が隠れている間は止める → Task 8 のテスト `stepReel clamps large dt`
5. **まだ行けない場所の魚を頼まれる** — 頼まれる魚は、必ずその時点で行ける場所の魚 → Task 7 のテスト `every request is catchable before the requester's big fish`

---

## ファイルの構成

```
big-fish-journey/
  index.html  package.json  tsconfig.json  vite.config.ts  wrangler.toml
  CLAUDE.md  README.md  HANDOVER.md
  .github/workflows/deploy.yml  .github/workflows/preview.yml
  pixel-asset-forge/            # 写し（この工程では使わない。本番の絵の工程で魚の絵に使う）
  src/
    main.ts                     # canvas の用意・ループ・場面の切り替え
    core/types.ts               # 共通の型
    core/rng.ts                 # 乱数（テストで差し替える）
    data/areas.ts               # 6 か所の定義
    data/fish.json              # 仮の魚 26 種類
    data/fish.ts                # fish.json を読んで検査する
    data/world.json             # マップ（地形の行と場所の行）
    game/progress.ts            # 大物の条件・開く場所・クリア
    game/pick.ts                # 釣れる魚の抽選
    game/reel.ts                # 糸の張りの計算
    game/requests.ts            # 頼まれごと
    game/bite.ts                # 投げてからウキが沈むまで
    world/map.ts                # マップの読み込みと問い合わせ
    world/path.ts               # 道探し
    world/cast.ts               # 押した水への投げ方
    world/camera.ts             # カメラ
    save/save.ts                # セーブ
    render/viewport.ts          # 論理解像度と拡大
    render/placeholder.ts       # 仮の絵（魚・タイル・主人公・人）を ID で描く唯一の場所
    scenes/title.ts  scenes/walk.ts  scenes/reel.ts  scenes/caught.ts  scenes/zukan.ts  scenes/clear.ts
    audio/sfx.ts  audio/voice.ts
```

テストは各ファイルの隣に `*.test.ts` を置く。

---

### Task 1: リポジトリの土台と、最初の画面

**Files:**
- Create: `package.json`・`tsconfig.json`・`vite.config.ts`・`index.html`・`wrangler.toml`・`.gitignore`・`CLAUDE.md`・`README.md`・`.github/workflows/deploy.yml`・`.github/workflows/preview.yml`・`src/main.ts`・`src/render/viewport.ts`・`src/scenes/title.ts`
- Copy: `pixel-asset-forge/`（`/home/ubuntu/workspace/ankardo/scripts/copy-forge.sh pixel /home/ubuntu/workspace/big-fish-journey`）
- Test: `src/render/viewport.test.ts`
- 既にあるもの: `HANDOVER.md`・`docs/`（設計書と、この計画）

**Interfaces:**
- Produces: `LOGICAL_W`・`LOGICAL_H`・`TILE`、`computeViewport(canvasW, canvasH): Viewport`（`{ scale, offsetX, offsetY }`）、`screenToLogical(vp, sx, sy): Vec2`。`Scene` の型 `{ update(dt: number): void; draw(px: CanvasRenderingContext2D, ui: CanvasRenderingContext2D, vp: Viewport): void; onPointer(e: PointerInput): void }`、`PointerInput = { kind: 'down' | 'up' | 'cancel'; x: number; y: number; id: number }`（x・y は論理座標）。`setScene(scene: Scene): void`

- [ ] **Step 1:** `git init -b main`、`git config user.name` が akabee0161 であることを確かめる。`package.json`・`tsconfig.json`・`vite.config.ts` を character-tactics と同じ形で作る（slug を `big-fish-journey` に。`scripts` は `dev`・`build`（`tsc --noEmit && vite build`）・`preview`・`test`（`vitest run`）。`test:full` は作らない）。`.gitignore` に `node_modules/`・`out/`・`pixel-asset-forge/build/`・`pixel-asset-forge/.venv/`
- [ ] **Step 2:** forge を写す（上の Copy のコマンド）。写した commit が `pixel-asset-forge/UPSTREAM.md` に書かれたことを確かめる
- [ ] **Step 3: 失敗するテストを書く** — `viewport.test.ts`:
  - `computeViewport(540, 960)` → `scale` 2、`offsetX` 0、`offsetY` 0
  - `computeViewport(1000, 960)` → `scale` 2、`offsetX` 230（左右に余白）
  - `screenToLogical(computeViewport(540, 960), 270, 480)` → `{ x: 135, y: 240 }`
- [ ] **Step 4:** `npm test` で失敗を確かめる
- [ ] **Step 5:** `viewport.ts` を character-tactics の `src/render/viewport.ts` にならって書く（`MAP_ORIGIN` は無い）。`main.ts` で、ドット絵の層（`LOGICAL_W × LOGICAL_H` の offscreen canvas）と、画面の canvas（`devicePixelRatio` を掛けた大きさ）を用意し、毎フレーム「ドット絵の層を拡大して貼る → 文字の層を描く」。1 フレームの `dt` は 0.05 秒で打ち切る。`document.hidden` の間は `update` を呼ばない。ポインタは `pointerdown`・`pointerup`・`pointercancel`・`pointerleave` を `PointerInput` にして今の場面へ渡す。`title.ts` は題「オオモノ釣りの旅」と英語の題「Big Fish Journey」、「はじめる」の押せる枠だけ。題は画面の文字で唯一、漢字を使ってよい（依頼者が決めた）
- [ ] **Step 6:** `npm test` と `npm run build` が通ることを確かめる
- [ ] **Step 7:** `wrangler.toml` を character-tactics と同じ形で作る（`name = "ankardo-game-big-fish-journey"`、`preview_urls = true`、`routes` の pattern `ankardo.com/play/big-fish-journey/*`、空の `[previews]`）。`.github/workflows/deploy.yml` は character-tactics のものを写し、`npm run test:full` を `npm test` に替える。`.github/workflows/preview.yml` は `/home/ubuntu/workspace/ankardo/.claude/skills/new-game/preview.yml` をそのまま写す
- [ ] **Step 8:** `CLAUDE.md`（コミットの書き方・開発コマンド・テスト方針・ブランチの流れ「機能ブランチ → develop → main」・PR は依頼者の指示があったときだけ）と `README.md`（ゲームの説明・操作・開発コマンド）を書く。`HANDOVER.md` の `## 進捗` を「段階: 実装（13 タスク中 1）」に直す
- [ ] **Step 9: コミット** — `git add -A && git commit -m "chore: リポジトリの土台と最初の画面を作る"`

### Task 2: 場所と魚のデータ

**Files:**
- Create: `src/core/types.ts`・`src/core/rng.ts`・`src/data/areas.ts`・`src/data/fish.json`・`src/data/fish.ts`
- Test: `src/data/fish.test.ts`

**Interfaces:**
- Produces:
  - `type AreaId = 'pond' | 'brook' | 'stream' | 'beach' | 'tideflat' | 'rocky'`、`AREA_ORDER: AreaId[]`（開く順）
  - `type SpotKind = 'shore' | 'deep' | 'weed' | 'rock' | 'current'`
  - `type Area = { id: AreaId; name: string; water: 'fresh' | 'salt'; bigSpot: { x: number; y: number }; requester: { x: number; y: number; wantFishId: string } }`、`AREAS: Record<AreaId, Area>`（座標はマスの単位。Task 5 でマップと合わせて決める。Task 2 では仮の値でよい）
  - `type Fight = { strength: number; interval: [number, number]; duration: [number, number]; reelSpeed: number }`（strength 0〜1、秒）
  - `type Fish = { id: string; name: string; area: AreaId; weights: Partial<Record<SpotKind, number>>; big: boolean; rare: boolean; fight: Fight; color: string }`（`color` は仮の絵の色。季節は持たない。後で `seasons?` を足せる形）
  - `FISH: Fish[]`、`fishById(id: string): Fish | undefined`、`validateFish(raw: unknown): Fish[]`（不正なら、どの魚のどの欄かを書いた `Error` を投げる）
  - `type Rng = () => number`（0 以上 1 未満）、`seededRng(seed: number): Rng`

- [ ] **Step 0:** 機能ブランチ `feat/mechanics` を作って切り替える（`main` には Task 1 だけを置く。Task 13 で `main` 向けの最初の PR にするため）
- [ ] **Step 1: 失敗するテストを書く** — `fish.test.ts`:
  - `FISH` は 26 種類、ID は重ならない
  - 場所ごとに大物はちょうど 1 匹、普通の魚（`!big && !rare`）は 3 種類
  - 珍しい魚は `stream` と `tideflat` に 1 種類ずつ
  - 大物でない魚は、どれか 1 つの位置の重みが 0 より大きい
  - 名前はカタカナと長音符だけ（`/^[ァ-ヶー]+$/`）
  - `fight.strength` は 0〜1、`interval`・`duration` は `[min, max]` で min ≤ max、`reelSpeed` > 0
  - `validateFish([{ id: 'x' }])` は `'x'` と欠けた欄の名前を含む `Error` を投げる
  - `seededRng(1)` を 2 回作ると同じ列を返す
- [ ] **Step 2:** `npm test` で失敗を確かめる
- [ ] **Step 3:** 実装する。仮の魚の名前は実在の魚でよい（「魚の表」の工程で表を決めて差し替える）。大物は `strength` 0.8 以上・`interval` 短め、普通の魚は 0.2〜0.5。`fish.ts` は `fish.json` を import して `validateFish` に通したものを `FISH` にする。`seededRng` は mulberry32
- [ ] **Step 4:** `npm test` が通ることを確かめる
- [ ] **Step 5: コミット** — `feat: 場所と仮の魚のデータを足す`

### Task 3: セーブ

**Files:**
- Create: `src/save/save.ts`
- Test: `src/save/save.test.ts`

**Interfaces:**
- Consumes: `fishById`、`AreaId`
- Produces: `type SaveData = { version: 1; caught: Record<string, number>; requestsDone: AreaId[]; player: { x: number; y: number } | null; clearSeen: boolean }`、`emptySave(): SaveData`、`parseSave(raw: string | null): SaveData`、`loadSave(storage: Pick<Storage, 'getItem'>): SaveData`、`writeSave(storage: Pick<Storage, 'setItem'>, data: SaveData): void`、`SAVE_KEY = 'big-fish-journey:save:v1'`。開いた場所は保存しない（釣った大物から毎回出す）

- [ ] **Step 1: 失敗するテストを書く** — `save.test.ts`:
  - `parseSave(null)` と `parseSave('{壊れた')` は `emptySave()` と等しい
  - `version` が 1 でないデータは `emptySave()`
  - `caught` の中の知らない魚の ID と、0 以下・整数でない数は捨て、ほかは残す
  - `requestsDone` の知らない場所の ID は捨てる
  - `player` が数でなければ `null`
  - `writeSave` → `loadSave` で同じ中身に戻る
  - `getItem` が例外を投げる storage でも `loadSave` は `emptySave()` を返す。`setItem` が例外を投げても `writeSave` は投げない
- [ ] **Step 2:** 失敗を確かめる
- [ ] **Step 3:** 実装する
- [ ] **Step 4:** 通ることを確かめる
- [ ] **Step 5: コミット** — `feat: セーブの読み書きを足す`

### Task 4: 進み具合の規則（大物・開く場所・クリア）

**Files:**
- Create: `src/game/progress.ts`
- Test: `src/game/progress.test.ts`

**Interfaces:**
- Consumes: `FISH`、`AREA_ORDER`、`SaveData['caught']`
- Produces: `regularFishOf(area): Fish[]`（`!big && !rare`）、`bigFishOf(area): Fish`、`bigThreshold(area): number`、`isBigAvailable(area, caught): boolean`、`isAreaOpen(area, caught): boolean`、`isCleared(caught): boolean`、`areaCounts(area, caught): { caught: number; total: number }`（図鑑の進み具合。大物・珍しい魚も含めたその場所の全種類で数える）

- [ ] **Step 1: 失敗するテストを書く** — `progress.test.ts`:
  - 普通の魚 3 種類の場所の `bigThreshold` は 2（3 × 0.5 = 1.5 を切り上げ）
  - 普通の魚を 1 種類釣っても `isBigAvailable` は false、2 種類で true
  - 珍しい魚を釣っても、普通の魚の数に入らない
  - 同じ魚を何匹釣っても 1 種類として数える
  - `isAreaOpen('pond', {})` は true、`isAreaOpen('brook', {})` は false。`pond` の大物を釣ると `brook` が true。`stream` は `brook` の大物まで false
  - `isCleared` は 6 匹の大物を全部釣ったときだけ true
- [ ] **Step 2:** 失敗を確かめる
- [ ] **Step 3:** 実装する
- [ ] **Step 4:** 通ることを確かめる
- [ ] **Step 5: コミット** — `feat: 大物が出る条件と開く場所の規則を足す`

### Task 5: マップ・道探し・投げる場所

**Files:**
- Create: `src/data/world.json`・`src/world/map.ts`・`src/world/path.ts`・`src/world/cast.ts`
- Modify: `src/data/areas.ts`（`bigSpot`・`requester` の座標をマップに合わせる）
- Test: `src/world/map.test.ts`・`src/world/path.test.ts`・`src/world/cast.test.ts`

**Interfaces:**
- Consumes: `AreaId`、`SpotKind`、`AREAS`、`isAreaOpen`
- Produces:
  - `world.json` の形: `{ "terrain": string[], "areas": string[] }`。同じ大きさの文字の行。
    - `terrain` の文字: `.` 地面、`s` 砂、`T` 木、`R` 岩、`H` 家、`=` 橋、`g` 門（場所が開くまで通れない。見せ方は「こわれた はし」などの仮の絵）、水は `~` shore・`w` deep・`v` weed・`r` rock・`c` current
    - `areas` の文字: `1`〜`6` が `AREA_ORDER` の順の場所、`0` はどこでもない（村・道）
  - `type Tile = { kind: 'ground' | 'sand' | 'block' | 'bridge' | 'gate' | 'water'; spot?: SpotKind; area: AreaId | null }`
  - `WorldMap = { width: number; height: number; tile(x: number, y: number): Tile | null }`、`loadWorld(raw: unknown): WorldMap`（行の長さが違う・知らない文字があれば、行と列を書いた `Error`）
  - `isWalkable(map, x, y, caught): boolean`（地面・砂・橋と、開いた場所の門）
  - `findPath(map, from: Vec2, to: Vec2, caught): Vec2[] | null`（マス単位、4 方向の A*。`to` が歩けなければ `null`）
  - `nearestWalkable(map, from, target, caught): Vec2 | null`（`from` から歩いて行けるマスのうち、`target` にいちばん近いもの）
  - `type CastPlan = { kind: 'cast'; stand: Vec2; target: Vec2 } | { kind: 'walk'; to: Vec2 }`、`findCastSpot(map, from, target, caught): CastPlan | null`（`target` は押した水のマス。`from` から歩いて行けて、`target` との距離が `CAST_RANGE` 以内のマスのうち、歩く道のりがいちばん短いマスを `stand` にする。無ければ `nearestWalkable` へ歩くだけの `walk`。それも無ければ `null`）
  - `CAST_RANGE = 5`、`START_POS: Vec2`（村の中）

- [ ] **Step 1: 失敗するテストを書く**:
  - `map.test.ts`（小さな手書きのマップで）: 文字が正しい `Tile` になる、行の長さ違いと知らない文字で行と列を含む `Error`
  - `map.test.ts`（本物の `world.json` で）: 全部の水のマスに場所がある／6 か所それぞれに水のマスがあり、その場所の魚の重みのある位置の種類が、その場所の水にそろっている／`AREAS` の `bigSpot` はその場所の水のマス、`requester` は歩けるマス／**開く順に場所を開いていくと、その時点で開いている場所の水には必ず投げられ（`findCastSpot` が `cast` を返す水のマスがある）、`requester` に歩いて行け、まだ開いていない場所の水と `requester` には行けない**（`START_POS` から）
  - `path.test.ts`: 壁を回り込む道を返す、閉じた門は通れず開いた門は通れる、行けない所は `null`
  - `cast.test.ts`: 岸のそばの水を押すと最寄りの岸に立って投げる／岸から 5 マスより遠い水（`findCastSpot returns walk-only when no stand tile is in range`）は `walk` を返す／周りを壁で囲んだ水は `null`
- [ ] **Step 2:** 失敗を確かめる
- [ ] **Step 3:** 実装する。マップは「決めた値」の地理どおりに描く（横 48 × 縦 120 目安）。各場所の水に、その場所で使う位置の種類を少なくとも 2 種類置き、門は 1 つ前の場所から次の場所への道の上に置く
- [ ] **Step 4:** 通ることを確かめる
- [ ] **Step 5: コミット** — `feat: マップと道探し・投げる場所の計算を足す`

### Task 6: 釣れる魚の抽選と、ウキが沈むまで

**Files:**
- Create: `src/game/pick.ts`・`src/game/bite.ts`
- Test: `src/game/pick.test.ts`・`src/game/bite.test.ts`

**Interfaces:**
- Consumes: `Fish`、`FISH`、`AREAS`、`isBigAvailable`、`Rng`
- Produces:
  - `pickFish(area: AreaId, spot: SpotKind, target: Vec2, caught, rng): Fish` — 大物が出るようになっていて、`target` が `bigSpot` から 1 マス以内（チェビシェフ距離）で、`rng() < BIG_CHANCE` なら大物。そうでなければ、その場所の大物以外の魚から `weights[spot]` で重み付き抽選。重みの合計が 0 なら、その場所の大物以外の魚から等しい確率で
  - `BIG_CHANCE = 0.4`
  - `type BiteTimer = { left: number }`、`startBite(rng): BiteTimer`（2〜5 秒）、`tickBite(t: BiteTimer, dt): boolean`（沈んだら true）

- [ ] **Step 1: 失敗するテストを書く**:
  - 重みが `deep` だけの魚は、`shore` に投げても選ばれない（重みのある魚があるとき）
  - 1 万回の抽選で、重み 3 と 1 の魚がおよそ 3:1（±5%）
  - 大物がまだ出ない状態では、`bigSpot` に投げても大物は出ない
  - 出る状態で `bigSpot` に投げ、`rng` が 0.39 を返すと大物、0.41 なら大物でない
  - `bigSpot` から 2 マス離れると大物は出ない
  - 別の場所の魚は選ばれない
  - `startBite` は `rng` 0 で 2 秒、0.999… で 5 秒未満。`tickBite` は合計がその秒数に達したときに初めて true
- [ ] **Step 2:** 失敗を確かめる
- [ ] **Step 3:** 実装する
- [ ] **Step 4:** 通ることを確かめる
- [ ] **Step 5: コミット** — `feat: 場所と投げた位置で釣れる魚を決める`

### Task 7: 頼まれごと

**Files:**
- Create: `src/game/requests.ts`
- Test: `src/game/requests.test.ts`

**Interfaces:**
- Consumes: `AREAS`、`fishById`、`AREA_ORDER`、`SaveData`
- Produces: `type TalkResult = { kind: 'ask'; fish: Fish } | { kind: 'thanks'; area: AreaId; firstTime: boolean }`、`talkTo(area: AreaId, save: SaveData): { result: TalkResult; save: SaveData }`（頼まれた魚が `caught` にあれば `requestsDone` に足して `thanks`。もう済んでいれば `thanks` の `firstTime: false`）、`hintVisible(area, save): boolean`（`requestsDone` に入っていれば true）

- [ ] **Step 1: 失敗するテストを書く**:
  - 頼まれた魚を釣っていなければ `ask` で、セーブは変わらない
  - 釣っていれば `thanks`・`firstTime: true` で、`requestsDone` に場所が足され、2 回目は `firstTime: false`
  - `every request is catchable before the requester's big fish`: 各場所の `wantFishId` の魚は、`pond` の人ならその場所自身、ほかの人なら開く順でその場所より前の場所の魚（＝その場所の大物を釣る前に行ける場所）
  - `wantFishId` は大物でない
- [ ] **Step 2:** 失敗を確かめる
- [ ] **Step 3:** 実装する
- [ ] **Step 4:** 通ることを確かめる
- [ ] **Step 5: コミット** — `feat: 頼まれごとを足す`

### Task 8: 糸の張りの計算

**Files:**
- Create: `src/game/reel.ts`
- Test: `src/game/reel.test.ts`

**Interfaces:**
- Consumes: `Fight`、`Rng`
- Produces: `type ReelState = { depth: number; tension: number; thrashLeft: number; nextThrash: number; result: 'playing' | 'caught' | 'snapped' }`（depth 1 が水底、0 で釣れる。tension 1 以上で切れる）、`startReel(fight, rng): ReelState`、`stepReel(s: ReelState, holding: boolean, dt: number, fight: Fight, rng): ReelState`（新しい状態を返す。`dt` は 0.05 で打ち切る）、`isThrashing(s): boolean`

計算（見本のページの動きを元にした初期値。遊んで直してよい。直したら値をこの表の代わりにコードの定数として残す）:

| 状況 | depth の変化（毎秒） | tension の変化（毎秒） |
|---|---|---|
| 押している・暴れていない | −0.14 × reelSpeed | +0.10 |
| 押している・暴れている | −0.03 × reelSpeed | +(0.3 + 0.6 × strength) |
| 離している・暴れていない | 0 | −0.55 |
| 離している・暴れている | +0.06 × strength | −0.55 |

暴れる: `nextThrash` が 0 になったら `thrashLeft` を `duration` の範囲の乱数にし、`nextThrash` を `interval` の範囲の乱数にする。depth は 0〜1、tension は 0 以上に収める。

- [ ] **Step 1: 失敗するテストを書く**:
  - 暴れない魚（`interval` を長くして試す時間内に暴れない）で押し続けると、およそ 1 / (0.14 × reelSpeed) 秒で `caught`
  - 暴れている間に押し続けると `snapped`（strength 1 で 1.2 秒以内）
  - 暴れている間に離し、暴れ終わってから押すと `snapped` にならずに `caught` まで行ける（`seededRng` で再現する筋書き）
  - `stepReel clamps large dt`: `dt` 10 を渡しても 0.05 秒ぶんしか進まない
  - `caught`・`snapped` の後は状態が変わらない
- [ ] **Step 2:** 失敗を確かめる
- [ ] **Step 3:** 実装する
- [ ] **Step 4:** 通ることを確かめる
- [ ] **Step 5: コミット** — `feat: 糸の張りの計算を足す`

### Task 9: カメラと歩く画面

**Files:**
- Create: `src/world/camera.ts`・`src/scenes/walk.ts`・`src/render/placeholder.ts`
- Modify: `src/main.ts`（はじめるで歩く画面へ）
- Test: `src/world/camera.test.ts`

**Interfaces:**
- Consumes: `WorldMap`・`findPath`・`findCastSpot`・`isWalkable`・`startBite`・`tickBite`・`pickFish`・`talkTo`・`hintVisible`・`isBigAvailable`・`SaveData`・`writeSave`
- Produces: `cameraFor(player: Vec2 /* 論理 px */, mapW: number, mapH: number /* 論理 px */): Vec2`（主人公を画面の中央に置き、マップの外を映さないよう端で止めた左上の座標）。`createWalkScene(ctx: GameContext): Scene`。`GameContext = { map: WorldMap; save: SaveData; persist(save: SaveData): void; go(to: 'walk' | 'reel' | 'caught' | 'zukan' | 'clear' | 'title', arg?: unknown): void; rng: Rng }`（`main.ts` が持つ）。仮の絵: `drawTile(ctx, tile, x, y)`・`drawPlayer(ctx, pos, dir, pose: 'stand' | 'walk' | 'cast')`・`drawPerson(ctx, area, x, y)`・`drawFish(ctx, fish, x, y, scale, silhouette: boolean)`・`drawFloat(ctx, x, y, sinking: boolean)`・`drawHintMark(ctx, x, y)`

- [ ] **Step 1: 失敗するテストを書く** — `camera.test.ts`: マップの真ん中では主人公が画面の中央（`{ x: px - 135, y: py - 240 }`）、左上の隅では `{0, 0}`、右下の隅では `{ mapW - 270, mapH - 480 }`
- [ ] **Step 2:** 失敗を確かめる
- [ ] **Step 3:** `camera.ts` を実装し、テストを通す
- [ ] **Step 4:** 歩く画面を作る:
  - 地面を押す → `findPath` で歩く（毎秒 4 マス）。歩けない所は `nearestWalkable` へ
  - 水を押す → `findCastSpot`。`cast` なら立つマスへ歩いて投げ、ウキを出して `startBite`。`walk` なら歩くだけ
  - ウキが沈んだら（`tickBite` が true）、`pickFish` で魚を決めて `go('reel', fish)`
  - 待っている間に地面を押すと、投げるのをやめて歩く
  - 頼む人を押す → 隣まで歩いて `talkTo`。吹き出しに `ask` なら「〇〇を つって きて！」と魚の影の絵、`thanks` なら「ありがとう！ おおものは ここに いるよ」。吹き出しは押すと閉じる。`thanks` の後、その場所の `bigSpot` に `drawHintMark` を出し続ける
  - 大物が出るようになった場所の `bigSpot` では、水面に小さな波紋を出す（文字なしで分かるように）
  - 右上に図鑑の押せる枠（本の絵）→ `go('zukan')`
  - 主人公の位置を、歩き終わるたびにセーブする
  - 閉じた門は「こわれた はし」などの仮の絵で、押しても通れない
- [ ] **Step 5:** `npm run dev` をヘッドレスブラウザで開き（540×960、dpr 2）、地面・水・門・頼む人の操作をひととおり押して、画面を撮って目で確かめる
- [ ] **Step 6:** `npm test` と `npm run build` が通ることを確かめる
- [ ] **Step 7: コミット** — `feat: 大きなマップを歩いて投げる画面を足す`

### Task 10: 釣り上げる画面と釣れたとき

**Files:**
- Create: `src/scenes/reel.ts`・`src/scenes/caught.ts`・`src/audio/sfx.ts`・`src/audio/voice.ts`
- Modify: `src/main.ts`

**Interfaces:**
- Consumes: `startReel`・`stepReel`・`isThrashing`・`drawFish`・`isCleared`・`SaveData`
- Produces: `createReelScene(ctx, fish: Fish): Scene`、`createCaughtScene(ctx, fish: Fish, firstTime: boolean): Scene`、`playSfx(name: 'cast' | 'bite' | 'reel' | 'caught' | 'snap'): void`（Web Audio で合成する。音のファイルは使わない）、`unlockAudio(): void`（最初の `pointerdown` で呼ぶ）、`playVoice(fishId: string): void`（`${import.meta.env.BASE_URL}voice/${fishId}.wav` を鳴らす。無い・失敗したら何もしない。声のファイルは本番の絵と声の工程で入る）

- [ ] **Step 1:** 釣り上げる画面を作る（設計書 4.2。見本のページ https://claude.ai/artifact/SrKX1cwsLbUgCz8hq7WmPs の案 A の配置）:
  - 横から見た水の中。上に岸・釣り人・竿、下に水。水底の色と飾りは場所ごとに変える（川は石、海は砂と海藻など、6 通り）
  - どれか 1 本でも指が押していれば `holding`。`up`・`cancel` で、その指を外す
  - 魚は釣れるまで黒い影（`drawFish(..., silhouette: true)`）。暴れている間は左右に大きく揺らす
  - 糸の色は tension < 0.5 で白、< 0.8 で黄、それ以上で赤。赤のときは糸を震わせる。竿は tension に応じてしなる
  - `caught` → セーブの `caught[fish.id]` を 1 増やして `go('caught', ...)`。`snapped` → 「きれた…」を 1 秒出して歩く画面へ（主人公は同じ場所）
  - 効果音: 巻いている間 `reel`（間をあけて）、釣れた `caught`、切れた `snap`
- [ ] **Step 2:** 釣れたときの画面を作る（設計書 4.3）: 魚の絵を大きく（色付き）、大きなカタカナの名前、`playVoice(fish.id)`。はじめての魚には「はじめて！」の印。大物なら、開いた場所があることを絵で知らせる（例: 橋が直る小さな絵）。押すと、`isCleared` になったばかりで `clearSeen` が false ならクリアの場面へ、そうでなければ歩く画面へ
- [ ] **Step 3:** 歩く画面の投げる・ウキが沈むときに `cast`・`bite` を鳴らす
- [ ] **Step 4:** ヘッドレスブラウザで、普通の魚を釣る・糸を切る・大物を釣る（テスト用にセーブを書き込んで大物が出る状態にする）を確かめ、画面を撮って目で確かめる
- [ ] **Step 5:** `npm test` と `npm run build` が通ることを確かめる
- [ ] **Step 6: コミット** — `feat: 釣り上げる画面と釣れたときの画面を足す`

### Task 11: 図鑑・クリア・最初の画面のつづきから

**Files:**
- Create: `src/scenes/zukan.ts`・`src/scenes/clear.ts`
- Modify: `src/scenes/title.ts`・`src/main.ts`

**Interfaces:**
- Consumes: `FISH`・`AREAS`・`AREA_ORDER`・`areaCounts`・`drawFish`・`playVoice`・`loadSave`・`emptySave`・`writeSave`
- Produces: `createZukanScene(ctx): Scene`、`createClearScene(ctx): Scene`

- [ ] **Step 1:** 図鑑（設計書 4.4）:
  - 上に場所ごとの進み具合（場所の色の印と「3/5」、魚の小さな印を釣った数だけ塗る）
  - 魚を場所ごとに並べる。釣った魚は色付きの絵と名前、まだの魚は影と場所の色の印だけ。並びが画面に収まらなければ縦にドラッグしてスクロールする
  - 釣った魚を押すと、大きな絵・名前・場所の名前・釣った数を出す。名前を押すと `playVoice`
  - 「もどる」で歩く画面へ
- [ ] **Step 2:** クリアの場面: 6 匹の大物を並べて「ぜんぶの おおものを つったよ！」。押すと `clearSeen` を true にしてセーブし、歩く画面へ（遊び続けられる）
- [ ] **Step 3:** 最初の画面: セーブに釣った魚があれば「つづきから」と「はじめから」、無ければ「はじめる」だけ。「はじめから」は、もう一度押すと消える確かめの枠を画面の中に出し（`confirm()` は使わない）、`emptySave()` を書いて始める。始まる位置はセーブの `player`、無ければ `START_POS`
- [ ] **Step 4:** ヘッドレスブラウザで、図鑑のスクロールと詳細・クリアの場面（セーブを書き込んで 5 匹の大物を釣った状態から 6 匹目を釣る）・つづきからを確かめ、画面を撮って目で確かめる
- [ ] **Step 5:** `npm test` と `npm run build` が通ることを確かめる
- [ ] **Step 6: コミット** — `feat: 図鑑とクリアの場面、つづきからを足す`

### Task 12: 通しで遊んで確かめ、文書を直す

**Files:**
- Modify: `README.md`・`CLAUDE.md`・`HANDOVER.md`

- [ ] **Step 1:** ヘッドレスブラウザで、新しいセーブから `pond` の魚を釣り、`pond` の頼まれごとを済ませ、`pond` の大物を釣って `brook` の門が開くまでを、通しで遊ぶ。途中で再読み込みして、つづきから同じ状態に戻ることを確かめる
- [ ] **Step 2:** スマホの大きさ（例: iPhone 13 の emulation）と、タブレットの大きさ（例: iPad の emulation）で、画面が縦に収まり、押せる枠が指で押せる大きさ（論理 24px 以上）であることを確かめる
- [ ] **Step 3:** 画面の文字に漢字が混ざっていないことを、`src/scenes` の文字列を検索して確かめる（`grep -nP '[\x{4E00}-\x{9FFF}]' src/scenes src/render` の結果がコメントだけであること）
- [ ] **Step 4:** `README.md` に、操作・場所と開く順・大物の条件・頼まれごと・セーブ・仮の絵であることを、今の動きのとおりに書く。`HANDOVER.md` の `## 進捗` を直す
- [ ] **Step 5:** `npm test` と `npm run build` が通ることを確かめる
- [ ] **Step 6: コミット** — `docs: 仕組みの工程の動きを README に書く`

### Task 13: GitHub とプレビュー（依頼者の操作と合図が要る）

GitHub のリポジトリを作る・push する・PR を出す・マージする・秘密の値を入れる操作は、外へ出る操作なので、**この Task を始める前に依頼者に確かめ、手作業の表を先にまとめて渡す**。

**Files:** なし（GitHub と Cloudflare の設定）

- [ ] **Step 1:** 依頼者に、次を 1 つの表（依存の順）で渡し、合図を待つ:
  1. GitHub に `akabee0161/big-fish-journey` を作る（公開か非公開かは依頼者が決める）
  2. 秘密の値を入れる（`/home/ubuntu/workspace/ankardo/scripts/setup-game-secrets.sh akabee0161/big-fish-journey`。Cloudflare の値を持つ依頼者が実行する）
  3. 最初の PR（`main` 向け。Task 1 の土台だけ）のマージ。**マージすると `ankardo.com/play/big-fish-journey/` に最初の画面だけが公開される**（カタログには載らない）。プレビューの URL を付けるには、先に本番の deploy を通す必要があるため（ankardo の new-game の手順 5）
- [ ] **Step 2:** 合図の後、`main`（Task 1 だけ）を push し、PR を作る。依頼者がマージし、本番の deploy が成功するのを待つ
- [ ] **Step 3:** `main` から `develop` を作って push する。機能ブランチ `feat/mechanics`（Task 2〜12）を push し、`develop` 向けの PR を作る
- [ ] **Step 4:** 依頼者がマージした後、`Preview (develop)` の成功を見て、ログインなしの `curl -sI https://develop-ankardo-game-big-fish-journey.akabee0161.workers.dev/play/big-fish-journey/` が `302` で `cloudflareaccess.com` に転送されることを確かめる
- [ ] **Step 5:** personal-work-hub の `src/links.ts` の `LINKS` にプレビューを足す（ankardo の new-game の手順の 7。work-hub への PR は依頼者の指示を待つ）
- [ ] **Step 6:** `HANDOVER.md` の `## 進捗` を「段階: 完了」ではなく、次の工程（魚の表）へ進めて push する
