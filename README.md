# オオモノ釣りの旅（Big Fish Journey）

スマホ・タブレット向けの釣りゲーム（5〜8 歳向け・縦画面）。大きなマップを歩き回り、場所と投げた位置で変わる魚を釣って図鑑を埋め、はじめの 6 か所の大物を釣るとクリア（7 か所目の みなと と、船で行く 8 か所目の おき・9 か所目の さんごのうみ・10 か所目の しんかい はその後に開き、10 か所の大物を全部釣ると、もう 1 つお祝いが出る）。公開先は `ankardo.com/play/big-fish-journey/`。

設計は `docs/superpowers/specs/2026-12-09-big-fish-journey-design.md`、仕組みの実装計画は `docs/superpowers/plans/2026-12-10-big-fish-journey-mechanics.md`（どちらも作成時点のログ）。

## 今の状態（仕組みの工程）

仕組みは一通り遊べる。**歩く画面の地面・水・木・家などは本番の絵**（下の「タイルの絵」）、**主人公も本番の絵**（男の子・女の子の 2 種、32×32。下の「主人公の絵」）、**釣る画面の背景も本番の絵**（10 か所。下の「釣る画面の背景」）、**頼む人も本番の絵**（10 人、32×32。下の「頼む人の絵」）、**魚の絵も 91 種とも本番の絵**（32×16・24×24・大物 48×24。下の「魚の絵」）、**魚は 91 種類の表**（実在の魚・タコ・イカ・エビ・カニ・ザリガニ・スッポン・オオサンショウウオ。はじめの 49 種は岐阜県・愛知県の水辺から選び、足した 42 種は地域を限っていない。場所ごと・魚ごとの出どころは `docs/fish-table.md`。愛知・岐阜での記録までは確かめておらず、図鑑の分布の範囲を根拠にしている。確かめきれない項目は同じ文書に「未確認」と書いてある）、**魚の名前の声は 91 種類とも本番の声**（下の「魚の名前の声」）。

## 遊び方

- **はじめに選ぶ**: 「はじめる」のあと、「おとこのこ」か「おんなのこ」を選ぶ（選ぶのは一度だけ。セーブに残り、次からは選ばず歩く画面へ行く。「つづきから」でも選ばない）。
- **歩く**: 地面を押すと、そこまで歩く（障害物をよける）。
- **投げる**: 水を押すと、投げられる岸（水から 5 マス以内）まで歩いて、押した位置へ投げる。ウキが 2〜5 秒で沈むと、そのまま釣り上げる画面になる。待っている間に地面を押すと、投げるのをやめて歩く。
- **釣り上げる**: 始まりの約 1 秒で、画面が主人公の所から糸をたどって沖の魚まで動く（この間は釣りが進まない。押した指は覚えておく）。画面を**押している間は糸を巻く**。魚は沖から岸へ寄りながら水面へ上がってきて、画面が魚を追って横に流れる。釣れる手前で主人公が見える。魚が暴れている（影が左右に揺れる）間に巻くと糸が張り、**糸の色が白 → 黄 → 赤**に変わって竿がしなる（主人公が画面の外の間は、張りは糸の色だけで見せる）。赤を超えると切れて魚が逃げる（何も失わない）。黄色になったら指を離して待つ。水面まで来たら釣れる。
- **釣れたとき**: 魚の絵と大きなカタカナの名前が出る（はじめての魚には「はじめて！」）。押すと歩く画面へ戻る。
- **船に乗る**: 桟橋の船（みなと・さんごのうみ。おき・しんかい では船べりか船首）を押すと、そばまで歩いて行き先を選ぶ画面が出る。開いた行き先を押すと、暗転して着く。まだどこも開いていないうちは、船長が「まだ のれないよ」と言う。
- **図鑑**（右上の本の絵）: 全部の魚を場所ごとに並べる。上には場所ごとの進み具合が 5 か所ずつ並び（2 段で 10 か所）、押すとその場所の魚の所へ飛ぶ。釣った魚は絵と名前と数、まだの魚は影と場所の色の印。縦にドラッグでスクロール、釣った魚を押すと詳細。

## 場所と開く順

