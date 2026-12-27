// せりふの表。だれがいつ言うかは journey.ts。人物の口調と手がかりの決まりは docs/story/story.md。
// 1 行 13 字まで、1 段 3 行まで（魚の絵か影を出す段は 2 行まで）、ひらがなとカタカナだけ。
import type { AreaId } from '../core/types';
import type { Look } from '../save/save';

/** 頼む人のせりふ。ask は頼む（魚の影を出す）、thanks はお礼、hint は大物の場所、after は大物を釣ったあと */
export type PersonLines = { ask: string[]; thanks: string[]; hint: string[]; after: string[] };

export const REQUESTER_LINES: Record<AreaId, PersonLines> = {
  pond: {
    ask: ['ナマズの ひげと', 'わしの ひげを くらべたい'],
    thanks: ['ほっほっ！ わしの', 'ひげの かちじゃ！', 'おおものを おしえよう'],
    hint: ['おおものは', 'きいろい わの なかじゃ'],
    after: ['りっぱな ライギョじゃ', 'でも ほしは ないのう'],
  },
  brook: {
    ask: ['フナって むしとりあみで', 'とれるかなあ？'],
    thanks: ['わあ！ ぴちぴち！', 'おおものの ばしょ', 'おしえて あげる！'],
    hint: ['きいろい わの なかに', 'おおものが いるよ！'],
    after: ['ウナギは にょろにょろ', 'あみから にげちゃうね！'],
  },
  stream: {
    ask: ['やっほー！ ドジョウを', 'みせて くれー！'],
    thanks: ['やっほー！ ありがとう！', 'おおものの ばしょを', 'おしえるぞー！'],
    hint: ['きいろい わの なかだ', 'そーっと なげるんだぞ'],
    after: ['オオサンショウウオか！', 'いわかと おもったぞ！'],
  },
  beach: {
    ask: ['アユって すいかの', 'においが するの？'],
    thanks: ['ほんとだ！ いい におい！', 'おれいに おおものを', 'おしえちゃう！'],
    hint: ['きいろい わの なかよ', 'すなに かくれてるの'],
    after: ['ヒラメの めって', 'ひだりに ふたつなのね！'],
  },
  tideflat: {
    ask: ['シロギスは きれいだねえ', 'また みたいねえ'],
    thanks: ['まあ きれいだねえ！', 'おおものの ばしょを', 'おしえようね'],
    hint: ['おおものは', 'きいろい わの なかだよ'],
    after: ['スズキは おおきくなると', 'なまえが かわるんだよ'],
  },
  rocky: {
    ask: ['マハゼの かおを みると', 'わらっちまうんだ'],
    thanks: ['わっはっは！ この かお！', 'おおものの ばしょを', 'おしえるぜ！'],
    hint: ['きいろい わの なかだ', 'いわに かくれてるぜ'],
    after: ['クエを つったのか！', 'おまえ やるなあ！'],
  },
  port: {
    ask: ['カサゴは とげとげで', 'かっこいいのよ'],
    thanks: ['ありがとう！', 'おおものの ばしょを', 'おしえるわ！'],
    hint: ['きいろい わの なかよ', 'ぎんいろに ひかるわ'],
    after: ['タチウオは たって', 'およぐのよ。すごいでしょ'],
  },
  offshore: {
    ask: ['マサバを みると', 'おなかが なるんだなあ'],
    thanks: ['ぐうー… はっ！', 'おおものの ばしょを', 'おしえるよ！'],
    hint: ['きいろい わの なかだよ', 'ぐうー…'],
    after: ['クロマグロ！ おすしが…', 'たべないよ！ ほんとだよ'],
  },
  coral: {
    ask: ['カツオは ねるときも', 'およぐんだってさ！'],
    thanks: ['かっこいいなあ！', 'おおものの ばしょを', 'おしえるよ！'],
    hint: ['きいろい わの なかさ', 'そっと ちかづこう'],
    after: ['メガネモチノウオは', 'おでこが ぽっこりさ！'],
  },
  deep: {
    ask: ['カクレクマノミを', 'しらべたいの！'],
    thanks: ['まあ！ すてき！', 'おおものの ばしょを', 'おしえるわね'],
    hint: ['きいろい わの なかよ', 'とっても おおきいの'],
    after: ['ほしの さかなは', 'みつかったかしら？'],
  },
};

/** 大物を見せたときの、感想・手がかり・締め */
export type ShowLines = { praise: string[]; clue: string[]; close: string[] };

const carpenterShow = (...clue: string[]): ShowLines => ({
  praise: ['すごい おおものだ！', 'でも せなかに', 'ほしは ないなあ'],
  clue,
  close: ['げんきが でた！', 'はしを なおすよ！'],
});

/** キーは、見せる大物の場所。いそ までは大工、みなと からは船長 */
export const SHOW_LINES: Record<Exclude<AreaId, 'deep'>, ShowLines> = {
  pond: carpenterShow('ほしの さかなは', 'うみに いるらしいよ'),
  brook: carpenterShow('くちが', 'とっても おおきいんだ'),
  stream: carpenterShow('はが ちいさくて', 'かまないんだって'),
  beach: carpenterShow('とっても', 'やさしいんだって'),
  tideflat: carpenterShow('のんびり', 'およぐんだって'),
  rocky: carpenterShow('はしより ずっと', 'おおきいんだって'),
  port: {
    praise: ['りっぱな おおものね！', 'でも ほしは ないわ'],
    clue: ['ちいさな えびを', 'すいこんで たべるそうよ'],
    close: ['ふねに のせて あげる！'],
  },
  offshore: {
    praise: ['おもくて ふねが', 'ゆれちゃうわ！'],
    clue: ['あたたかい うみが', 'すきらしいわ'],
    close: ['さんごの うみへ', 'いって みましょう！'],
  },
  // これだけは、わざと違う方（ダイオウイカ）へ思わせる
  coral: {
    praise: ['おしい！', 'ほしは ないわね'],
    clue: ['くらい うみの そこに', 'ぬしが いるんですって！'],
    close: ['いよいよね！', 'しんかいへ いくわよ！'],
  },
};

export const CARPENTER_LINES = {
  hello: ['ぼくは だいく！', 'はしが こわれて', 'とおれないんだ'],
  ask: (areaName: string): string[] => [`${areaName}の おおものを`, 'みせて くれたら', 'げんきに なおすよ！'],
};

/** 主人公が自分を呼ぶ言葉 */
export const me = (look: Look | null): string => (look === 'girl' ? 'わたし' : 'ぼく');

/** 始まり。おじいさんの話（story・star・doubt）→ 主人公（vow）→ おじいさん（start） */
export const INTRO_LINES = {
  story: ['わしは むかし', 'すごい さかなを', 'みたんじゃ'],
  star: ['しまみたいに おおきくて', 'せなかに ほしが あった'],
  doubt: ['でも だれも', 'しんじて くれんのじゃ'],
  vow: (look: Look | null): string[] => [`${me(look)}は しんじるよ！`, 'ぜったい みつける！'],
  start: ['ほっほっ！ たのもしい！', 'まずは ぬまの さかなを', 'つって みるんじゃ'],
};

export const PLAYER_LINES = {
  sure: ['うん！ まかせて！'],
  showWant: ['つって きたよ！ みて！'],
  alreadyHave: ['もう つったよ！ みて！'],
  showBig: ['みて！ おおものだよ！'],
  /** 頼まれごとの話の続きに、船長へ大物を見せるとき */
  showBigToo: ['それから これも みて！'],
};
