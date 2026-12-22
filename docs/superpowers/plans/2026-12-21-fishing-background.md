# 釣る画面の背景と、魚を追うスクロール 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 釣る画面を、6 か所の実際の地形に合わせた横に長い水辺にし、画面が魚を追ってスクロールするようにして、背景を forge のドット絵に替える。

**Architecture:** 地形は折れ線の数字（`src/data/shores.ts`）で持ち、魚の位置・画面の位置・急さは純粋な関数（`src/world/shore.ts`）で求める。釣りの規則 `src/game/reel.ts` は変えず、`depth` を位置に読み替える。絵は forge の新しい型 `scene` の部品で、置き場所のデータ（`src/data/shore-decor.ts`）どおりに `src/render/reel-bg.ts` が描く。

**Tech Stack:** Vite + TypeScript、Canvas2D、Vitest。絵は `pixel-asset-forge/`（`.venv/bin/python`）。

**Spec:** `docs/superpowers/specs/2026-12-21-fishing-background-design.md`

## Global Constraints

- ブランチは `feat/fishing-bg`（作成済み。origin/develop の 8aeb0db から）。push・PR・マージは依頼者が頼んだときだけ。PR の向き先は `develop`
- コミットの前に `git branch --show-current` が `feat/fishing-bg`、`git config user.name` が `akabee0161` であることを確かめる。Conventional Commits と日本語。この計画のコミットと `export.py` の書き出しは承認済み
- **依頼者に見せて止まるのは 2 回だけ**: Task 4 の終わり（ぬま）と Task 6 の終わり（6 か所）。それ以外は止まらない。決めた点・迷った点は `.superpowers/sdd/2026-12-21-fishing-background/decisions.md`（git 管理外）に書き、見せるときに一覧にする
- 地形が正しいかは、作る人が設計書 5 章の表と画面を 1 行ずつ見比べて確かめる。依頼者に細部の判断を頼まない。迷って決められない点だけを聞く
- `src/game/reel.ts` は変えない。釣れるまでの時間・糸の張り・切れる条件はそのまま
- 魚が大きく逃げる動きは作らない（後の作業）。`depth` 1.25 までの位置が返ることだけを守る
- スクロールは横だけ。背景のドットは 2 倍。画面の左端は 2 の倍数にそろえる
- 糸の色（白 → 黄 → 赤）だけで張りを見せる。文字・数字・主人公の小窓を出さない
- 画面の文字は、ひらがなとカタカナだけ
- PNG が読めない部品は、描かずに飛ばすか材質の色で塗る。ゲームは止めない
- 描画コードにはユニットテストを書かない。規則とデータ（純粋な関数）に書き、見た目はヘッドレスブラウザで確かめる
- forge: 色を足す前に `probe_colors.py` で測る。道具で落ちたら例外にせず絵を直す。直したら `pixel-asset-forge/UPSTREAM.md` の「forge に戻す候補」に 1 行足す
- `docs/fish-references.md` は git に入れない

## Review Focus

1. **始まりの 1 秒の間に押す・離す**: 押したままなら着いた瞬間に巻き始め、途中で離していれば巻かない。この間に張り・`depth` は進まない（Task 2 のテスト）
2. **浅い場所の大物**: ヒラメ・スズキの影が底にめり込まない、釣れる直前以外は水面から出ない（Task 1 のテスト。半分の高さ 22）
3. **位置の種類に無い組み合わせ**: 例えば ぬま の `current`。岸と同じ地形・物になり、例外が出ない（Task 1・3 のテスト）
4. **魚が沖へ戻る**: 暴れて `depth` が増えても、位置と画面が飛ばずに続く（Task 1 のテスト）
5. **部品の PNG が無い**: 色だけの背景で最後まで釣れる（Task 3 でブラウザで 1 枚外して確かめる）

---

### Task 1: 地形のデータと、位置を求める関数

**Files:**
- Create: `src/data/shores.ts`、`src/world/shore.ts`
- Test: `src/world/shore.test.ts`

**Interfaces:**
- Produces:

