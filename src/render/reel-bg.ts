// 釣る画面の背景。地形は data/shores.ts、底の高さは world/shore.ts。
import type { AreaId, SpotKind } from '../core/types';
import { SHORES } from '../data/shores';
import { floorY } from '../world/shore';
import { LOGICAL_H, LOGICAL_W } from './viewport';

const SKY = '#bfe6f5';
/** 水の色を 1 段深くする高さ */
const BAND = 64;

const MATERIAL: Record<AreaId, { land: string; body: string }> = {
  pond: { land: '#86c46f', body: '#5a4a32' },
  brook: { land: '#9a9a96', body: '#7d7360' },
  stream: { land: '#8a8f98', body: '#6b6f78' },
  beach: { land: '#e8d9a0', body: '#e6d3a1' },
  tideflat: { land: '#8a7a5a', body: '#7a6a4a' },
  rocky: { land: '#9a9a96', body: '#4a4f5a' },
};

/** camX は画面の左端の世界の x（2 の倍数） */
export function drawReelBg(
  p: CanvasRenderingContext2D, area: AreaId, spot: SpotKind, camX: number, t: number,
): void {
  const { surfaceY, water } = SHORES[area];
  p.fillStyle = SKY;
  p.fillRect(0, 0, LOGICAL_W, surfaceY);

  // 水: 深さで段に分け、境目は 2px の市松でつなぐ
  water.forEach((color, i) => {
    const top = surfaceY + i * BAND;
    p.fillStyle = color;
    p.fillRect(0, top, LOGICAL_W, LOGICAL_H - top);
    if (i === 0) return;
    for (let x = 0; x < LOGICAL_W; x += 4) {
      p.fillRect(x, top - 2, 2, 2);
      p.fillRect(x + 2, top - 4, 2, 2);
    }
  });

  // 底と岸: 2px の列ごとに、折れ線の下を塗る
  const { land, body } = MATERIAL[area];
  for (let sx = 0; sx < LOGICAL_W; sx += 2) {
    const fy = Math.round(floorY(area, spot, camX + sx) / 2) * 2;
    p.fillStyle = body;
    p.fillRect(sx, fy, 2, LOGICAL_H - fy);
    if (fy < surfaceY) {
      p.fillStyle = land;
      p.fillRect(sx, fy, 2, 8);
    }
  }

  // 水面のきらめき（水のある所だけ）
  p.fillStyle = 'rgba(255, 255, 255, 0.6)';
  for (let i = 0; i < 8; i++) {
    const wx = (((i * 53 + t * 20 - camX) % 424) + 424) % 424;
    const x = Math.floor(wx / 2) * 2 - 40;
    if (floorY(area, spot, camX + x) > surfaceY + 8) p.fillRect(x, surfaceY + 2 + (i % 2) * 4, 12, 2);
  }
}
