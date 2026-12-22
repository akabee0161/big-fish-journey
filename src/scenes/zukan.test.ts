import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelPendingVoice, playVoice } from '../audio/voice';
import { emptySave } from '../save/save';
import type { GameContext } from './context';
import { createZukanScene } from './zukan';
import { CELL_H, CELL_W, VIEW, layoutZukan } from './zukan-layout';

vi.mock('../audio/voice', () => ({ playVoice: vi.fn(), preloadVoice: vi.fn(), cancelPendingVoice: vi.fn() }));

/** 一覧の最初の魚の詳しい画面を開いた図鑑 */
function openDetail() {
  const cell = layoutZukan().sections[0]!.cells[0]!;
  const ctx = { save: { ...emptySave(), caught: { [cell.fish.id]: 1 } }, go: vi.fn() } as unknown as GameContext;
  const scene = createZukanScene(ctx);
  const at = { x: cell.x + CELL_W / 2, y: VIEW.y + cell.y + CELL_H / 2, id: 1 };
  scene.onPointer({ kind: 'down', ...at });
  scene.onPointer({ kind: 'up', ...at });
  return { scene, fish: cell.fish };
}

describe('図鑑の声', () => {
  beforeEach(() => vi.clearAllMocks());

  it('名前を押すと鳴らす', () => {
    const { scene, fish } = openDetail();
    scene.onPointer({ kind: 'down', x: 135, y: 282, id: 1 });
    expect(playVoice).toHaveBeenCalledWith(fish.id);
    expect(cancelPendingVoice).not.toHaveBeenCalled();
  });

  it('詳しい画面を閉じたら、鳴り始める前の声を取り消す（次の魚の画面で前の名前が鳴らないように）', () => {
    const { scene } = openDetail();
    scene.onPointer({ kind: 'down', x: 135, y: 282, id: 1 });
    scene.onPointer({ kind: 'down', x: 5, y: 5, id: 1 });
    expect(cancelPendingVoice).toHaveBeenCalledTimes(1);
  });
});