ぬま → かわ → けいりゅう → すなはま → ひがた → いそ → みなと → おき → さんごのうみ → しんかい（場所の名前は、魚の住む川の上流・中流・下流に合わせた。上流＝けいりゅう、中流＝かわ、下流＝ぬま。ID は `pond`・`brook`・`stream`）。地図は 84×177 マスで、上の 133 行が陸、その下が船で行く場所（左から、24×44 マスの おき、36×44 マスの さんごのうみ、24×44 マスの しんかい。空いている所は無い）。陸は、北の けいりゅう から 1 本の川が南へ流れ、かわ・ぬま（湖）を通って南の海へ注ぐ。川は岸の草地を縫い、川の途中の谷に門がある。海岸は西から 砂浜・（川）・干潟・（潮の通り道）・岬の松林・磯・（水路）・港 と並ぶ。開始位置はぬまの湖の西岸で、ぬま → かわ → けいりゅう と北へ上り、そのあと南の海岸へ戻って 砂浜 → 干潟 → 磯 → 港 と東へ進む。みなと は桟橋の上からも投げられる。ぬまの湖が先に開いているので、最初は湖のまわりを歩いて釣る。**最初の「ぬま」だけが開いていて、ほかは 1 つ前の場所の大物を釣ると、門（「こわれた はし」）が通れるようになる。** 船で行く場所には門が無く、おき は みなと の大物（タチウオ）、さんごのうみ は おき の大物（クロマグロ）、しんかい は さんごのうみ の大物（メガネモチノウオ）を釣ると船で行けるようになる（釣れた画面に、なおった橋の代わりに船の絵が出る）。

- **船の停まる所**: `src/world/sail.ts` の `SAIL_STOPS`（場所と、船のそばに立つマス）。船で行く場所を足すときは、ここと `src/world/regions.ts` の `REGIONS` に 1 行ずつ足す
- **区画**: 地図は `REGIONS` の四角（陸・おき・さんごのうみ・しんかい の 4 つ）に分かれ、画面は今いる区画の端で止まる。区画どうしは歩いてつながらず、絵を選ぶときも別の区画は地図の外として扱う（`regionMap`）
- **おき**: 釣り船の甲板（4×8 マス）の上だけを歩き、まわりの海へ投げる
- **さんごのうみ**: 白い砂とヤシの島を歩く。島の南の桟橋に船が停まる。まわりは浅い海で、サンゴ（`r`）と、その外の深い海へ投げる
- **しんかい**: 調査船の甲板（おき と同じ 4×8 マス）の上だけを歩き、まわりの暗い海へ投げる。海の底の岩山（`r`）がうっすら見え、そこへ投げると岩の魚が釣れる

## 大物

場所ごとに 1 匹。その場所の普通の魚（大物でも珍しい魚でもない魚）の**種類の半分（切り上げ）**を釣ると、決まった水のマス（`bigSpot`）の水面に波紋が出る。そのマスから 1 マス以内に投げると、**40%** で大物が釣れる。**はじめの 6 か所（ぬま〜いそ）**の大物をすべて釣るとクリア（`src/data/areas.ts` の `CLEAR_AREAS`。場所を足しても変えない。クリア後も遊び続けられる）。

10 か所の大物をすべて釣ると、別のお祝いが 1 度だけ出る。釣れた画面のあとにどのお祝いを出すかは `src/game/progress.ts` の `nextCelebration`。6 か所のお祝いをまだ見ていなければ、6 か所 → 10 か所の順に続けて出る。

## 頼まれごと

場所ごとに 1 人、マップに立っている。頼まれた魚が**図鑑に載っていれば**、話しかけるだけで達成（魚は持ち歩かない）。ごほうびは、その場所の大物が出る位置の印（マップに黄色い「!」）。頼まれごとはクリアに要らない。ぬまの人はぬまの魚を、ほかの人は前の場所の魚を頼む（ぬまが開いている間、ほかの場所は開いていないため）。

話すと、頼む人（左）と主人公（右）の立ち絵が出て、話していない方は暗くなる。頼むときと、はじめてのお礼には主人公が返事をする（押すと返事、もう一度押すと閉じる）。2 回目以降のお礼は返事がなく、押すと閉じる。会話中は画面のどこを押しても会話が進むだけで、図鑑は開かず、主人公も歩かない。

## セーブ