```ts
// src/data/shores.ts
export type Shore = {
  surfaceY: number;            // 水面の画面の y
  waterlineX: number;          // 水ぎわの x（深さ 0）
  distance: number;            // 釣れる所から始まりまで
  width: number;               // 世界の幅
  rise: number;                // depth がこの値より小さい間に、底から水面へ上がる
  floor: [x: number, depth: number][]; // 水面からの深さ。負は陸
  channel?: [from: number, to: number]; // ひがたの水の通り道
  water: string[];             // 水の色。上から下へ
};
export const SHORES: Record<AreaId, Shore>;

// src/world/shore.ts
export const CATCH_X = 170;
export const ANGLER_X = 42;
export const FISH_SCREEN_X = 215;
export const BIG_HALF = 22;    // 大物の影の高さの半分
export const SMALL_HALF = 16;
export function usedSpot(area: AreaId, spot: SpotKind): SpotKind;   // その場所で使わない種類は 'shore'
export function waterDepth(area: AreaId, spot: SpotKind, x: number): number;
export function floorY(area: AreaId, spot: SpotKind, x: number): number; // surfaceY + waterDepth
export function fishPos(area: AreaId, spot: SpotKind, depth: number, half: number): Vec2;
export function cameraX(area: AreaId, fishX: number): number;
export function steepness(area: AreaId): number;
```

- [ ] **Step 1: データを書く**

次の数字は、下のテストを全部満たすことを試し計算で確かめてある。`water` は 3〜4 色で、今の `drawReelBackground` の色を出発点にする。

| 場所 | surfaceY | waterlineX | distance | width | rise | floor |
|---|---|---|---|---|---|---|
| pond | 236 | 82 | 540 | 980 | 0.35 | [0,-14] [58,-10] [82,0] [170,46] [300,92] [460,136] [620,168] [710,180] [980,186] |
| brook | 250 | 90 | 540 | 980 | 0.35 | [0,-16] [60,-8] [90,0] [170,40] [290,76] [380,70] [470,92] [600,132] [710,150] [850,146] [980,120] |
| stream | 200 | 80 | 406 | 846 | 1 | [0,-28] [62,-26] [80,0] [92,62] [106,108] [170,124] [280,130] [300,158] [430,166] [450,184] [576,190] [700,188] [846,170] |
| beach | 290 | 66 | 810 | 1260 | 0.35 | [0,-14] [40,-7] [66,0] [170,36] [280,50] [380,60] [480,52] [560,50] [680,64] [980,90] [1260,102] |
| tideflat | 306 | 66 | 540 | 980 | 0.35 | [0,-7] [66,0] [170,36] [300,46] [450,48] [550,50] [650,78] [710,86] [790,85] [880,54] [980,52]、channel [550,880] |
| rocky | 150 | 82 | 540 | 980 | 1 | [0,-12] [70,-9] [82,0] [90,104] [128,116] [138,196] [240,214] [330,204] [430,236] [560,228] [710,270] [860,256] [980,272] |

- [ ] **Step 2: 失敗するテストを書く**

`AREAS_SPOTS` は `fish.json` の `weights` から作る（18 通りになることも確かめる）。下の「全部」は 18 通りを指す。

