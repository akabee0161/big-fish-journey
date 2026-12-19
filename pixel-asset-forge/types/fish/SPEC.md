# fish 型

オオモノ釣りの旅（ゲーム）の魚の単体アセット。親の設計書は `docs/superpowers/specs/2026-12-11-fish-art-design.md`（ゲーム側）。

`reference/` は無い。手本は `types/fish/base/` の体型の型と、そこから作った `assets/fish/`。

## 確定している規約

| 項目 | 値 |
|---|---|
| 大きさ | 普通の魚・珍しい魚 32x16、大物 48x24 |
| 向き | 頭が左・尾が右 |
| 背景 | `bg: transparent` |
| 光源 | `# light: upper-left` |
| 輪郭 | `contour` を全周 1px。輪郭以外の画素の上下左右に透明を置かない（`tools/fish_check.py`） |
| 余白 | 外周 1px は透明（`tools/fish_check.py`） |
| 口の線 | 体の内側の輪郭色の横線（2 画素以上）は、頭の先の輪郭から始める。線の左に体の色を残さない（`tools/fish_check.py`） |
| 目 | `fish_eye_white`（白目）と `fish_eye_pupil`（瞳）。魚ごとに描き分ける |
| 色 | `palette/uses/fish.json` と `common.json` の用途の色 |
| 文字 | 絵に文字を入れない |
| 珍しい魚の印 | 絵に入れない（ゲーム側が画面の飾りで描く） |

## 影

ゲームは釣るまで魚を黒一色（`#10202c`）の影で見せる。影は絵の不透明な画素だけ。
**全魚の影が、別々の形であること**（依頼者が決めた、2026-12-11）。比べるのは同じ大きさどうし（普通・珍しい魚の 32x16 どうし、大物の 48x24 どうし）。
場所が違っても比べる。体の外形（頭・背・尾・ひれ）が 1 か所以上はっきり違うこと。
`tools/silhouette_check.py` が違いを測る（既定は全魚。`--within-area` で同じ場所だけ）。しきい値未満の組は、実物も似ている理由を付けて `checks/fish_similar.json` に足したものだけ通す。

## 型から魚を作る手順

1. `types/fish/base/<型>_n.txt`（32x16）か `<型>_b.txt`（48x24、大物）を `assets/fish/<魚の ID>.txt` に複製する。魚の ID は `src/data/fish.json` の `id`（ゲーム側）。
2. 色・模様・ひれ・目を足す。尾の形・背びれの有無・体の高さのどれかで、同じ場所の魚と差を付ける。
3. 型で足りない魚は、形から描き直す。
4. `tools/validate.py` と `tools/fish_check.py` を通してから目視する。

## 型の一覧

| 型 | 使う魚 | 型で足りない魚 |
|---|---|---|
