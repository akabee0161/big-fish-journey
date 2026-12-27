import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelPendingVoice, playVoice, preloadVoice } from '../audio/voice';
import { CORNER_BUTTON } from '../render/corner-button';
import { emptySave } from '../save/save';
import type { GameContext } from './context';
import { createZukanScene } from './zukan';
import { drawFish } from '../render/placeholder';
import { CELL_H, CELL_W, HEADER_H, PROGRESS_H, PROGRESS_W, VIEW, layoutZukan } from './zukan-layout';

vi.mock('../audio/voice', () => ({ playVoice: vi.fn(), preloadVoice: vi.fn(), cancelPendingVoice: vi.fn() }));
vi.mock('../render/placeholder', () => ({ AREA_COLORS: {}, drawFish: vi.fn() }));

/** 一覧の最初の魚の詳しい画面を開いた図鑑 */
function openDetail() {
  const cell = layoutZukan({}).sections[0]!.cells[0]!;
  const ctx = { save: { ...emptySave(), caught: { [cell.fish.id]: 1 } }, go: vi.fn() } as unknown as GameContext;
  const scene = createZukanScene(ctx);
  const at = { x: cell.x + CELL_W / 2, y: VIEW.y + cell.y + CELL_H / 2, id: 1 };
  scene.onPointer({ kind: 'down', ...at });
  scene.onPointer({ kind: 'up', ...at });
  return { scene, fish: cell.fish };
}

describe('図鑑の進み具合を押す', () => {
  beforeEach(() => vi.clearAllMocks());

  const { sections } = layoutZukan({});
  const target = sections[2]!;
  const fish = target.cells[0]!.fish;
  /** 進み具合の 3 番目の枠 */
  const PLACE = { x: 2 * PROGRESS_W + PROGRESS_W / 2, y: HEADER_H + PROGRESS_H / 2 };
  /** 飛んだ後に、その場所の最初の魚が出る位置 */
  const AFTER = { x: target.cells[0]!.x + CELL_W / 2, y: VIEW.y + target.cells[0]!.y - target.headerY + CELL_H / 2 };

  function open() {
    const caught = Object.fromEntries(sections.flatMap((s) => s.cells.map((c) => [c.fish.id, 1])));
    const ctx = { save: { ...emptySave(), caught }, go: vi.fn() } as unknown as GameContext;
    return createZukanScene(ctx);
  }

  const tap = (scene: ReturnType<typeof open>, at: { x: number; y: number }, id = 1) => {
    scene.onPointer({ kind: 'down', ...at, id });
    scene.onPointer({ kind: 'up', ...at, id });
  };

  it('その場所の魚の所へ飛ぶ', () => {
    const scene = open();
    tap(scene, PLACE);
    tap(scene, AFTER);
    expect(preloadVoice).toHaveBeenCalledWith(fish.id);
  });

  it('詳しい画面を開いている間は飛ばない', () => {
    const scene = open();
    tap(scene, AFTER); // 一番上の一覧の魚を開く
    scene.onPointer({ kind: 'down', ...PLACE, id: 1 }); // 閉じるだけ
    vi.clearAllMocks();
    tap(scene, AFTER);
    expect(preloadVoice).not.toHaveBeenCalledWith(fish.id);
  });

  it('一覧に指を置いたまま別の指で押しても、置いた指を離したときに詳しい画面を開かない', () => {
    const scene = open();
    scene.onPointer({ kind: 'down', ...AFTER, id: 1 });
    tap(scene, PLACE, 2);
    scene.onPointer({ kind: 'up', ...AFTER, id: 1 });
    expect(preloadVoice).not.toHaveBeenCalled();
  });
});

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

describe('図鑑の魚の絵', () => {
  afterEach(() => vi.unstubAllGlobals());
  beforeEach(() => vi.clearAllMocks());
  const noop = new Proxy({}, { get: () => () => {}, set: () => true }) as unknown as CanvasRenderingContext2D;

  it('一覧も詳しい画面も、図鑑の絵で描くように頼む', () => {
    vi.stubGlobal('Path2D', class {});
    const { scene, fish } = openDetail();
    scene.draw(noop, noop, undefined as never);
    const calls = vi.mocked(drawFish).mock.calls;
    expect(calls.length).toBeGreaterThan(1);
    expect(calls.filter((c) => c[1].id === fish.id)).toHaveLength(2); // 一覧と詳しい画面
    for (const c of calls) expect(c[7]).toBe(true);
  });
});

describe('図鑑の ×', () => {
  const at = { x: CORNER_BUTTON.x + 5, y: CORNER_BUTTON.y + 5, id: 1 };

  it('開いた直後の連打では閉じず、0.4 秒後は閉じる', () => {
    const go = vi.fn();
    const scene = createZukanScene({ save: emptySave(), go } as unknown as GameContext);
    scene.onPointer({ kind: 'down', ...at });
    expect(go).not.toHaveBeenCalled();
    scene.update(0.4);
    scene.onPointer({ kind: 'down', ...at });
    expect(go).toHaveBeenCalledWith('walk');
  });
});

describe('詳しい画面の × の連打', () => {
  beforeEach(() => vi.clearAllMocks());
  /** 詳しい画面の × の所。閉じた後の一覧では、進み具合の下の段にあたる */
  const at = { x: 228, y: 108, id: 1 };
  const first = layoutZukan({}).sections[0]!.cells[0]!;
  /** 飛んでいなければ、一覧の最初の魚がある所 */
  const cell = { x: first.x + CELL_W / 2, y: VIEW.y + first.y + CELL_H / 2, id: 1 };
  const tap = (scene: ReturnType<typeof openDetail>['scene'], p: typeof at) => {
    scene.onPointer({ kind: 'down', ...p });
    scene.onPointer({ kind: 'up', ...p });
  };

  it('閉じた直後の 2 度目の押しでは、一覧が飛ばない。0.4 秒後は押せる', () => {
    const { scene, fish } = openDetail();
    tap(scene, at); // 閉じる
    tap(scene, at); // 連打
    scene.update(0.4);
    vi.clearAllMocks();
    tap(scene, cell);
    expect(preloadVoice).toHaveBeenCalledWith(fish.id);
  });
});