```ts
test('急な順は いそ > けいりゅう > ぬま > かわ > すなはま > ひがた', () => {
  const s = (['rocky', 'stream', 'pond', 'brook', 'beach', 'tideflat'] as const).map(steepness);
  for (let i = 1; i < s.length; i++) expect(s[i - 1]!).toBeGreaterThan(s[i]!);
});
// 水ぎわから始まりまでの 1px ごとの深さの増え方
test('ぬま・かわ・すなはま・ひがた に崖が無い', /* 全部の位置の種類で、増え方の最大 < 1 */);
test('いそ・けいりゅう の足もとは崖', /* 水ぎわから 40px の間に、増え方 >= 2 の所がある */);
test('魚は底にめり込まない', /* 全部 × depth 0〜1.25（0.005 刻み）: y + 22 <= floorY(x) */);
test('釣れる手前のほかは水面の下', /* depth > 0.36: y - 22 >= surfaceY。それ以外: y - 22 >= surfaceY - 12 */);
test('糸が底の下を通らない', /* 竿の先 (125, surfaceY - 85) から頭 (x - 40, y) の線。x 126 から 4 刻みで線の y <= floorY */);
test('depth が増えると x も増え、少しの変化で飛ばない', /* 0.005 で x・y の変化が 8 未満 */);
test('釣れるとき画面は左端', () => expect(cameraX('beach', CATCH_X)).toBe(0));
test('画面は世界の外に出ない・2 の倍数・魚は画面の中', /* 全部 × depth 0〜1.25: 0 <= cam <= width - 270、cam % 2 === 0、170 <= x - cam <= 227 */);
test('使わない位置の種類は岸と同じ', () => expect(waterDepth('pond', 'current', 700)).toBe(waterDepth('pond', 'shore', 700)));
test('魚の影と水の明るさの差', /* water の全色の L* >= 影 #10202c の L* + 22。糸の 3 色とも、water の全色と dE(CIE76) >= 25 */);
```

- [ ] **Step 3: 落ちることを確かめる** — Run: `npx vitest run src/world/shore.test.ts` / Expected: FAIL（`./shore` が無い）

- [ ] **Step 4: 実装する**

テストだけでは決まらない式:
- `waterDepth`: `floor` の折れ線の補間。`deep` のときだけ、始まりの x から ±60 は 30 深く、その外側 180 で 0 に戻る坂を足す
- `fishPos`: `x = CATCH_X + distance × depth`。`k = min(1, depth / rise)`、`y = surfaceY + 12 + k × (waterDepth − half − 14)`。それが底に当たるときは `floorY − half` に抑える
- `cameraX`: `clamp(fishX − 215, 0, width − 270)` を 2 の倍数に切り下げる
- `steepness`: 水ぎわから始まりまでの（`channel` を除く、`shore` での）最大の深さ ÷ その長さ

- [ ] **Step 5: 通ることを確かめる** — Run: `npx vitest run src/world/shore.test.ts` / Expected: PASS。色で落ちたら `water` の色を直す（下限の値は下げない）

- [ ] **Step 6: コミット** — `git commit -m "feat: 釣る画面の 6 か所の地形と、魚と画面の位置の計算を足す"`（この計画と設計書の修正も一緒に入れる）

---

### Task 2: 魚を追うスクロール（色だけの背景）

**Files:**
- Create: `src/scenes/reel-intro.ts`、`src/render/reel-bg.ts`
- Modify: `src/scenes/reel.ts`、`src/scenes/walk.ts`、`src/main.ts`、`src/render/placeholder.ts`（`drawReelBackground` を消す）
- Test: `src/scenes/reel-intro.test.ts`、`src/scenes/reel.test.ts`

**Interfaces:**
- Consumes: Task 1 の全部
- Produces:

```ts
// src/scenes/reel-intro.ts
export const INTRO_TIME = 1; // 秒
export function introCamera(t: number, target: number): number; // 0 から target へ。なめらかに始まり終わる。2 の倍数
// src/scenes/reel.ts
export type ReelArg = { fish: Fish; spot: SpotKind };
export function createReelScene(ctx: GameContext, arg: ReelArg): Scene;
// src/render/reel-bg.ts
export function drawReelBg(p: CanvasRenderingContext2D, area: AreaId, spot: SpotKind, camX: number, t: number): void;
```

- [ ] **Step 1: 失敗するテストを書く**

`reel.test.ts` は、偽の `ctx`（`go` と `persist` を記録、`rng: () => 0.5`）で場面を動かす。糸が切れるまでの時間を、`stepReel` を直に回した時間と比べる。

```ts
test('introCamera は 0 で 0、1 秒以上で target、途中は減らない', ...);
test('始まりの 1 秒は釣りが進まない', /* 押したまま釣れるまでの時間 = 直に回した時間 + INTRO_TIME（誤差 0.05 秒） */);
test('始まりの間に押して離したら、着いても巻かない', /* そのあと 20 秒進めても go が呼ばれない */);
```

