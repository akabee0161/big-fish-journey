# オオモノ釣りの旅 (big-fish-journey)

川や海を旅して、魚やオオモノを釣る冒険ゲームです。オオモノを大工さんや船長さんに見せると、橋が直ったり船に乗れたりして、次の場所へ進めます。5〜10歳を対象にしています。

*A fishing adventure for ages 5 to 10: travel rivers and seas, catch fish, and show the big ones to people who open the way ahead. → [English README](README.en.md)*

▶ [遊ぶ](https://ankardo.com/play/big-fish-journey/)（スマホの縦向き・PC。無料で、広告も登録もありません）

<img src="https://ankardo.com/screenshots/big-fish-journey/03.png" width="280" alt="オオモノ釣りの旅の画面">

## 遊び方

- 行きたい場所を押すと、そこまで歩く。人を押すと話せる
- 水を押すと、釣りざおを投げる
- 魚がかかったら、逃げる向きと反対へ指をはじいて引きよせる
- 釣った魚は図鑑に載り、名前を声で聞ける

## 開発

TypeScript と Vite で書いています。Node.js 22 以上を使います。

```bash
npm ci
npm run dev     # 開発サーバ
npm test        # テスト
npm run build   # 型の検査とビルド
```

| 場所 | 中身 |
|---|---|
| `src/data/` | 場所・魚・地図のデータ |
| `src/game/`・`src/world/` | 釣りと旅の規則、道探し |
| `src/scenes/`・`src/render/` | 画面ごとの動きと、描画 |
| `src/audio/` | 効果音と声 |
| `*-asset-forge/` | ドット絵・イラスト・声を作る道具の写し |

`develop` へのマージで確認用のプレビュー、`main` へのマージで本番に、GitHub Actions が公開します。

## 詳しい文書

- [開発の手引き](docs/development.md)：遊びの細かい決まりと、作り方・確かめ方
- [`docs/story/story.md`](docs/story/story.md)：物語と、せりふの決まり
- [`CLAUDE.md`](CLAUDE.md)：Claude が守る決まり

## ライセンスとクレジット

- 魚の名前の声: VOICEVOX:ずんだもん（[規約](https://zunko.jp/con_ongen_kiyaku.html)）
- 人物の絵: [illust-asset-forge](https://github.com/akabee0161/illust-asset-forge) を使い、画像生成 AI（Animagine XL 4.0）で作成