localStorage のキー `big-fish-journey:save:v1`。主人公の見た目（`look`。`boy` か `girl`。無い・知らない値は未選択として扱い、絵は男の子で描く）・釣った魚の数・済ませた頼まれごと・主人公の位置（船の上や島の上でもよい。船で行く場所がまだ開いていないセーブがそこを指していたら、開始位置に戻す）・クリアの場面を見たか（`clearSeen`）・10 か所のお祝いを見たか（`allClearSeen`。無ければ見ていない）を保存する（開いた場所は大物から毎回求める）。壊れた・古い・知らない魚の ID が入ったデータでも起動する。不正な JSON と非対応の版（`version` が 1・2 でない）は全部初期化し、対応版のときだけ、読める項目を残す。魚の表の差し替え前（`version` 1）のセーブは、旧い大物（コイ・ソウギョ・サクラマス・イシダイ）の記録を、同じ場所の今の大物（ライギョ・ニホンウナギ・オオサンショウウオ・クエ）の記録として引き継ぎ、開いた場所が閉じないようにする（読むと `version` 2 になる）。保存を禁止したブラウザ（`localStorage` を取り出すだけで例外になる）では、メモリの中だけで保存を続ける（閉じると消える）。保存した位置は地図の版を持たず、地図の座標を変えたときの旧いセーブとの互換は取らない（旧い位置が別の場所を指すことがある。2026-12-20 に依頼者が了承）。最初の画面の「つづきから」で再開、「はじめから」は確かめの枠のあとに消す。

## 開発

```bash
npm install
npm run dev     # 開発サーバ（/play/big-fish-journey/）
npm test        # Vitest（規則・データ・レイアウトの純粋な関数）
npm run build   # 型チェック + 本番ビルド（out/play/big-fish-journey/）
```

Node 22 以上。見た目の確認はヘッドレス Chromium を CDP で動かす（character-tactics の README「ヘッドレスブラウザ」と同じ方針）。

## 魚の絵

魚の本番の絵は `pixel-asset-forge/` の `fish` 型で作る（手順と決まりは `pixel-asset-forge/types/fish/SPEC.md`）。

- コマの大きさは、普通・珍しい魚 32×16、縦に長い魚 24×24、大物 48×24（大物でないリュウグウノツカイも、長いので 48×24）。釣れた画面の拡大は普通 4 倍・大物 3 倍で、魚の表に `caughtScale` があればその値（実物が小さい 4 種は 3 倍）。まだゲームに入れていない魚の値は名簿 `docs/fish-roster.json`（91 種に増やす作業。調べた資料は `docs/fish-table.md`「足す 42 種」）
- 動きの手本は、実物の動画から資料にしてから描く。手順は `pixel-asset-forge/types/fish/MOTION.md`、道具は `tools/fish_motion.py`、読み取った記録は `pixel-asset-forge/motion/fish/<魚の ID>.json`
- 1 匹の絵は部品（体・尾・背びれ・胸びれ・尻びれ・目・口）を重ねて組む。部品は `pixel-asset-forge/assets/part/fish/<魚の ID>/`、組み方は `pixel-asset-forge/compose/fish/<魚の ID>.json`
- `tools/fish_compose.py` がコマ（尾・ひれの 4 コマか 12 コマ × 口を閉じる／伸ばすか開く）を `pixel-asset-forge/assets/fish/<魚の ID>/` に組む。口を動かさない魚は組み方の `mouth` を `null` にする（2 段とも口を閉じた同じ絵になる）
- `pixel-asset-forge/` で `.venv/bin/python tools/export.py ../fish-sprites.json ../assets/fish` を走らせると、1 匹 1 枚のシート（2 段。4 コマの魚は 4 列で、普通・珍しい魚 128×32・大物 192×48。12 コマの魚は 12 列で、384×32・576×48。24×24 の魚は 4 列 96×48・12 列 288×48）を `assets/fish/<魚の ID>.png` に書き出す。新しい魚は `fish-sprites.json` に `"fish/<魚の ID>.png": "<魚の ID>.png"` を足す
- ゲームは `src/render/fish-sprites.ts` でシートを読み、釣る画面・釣れた画面・図鑑の詳しい画面ではコマを進めて動かす（全部のコマを口を閉じて 1 周、伸ばすか開いて 1 周）。コマの数はシートの大きさから読み、1 コマの長さは 4 コマの魚（コイ）が 120ms、12 コマの魚（コイのほか全部）が 150ms。図鑑の一覧・歩く画面の吹き出し・クリア画面は止まった 1 コマ（`c3`）
- PNG が読めない魚は、`src/render/placeholder.ts` の仮の絵で描く
- 図鑑（一覧と詳しい画面）だけ別の絵を出す魚がある（今は モクズガニの正面の絵）。元は `pixel-asset-forge/assets/fish_zukan/<名前>/`（`tools/fish_compose.py compose/fish/<名前>.json --out assets/fish_zukan/<名前>` で組む）。`.venv/bin/python tools/export.py ../zukan-fish-sprites.json ../assets/fish-zukan` で `assets/fish-zukan/<魚の ID>.png` に書き出す。コマの大きさと数は、ふだんの絵と同じにする