- [ ] **Step 2: 落ちることを確かめる** — Run: `npx vitest run src/scenes` / Expected: FAIL

- [ ] **Step 3: 実装する**
  - `walk.ts` は抽選に使った `spot` を覚え、`ctx.go('reel', { fish, spot })` で渡す。`main.ts` も `ReelArg` で受ける
  - `reel.ts`: 魚は `fishPos`（`half` は大物 22・ほか 16）に今の揺れを足し、揺れた後の x で底に当たらないよう抑える。描くものは全部 `− camX` する。主人公と竿の足もとは `floorY(area, spot, ANGLER_X)`、竿の先は x=125・水面の 85 上（しなりは今の式）
  - 画面の外でも糸は竿の先から引く（左端で切れて見える）
  - 切れたら画面を止め、魚は沖へ毎秒 220 で消える
  - `drawReelBg` は、空 → 水（深さで段に分け、境目は 2px の市松でつなぐ）→ 折れ線の下を材質の 1 色 → 水ぎわのきらめき、の順に、2px 単位の列で塗る

- [ ] **Step 4: 確かめる** — Run: `npm test && npm run build` / Expected: 全部 PASS、型の間違い無し

- [ ] **Step 5: ブラウザで見る** — 6 か所を「始まり・途中（depth 0.5）・釣れる手前（0.05）」の 18 枚で撮る。設計書 5 章の「岸と底の形」と見比べ、合わなければ `shores.ts` を直す（テストは通したまま）。釣れる手前で主人公と竿が見えること、始まりで糸が左の外へ続くことを確かめる

ブラウザは `~/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome`（`--no-sandbox`）を `playwright-core`（`/home/ubuntu/workspace/mml-fm-audio/node_modules`）で動かす。開発サーバのページから `src/scenes/reel.ts` を `import` し、偽の `ctx` で描けば 6 か所を直に撮れる。

- [ ] **Step 6: コミット** — `git commit -m "feat: 釣る画面を横に長い水辺にし、画面が魚を追うようにする"`

---

### Task 3: forge の `scene` 型と、部品を並べる仕組み

**Files:**
- Modify: `pixel-asset-forge/tools/palette.py`（`TYPES` に `scene`）、`pixel-asset-forge/tests/test_palette.py`、`pixel-asset-forge/UPSTREAM.md`、`src/main.ts`、`src/render/reel-bg.ts`
- Create: `pixel-asset-forge/types/scene/SPEC.md`、`pixel-asset-forge/palette/uses/scene.json`、`reel-sprites.json`、`src/data/shore-decor.ts`、`src/render/reel-sprites.ts`
- Test: `src/data/shore-decor.test.ts`

**Interfaces:**
- Consumes: `waterDepth`・`usedSpot`・`SHORES`
- Produces:

```ts
// src/data/shore-decor.ts
export type PartKind = 'plant' | 'rock' | 'small' | 'land' | 'fall';
export type Part = { kind: PartKind; sway?: boolean; depth?: [min: number, max: number] }; // depth は生えてよい水の深さ
export const PARTS: Record<string, Part>;                  // 名前は PNG の名前と同じ
export type Placed = { part: string; x: number; at: 'floor' | 'surface' | 'land' };
export function decorFor(area: AreaId, spot: SpotKind): Placed[];
export const MATERIALS: Record<AreaId, { top: string; body: string; land: string; color: string }>; // 底の表面・中身・岸の上の PNG と、代わりの色
export const FAR: Record<AreaId, string>;                  // 遠くの景色の PNG
// src/render/reel-sprites.ts
export function reelSprite(name: string): HTMLImageElement | null;
export async function loadReelSprites(): Promise<void>;    // tile-sprites.ts と同じ形
```

- [ ] **Step 1: 失敗するテストを書く**（`palette.py` は「`uses/scene.json` を読める」、`shore-decor.test.ts` は次）

