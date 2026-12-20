# マップの形とタイル 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 歩く画面のマップを、川が北から南の海へ流れる形に描き直し、色の四角を forge で作った本番のタイルに替える。

**Architecture:** 地図は今と同じ「1 マス 1 文字」の `world.json`。どのタイルの絵を重ねるかは、純粋な関数 `cellLayers`（`src/render/tile-art.ts`）が隣のマスを見て決める。岸の縁と角は、16×16 の元絵を 8×8 の 4 つに分けて組む。絵は forge の `tile` 型で作り、`export.py` で `assets/tile/` に書き出し、`src/render/tile-sprites.ts` が読む。PNG が無い絵は今の仮の絵で描く（魚と同じ）。

**Tech Stack:** Vite + TypeScript、Canvas2D、Vitest。絵は `pixel-asset-forge/`（Python 3、`.venv/bin/python`）。

**Spec:** `docs/superpowers/specs/2026-12-20-map-and-tiles-design.md`（前提: `docs/superpowers/specs/2026-12-09-big-fish-journey-design.md`）

## Global Constraints

- ブランチは `develop` から作る `feat/map-tiles`。PR は依頼者が頼んだときだけ、向き先は `develop`
- コミットの前に `git branch --show-current` が `feat/map-tiles`、`git config user.name` が `akabee0161` であることを確かめる。Conventional Commits と日本語
- 1 マス 16×16、論理解像度 270×480、`CAST_RANGE` は 5 のまま
- 開く順（ぬま → かわ → けいりゅう → すなはま → ひがた → いそ）・大物・頼まれごと・セーブの形は変えない
- 場所ごとに置く水の種類は、その場所の魚が使う種類だけ: ぬま 深い・岸・草／かわ 流れ・岸・草／けいりゅう 流れ・深い・岩／すなはま 流れ・深い・岸／ひがた 流れ・岸・草／いそ 深い・岩・草
- まだ開いていない場所の水に、開いた場所から投げられない
- 画面の文字は、ひらがなとカタカナだけ
- 絵は forge の CLAUDE.md の決まりに従う（色を足す前に `probe_colors.py`、`validate.py` → `check_colors.py` → `tilemap.py` で 3 通り、締めは `--layout` の地図）
- forge を直したら `pixel-asset-forge/UPSTREAM.md` の「forge に戻す候補」に 1 行足す。forge の `tools/` を直したら `.venv/bin/python -m unittest discover -s tests` を通し、検査を足すときは TDD
- **依頼者への確認で止まらず、Task 1〜7 を最後まで一気に進める**（依頼者が決めた、2026-12-20）。絵・パレット・地図の形も実装者が決める。各タスクの「見せるページを作る」は Artifact のページを作るだけで、返事を待たない
- 迷った点・実装者が決めた点は、その場で `.superpowers/sdd/2026-12-20-map-and-tiles/decisions.md`（git 管理外）に 1 行ずつ書き、最後の報告で一覧にする。道具（`validate.py`・`check_colors.py`・テスト）で落ちたら、例外で通さず絵やコードを直す
- この計画のコミットと書き出し（`export.py`）は依頼者が承認済み。push・PR・マージはしない（依頼者が頼んだときだけ）
- 描画コード（Canvas2D）にはユニットテストを書かない。規則（純粋な関数）にテストを書く
- `docs/fish-references.md` は git に入れない
- 秘密の値は読まない・出さない

## Review Focus

1. **古いセーブの位置**: 新しい地図で、保存された主人公の位置が水・木の中・閉じた場所になる → 開始位置から始まる（`startCellFor` が守る。Task 1 にテストを足す）
2. **境目の谷の水**: 開いた場所の岸から 5 マス以内に、まだ開いていない場所の水がある → 投げられない（既存の「開く順に場所を開くと…」のテストが守る。Task 1 で必ず通す）
3. **場所の開いた時点での大物のマス**: その場所までしか開いていないときに `bigSpot` へ投げられない → 大物が釣れず先へ進めない（M9。Task 1 にテストを足す）
4. **地図の端・1 マスだけの水・角が斜めにだけ接する水**: 縁の選び方が範囲の外を読んで壊れる、または絵が欠ける → 範囲の外は陸として扱い、どの組み合わせでも 4 つの 8×8 が決まる（Task 3 のテスト）
5. **絵の読み込みに失敗**: PNG が 1 枚でも読めない → そのマスは仮の絵で描き、止まらない（Task 5 の `cellLayers` の結果に仮の絵の代わりを用意し、ブラウザで 1 枚消して確かめる）

