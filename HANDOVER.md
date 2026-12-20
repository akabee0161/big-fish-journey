# big-fish-journey 引き継ぎ

## 進捗
作業: 釣りゲームの企画と初版
工程:
1. 設計（完了）
2. 仕組み（仮の魚と仮の絵）（完了）
3. 魚の表（完了）
4. 本番の絵と声 ← 今ここ
5. 公開
段階: 設計の相談
次にやること:
- 魚の絵の PR（feat/fish-art → develop）のレビューとマージ
- 残りの魚の塗りと動き・ブラックバスの口を、依頼者の監修で進める（別の作業）
- タイル・背景・主人公・頼む人・声の brainstorming
- 最終レビューの Minor（台帳 `.superpowers/sdd/` の `minor (deferred)`）の直す時期を依頼者に聞く

## メモ

- 設計書: `docs/superpowers/specs/2026-12-09-big-fish-journey-design.md`（依頼者が承認済み、2026-12-09）
- 実装計画: 仕組みは `docs/superpowers/plans/2026-12-10-big-fish-journey-mechanics.md`、魚の絵は `docs/superpowers/plans/2026-12-11-fish-art.md`（末尾の「2026-12-19 の改訂 2」が最新の範囲）
- 今の状態・操作・規則は README.md が正典。develop → main は公開の工程で行う
- 台帳は `.superpowers/sdd/`（git 管理外）。外へ出る操作（push・PR・マージ）は依頼されたものだけ行う
- 魚の表は 49 種類（`src/data/fish.json`、出どころは `docs/fish-table.md`）。地図は上から けいりゅう・かわ・ぬま の順
- 魚の本番の絵は、コイ（完了）とブラックバス（口を開く形だけ仮）の 2 種。ほかの 47 種は仮の絵。口を開く動きとほかの魚の動きは、依頼者が直接監修しながら進める（2026-12-19 依頼者）。作り方は README.md「魚の絵」と `pixel-asset-forge/types/fish/SPEC.md`
- 糸の張りの数値（`src/game/reel.ts` の定数）は初期値。遊んで直す。魚の `reelSpeed` は 0.8 以上をテストで固定している。保証するのは「暴れていないとき、押し続けても張りが 1 に届く前に釣れる」まで。暴れている間も押し続けると切れる（コイは 0.8 でも切れうる）
- 設計書の工程の番号（0〜4）と、上の進捗の番号（1〜5）はずれている。名前で読む