```ts
test('草は決めた深さに生えている', /* 全部の組み合わせで waterDepth が part.depth の範囲 */);
test('ぬまは岸から アシ → 葉の浮く草 → 水の中の草', /* それぞれの x の平均がこの順 */);
test('すなはまに草と岩が無い・けいりゅうに草が無い', ...);
test('草の位置は草が、岩の位置は岩が増える', /* 始まりの x ± 135 の中の数が shore の 2 倍以上 */);
test('等間隔に並べない', /* 同じ部品が 3 つ続けて同じ間隔にならない */);
test('使わない位置の種類は岸と同じ', () => expect(decorFor('pond', 'current')).toEqual(decorFor('pond', 'shore')));
```

- [ ] **Step 2: 落ちることを確かめる** — Run: `npx vitest run src/data/shore-decor.test.ts` と `cd pixel-asset-forge && .venv/bin/python -m unittest tests.test_palette -v` / Expected: どちらも FAIL

- [ ] **Step 3: 実装する**
  - 草の深さ: `reed` 0〜45、`floating_leaf` 45〜92、`pond_weed` 92〜220、`river_weed` 40〜160、`eelgrass` 40〜100、`kelp` 60〜310
  - 置き場所は決めた x の並びで書く（乱数を使わない）。始まりの x ± 135 は位置の種類ごとの並びに替える。6 か所ぶん書く
  - 描く順: 空 → 遠くの景色（画面の 0.2 倍の速さで流す）→ 水 → 流れの筋（`current` だけ）→ 底 → 物 → 水面。魚・糸・主人公はその後で、物を魚の手前に描かない
  - 底は、`top` と `body` の絵（横 16・継ぎ目なし）を 2 倍で、2px の列ごとに折れ線の高さに合わせて貼る。`sway` の草は、根元を止めて上半分を 1 ドットずつ左右に動かす。流れの中の草は岸の側へなびかせる
- `types/scene/SPEC.md` に書く決まり: 大きさは自由（幅・高さとも 64 まで、遠くの景色は幅 135）、透明を使う、光は左上、1 倍で描きゲームが 2 倍で出す、`top`・`body`・遠くの景色は横に継ぎ目なし、色はタイルと同じ色見本を使い用途の色の名前は `scene_*`

- [ ] **Step 4: 確かめる** — Run: `npm test && npm run build` と `cd pixel-asset-forge && .venv/bin/python -m unittest && .venv/bin/python tools/validate.py` / Expected: 全部 PASS。PNG がまだ無いので、画面は Task 2 と同じ色だけの背景で最後まで釣れる（ブラウザで 1 回釣って確かめる）

- [ ] **Step 5: コミット** — `git commit -m "feat: 釣る画面の部品の型 scene と、場所ごとの並べ方を足す"`

---

### Task 4: ぬま の絵を仕上げて見せる

**Files:**
- Create: `pixel-asset-forge/assets/scene/*.txt`、`assets/reel/*.png`（書き出し）
- Modify: `pixel-asset-forge/palette/uses/scene.json`（要れば `swatches.json`）、`reel-sprites.json`

- [ ] **Step 1: 部品を描く** — 底の泥（`top`・`body`）、岸の草地、アシ、葉の浮く草、水の中の草 2 種、沈んだ枝、小石、低い林の遠景。アシは水面の上まで伸びる。色を足すなら先に `probe_colors.py` で、影 `#10202c` と水の色に対して測る

- [ ] **Step 2: 検査と書き出し**

```bash
cd pixel-asset-forge && .venv/bin/python tools/validate.py && .venv/bin/python tools/check_colors.py assets/scene
mkdir -p ../assets/reel && .venv/bin/python tools/export.py ../reel-sprites.json ../assets/reel
```

Expected: どちらも失敗 0、`assets/reel/` に PNG が出る

- [ ] **Step 3: 自分で見比べて直す** — 岸・草・深い の 3 種 × 始まり・途中・釣れる手前の 9 枚を撮り、設計書 5 章の ぬま の行と 2 章の「失敗とみなすこと」を 1 つずつ確かめる。あわせて、主人公・魚（コイと仮の絵の魚）と並べて、細かさと明るさが浮いていないか、繰り返しが目立たないかを見る。合わない点を直し、撮り直す。直した点は `decisions.md` に書く