---

### Task 1: 新しい地図の形（仮の絵のまま）

**Files:**
- Modify: `src/data/world.json`（描き直す）
- Modify: `src/world/map.ts`（`TERRAIN` に文字を足す・`START_POS`）
- Modify: `src/data/areas.ts`（`bigSpot`・`requester` の座標）
- Modify: `src/render/placeholder.ts`（足した文字の仮の色だけ）
- Test: `src/world/map.test.ts`、`src/scenes/walk-rules.test.ts`

**Interfaces:**
- Produces: 足す地形の文字（下の表）。Task 3・4 はこの文字で絵を選ぶ

| 文字 | kind | 意味 | 歩ける |
|---|---|---|---|
| `P` | block | 針葉樹（けいりゅう） | いいえ |
| `Y` | block | 陸の葦（ぬまの岸） | いいえ |
| `C` | block | 崖（谷の両側） | いいえ |
| `m` | ground | 干潟の泥 | はい |
| `k` | ground | 磯の岩場 | はい |
| `X` | block | 今は通れない出口（船着き場か山道の入口） | いいえ |

`m`・`k` は `kind: 'ground'` のまま（歩ける規則を変えない）。絵の描き分けは `glyph` で行う。今の文字の意味は変えない。

橋 `=` と門 `g` は、どれも川か水路を渡る所に置く（北と南、または西と東の両側が水）。

- [ ] **Step 1: ブランチを作る**

Run: `git switch -c feat/map-tiles develop`
Expected: `Switched to a new branch 'feat/map-tiles'`

設計書とこの計画（作業ツリーにあり未コミット）を最初にコミットする。`docs/fish-references.md` は入れない。

```bash
git add docs/superpowers/specs/2026-12-20-map-and-tiles-design.md docs/superpowers/plans/2026-12-20-map-and-tiles.md
git commit -m "docs: マップの形とタイルの設計書と実装計画"
```

- [ ] **Step 2: テストを足す（失敗を確かめる）**

`src/world/map.test.ts` の「本物の world.json」に足す。

```ts
test('場所が開いた時点で、その場所の bigSpot に投げられる（M9）', () => {
  for (let i = 0; i < AREA_ORDER.length; i++) {
    const caught = Object.fromEntries(AREA_ORDER.slice(0, i).map((id) => [bigFishOf(id).id, 1]));
    const area = AREA_ORDER[i]!;
    expect(findCastSpot(world, START_POS, AREAS[area].bigSpot, caught)?.kind, area).toBe('cast');
  }
});

test('場所の水には、その場所の魚が使わない種類の水が無い', () => {
  for (const area of AREA_ORDER) {
    const wanted = new Set<SpotKind>();
    for (const f of FISH.filter((x) => x.area === area)) {
      for (const [k, w] of Object.entries(f.weights)) if ((w ?? 0) > 0) wanted.add(k as SpotKind);
    }
    for (const c of waterOf(area)) {
      const spot = (world.tile(c.x, c.y) as { spot: SpotKind }).spot;
      expect(wanted.has(spot), `${area} の ${c.x},${c.y} に使われない ${spot}`).toBe(true);
    }
  }
});

test('橋と門は、北と南か西と東の両側が水', () => {
  const water = (x: number, y: number) => world.tile(x, y)?.kind === 'water';
  for (const c of allCells().filter((c) => ['=', 'g'].includes(world.glyph(c.x, c.y)))) {
    const ns = water(c.x, c.y - 1) && water(c.x, c.y + 1);
    const we = water(c.x - 1, c.y) && water(c.x + 1, c.y);
    expect(ns || we, `${c.x},${c.y}`).toBe(true);
  }
});

test('出口 X があり、地図の端から 2 マス以内にある', () => {
  const xs = allCells().filter((c) => world.glyph(c.x, c.y) === 'X');
  expect(xs.length).toBeGreaterThanOrEqual(1);
  for (const c of xs) {
    const d = Math.min(c.x, c.y, world.width - 1 - c.x, world.height - 1 - c.y);
    expect(d).toBeLessThanOrEqual(2);
  }
});
```

