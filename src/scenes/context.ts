import type { Rng } from '../core/rng';
import type { NextScene } from '../game/progress';
import type { SaveData } from '../save/save';
import type { WorldMap } from '../world/map';

export type SceneName = 'walk' | 'reel' | 'caught' | 'zukan' | 'clear' | 'ending' | 'title' | 'choose';

/** main.ts が持ち、各場面へ渡す */
export type GameContext = {
  map: WorldMap;
  /** 今のセーブ。persist で置き換わる */
  save: SaveData;
  /** セーブを置き換えて、localStorage に書く */
  persist(save: SaveData): void;
  /** いま保存されている最新のセーブを読み直す（別のタブで進んだ分を上書きしないため。保存できない環境ではメモリの中の最新） */
  latestSave(): SaveData;
  go(to: SceneName, arg?: unknown): void;
  rng: Rng;
  /** 続けて逃げられた回数。次の魚を弱くする。画面に出さず、セーブもしない */
  escapes: number;
};

/** 決まったつぎの場面へ移る */
export function goNext(ctx: GameContext, next: NextScene | { to: 'choose' }): void {
  if (next.to === 'clear') ctx.go('clear', next.arg);
  else ctx.go(next.to);
}