- [ ] **Step 4: コミット** — `git commit -m "feat: 釣る画面の ぬま を本番の絵にする"`

- [ ] **Step 5: 依頼者に見せて止まる** — Artifact に、押して巻ける ぬま の画面（位置の種類 3 つを切り替え）と、釣れる手前の絵を載せる。PNG を埋め込んだ 1 枚の HTML を、リポジトリの外の作業フォルダで組む。報告は、見てほしい点（遠さの感じ・画面の流れる速さ・絵の描き方）と、迷った点だけにする。**OK をもらうまで Task 5 に進まない**

---

### Task 5: 残り 5 か所の絵

**Files:** Task 4 と同じ場所

- [ ] **Step 1: Task 4 の返事を反映する** — 描き方の決まりになる点は `types/scene/SPEC.md` に書く

- [ ] **Step 2: 5 か所の部品を描く** — 1 か所ずつ「描く → 検査と書き出し（Task 4 Step 2）→ 見比べて直す（Task 4 Step 3 と同じ確かめ方）→ コミット」を回す

| 場所 | 部品 |
|---|---|
| かわ | 丸い石の底、砂利の河原、丸い石 3 種、なびく水草、広葉樹と丘の遠景 |
| けいりゅう | 岩の底、岸の大岩、角のある岩 3 種、滝（2 コマ）と泡、山と針葉樹の遠景 |
| すなはま | 波の跡のある砂の底、貝がら 2 種、打ち寄せる波（2 コマ）、岸の松、水平線の遠景 |
| ひがた | 泥まじりの砂の底、巣穴、細長い葉の海の草、岸のアシ、対岸の低い陸の遠景 |
| いそ | 岩の底、水の中の岩 3 種、茶色い海藻 2 種、岩に当たる波（2 コマ）、沖の岩と水平線の遠景 |

岸の地面は歩く画面のタイルと同じ色（すなはまは砂、ひがたは泥、いそは岩場）。滝は けいりゅう の始まりより沖の側に置く

- [ ] **Step 3: 全体を確かめる** — Run: `npm test && npm run build` / Expected: PASS。18 通りを撮り、6 か所を並べて、場所の名前を隠しても見分けられるか、急さの順が見た目でも合っているかを見る。`assets/reel` の PNG を 1 枚外しても最後まで釣れることを確かめ、戻す

---

### Task 6: 正典を直し、最後のレビュー

**Files:** Modify: `README.md`、`CLAUDE.md`、`HANDOVER.md`

- [ ] **Step 1: 文書を直す**
  - README.md: 「今の状態」、「釣り上げる」（画面が魚を追う・始まりの動き・糸の色だけで張りを見せる）、新しい節「釣る画面の背景」（地形のデータ・部品の作り方と書き出し・急さの順）、「構成」の表
  - CLAUDE.md「絵」に、背景は `reel-bg.ts` が描き、地形は `shores.ts` を直してテストを通すことを 1 項目で書く
  - HANDOVER.md: 進捗の欄を今の状態に直す。メモに「後の作業: 魚が主人公から大きく逃げ、画面も沖へ流れる動き。速さ・距離・押している間も逃げるか・難しさを依頼者と決める。位置の計算は `depth` 1.25 まで対応済みだが、`src/game/reel.ts` は `depth` を 1 で止めている」を書く

- [ ] **Step 2: コミット** — `git commit -m "docs: 釣る画面の背景とスクロールを正典に書く"`

- [ ] **Step 3: ブランチ全体をレビューし、指摘を直す** — 小さい指摘も PR の前に直す（絵が変わるものは除く）。直したら `npm test && npm run build` と forge の `unittest`・`validate.py` を通す

- [ ] **Step 4: 依頼者に 6 か所を見せて止まる** — Task 4 のページを 6 か所 × 位置の種類に広げる。報告は、決めた点・迷った点の一覧と、保留にした点。push と PR は依頼者の指示を待つ