## タイルの絵

歩く画面の絵は 2 種類ある。元はどちらも `pixel-asset-forge/assets/` の文字の格子で、PNG は書き出して作る。

- **マスに敷く絵**（16×16。地面・水・岸・崖・橋・小さな飾り）: `tile` 型。決まりは `pixel-asset-forge/types/tile/SPEC.md` の「フィールドのセット」
- **マスからはみ出す物**（大きさは自由。木・ヤシ・葦・家・船・岩・消波ブロック・茂み・苔）: `stand` 型。決まりは `pixel-asset-forge/types/stand/SPEC.md`

絵の選び方と描き方:

- どの絵を使うかは、まわりのマスとマスの番号だけで決まる純粋な関数（テストあり）。地図の読み方が `src/render/field.ts`、マスに重ねる絵が `src/render/tile-art.ts` の `cellLayers`、はみ出す物が `src/render/stand-art.ts`。地図を直すと絵も変わる
- 岸・水の境・地面の濃淡のふちは、角・辺・内角を 8×8 の 4 つの四半分に分けて、隣のマスの形に合わせて重ねる
- 描くのは `src/render/placeholder.ts`。地面（`groundPainter`）は 8×8 マスずつ 1 枚に描きためて使い回す。木や家（`drawStand`）は、人と一緒に足もとが奥の物から描く（順は `person-frame.ts` の `standingOrder`）。波紋・ヒントの印・ウキは隠れないように最後に描く
- 2×2 マスそろった木は 1 本の大きな木にする。家は地図の `H` を 4×2 マスの四角で、みなと と さんごのうみ の船は `B` を 3×4 マスの四角で置く。おき の釣り船と しんかい の調査船（どちらも `ship`）は、`B` の船べりで 4×8 マスの甲板（`d`）を囲む 6×10 マスで、1 枚の絵にする（甲板の `d` には桟橋の絵を敷かない）。流れ（`c`）は、川では川の色、海では海の色の絵（`water_current_salt_<0〜3>`）になる。みなと の家は 3 種類（`house_port_<0〜2>`）で、左上の列から選ぶ。みなと の `r` は消波ブロックになる。さんごのうみ の `r` はサンゴ（`coral_<0〜4>`）で、立つ物ではなく浅い水の上に敷く。しんかい の水は暗い絵（`water_deep_abyss_*`）で、`r` は海の底の岩山になる（すそ `seabed_*` を 8×8 ごとにまわりに合わせて敷き、その上に尾根 `seamount_<0〜4>` を 1 枚重ねる）。ヤシ（`L`）は 1 マスに 1 本で、3 種類（`palm_<0〜2>`）。東どなりが陸の桟橋は、水に落ちる影の無い板（`pier_e_land_<0・1>`）を地面の上に置く
- 地図の区画の端には岸も崖も描かない（海がそのまま続いて見える）

絵を直すとき:

- `pixel-asset-forge/` で `.venv/bin/python tools/export.py ../tile-sprites.json ../assets/tile` を走らせると `assets/tile/<名前>.png` に書き出す。はみ出す物は `../stand-sprites.json ../assets/stand`。新しい絵は、その JSON に `"tile/<名前>.png": "<名前>.png"`（`"stand/<名前>.png"`）を足す
- 色は `pixel-asset-forge/palette/` の swatches と `uses/tile.json`・`uses/stand.json`。直したら `validate.py` と `check_colors.py` を通す
- ゲームは `src/render/tile-sprites.ts` で PNG を読む。読めなかった絵のマスは、仮の色の四角で描く（ゲームは止まらない）

