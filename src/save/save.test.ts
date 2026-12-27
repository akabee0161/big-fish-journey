import { describe, expect, test } from 'vitest';
import { SAVE_KEY, emptySave, latestSave, loadSave, parseSave, safeStorage, writeSave } from './save';

describe('parseSave', () => {
  test('null と壊れた JSON は emptySave', () => {
    expect(parseSave(null)).toEqual(emptySave());
    expect(parseSave('{壊れた')).toEqual(emptySave());
  });

  test('JSON でもオブジェクトでなければ emptySave', () => {
    expect(parseSave('123')).toEqual(emptySave());
    expect(parseSave('null')).toEqual(emptySave());
  });

  test('version が 1・2 でないデータは emptySave', () => {
    expect(parseSave(JSON.stringify({ version: 3, caught: { medaka: 3 } }))).toEqual(emptySave());
  });

  test('読んだ結果は version 2', () => {
    expect(parseSave(JSON.stringify({ version: 1 })).version).toBe(2);
    expect(emptySave().version).toBe(2);
  });

  describe('魚の表の差し替え前（version 1）の大物を、今の大物に引き継ぐ', () => {
    test('旧い大物を釣っていた場所は、今の大物を釣った扱いになり、開いたままになる', () => {
      const raw = JSON.stringify({ version: 1, caught: { koi: 2, sogyo: 1, sakuramasu: 3, ishidai: 1, hirame: 1, suzuki: 1 } });
      const c = parseSave(raw).caught;
      expect(c.raigyo).toBe(2);
      expect(c.unagi).toBe(1);
      expect(c.osansho).toBe(3);
      expect(c.kue).toBe(1);
      // 今も居る魚の記録はそのまま、居なくなった魚の記録は残さない
      expect(c.koi).toBe(2);
      expect(c.hirame).toBe(1);
      expect(c.sogyo).toBeUndefined();
      expect(c.sakuramasu).toBeUndefined();
    });

    test('釣っていない場所の大物は増やさない', () => {
      expect(parseSave(JSON.stringify({ version: 1, caught: { funa: 1 } })).caught).toEqual({ funa: 1 });
    });

    test('今の大物の記録が既にあれば、大きいほうを残す', () => {
      const raw = JSON.stringify({ version: 1, caught: { koi: 2, raigyo: 5 } });
      expect(parseSave(raw).caught.raigyo).toBe(5);
    });

    test('version 2 のデータには引き継ぎをしない（コイを釣っても雷魚は増えない）', () => {
      const raw = JSON.stringify({ version: 2, caught: { koi: 2 } });
      expect(parseSave(raw).caught).toEqual({ koi: 2 });
    });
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

  test('introSeen は真偽値のときだけ使い、無ければ見ていない', () => {
    expect(emptySave().introSeen).toBe(false);
    expect(parseSave(JSON.stringify({ version: 2, introSeen: true })).introSeen).toBe(true);
    expect(parseSave(JSON.stringify({ version: 2, introSeen: 'yes' })).introSeen).toBe(false);
  });

  test('clearSeen は真偽値のときだけ使う', () => {
    expect(parseSave(JSON.stringify({ version: 1, clearSeen: true })).clearSeen).toBe(true);
    expect(parseSave(JSON.stringify({ version: 1, clearSeen: 'yes' })).clearSeen).toBe(false);
  });

  test('legendSeen の無い・真偽値でない保存は false、true はそのまま読む', () => {
    expect(emptySave().legendSeen).toBe(false);
    expect(parseSave(JSON.stringify({ version: 2, legendSeen: 1 })).legendSeen).toBe(false);
    expect(parseSave(JSON.stringify({ version: 2, legendSeen: true })).legendSeen).toBe(true);
  });

  test('allClearSeen の無い・真偽値でない保存は false、true はそのまま読む', () => {
    expect(emptySave().allClearSeen).toBe(false);
    expect(parseSave(JSON.stringify({ version: 2, clearSeen: true })).allClearSeen).toBe(false);
    expect(parseSave(JSON.stringify({ version: 2, allClearSeen: 'yes' })).allClearSeen).toBe(false);
    expect(parseSave(JSON.stringify({ version: 2, allClearSeen: true })).allClearSeen).toBe(true);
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
    const data = { version: 2 as const, caught: { medaka: 2, funa: 1 }, requestsDone: ['pond' as const], player: { x: 5, y: 6 }, introSeen: true, clearSeen: true, allClearSeen: true, legendSeen: true, look: 'girl' as const, shown: ['pond' as const], met: ['pond' as const, 'brook' as const] };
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

describe('look（男の子か女の子か）', () => {
  test('look が無い version 2 のセーブは look が null', () => {
    expect(parseSave(JSON.stringify({ version: 2, caught: {} })).look).toBeNull();
  });
  test('look が girl なら girl', () => {
    expect(parseSave(JSON.stringify({ version: 2, look: 'girl' })).look).toBe('girl');
  });
  test('知らない look は null', () => {
    expect(parseSave(JSON.stringify({ version: 2, look: 'cat' })).look).toBeNull();
  });
  test('version 1 のセーブは look が null', () => {
    expect(parseSave(JSON.stringify({ version: 1, caught: {} })).look).toBeNull();
  });
  test('emptySave は look が null', () => {
    expect(emptySave().look).toBeNull();
  });
  test('書いて読むと look が残る', () => {
    const mem = new Map<string, string>();
    const st = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    writeSave(st, { ...emptySave(), look: 'boy' });
    expect(loadSave(st).look).toBe('boy');
  });
});

describe('latestSave（選ぶ操作が読み直す、保存済みの最新）', () => {
  const store = (raw: string | null | 'throw') => ({
    getItem: () => {
      if (raw === 'throw') throw new Error('読めない');
      return raw;
    },
  });
  const memory = { ...emptySave(), caught: { funa: 2 } };
  test('保存されているものがあればそれを返す（別のタブで進んだ分）', () => {
    const saved = { ...emptySave(), caught: { koi: 5 } };
    expect(latestSave(store(JSON.stringify(saved)), memory, false).caught).toEqual({ koi: 5 });
  });
  test('読めなかったときは、空のセーブでなくメモリの中の最新を返す', () => {
    expect(latestSave(store('throw'), memory, false)).toBe(memory);
  });
  test('何も保存されていなければメモリの中の最新を返す', () => {
    expect(latestSave(store(null), memory, false)).toBe(memory);
  });
  test('直前の書き込みが失敗していたら、古い保存を読まずメモリの中の最新を返す', () => {
    const old = { ...emptySave(), caught: { koi: 5 } };
    expect(latestSave(store(JSON.stringify(old)), memory, true)).toBe(memory);
  });
});

describe('shown（大物を見せた場所）と met（はじめての話を済ませた場所）', () => {
  test('欄の無いセーブでダイオウイカを釣っていても、しんかい は見せたことにしない（博士の会話を飛ばさない）', () => {
    expect(parseSave(JSON.stringify({ version: 2, caught: { raigyo: 1, daiouika: 1 } })).shown).toEqual(['pond']);
  });

  const read = (v: object) => parseSave(JSON.stringify({ version: 2, ...v }));

  test('欄が無ければ、shown は大物の記録がある場所、met は頼みごとを済ませた場所', () => {
    const s = read({ caught: { raigyo: 1, unagi: 2, medaka: 1 }, requestsDone: ['pond', 'stream'] });
    expect(s.shown).toEqual(['pond', 'brook']);
    expect(s.met).toEqual(['pond', 'stream']);
    expect(s.version).toBe(2);
  });

  test('version 1 の旧い大物も、引き継いだ後に見せたことになる', () => {
    expect(parseSave(JSON.stringify({ version: 1, caught: { koi: 1, sogyo: 1 } })).shown).toEqual(['pond', 'brook']);
  });

  test('知らない場所と重なりは捨てる。配列でなければ、欄が無いときと同じ', () => {
    const s = read({ shown: ['pond', 'nowhere', 3, 'pond'], met: ['brook', null, 'brook'] });
    expect([s.shown, s.met]).toEqual([['pond'], ['brook']]);
    const odd = read({ caught: { raigyo: 1 }, requestsDone: ['pond'], shown: 'brook', met: { pond: true } });
    expect([odd.shown, odd.met]).toEqual([['pond'], ['pond']]);
  });

  test('空の配列は、まだ見せていない・話していないのまま', () => {
    const s = read({ caught: { raigyo: 1 }, requestsDone: ['pond'], shown: [], met: [] });
    expect([s.shown, s.met]).toEqual([[], []]);
  });
});
