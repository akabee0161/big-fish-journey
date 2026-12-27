export type Vec2 = { x: number; y: number };

export type AreaId = 'pond' | 'brook' | 'stream' | 'beach' | 'tideflat' | 'rocky' | 'port' | 'offshore' | 'coral' | 'deep';

/** 投げる位置の種類: 岸の近く・深いところ・草のそば・岩のかげ・流れ */
export type SpotKind = 'shore' | 'deep' | 'weed' | 'rock' | 'current';

/** 魚ごとの強さ */
export type Fight = {
  /** 引く強さ 0〜1 */
  strength: number;
};

export type Fish = {
  id: string;
  name: string;
  area: AreaId;
  /** 位置の種類ごとの出やすさ（重み）。大物は大物の位置だけで釣れるので空でよい */
  weights: Partial<Record<SpotKind, number>>;
  big: boolean;
  rare: boolean;
  /** 隠しボス。大物・珍しい魚・場所の魚の数に数えず、抽選にも出さない（ジンベエザメだけ） */
  legend?: boolean;
  fight: Fight;
  /** 仮の絵の色 */
  color: string;
  /** 釣れた画面と図鑑の詳しい画面での拡大（整数）。無ければ普通 4・大物 3（隠しボスは render/fish-sprites.ts の fishScale）。実物が小さく、4 倍だと大きすぎる魚に付ける */
  caughtScale?: number;
};
