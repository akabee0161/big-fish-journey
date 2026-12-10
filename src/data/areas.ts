import type { AreaId, Vec2 } from '../core/types';

/** 開く順 */
export const AREA_ORDER: AreaId[] = ['pond', 'brook', 'stream', 'beach', 'tideflat', 'rocky'];

export type Area = {
  id: AreaId;
  name: string;
  water: 'fresh' | 'salt';
  /** 大物が出る水のマス（マスの単位） */
  bigSpot: Vec2;
  /** 頼む人の立つマスと、頼む魚 */
  requester: { x: number; y: number; wantFishId: string };
};

// 座標は仮。Task 5 でマップに合わせる
export const AREAS: Record<AreaId, Area> = {
  pond: { id: 'pond', name: 'いけ', water: 'fresh', bigSpot: { x: 0, y: 0 }, requester: { x: 0, y: 0, wantFishId: 'funa' } },
  brook: { id: 'brook', name: 'おがわ', water: 'fresh', bigSpot: { x: 0, y: 0 }, requester: { x: 0, y: 0, wantFishId: 'namazu' } },
  stream: { id: 'stream', name: 'けいりゅう', water: 'fresh', bigSpot: { x: 0, y: 0 }, requester: { x: 0, y: 0, wantFishId: 'oikawa' } },
  beach: { id: 'beach', name: 'すなはま', water: 'salt', bigSpot: { x: 0, y: 0 }, requester: { x: 0, y: 0, wantFishId: 'yamame' } },
  tideflat: { id: 'tideflat', name: 'ひがた', water: 'salt', bigSpot: { x: 0, y: 0 }, requester: { x: 0, y: 0, wantFishId: 'kisu' } },
  rocky: { id: 'rocky', name: 'いそ', water: 'salt', bigSpot: { x: 0, y: 0 }, requester: { x: 0, y: 0, wantFishId: 'haze' } },
};
