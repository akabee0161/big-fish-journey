import { describe, expect, test } from 'vitest';
import { SAVE_KEY, emptySave, loadSave, parseSave, safeStorage, writeSave } from './save';

describe('parseSave', () => {
  test('null と壊れた JSON は emptySave', () => {
    expect(parseSave(null)).toEqual(emptySave());
    expect(parseSave('{壊れた')).toEqual(emptySave());
  });

  test('JSON でもオブジェクトでなければ emptySave', () => {
    expect(parseSave('123')).toEqual(emptySave());
    expect(parseSave('null')).toEqual(emptySave());
  });

  test('version が 1 でないデータは emptySave', () => {
    expect(parseSave(JSON.stringify({ version: 2, caught: { medaka: 3 } }))).toEqual(emptySave());
  });

  test('知らない魚の ID と、0 以下・整数でない数は捨て、ほかは残す', () => {
    const raw = JSON.stringify({
      version: 1,
      caught: { medaka: 3, funa: 0, namazu: -1, koi: 1.5, unknown: 4, oikawa: 'x' },
    });
    expect(parseSave(raw).caught).toEqual({ medaka: 3 });
  });

  test('requestsDone の知らない場所の ID は捨てる', () => {
    const raw = JSON.stringify({ version: 1, requestsDone: ['pond', 'nowhere', 3, 'pond', 'brook'] });
    expect(parseSave(raw).requestsDone).toEqual(['pond', 'brook']);
  });

  test('player が数でなければ null', () => {
    expect(parseSave(JSON.stringify({ version: 1, player: { x: 'a', y: 2 } })).player).toBeNull();
    expect(parseSave(JSON.stringify({ version: 1, player: { x: 3, y: null } })).player).toBeNull();
    expect(parseSave(JSON.stringify({ version: 1, player: null })).player).toBeNull();
    expect(parseSave(JSON.stringify({ version: 1, player: { x: 3.5, y: 4 } })).player).toEqual({ x: 3.5, y: 4 });
  });

  test('clearSeen は真偽値のときだけ使う', () => {
    expect(parseSave(JSON.stringify({ version: 1, clearSeen: true })).clearSeen).toBe(true);
    expect(parseSave(JSON.stringify({ version: 1, clearSeen: 'yes' })).clearSeen).toBe(false);
  });
});

describe('writeSave / loadSave', () => {
  const memory = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    };
  };

  test('書いて読むと同じ中身に戻る', () => {
    const s = memory();
    const data = { version: 1 as const, caught: { medaka: 2, funa: 1 }, requestsDone: ['pond' as const], player: { x: 5, y: 6 }, clearSeen: true };
    writeSave(s, data);
    expect(loadSave(s)).toEqual(data);
  });

  test('セーブの置き場のキー', () => {
    expect(SAVE_KEY).toBe('big-fish-journey:save:v1');
  });

  test('getItem が例外を投げても emptySave', () => {
    const s = { getItem: () => { throw new Error('blocked'); } };
    expect(loadSave(s)).toEqual(emptySave());
  });

  test('setItem が例外を投げても writeSave は投げない', () => {
    const s = { setItem: () => { throw new Error('quota'); } };
    expect(() => writeSave(s, emptySave())).not.toThrow();
  });
});

describe('safeStorage（localStorage を取り出すだけで例外になる環境）', () => {
  test('取り出せれば、そのまま使う', () => {
    const s = { getItem: () => 'x', setItem: () => {} } as unknown as Storage;
    expect(safeStorage(() => s)).toBe(s);
  });

  test('例外になるときは、メモリの中で読み書きを続ける', () => {
    const st = safeStorage(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(loadSave(st)).toEqual(emptySave());
    const data = { ...emptySave(), caught: { medaka: 2 } };
    writeSave(st, data);
    expect(loadSave(st)).toEqual(data);
  });
});