`src/world/map.test.ts` の `loadWorld` の小さな地図のテストに、`P Y C m k X` が読めて、`m`・`k` が歩け、`P Y C X` が歩けないことを足す。

`src/scenes/walk-rules.test.ts` に、今の地図（develop の `world.json`）で保存されうる位置（例: 今の `START_POS` の `{ x: 30, y: 76 }`、今のかわの頼む人 `{ x: 17, y: 47 }` をかわまで開いた状態で）を渡しても、`startCellFor` が歩けて開始位置から行けるマスを返すことを足す（新しい地図で水や木になっても開始位置に戻る）。

Run: `npx vitest run src/world/map.test.ts src/scenes/walk-rules.test.ts`
Expected: 足したテストが FAIL（知らない文字・出口が無い など）

- [ ] **Step 3: `TERRAIN` に文字を足し、仮の色を `placeholder.ts` に足す**

仮の色は、今の仮の絵の考え方（色の四角と簡単な形）で、ほかの文字と見分けられればよい。

- [ ] **Step 4: `world.json` を描き直す**

設計書 4 章のとおり。横 48 マス、縦は描いてみて決める。北から けいりゅう（細い川・岩・早瀬・滝つぼ）→ 谷 → かわ（幅の広い川・浅瀬・水草）→ 谷 → ぬま（川が広がった沼。まん中が深い・岸に水草と葦。流れの水を置かない）→ 谷 → 海岸（西から すなはま・ひがた（河口）・いそ）。境目の谷の水は、開いた場所の歩けるマスから 5 マスより遠くする（崖 `C` と林で離す）。門は谷を渡る道に置く。出口 `X` を地図の端に 1 つ。

手で 120 行を書かず、scratchpad に地図を組み立てる小さなスクリプトを書いて出力してよい（スクリプトはリポジトリに入れない）。

- [ ] **Step 5: `areas.ts` の座標と `START_POS` を新しい地図に合わせる**

`bigSpot` は各場所の「大物がいそう」な水（ぬまのまん中の深いところ、けいりゅうの滝つぼ など）。`requester` は歩けるマスで、その場所の中。`START_POS` は ぬま のそば。

- [ ] **Step 6: テストを通す**

Run: `npm test`
Expected: 全部 PASS

- [ ] **Step 7: 見せるページを作る（待たない）**

地図全体を今の仮の絵で 1 枚に描いた PNG（ヘッドレス Chromium で `drawTile` を全マスに呼ぶ）を、場所の名前・門・出口・`bigSpot`・頼む人・開始位置の印を付けて Artifact のページにする。今の地図と並べる。自分で設計書 4 章と照らし、合わない所があれば Step 4 へ戻る。

- [ ] **Step 8: コミット**

```bash
git add src/data/world.json src/world/map.ts src/data/areas.ts src/render/placeholder.ts src/world/map.test.ts src/scenes/walk-rules.test.ts
git commit -m "feat: マップを川が海へ流れる形に描き直す（仮の絵）"
```

---

### Task 2: 足す色（パレット）

**Files:**
- Modify: `pixel-asset-forge/palette/swatches.json`、`pixel-asset-forge/palette/uses/tile.json`
- Modify: `pixel-asset-forge/UPSTREAM.md`

**Interfaces:**
- Produces: タイルの用途の色の名前（`palette/uses/tile.json` のキー）。Task 4 のグリッドの `# map:` で使う。少なくとも次の用途を持つ: 淡水の水 5 種（岸・深い・草・岩・流れ）、海水の水 5 種、水の明暗、砂・泥・磯の岩（各 明・中・暗）、葦、崖

- [ ] **Step 1: 隣り合わせる予定の組を書き出す**

水の種類どうし（淡水の 5 種の総当たり、海水の 5 種の総当たり）、水と岸の陸（草・砂・泥・岩）、葦と草、崖と草。

