import type { AreaId, Vec2 } from '../core/types';

/** 開く順 */
export const AREA_ORDER: AreaId[] = ['pond', 'brook', 'stream', 'beach', 'tideflat', 'rocky', 'port', 'offshore', 'coral', 'deep'];

/** 大物を全部釣るとクリアになる場所。場所を足しても変えない */
export const CLEAR_AREAS: AreaId[] = ['pond', 'brook', 'stream', 'beach', 'tideflat', 'rocky'];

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
  pond: { id: 'pond', name: 'ぬま', water: 'fresh', bigSpot: { x: 22, y: 84 }, requester: { x: 18, y: 79, wantFishId: 'namazu' } },
  brook: { id: 'brook', name: 'かわ', water: 'fresh', bigSpot: { x: 22, y: 52 }, requester: { x: 17, y: 52, wantFishId: 'funa' } },
  stream: { id: 'stream', name: 'けいりゅう', water: 'fresh', bigSpot: { x: 22, y: 5 }, requester: { x: 27, y: 9, wantFishId: 'dojo' } },
  beach: { id: 'beach', name: 'すなはま', water: 'salt', bigSpot: { x: 8, y: 124 }, requester: { x: 8, y: 112, wantFishId: 'ayu' } },
  tideflat: { id: 'tideflat', name: 'ひがた', water: 'salt', bigSpot: { x: 28, y: 122 }, requester: { x: 30, y: 112, wantFishId: 'shirogisu' } },
  rocky: { id: 'rocky', name: 'いそ', water: 'salt', bigSpot: { x: 55, y: 123 }, requester: { x: 54, y: 112, wantFishId: 'mahaze' } },
  port: { id: 'port', name: 'みなと', water: 'salt', bigSpot: { x: 74, y: 123 }, requester: { x: 66, y: 116, wantFishId: 'kasago' } },
  offshore: { id: 'offshore', name: 'おき', water: 'salt', bigSpot: { x: 16, y: 154 }, requester: { x: 11, y: 155, wantFishId: 'masaba' } },
  coral: { id: 'coral', name: 'さんごのうみ', water: 'salt', bigSpot: { x: 42, y: 166 }, requester: { x: 43, y: 156, wantFishId: 'katsuo' } },
  deep: { id: 'deep', name: 'しんかい', water: 'salt', bigSpot: { x: 77, y: 156 }, requester: { x: 71, y: 155, wantFishId: 'kakurekumanomi' } },
};
