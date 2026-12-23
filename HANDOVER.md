# big-fish-journey 引き継ぎ

## 進捗
作業: オオモノ釣りの旅 本番の絵と声
工程:
1. タイル（完了）
2. 主人公（完了）
3. 釣る画面の背景（完了）
4. 頼む人（完了）
5. 魚の名前の声（完了）
段階: 完了
次にやること:
- プレビューを iPhone で開き、釣れたときに声が鳴るか確かめる
- develop のプレビューで、頼む人の絵・会話の立ち絵・6 か所の釣る画面を実機のスマホで確かめる

## メモ

- 設計書: `docs/superpowers/specs/2026-12-09-big-fish-journey-design.md`（依頼者が承認済み、2026-12-09）
- 実装計画（仕組み）: `docs/superpowers/plans/2026-12-10-big-fish-journey-mechanics.md`
- 今の状態・操作・規則は README.md が正典。計画の Task 1〜12 は PR #1（main）と PR #2（feat/mechanics → develop）でマージ済み。develop のプレビューのワークフローも成功している。develop → main は公開の工程で行う
- 台帳は `.superpowers/sdd/`（git 管理外）。外へ出る操作（push・PR・マージ）は依頼されたものだけ行う
- 仮の絵・仮の魚 26 種類・声なし。次の「魚の表」の工程で `src/data/fish.json` を差し替える（`AREAS` の頼む魚 `wantFishId` も合わせる）
- 糸の張りの数値（`src/game/reel.ts` の定数）は初期値。遊んで直す。魚の `reelSpeed` は 0.8 以上をテストで固定している。保証するのは「暴れていないとき、押し続けても張りが 1 に届く前に釣れる」まで。暴れている間も押し続けると切れる（コイは 0.8 でも切れうる）
- 設計書の工程の番号（0〜4）と、上の進捗の番号（1〜5）はずれている。名前で読む