- [ ] **Step 2: 候補の色を測る**

各組を `.venv/bin/python tools/probe_colors.py --candidate '<色>' --against <相手の用途>` で測り、`has_lightness_edge` か ΔE のどちらかを超える色を選ぶ。**水の 5 種は、仮の絵と同じく色だけでも見分けられる**ことを条件にする（設計書 2 章「失敗とみなすこと」）。

- [ ] **Step 3: 見せるページを作る（待たない）**

足す色の見本（名前・用途・隣の色と並べた帯）を Artifact のページにする。

- [ ] **Step 4: 色を足し、検査を通す**

Run: `.venv/bin/python tools/validate.py && .venv/bin/python tools/check_colors.py`
Expected: どちらも終了コード 0

`UPSTREAM.md` の「forge に戻す候補」に「タイルの水・海岸の色（big-fish-journey）」を 1 行足す。

- [ ] **Step 5: コミット**

```bash
git add pixel-asset-forge/palette pixel-asset-forge/UPSTREAM.md
git commit -m "feat: 水と海岸のタイルの色を足す"
```

---

### Task 3: どの絵を重ねるかの規則（`cellLayers`）

**Files:**
- Create: `src/render/tile-art.ts`
- Test: `src/render/tile-art.test.ts`

**Interfaces:**
- Consumes: `WorldMap`（`src/world/map.ts`）、Task 1 の地形の文字
- Produces:

```ts
/** 8×8 の 4 つの位置 */
export type Quarter = 'nw' | 'ne' | 'sw' | 'se';
/** 岸の 8×8 の形。open=水だけ、h=北か南が陸、v=西か東が陸、outer=2 辺が陸、inner=斜めだけが陸 */
export type ShoreShape = 'open' | 'h' | 'v' | 'outer' | 'inner';
/** 1 枚の 16×16 の絵の名前。quarter があれば、その 8×8 だけを同じ位置に描く */
export type Layer = { art: string; quarter?: Quarter };

export function shoreShape(quarter: Quarter, isLand: (dx: number, dy: number) => boolean): ShoreShape;
export function cellLayers(map: WorldMap, x: number, y: number, gateOpen: boolean): Layer[];
```

絵の名前（Task 4 が作るグリッドのファイル名と同じ）:
- 水: `water_<spot>_<fresh|salt>`（例 `water_deep_fresh`）
- 岸: `shore_<land>_<h|v|outer|inner>`。`land` は水のマスの場所で決める（淡水 3 か所と村は `grass`、すなはま `sand`、ひがた `mud`、いそ `rock`）。岸の絵は透明の所があり、水の上に重ねる
- 陸: `.`→`plain`、`s`→`sand`、`m`→`mud`、`k`→`rock_shore`、`T`→`tree`、`P`→`pine`、`Y`→`reeds`、`R`→`rock`、`H`→`village`、`C`→`cliff`、`X`→`exit`
- 橋 `=` と開いた門: 水の絵 `water_shore_<fresh|salt>` の上に `bridge`。閉じた門: 同じ水の上に `bridge_broken`。淡水か海水かは、上下左右の水のマスのうち最初に見つかったもの（北・南・西・東の順）の場所で決める

- [ ] **Step 1: テストを書く**

