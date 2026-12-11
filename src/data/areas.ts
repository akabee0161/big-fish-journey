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

// 座標はマスの単位。world.json のマップに合わせてある
export const AREAS: Record<AreaId, Area> = {
  pond: { id: 'pond', name: 'ぬま', water: 'fresh', bigSpot: { x: 13, y: 44 }, requester: { x: 8, y: 44, wantFishId: 'namazu' } },
  brook: { id: 'brook', name: 'かわ', water: 'fresh', bigSpot: { x: 21, y: 80 }, requester: { x: 17, y: 76, wantFishId: 'funa' } },
  stream: { id: 'stream', name: 'けいりゅう', water: 'fresh', bigSpot: { x: 22, y: 13 }, requester: { x: 14, y: 10, wantFishId: 'dojo' } },
  beach: { id: 'beach', name: 'すなはま', water: 'salt', bigSpot: { x: 6, y: 109 }, requester: { x: 7, y: 100, wantFishId: 'ayu' } },
  tideflat: { id: 'tideflat', name: 'ひがた', water: 'salt', bigSpot: { x: 23, y: 108 }, requester: { x: 24, y: 100, wantFishId: 'shirogisu' } },
  rocky: { id: 'rocky', name: 'いそ', water: 'salt', bigSpot: { x: 40, y: 109 }, requester: { x: 40, y: 100, wantFishId: 'mahaze' } },
};