## 主人公の絵

主人公（男の子・女の子）は `pixel-asset-forge/` の `unit` 型で作った 32×32 の絵（止まる 2・歩く 4・投げる 3 コマ × 4 方向のシートと、釣る画面の 1 コマ）。元は `pixel-asset-forge/assets/` の文字の格子で、組み方は `compose/player_<boy|girl>.json`、検査は `checks/player_<boy|girl>.json`（`tools/unit_rules.py` で通す）。止まる・歩くコマに竿は出さず、投げる 3 コマだけ竿を持つ。

- `pixel-asset-forge/` で `.venv/bin/python tools/export.py ../player-sprites.json ../assets/player` を走らせると `assets/player/{boy,girl}.png`（シート 128×384）と、釣る画面のコマ `{boy,girl}_reel.png`・`_reel_mid.png`・`_reel_high.png`（糸の張りに合わせて前の拳が下がる 3 段。`reelHandLevel` で選ぶ）を書き出す（`assets/player` は先に作っておく）
- どのコマを使うかは `src/render/player-frame.ts`（`playerFrame`。テストあり）。釣る画面の竿の根元は、コマの中の手の位置 `REEL_HAND` から `reelRodBase` で求める。絵を直して手の位置が動いたら `REEL_HAND` も直す
- 描くのは `src/render/placeholder.ts` の `drawPlayer`・`drawPlayerReel`。PNG が読めなければ仮の絵で描き、ゲームは止まらない（読み込みは `src/render/player-sprites.ts`）
- 見本のイラスト（全身絵）と、そこから顔・全身絵を作る道具は `illust-asset-forge/`（Colab で生成する道具の写し。`characters/player_boy`・`player_girl` が主人公の見本）。色は `pixel-asset-forge/palette/` の `uses/unit.json`

## 頼む人の絵

頼む人（10 か所に 1 人ずつ）は `pixel-asset-forge/` の `unit` 型で作った 32×32 の絵。正面の 2 コマ（止まる）だけで、歩かない（決まりは `pixel-asset-forge/types/unit/SPEC.md`「正面だけのユニット」）。

- 1 人の絵は部品を重ねて組む。部品は `pixel-asset-forge/assets/part/<種類>/requester_<場所の ID>/`、組み方は `compose/requester_<場所の ID>.json`、検査は `checks/requester_<場所の ID>.json`（`tools/unit_rules.py` で通す）。かわの人は子供なので、背丈の範囲を検査の設定の `height` で下げている
- `pixel-asset-forge/` で `.venv/bin/python tools/export.py ../person-sprites.json ../assets/people` を走らせると、`sheets/requester_<場所の ID>.txt` どおりの 2 コマを横に並べたシート（64×32）を `assets/people/<場所の ID>.png` に書き出す
- ゲームは `src/render/people-sprites.ts` で読み、500 ミリ秒ごとにコマを入れ替える（`src/render/person-frame.ts`）。主人公とは、足もとが奥の方から描く（同じ高さなら主人公が手前。`standingOrder`）
- PNG が読めない人は、`src/render/placeholder.ts` の仮の絵で描く
- 見本のイラスト（全身絵）は `illust-asset-forge/characters/requester_<場所の ID>/`

## 会話の立ち絵

頼む人 10 人と主人公 2 人の、背景を切り抜いた全身絵。ドット絵の元にした見本のイラストを使う。

- 絵の元は `illust-asset-forge/characters/<ID>/`（`<ID>` は `requester_<場所の ID>`・`player_boy`・`player_girl`）
- `character.yaml` の `cutouts` の `suffix: "-talk"`（余白を切り、高さ 900px に縮める）を、`illust-asset-forge/` で `.venv/bin/python -m artgen.export <ID>` で書き出し、`fullbody-talk.png` を `assets/illust/<場所の ID または player_boy・player_girl>.png` にコピーする。2 つが同じ中身であることは `src/render/illust-art.test.ts` が見る
- 画面での高さと置く位置は `src/render/portrait-layout.ts`、せりふと順番は `src/game/talk-steps.ts`
- ゲームは `src/render/illust-sprites.ts` で読む。読み込みはタイトルへ進んだ後に始め、待たない。読めていない絵の人は出さず、吹き出しだけで会話は進む

