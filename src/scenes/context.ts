import type { Rng } from '../core/rng';
import type { SaveData } from '../save/save';
import type { WorldMap } from '../world/map';

export type SceneName = 'walk' | 'reel' | 'caught' | 'zukan' | 'clear' | 'title' | 'choose';

/** main.ts が持ち、各場面へ渡す */
export type GameContext = {
  map: WorldMap;
  /** 今のセーブ。persist で置き換わる */
  save: SaveData;
  /** セーブを置き換えて、localStorage に書く */
  persist(save: SaveData): void;
  go(to: SceneName, arg?: unknown): void;
  rng: Rng;
};
