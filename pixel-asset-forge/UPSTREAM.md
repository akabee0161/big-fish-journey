# UPSTREAM

このフォルダは pixel-asset-forge のコピーで、このゲーム専用に自由に直してよい。

- コピー元: https://github.com/akabee0161/pixel-asset-forge.git
- commit: 5965c7d386f6baf285691b4d0aec69006adf02ba
- コピーした日: 2026-12-10

forge 本体も並行して開発が続く。forge の改善をこちらへ取り込む仕組みは無く、要るものはその都度手で持ってくる。

## forge に戻す候補

ここでエンジン・規約・道具を直したら、何を・なぜ直したかを1行足す。
候補の各行の末尾に、forge での扱いを書く（2026-12-31、PR #15〜#19）。「戻さない（ゲームの絵）」は、forge の `docs/2026-12-30-backport-from-games-spec.md`「入れないもの」による。

- `fish` 型（`types/fish/`・`tools/fish_check.py`・`palette/uses/fish.json`）を足した。ゲームの魚の絵（32x16・48x24）を forge で作るため（2026-12-11） → forge に戻した（PR #19）
- `tools/fish_check.py` に「口の線は頭の先の輪郭から始める」検査を足した。ナマズの口の線が頭の先から 1 画素内側で止まっていて、口が顔の傷に見えたため（2026-12-12） → forge に戻した（PR #19）
- `tools/silhouette_check.py` の比べる組を、同じ場所の魚どうしから同じ大きさの全魚どうしに広げた（`--within-area` で元に戻せる）。依頼者が「全魚の影を別々の形に」と決めたため（2026-12-11） → forge に戻した（PR #19）
- `tools/fish_page.py` が、ページに載せない魚（ほかの場所）も影の比べ相手にするようにし、`claude:search` を足した。影の比べ方を全魚に広げたのに合わせるため（2026-12-11） → forge に戻した（PR #19）
- パレットに種類 `creature` と、魚の灰色 4 色（色見本 `fishgray_*`・用途の色 `fish_gray_*`）を足した。塗る前の魚の部品を灰色で描くため（2026-12-11） → forge に戻した（PR #16・#19。種類 `creature` は #16、灰色は #19）
- パレットにコイの 6 色（色見本 `koiolive_*`・用途の色 `koi_*`）を足した。部品から組むコイの本番の色。網目は、たたんだ胸びれと見分けるため `#5a5e4c` から `#4c4a40` に変えた（2026-12-19） → forge に戻した（PR #19。色見本の名前は `koi_sw_*`、置き場は魚ごとのファイル）
- `tools/check_colors.py` に、見分けなくてよい色の組の表（`checks/colour_touch_ok.json`、`--touch-ok`）を足した。コイの口の筒と腹は差 1.4 でも、口の筒があごから伸びるのでつながって見えてよいと依頼者が決めたため（2026-12-19） → forge に戻した（PR #15・#19。仕組みは #15、コイの組は #19）
- `tools/fish_compose.py` を足した。魚の部品（`assets/part/fish/<ID>/`）を `compose/fish/<ID>.json` どおりに重ねて 8 コマを組む（重ねる計算は `compose.compose_frame`）。魚を部品から組んで動かすと依頼者が決めたため（2026-12-19） → forge に戻した（PR #19）
- `tools/fish_frames.py` を足し、`tools/silhouette_check.py`・`tools/fish_page.py` が部品から組んだ魚を止まった 1 コマ `c3` で読むようにした。1 匹 8 コマになっても影の検査と見せるページを 1 匹 1 枚のまま使うため（2026-12-19） → forge に戻した（PR #19）
- `tools/fish_sheet.py` を足し、`tools/export.py` の組み立てから呼ぶようにした。ゲームが 1 匹 1 枚のシート（4 列 × 2 段）を読むため（2026-12-19） → forge に戻した（PR #19。シートを作るのは `assets/fish/` があるときだけ）
- `tools/fish_page.py` に動きの欄（シートの再生）と `--all-fish` を足した。動きを見せるページで確かめるため。`--all-fish` は、テストが現役の `assets/fish/` を読まないようにするため（2026-12-19） → forge に戻した（PR #19）
- `tools/fish_split.py` を足した。灰色で描いた魚の絵を、ひれの塊ごとに部品へ分けるため（2026-12-19） → forge に戻した（PR #19）
- 魚の道具の入力の検査を強めた（`fish_check` はコマを魚の ID で一覧と照らす、`fish_compose` はコマの番号 1〜4 を過不足なく求める、`fish_frames.still_paths` は c3 の無い魚を止める、`fish_page` は読めないコマで止まる、`fish_sheet` は無いパスで止まる、`fish_split` は手で体に入れた画素を残し・戻らなければ書かず・並びを `order.list` に書く、`silhouette_check` は理由の無い許可を止める）。PR #5 のレビューの指摘のため（2026-12-20） → forge に戻した（PR #19）
- `fish_page` に名前で渡したコマも、同じ魚の c3 を載せるようにした（`fish_frames.still_of`）。PR #5 の 2 回目のレビューの指摘のため（2026-12-20） → forge に戻した（PR #19）
- `tools/fish_split.py` で `body` と名付けたひれの塊を体に残すようにした。腹びれを体に入れる決まりを道具で守るため（2026-12-19） → forge に戻した（PR #19）
- ブラックバスの 6 色（`bassgreen_*`・`bass_*`）・部品・組み方を足し、`types/fish/SPEC.md` の模様と口の決まりを広げた。コイの決まりがブラックバスで足りなかったため（2026-12-19） → `types/fish/SPEC.md` の決まりは forge に戻した（PR #19）。ブラックバスの色・部品・組み方は戻さない（ゲームの絵）
- `types/fish/SPEC.md` の「型から魚を作る手順」を「部品から魚を作る手順」に書き換えた。型を取り下げ、コイで部品から組む手順を決めたため（2026-12-19） → forge に戻した（PR #19）
- タイルの水・海岸の色を足した（淡水 5 種・海水 4 種の水、砂・干潟の泥・磯の岩場、葦、崖。色見本 `fw_*`・`sw_*`・`sand_*`・`mud_*`・`reef_*`・`reedbed_*`・`cliff_*` など、用途の色は `palette/uses/tile.json`）。水の種類を色だけでも見分けられるようにするため。big-fish-journey（2026-12-20） → 戻さない（ゲームの絵）
- タイルに、水（淡水 5 種・海水 4 種）・岸（水の上に重ねる絵 16 点）・砂・干潟の泥・磯の岩場・葦・崖・橋・こわれた橋を足し、tile の「背景を使わない」に岸・橋の例外（`# bg` 透明）を書いた（`types/tile/SPEC.md`、`layouts/big_fish.txt`）。マップの水と海岸をタイルで描くため。big-fish-journey（2026-12-20） → 岸・橋のように下に重ねる絵の背景を透明にする例外は forge に戻した（PR #17）。絵は戻さない（ゲームの絵）
- 主人公の色を足した（髪の黒・麦わら帽子・白い帽子・帽子の帯・クリーム色と白のシャツ・ズボンの茶・リュックの紺と青緑・赤いスカート・スパッツ・くつ・竿の木と握り。用途の色は `palette/uses/unit.json` の `hair_black_*`・`hat_*`・`shirt_*`・`trousers_tan_*`・`pack_*`・`skirt_red_*`・`legging_*`・`shoe_brown`・`rod_*`）。主人公の男の子と女の子を描くため。big-fish-journey（2026-12-20） → 戻さない（ゲームの絵）
- 主人公の部品（麦わら帽子 `part/head/straw_hat/`・リュック `part/cloth/backpack/`・竿 `part/equip/rod/`）と、attack の段を「投げる」に使う並びを足した。竿は武器と同じ専用色の部品で、止まる・歩くコマには空の竿の部品を置いて順序の検査を通した。釣る絵のコマ（糸の張り 3 段）は別ユニット `player_*_reel` にした（左右対の検査のため）。右手で竿を持つので、左向きは竿と竿の手を体の奥（back）、右向きは空き手を奥に重ね（compose の back は後に積むほど奥）、背面は拳と竿をリュックの後ろに重ねた。big-fish-journey（2026-12-20） → 戻さない（ゲームの絵）
- `scene` 型（`types/scene/SPEC.md`・`palette/uses/scene.json`・`tools/palette.py` の `TYPES`）を足した。釣る画面の背景の部品は大きさが自由で透明を使い、`tile` 型の決まりに入らないため。big-fish-journey（2026-12-21） → forge に戻した（PR #18。見本は `sand_top`・`sand_body`・`eelgrass`・`round_rock_a`・`far_beach` の 5 点）
- ユニットの設定に `height`（背丈の下限・上限の上書き）と `front_only`（正面だけのユニット。拳の左右反転を見ない）を足し、`types/unit/SPEC.md` に「正面だけのユニット」の節を足した。歩かない子供と大人を描くため。big-fish-journey（2026-12-22） → forge に戻した（PR #18）
- `tools/fish_motion.py`・`types/fish/MOTION.md`・`motion/fish/` を足した。魚の動きの手本を、実物の動画から Claude Code だけで作れるようにするため（2026-12-23） → forge に戻した（PR #19。記録の例は `motion/fish/raigyo.json` だけ）
- 頼む人の色（服・帽子・髪・靴・眼鏡・持ち物。用途の色は `palette/uses/unit.json` の `vest_orange_*`・`dress_green_*`・`jacket_blue_*`・`hoodie_yellow_*`・`apron_purple_*`・`wader_red_*`・`net_*` など）を足した。頼む人 6 人を描くため。big-fish-journey（2026-12-22） → 戻さない（ゲームの絵）
- `tools/sheet.py` で、`# frames:` に `idle` だけを書いた定義を正面の 1 行のシートとして受け付けるようにした。歩かない人の 2 コマのシート（`sheets/requester_*.txt`）を書き出すため。big-fish-journey（2026-12-22） → forge に戻した（PR #18）
- 港のタイル 30 点（岸壁 `quay*`・`shore_quay_salt_*`・`deco_quay_*`、桟橋 `pier_*`）と `stand` 7 点（`house_port_*`・`boat`・`tetrapod_*`）を足した（色見本 `quay_*`・`quaylt_base`・`rubber_base`・`roofteal_*`）。みなと を足すため。big-fish-journey（2026-12-24） → 戻さない（ゲームの絵）
- `scene` に、みなと の釣る画面の部品 10 点（`port_*`・`quay_land`・`quay_wall`・`block_*`・`bollard`・`old_tire`・`quay_wave`・`far_port`）と、砂泥の色見本 `silt_*` を足した。big-fish-journey（2026-12-24） → 戻さない（ゲームの絵）
- `scene` に、おき の釣る画面の部品 4 点（`ship_side`・`drift_weed`・`sea_wave`・`far_offshore`）と、用途の色 `scene_hull_*`・`scene_cloud_hi` を足した。big-fish-journey（2026-12-24） → 戻さない（ゲームの絵）
- みなと の頼む人（船長 `requester_port`）の部品・組み方・検査の設定と、色（色見本 `suntan_*`、用途の色 `skin_tan_*`・`jacket_navy_*`・`pants_navy_*`・`boot_cream_*`・`cap_gold`）を足した。big-fish-journey（2026-12-24） → 戻さない（ゲームの絵）
- おき の頼む人（船のコック `requester_offshore`）の部品・組み方・検査の設定と、用途の色 `scarf_red_*`・`pants_black_*`・`boot_white_*` を足した。big-fish-journey（2026-12-24） → 戻さない（ゲームの絵）
- `tools/sheet_gif.py` の既定（`--state all`）を、正面の 1 行だけのシートでは `idle` だけにした。無い `walk` を作ろうとして失敗で終わっていたため。あわせて `tests/test_sheet.py` の正面の 1 行のテストが一時ファイルを残さないようにした（2026-12-22） → forge に戻した（PR #18）
- 魚のコマを 12 コマでも組めるようにし（`fish_compose`・`fish_frames`・`fish_sheet`・`fish_page`）、口を開いた体に差し替える組み方（`mouth` にコマごとの体の部品）を足した。ブラックバスの部品を実物の動画に合わせて描き直し、`types/fish/SPEC.md` のコマの表を魚ごとに分けた。コイの 4 コマの表では、ブラックバスの尾・胸びれ・口が実物と合わなかったため（2026-12-23） → 12 コマと、口を開いた体に差し替える組み方は forge に戻した（PR #19）。ブラックバスの部品は戻さない（ゲームの絵）
- `tools/fish_compose.py` が、設定に無い番号の残ったコマを書くときに消し、`--check` で「余り」として落とすようにした。12 コマから 4 コマに減らすと、古いコマがシートに混ざるため。PR #11 のレビューの指摘（2026-12-23） → forge に戻した（PR #19）
- `tools/fish_compose.py` の `mouth` に `null`（口を動かさない）を足した。口を動かすのは一部の魚だけと決まったため（2026-12-23） → forge に戻した（PR #19）
- ブルーギルとミナミメダカの色（色見本 `gillolive_*`・`medakagray_*`、用途の色 `bluegill_*`・`medaka_*`）・部品・組み方・動きの記録を足した（2026-12-23） → 戻さない（ゲームの絵）
- `tools/fish_compose.py` の `mouth` に、口を開くコマで体のほかの部品（目など）も差し替える書き方を足し、ライギョの色（色見本 `snakeolive_*`、用途の色 `raigyo_*`）・部品・組み方を足した。口を大きく開くと頭ごと上がり、目も動くため（2026-12-23） → 目なども差し替える書き方は forge に戻した（PR #19。12 コマの表と動きの記録の例もライギョ）。ライギョの色・部品・組み方は戻さない（ゲームの絵）
- フナとザリガニの色（色見本 `cruciantan_*`・`crayred_*`、用途の色 `funa_*`・`zarigani_*`）・部品・組み方・動きの記録を足した（2026-12-23） → 戻さない（ゲームの絵）
- けいりゅうの 8 種（ウグイ・アブラハヤ・タカハヤ・カマツカ・ニジマス・イワナ・アマゴ・オオサンショウウオ）の色（色見本 `daceblue_*`・`minnowband_*`・`minnowtan_*`・`gudgeonsand_*`・`troutpink_*`・`charrolive_*`・`parrsilver_*`・`giantbrown_*`、用途の色 `<魚の ID>_*`）・部品・組み方・動きの記録を足した。足のある大物（オオサンショウウオ）は、前足と後ろ足を別の欄（`leg_front`・`leg_rear`）にした（2026-12-23） → 戻さない（ゲームの絵）
- かわの 7 種（オイカワ・カワムツ・アユ・ニゴイ・タモロコ・ニホンウナギ・ホトケドジョウ）の色（色見本 `chubteal_*`・`chubolive_*`・`ayuolive_*`・`steedsilver_*`・`gudgeontan_*`・`eelbrown_*`・`loachsand_*`、用途の色 `<魚の ID>_*`）・部品・組み方・動きの記録を足した（2026-12-23） → 戻さない（ゲームの絵）
- いその 9 種（メジナ・カサゴ・ウツボ・メバル・イシダイ・カワハギ・アオリイカ・クエ・ナヌカザメ）の色（色見本 `opaleyeblue_*`・`rockfishred_*`・`morayyellow_*`・`rockfishbrown_*`・`beakstripe_*`・`filefishpink_*`・`squidamber_*`・`grouperbrown_*`・`swellsharktan_*`、用途の色 `<魚の ID>_*`）・部品・組み方・動きの記録を足した。ウツボは体の波を尾の部品 12 個で、アオリイカは胴を囲むひれを部品 `fin_*` で動かす（2026-12-23） → 戻さない（ゲームの絵）
- ひがたの 8 種（マハゼ・ボラ・アナゴ・クロダイ・アカエイ・マダコ・スズキ・トビハゼ）の色（色見本 `gobysand_*`・`mulletgray_*`・`congerbrown_*`・`breamsilver_*`・`raybrown_*`・`octopusred_*`・`bassilver_*`・`mudgray_*`、用途の色 `<魚の ID>_*`）・部品・組み方・動きの記録を足した（2026-12-23） → 戻さない（ゲームの絵）
- すなはまの 7 種（シロギス・イシガレイ・マゴチ・マアジ・イワシ・ヒラメ・ホシガレイ）の色（色見本 `pearlsand_*`・`stonebrown_*`・`flatheadsand_*`・`jacksilver_*`・`sardineblue_*`・`flounderolive_*`・`starumber_*`、用途の色 `<魚の ID>_*`）・部品・組み方・動きの記録を足した。平たい魚は、ふちのひれ（`dorsal`・`anal`）を波の形ごとに描き、腹びれが動くマアジは腹びれを別の欄（`pelvic`）にした（2026-12-23） → 戻さない（ゲームの絵）
- ぬまの残り 3 種（ナマズ・ドジョウ・テナガエビ）の色（色見本 `catfishmud_*`・`loachbrown_*`・`prawnbrown_*`、用途の色 `<魚の ID>_*`）・部品・組み方・動きの記録を足した。ナマズは口を大きく開くコマで目も差し替える（2026-12-24） → 戻さない（ゲームの絵）
- `stand` 型（`types/stand/SPEC.md`・`palette/uses/stand.json`・`tools/palette.py` の `TYPES`・`assets/stand/` 37 点）を足し、`tile` 型の水と海岸のセットを 216 点の「フィールドのセット」に描き直した（色見本と `uses/tile.json` の `field_*`、`layouts/big_fish.txt`）。前のセットだけで使っていた絵は消した。歩く画面の質が魚と釣る画面の背景に比べて低いという依頼者の指摘のため。木・家は 16×16 に収まらないので型を分けた（2026-12-24） → `stand` 型と、ふちの重ね方の決まりは forge に戻した（PR #17。見本の絵は character-tactics の写しから入れた）。残りの絵は戻さない（ゲームの絵）
- 色の一覧を魚ごとのファイル（`palette/swatches/*.json`・`palette/uses/<型>/*.json`）にも分けて置けるようにし、fish 型に 24x24 のコマを足し、`silhouette_check.py`・`fish_page.py` が魚の表と名簿を並べて読み、`fish_check.py --roster` が名簿の大きさと照らすようにした。表に無い ID は `silhouette_check.py` が落とす。何人かで並行して魚を描くため（2026-12-24） → forge に戻した（PR #15・#19。色のファイル分けは #15、ほかは #19。`--fish`・`--areas` は任意にした）
- 足す 42 種の色・部品・組み方・動きの記録を足す（色は魚ごとのファイル、動きの表は `types/fish/moves/<列>.md`）。影は実物の形を優先し、似た組は理由を `checks/fish_similar.json` に書いて通す決まりにした。big-fish-journey の魚を 91 種に増やすため（2026-12-24） → 影は実物の形を優先する決まりは forge に戻した（PR #19）。42 種の絵・動きの記録と `moves/` の表は戻さない（ゲームの絵）
- `tools/export.py` が `assets/fish_zukan/` の魚のシートも `build/fish_zukan/` に作るようにした。図鑑だけ別の絵を出すため（モクズガニの正面の絵）。このとき 10 種（列 now）の絵をゲームに入れた（2026-12-24） → 戻さない（図鑑専用の置き場。forge の仕様の PR 5 の節で決めた）
- `tools/fish_page.py` が、魚の表の `caughtScale`（釣れた画面の拡大）を見るようにした。リュウグウノツカイを 48x24 で描き直した（大物でない魚で 48x24 は初めて） → `caughtScale` は forge に戻した（PR #19）。リュウグウノツカイは戻さない（ゲームの絵）
- 大きな釣り船（`assets/stand/ship.txt`、根元 6×10 マス）と、海の潮の流れ（`water_current_salt_<0-3>`、色見本 `sw_current_*`、用途の色 `water_salt_current_*`）を足した。船で行く場所 おき のため（2026-12-24） → 戻さない（ゲームの絵）
- ヤシの木 3 点（`assets/stand/palm_*`）と、浅い水に重ねるサンゴ 5 点（`assets/tile/coral_*`、色見本 `coralpink_*`、用途の色 `coral_*`）と、陸に接する桟橋の板（`assets/tile/pier_e_land_*`）を足した。船で行く場所 さんごのうみ のため（2026-12-24） → 戻さない（ゲームの絵）
- `scene` に、さんごのうみ の釣る画面の部品 9 点（`coral_*`・`anemone`・`palm_shore`・`far_coral`）と、用途の色 `scene_coral*`・`scene_palm_*`・`scene_outer_sea`・`scene_lagoon` を足し、`types/scene/SPEC.md` に糸の色と紛れない色の決まりを書いた。big-fish-journey（2026-12-24） → 糸の色と紛れない色の決まりは forge に戻した（PR #18）。絵と色は戻さない（ゲームの絵）
- さんごのうみ の頼む人（島のダイバー `requester_coral`）の部品・組み方・検査の設定と、用途の色 `suit_*`・`mask_*`・`fin_yellow_*` を足した。big-fish-journey（2026-12-24） → 戻さない（ゲームの絵）
- 暗い海の水 5 点（`assets/tile/water_deep_abyss_*`）と、海の底の岩山 10 点（尾根 `assets/tile/seamount_*` と、暗いすそ `assets/tile/seabed_*`、色見本 `abysswater_*`・`seamount_*`、用途の色 `water_abyss_*`・`tile_seamount_*`）を足した。船で行く場所 しんかい のため（2026-12-25） → 戻さない（ゲームの絵）
- しんかい の釣る画面の部品 9 点（`assets/scene/{far_deep,abyss_top,abyss_body,seamount_a,seamount_b,seamount_c,sea_lily,glow_jelly,glow_dots}`、色見本 `abyssrock_*`・`glowteal_*`・`offsea_navy`）を足した（2026-12-25） → 戻さない（ゲームの絵）
- しんかい の頼む人（博士 `requester_deep`）の部品・組み方・検査の設定と、色（色見本 `chestnut_*`、用途の色 `hair_chestnut_*`・`labcoat_*`・`shirt_blue_*`・`shoe_ink_*`・`board_*`）を足した。big-fish-journey（2026-12-25） → 戻さない（ゲームの絵）
- 大工（`carpenter`、橋をかける人。正面の 4 コマ）の部品・組み方と、用途の色 `helmet_yellow_*`・`toolbag_*`・`belt_buckle`・`gear_wood_shadow`（色見本は既存）を足し、`types/unit/SPEC.md` に道具を使う人のコマを足した。大物を見せて進む流れのため（2026-12-25） → 道具を使う人のコマの決まりは forge に戻した（PR #18）。大工の部品と色は戻さない（ゲームの絵）
- `tools/sheet.py`・`tools/sheet_gif.py` が、正面の止まる 1 行と歩き 4 行だけのシート（`# frames: idle=4 walk=4`、戦わない人）を扱えるようにし、大工（`carpenter`）の歩く 4 向きの部品と組み方を足した。`types/unit/SPEC.md` に「歩くが戦わない人」の節を足した。橋を直した大工が次の橋へ歩くため。big-fish-journey（2026-12-25） → シートの道具と「歩くが戦わない人」の節は forge に戻した（PR #18）。大工の部品は戻さない（ゲームの絵）
- `tools/fish_check.py`・`tools/fish_sheet.py`・`tools/fish_page.py` が 80x40 の魚（名簿の `legend`）を扱えるようにし、`types/fish/SPEC.md` に大きさを足した。隠しボスのジンベエザメを、ほかの大物より大きく描くため（2026-12-27） → forge に戻した（PR #19）

forge に入れるときに直し、この写しにはまだ入れていないもの（PR #19）:

- `fish_motion.py`: 動画の保存やコマの入れ替えに失敗すると、前の動画・コマが消える。途中で切れた動画をそのまま記録する
- `fish_split.py`: 行数や行の長さが合わない絵を止めずに分ける。反転などの派生ファイルを分けると、読めない部品ができる
- `silhouette_check.py`: コマを名前で渡すと、`c3` でなくそのコマの影で比べる
- `fish_page.py`: 影の表の ID と場所に記号（`<` など）があると、表示が欠ける
- `fish_check.py`: 口を描かない生き物の一覧（`checks/fish_no_mouth.json`）が、`<ID>_gray.txt` という名前の下絵に効かない

## ゲームの開発が終わったら

上の候補と、このフォルダを足したコミットからの差分を材料に、forge の issue を出す。
差分は `git diff $(git log --format=%H --diff-filter=A -1 -- pixel-asset-forge/UPSTREAM.md) -- pixel-asset-forge/` で見られる。
取り込むときに、そのまま採用するか、抽象化してから入れるかを1件ずつ決める。