## 魚の名前の声

魚の名前を、VOICEVOX のずんだもん（話者 3）の声で読み上げる。タイトルの下に「VOICEVOX:ずんだもん」と出す。

- **鳴るとき**: 魚が釣れたとき（効果音が終わってから）と、図鑑の詳しい画面で名前を押したとき。会話では鳴らさない。鳴り始める前に釣れた画面を先へ進めたら鳴らさない
- **鳴らし方**: 効果音と同じ Web Audio（`src/audio/context.ts`）。`src/audio/voice.ts` が、魚がかかったときと図鑑の詳しい画面を開いたときに、その魚の声だけを読む。読めないときは何も鳴らさずに進む。iPhone を消音にしていると、効果音も声も鳴らない
- **ファイル**: 声のセットは `voice-sets/fish.json`（`id` と `text` は魚の表の ID と名前）、声は `public/voice/<魚の ID>.wav`、何から作ったかの記録は `voice-sets/fish.manifest.json`（ゲームには配らない）。合っていることは `src/audio/voice-files.test.ts` が見る
- **作り方**: VOICEVOX Engine を起動して（`voice-asset-forge/README.md`。動いていればそれを使う）、`voice-asset-forge/` で次を実行する

```bash
.venv/bin/python -m voicegen build ../voice-sets/fish.json    # 変わった声だけ作る
.venv/bin/python -m voicegen review ../voice-sets/fish.json   # 試聴ページ（--only id,id で絞る）
```

- **直し方**: 試聴ページで直す矢印を決め（`コ↑イ↓`。Engine の高さからの差で、1 つが半音 4 つ）、`fish.json` のその魚の `pitch` に書いて作り直す。矢印は Engine が付けた高さからの差で、`→` は「平ら」ではなく「そのまま」。別の音と同じ高さにするなど細かく合わせる魚は、`step` を 0.1 にして矢印を並べている（ブルーギル・イシダイなど）。読む速さは `speed`（アユは 1.6）。名前が 2 つに割れて読まれる魚や、下がる位置が違う魚は `accent`（高さを下げる音の番号）で直す（今は アブラハヤ・タカハヤ・ナヌカザメ・アカカマス・ハナミノカサゴ・チンアナゴ・メガネモチノウオ・リュウグウノツカイ・デメニギス）
- **魚を足す・名前を変えるとき**: `fish.json` を直して `build` し、試聴ページで確かめてから入れる
- **クレジットと規約**: 声を使う所には話者の名前を出す。規約は https://zunko.jp/con_ongen_kiyaku.html

## 釣る画面の背景

10 か所それぞれを、横に長い 1 つの水辺として持つ（左端が主人公の側）。地形は数字、絵は部品で、描くのは `src/render/reel-bg.ts`。

- **地形**: `src/data/shores.ts` の折れ線（水面の高さ・水ぎわ・始まりまでの距離・底の深さ・水の色）。直したら `src/world/shore.test.ts` を通す。急な順は しんかい ＞ いそ ＞ おき ＞ けいりゅう ＞ みなと ＞ ぬま ＞ かわ ＞ さんごのうみ ＞ すなはま ＞ ひがた
- **魚と画面の位置**: `src/world/shore.ts`。`reel.ts` の `depth`（1 が始まり、0 で釣れる）を、始まりから岸までの割合と読む
- **投げた位置の違い**: 始まりのまわりの物を、岸・草・深い・岩・流れで変える。深い位置は底も下がる
- **底の形の違い**: ぬま だけ、きし・くさ・ふかい に 3 通りずつあり、投げるたびに 1 つを無作為に選ぶ（`shores.ts` の `shapes`。1 つ目は何も足さない形）
- **部品**: どの部品をどこに置くかは `src/data/shore-decor.ts`（並びは決めて書く）。絵は `pixel-asset-forge/` の `scene` 型（決まりは `pixel-asset-forge/types/scene/SPEC.md`）で、元は `assets/scene/<名前>.txt`
- **書き出し**: `pixel-asset-forge/` で `.venv/bin/python tools/export.py ../reel-sprites.json ../assets/reel`。新しい部品は `reel-sprites.json` に `"scene/<名前>.png": "<名前>.png"` を足す。直したら `validate.py` と `check_colors.py assets/scene` を通す
- **岸壁**: みなと だけ、水ぎわまでの陸の中身をコンクリートの壁の絵で描く（`shore-decor.ts` の `MATERIALS` の `wall`）
- **底の無い海**: おき だけ、底も陸も描かず（`shores.ts` の `bottomless`。`floor` は魚の深さを決めるだけの線）、船の横腹の絵を 1 枚置く（`MATERIALS` の `hull`）。置く部品は水面の物（波と、流れの藻）だけ
- **船と海の底**: しんかい は、船の横腹（`hull`）と、岩の底の両方を描く。底の近くの岩山とウミユリのほか、水の中に光るクラゲと粒を置く（水面より下に浮かべる物は、`lift` を負にして水面の物として置く）
- **影の中の光**: チョウチンアンコウ だけ、影の中でも光る所を元の色のまま描く。図鑑の、まだ釣っていない影でも光る（`src/render/fish-sprites.ts` の `GLOW_COLORS`）
- 遠くの景色（`FAR`）は、船の行き先のカードの絵にも使う（`src/scenes/sail-menu.ts`）
- PNG が読めない部品は描かずに飛ばし、底は材質の色で塗る（ゲームは止まらない）