```ts
describe('shoreShape', () => {
  const land = (...cells: [number, number][]) => (dx: number, dy: number) => cells.some(([x, y]) => x === dx && y === dy);
  test('まわりが全部水なら open', () => expect(shoreShape('nw', land())).toBe('open'));
  test('nw: 北が陸なら h、西が陸なら v、両方なら outer', () => {
    expect(shoreShape('nw', land([0, -1]))).toBe('h');
    expect(shoreShape('nw', land([-1, 0]))).toBe('v');
    expect(shoreShape('nw', land([0, -1], [-1, 0]))).toBe('outer');
  });
  test('nw: 斜め（北西）だけが陸なら inner', () => expect(shoreShape('nw', land([-1, -1]))).toBe('inner'));
  test('se は南と東と南東を見る', () => {
    expect(shoreShape('se', land([0, 1]))).toBe('h');
    expect(shoreShape('se', land([1, 0]))).toBe('v');
    expect(shoreShape('se', land([1, 1]))).toBe('inner');
    expect(shoreShape('se', land([0, -1]))).toBe('open');
  });
});

describe('cellLayers', () => {
  // 小さな地図を loadWorld で作る（terrain と areas）
  test('まわりが水の深い水は、水の絵 1 枚だけ', () => { /* [{ art: 'water_deep_fresh' }] */ });
  test('北が草の岸の水は、水の上に nw・ne が h の岸の絵', () => { /* 水 + shore_grass_h の nw・ne + shore_grass_open は描かない */ });
  test('地図の端は陸として扱う（左上の角の水は nw が outer）', () => { /* 範囲の外を読んでも例外にならない */ });
  test('1 マスだけの水は 4 つとも outer', () => {});
  test('ひがたの水の岸は mud、いその水の岸は rock', () => {});
  test('閉じた門は bridge_broken、開いた門と橋は bridge', () => {});
  test('陸の文字はそれぞれの絵 1 枚（P は pine、m は mud …）', () => {});
});
```

`open` の 8×8 には岸の絵を重ねない（水だけ）。橋と門のマスは、岸を判定するとき水として扱う（川の途中で岸が切れない）。

Run: `npx vitest run src/render/tile-art.test.ts`
Expected: FAIL（`tile-art` が無い）

- [ ] **Step 2: `shoreShape` と `cellLayers` を書く**

「陸」は水・橋・門のどれでもないマスと、範囲の外。

- [ ] **Step 3: テストを通す**

Run: `npx vitest run src/render/tile-art.test.ts && npm test`
Expected: PASS

- [ ] **Step 4: コミット**

```bash
git add src/render/tile-art.ts src/render/tile-art.test.ts
git commit -m "feat: マスに重ねるタイルの絵を隣のマスから選ぶ"
```

---

### Task 4: タイルの絵（forge）

**Files:**
- Create: `pixel-asset-forge/assets/tile/<Task 3 の名前>.txt`（新しいものだけ）
- Modify: 使い回す草原のタイル（`plain` `tree` `pine` `rock` `village`）は、色が合わないときだけ直す
- Create: `pixel-asset-forge/layouts/big_fish.txt`（作った全点を置いた地図）
- Modify: `pixel-asset-forge/types/tile/SPEC.md`（下の「岸の絵」の決まり）、`pixel-asset-forge/UPSTREAM.md`

**Interfaces:**
- Consumes: Task 2 の用途の色、Task 3 の絵の名前
- Produces: Task 3 の名前どおりのグリッド（16×16）

岸の絵の決まり（`types/tile/SPEC.md` に足す）:
- 岸 `shore_*` は**水の上に重ねる絵**で、水の所は透明（`# bg` を使う）。草原のタイルの「背景を使わない」の例外
- 1 枚の 16×16 を 8×8 の 4 つに分けて使う。`h` は上半分が北の岸・下半分が南の岸、`v` は左半分が西の岸・右半分が東の岸、`outer` は 4 つの角が陸（まん中が水の丸）、`inner` は 4 つの角に小さな陸の先
- 隣の `shore_*` の 8×8 と継ぎ目なくつながる。光は左上

- [ ] **Step 1: 水 10 枚を描く**

`water_<spot>_<fresh|salt>`。継ぎ目なし・格子に見えない。種類の見分けは、色に加えて形でも付ける（草＝水草の葉、岩＝水の中の岩、流れ＝流れの筋、深い＝暗い、岸＝明るい浅瀬）。

- [ ] **Step 2: 岸 16 枚を描く**

`shore_<grass|sand|mud|rock>_<h|v|outer|inner>`。

- [ ] **Step 3: 陸・物を描く**

`sand` `mud` `rock_shore` `reeds` `cliff` `bridge` `bridge_broken` `exit`。草原のタイルにあるもの（`plain` `tree` `pine` `rock` `village`）は使い回す。

- [ ] **Step 4: 検査を通す**

Run: `.venv/bin/python tools/validate.py && .venv/bin/python tools/check_colors.py && .venv/bin/python tools/tilemap.py --unplaced`
Expected: 終了コード 0（`--unplaced` は `layouts/big_fish.txt` に全点を置いてから）

