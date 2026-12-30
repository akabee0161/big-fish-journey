// 魚の名前の声（public/voice/<魚の ID>.wav）が、魚の表と合うかを確かめる。
// 作り方は voice-sets/fish.json と voice-asset-forge/（docs/development.md「魚の名前の声」）。
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FISH } from '../data/fish';

const ROOT = join(__dirname, '..', '..');
const DIR = join(ROOT, 'public', 'voice');

type Manifest = { files: Record<string, { spec: { text: string }; sha256: string; seconds: number }> };
const readJson = <T>(name: string) => JSON.parse(readFileSync(join(ROOT, 'voice-sets', name), 'utf-8')) as T;

describe('魚の名前の声', () => {
  it('声のセットの id と文が、魚の表の ID と名前と同じ', () => {
    const set = readJson<{ entries: { id: string; text: string }[] }>('fish.json');
    expect(set.entries.map((e) => [e.id, e.text]).sort()).toEqual(FISH.map((f) => [f.id, f.name]).sort());
  });

  it('題の画面の話者の表示が、声を作った話者と同じ', () => {
    const { speaker_name } = readJson<{ speaker_name: string }>('fish.manifest.json');
    const title = readFileSync(join(ROOT, 'src', 'scenes', 'title.ts'), 'utf-8');
    expect(title).toContain(`'VOICEVOX:${speaker_name}'`);
  });

  it('全部の魚に WAV があり、余分な WAV が無い', () => {
    const wavs = readdirSync(DIR).filter((f) => f.endsWith('.wav'));
    expect(wavs.sort()).toEqual(FISH.map((f) => `${f.id}.wav`).sort());
  });

  it('記録が WAV の中身と魚の名前に合う（合わなければ声を作り直す）', () => {
    const { files } = readJson<Manifest>('fish.manifest.json');
    for (const fish of FISH) {
      const sha = createHash('sha256').update(readFileSync(join(DIR, `${fish.id}.wav`))).digest('hex');
      expect(files[fish.id]?.sha256, fish.id).toBe(sha);
      expect(files[fish.id]?.spec.text, fish.id).toBe(fish.name);
    }
  });

  it('声のセットの直し（accent・pitch など）が、作った声に入っている', () => {
    const set = readJson<{ entries: { id: string }[] }>('fish.json');
    const { files } = readJson<Manifest>('fish.manifest.json');
    for (const { id, ...written } of set.entries) {
      expect(files[id]!.spec, id).toEqual({ step: 4, ...written }); // step は書かなければ道具が既定の 4 を入れる
    }
  });

  it('1 つの声の長さが 0.3〜2.5 秒', () => {
    const { files } = readJson<Manifest>('fish.manifest.json');
    for (const fish of FISH) {
      const seconds = files[fish.id]?.seconds;
      expect(seconds, fish.id).toBeGreaterThanOrEqual(0.3);
      expect(seconds, fish.id).toBeLessThanOrEqual(2.5);
    }
  });
});
