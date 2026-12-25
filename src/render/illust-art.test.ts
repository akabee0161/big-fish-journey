// 書き出した立ち絵（assets/illust/<名前>.png）が、forge の書き出しと同じで、ゲームの決まりに合うかを確かめる。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');

/** ゲームの名前 → forge のキャラクターの ID */
const FILES: Record<string, string> = {
  pond: 'requester_pond',
  brook: 'requester_brook',
  stream: 'requester_stream',
  beach: 'requester_beach',
  tideflat: 'requester_tideflat',
  rocky: 'requester_rocky',
  port: 'requester_port',
  offshore: 'requester_offshore',
  coral: 'requester_coral',
  deep: 'requester_deep',
  carpenter: 'carpenter',
  player_boy: 'player_boy',
  player_girl: 'player_girl',
};

const read = (name: string) => readFileSync(join(ROOT, 'assets', 'illust', `${name}.png`));

describe('会話の立ち絵', () => {
  it.each(Object.entries(FILES))('%s は forge の書き出しと同じ中身', (name, id) => {
    const source = readFileSync(join(ROOT, 'illust-asset-forge', 'characters', id, 'fullbody-talk.png'));
    expect(read(name).equals(source)).toBe(true);
  });

  it.each(Object.keys(FILES))('%s は透明のある絵で、高さが 900px 前後', (name) => {
    const b = read(name);
    expect(b[25]).toBe(6); // IHDR の色の種類（RGBA）
    expect(b.readUInt32BE(20)).toBeGreaterThanOrEqual(899);
    expect(b.readUInt32BE(20)).toBeLessThanOrEqual(901);
  });
});