- [ ] **Step 5: `tilemap.py` で 3 通り見る**

1. `--repeat <水>` で継ぎ目　2. `--repeat <水>` で格子に見えないか　3. `--layout layouts/big_fish.txt` で別の物に見えないか。岸は 8×8 を組んだ絵でしか確かめられないので、`layouts/big_fish.txt` の代わりに、Task 3 の規則で組んだ海岸と川の一部を scratchpad のスクリプトで PNG にして見る。

- [ ] **Step 6: 見せるページを作る（待たない）**

1 枚ずつの拡大と、組んだ絵（川・ぬま・海岸の 3 場面）を Artifact のページにする。自分で、水の 5 種が等倍で見分けられるか・格子に見えないか・別の物に見えないかを見て、だめなら Step 1〜3 へ戻る。

- [ ] **Step 7: `SPEC.md` と `UPSTREAM.md` を直してコミット**

`UPSTREAM.md` に「水・岸（重ねる絵）・海岸のタイルと、tile の `# bg` の例外（big-fish-journey）」を 1 行足す。

```bash
git add pixel-asset-forge/assets/tile pixel-asset-forge/layouts/big_fish.txt pixel-asset-forge/types/tile/SPEC.md pixel-asset-forge/UPSTREAM.md
git commit -m "feat: 水・岸・海岸のタイルを描く"
```

---

### Task 5: ゲームに入れる

**Files:**
- Create: `tile-sprites.json`（書き出しの対応表。`"tile/<名前>.png": "<名前>.png"`）
- Create: `assets/tile/*.png`（`export.py` の生成物）
- Create: `src/render/tile-sprites.ts`
- Modify: `src/render/placeholder.ts`（`drawMapCell` を足す）、`src/scenes/walk.ts`（`drawTile` の代わりに `drawMapCell`）、`src/main.ts`（読み込み）

**Interfaces:**
- Consumes: Task 3 の `cellLayers`・`Layer`、Task 4 の絵
- Produces:

```ts
// src/render/tile-sprites.ts
export function loadTileSprites(): Promise<void>;          // 読めない絵は飛ばす。魚と同じく LOAD_TIMEOUT_MS で打ち切る
export function tileSprite(name: string): CanvasImageSource | null;

// src/render/placeholder.ts
/** マス 1 つを描く。cellLayers の絵が 1 枚でも無ければ、今の drawTile（仮の絵）で描く */
export function drawMapCell(ctx: CanvasRenderingContext2D, map: WorldMap, x: number, y: number, gateOpen: boolean, sx: number, sy: number): void;
```

- [ ] **Step 1: 書き出す**

Run: `cd pixel-asset-forge && .venv/bin/python tools/export.py ../tile-sprites.json ../assets/tile`
Expected: 対応表の全部が `assets/tile/` にコピーされる

- [ ] **Step 2: `tile-sprites.ts` を書く**

`src/render/fish-sprites.ts` の読み込み（`import.meta.glob('/assets/tile/*.png', …)`・`spriteNameFromUrl`）と同じ形。`main.ts` は `Promise.all([loadFishSprites(), loadTileSprites()])` のあとでタイトルへ進む。

- [ ] **Step 3: `drawMapCell` を書き、`walk.ts` から呼ぶ**

`quarter` のある絵は `drawImage(img, qx, qy, 8, 8, sx + qx, sy + qy, 8, 8)`（`nw`=0,0 `ne`=8,0 `sw`=0,8 `se`=8,8）。`walk.ts` の門の分岐（開いた門を橋で描く）は `gateOpen` に移す。

- [ ] **Step 4: 確かめる**

Run: `npm test && npm run build`
Expected: PASS・ビルド成功

ヘッドレス Chromium で 6 か所の歩く画面を撮る（`deviceScaleFactor: 1`）。`assets/tile/` から 1 枚を一時的に外して、そのマスが仮の絵で描かれ止まらないことも確かめる（確かめたら戻す）。

- [ ] **Step 5: 見せるページを作る（待たない）**

6 か所の歩く画面を Artifact のページにする。

- [ ] **Step 6: コミット**