## 構成

| 場所 | 中身 |
|---|---|
| `src/core/` | 共通の型・乱数 |
| `src/data/` | 場所（`areas.ts`）・魚の表（`fish.json` と検査 `fish.ts`）・マップ（`world.json`） |
| `src/game/` | 規則: 釣れる魚の抽選・糸の張り・大物の条件と開く場所・頼まれごと・会話の順番（`talk-steps.ts`）・ウキが沈むまで |
| `src/world/` | マップの読み込み・道探し・投げる場所・カメラと区画（`camera.ts`・`regions.ts`）・船の停まる所（`sail.ts`）・釣る画面の地形と魚の位置（`shore.ts`） |
| `src/save/` | セーブ |
| `src/render/` | 論理解像度と拡大（270×480）、仮の絵と地図の描画（`placeholder.ts`）、地図の読み方（`field.ts`）、タイルの選び方（`tile-art.ts`）、木や家の選び方（`stand-art.ts`）、その PNG の読み込み（`tile-sprites.ts`）、釣る画面の背景（`reel-bg.ts`・`reel-sprites.ts`）、主人公のコマの選び方（`player-frame.ts`）と読み込み（`player-sprites.ts`）、頼む人のコマと、人・木・家の描く順（`person-frame.ts`）と読み込み（`people-sprites.ts`）、会話の立ち絵の位置（`portrait-layout.ts`）と読み込み（`illust-sprites.ts`） |
| `src/scenes/` | 最初の画面・男女を選ぶ（`choose.ts`）・歩く（船の行き先を選ぶ画面は `sail-menu.ts`）・釣り上げる・釣れた・図鑑・クリアと 10 か所のお祝い（`clear.ts`） |
| `src/audio/` | 音の出口（`context.ts`）・効果音（Web Audio で合成、`sfx.ts`）・魚の名前の声（`voice.ts`） |
| `assets/` | ゲームが読む PNG。会話の立ち絵は `assets/illust/` |
| `pixel-asset-forge/` | ドット絵の道具（forge の写し。本番の絵の工程で使う） |
| `illust-asset-forge/` | イラスト（顔・全身絵）を作る道具の写し（主人公と頼む人の見本のイラストの置き場） |
| `voice-asset-forge/` | VOICEVOX の声を作る道具の写し（`UPSTREAM.md` に写した commit がある） |
| `voice-sets/` | 声のセット（`fish.json`）と記録 |
| `public/voice/` | ゲームが読む魚の名前の声 |

`world.json` は、`terrain` の文字（`.` 地面 `s` 砂 `m` 泥 `k` 磯の岩場（歩ける） `q` 岸壁（歩ける） `d` 桟橋（歩ける） `T` 木 `P` 松 `L` ヤシ `Y` アシ `R` 岩 `C` がけ `H` 家 `B` 船（下は水） `=` 橋 `g` 門、水は `~` 岸 `w` 深い `v` 草 `r` 岩 `c` 流れ）と、`areas` の数字（`1`〜`9` と、10 か所目の `a` が開く順の場所、`0` が村・道。門は開く場所の数字）の 2 つの行の配列。