```bash
git add tile-sprites.json assets/tile src/render/tile-sprites.ts src/render/placeholder.ts src/scenes/walk.ts src/main.ts
git commit -m "feat: 歩く画面のマップを本番のタイルで描く"
```

---

### Task 6: 「直った橋」は新しい場所が開いたときだけ（M4）

**Files:**
- Modify: `src/game/progress.ts`、`src/scenes/caught.ts`
- Test: `src/game/progress.test.ts`

**Interfaces:**
- Consumes: `createCaughtScene(ctx, fish, firstTime)` の `firstTime`（釣り上げる場面が「釣る前に 0 匹」で渡している）
- Produces: `export function opensNewArea(fish: Fish, firstTime: boolean): boolean` — 大物で、はじめて釣り、開く順で次の場所がある

- [ ] **Step 1: テストを書く**

```ts
describe('opensNewArea', () => {
  test('ぬまの大物をはじめて釣ると true', () => expect(opensNewArea(bigFishOf('pond'), true)).toBe(true));
  test('2 回目は false', () => expect(opensNewArea(bigFishOf('pond'), false)).toBe(false));
  test('最後の場所（いそ）の大物は false', () => expect(opensNewArea(bigFishOf('rocky'), true)).toBe(false));
  test('大物でない魚は false', () => expect(opensNewArea(regularFishOf('pond')[0]!, true)).toBe(false));
});
```

Run: `npx vitest run src/game/progress.test.ts`
Expected: FAIL

- [ ] **Step 2: `opensNewArea` を書き、`caught.ts` の橋の絵の条件 `fish.big` を `opensNewArea(fish, firstTime)` に替える**

- [ ] **Step 3: テストとビルドを通す**

Run: `npm test && npm run build`
Expected: PASS

- [ ] **Step 4: コミット**

```bash
git add src/game/progress.ts src/game/progress.test.ts src/scenes/caught.ts
git commit -m "fix: 新しい場所が開いたときだけ直った橋の絵を出す"
```

---

### Task 7: 正典を直す

**Files:**
- Modify: `README.md`（「今の状態」のタイルの記述・「場所と開く順」の地図の説明・`world.json` の文字の表に Task 1 の文字・新しい節「タイルの絵」（作り方と書き出しのコマンド）・構成の表に `tile-art.ts`・`tile-sprites.ts`）
- Modify: `CLAUDE.md`（「絵」の「魚・タイル・主人公は `placeholder.ts` だけで描き」を、タイルは `tile-art.ts` が選び `placeholder.ts` の `drawMapCell` が描く、に直す）
- Modify: `HANDOVER.md`（進捗の欄: 工程 1 を完了、工程 2「主人公」を今ここ。メモに、残した M1〜M3・M5〜M11 と保留中の課題の時期は工程 1 の後で決めること）

- [ ] **Step 1: 書く**
- [ ] **Step 2: `npm test && npm run build` が通ることを確かめる**
- [ ] **Step 3: コミット**

```bash
git add README.md CLAUDE.md HANDOVER.md
git commit -m "docs: マップとタイルの作り方を正典に書く"
```

---

### 仕上げ: ブランチ全体のレビューと最後の報告

- [ ] **Step 1: ブランチ全体をレビューする**

新しいサブエージェント 1 体に、`git diff develop...feat/map-tiles` を設計書とこの計画に照らしてレビューさせる。Critical・Important と、Minor のうち絵が変わらないものは直してコミットする。絵が変わる Minor は直さず `decisions.md` に書く。

- [ ] **Step 2: `npm test && npm run build` と forge の `validate.py`・`check_colors.py`・`tilemap.py --unplaced` が通ることを確かめる**

- [ ] **Step 3: 依頼者に最後の報告をする**

日本語で、次をまとめる。
1. できたこと（タスクごとに 1 行）
2. 作った Artifact のページの URL（地図・色・タイル・歩く画面）
3. 実装者が決めた点・迷った点（`decisions.md` の一覧。依頼者に判断が要るものを先に）
4. 走らせた検査とその結果
5. 残したもの（直さなかった Minor など）

push・PR はしない。依頼者が頼んだら、PR は `develop` へ向ける。
