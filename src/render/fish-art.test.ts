// 書き出した魚の絵（assets/fish/<魚の ID>.png のシート）が、ゲームの決まりに合うかを確かめる。
// 絵の無い魚は仮の絵で出るので、全部の魚に絵があることは求めない（計画書「2026-12-19 の改訂 2」）。
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FISH } from '../data/fish';
import { GLOW_COLORS, sheetLayout } from './fish-sprites';

const ROOT = join(__dirname, '..', '..');
const DIR = join(ROOT, 'assets', 'fish');
/** 名簿（docs/fish-roster.json）にある魚の、1 コマの大きさ。縦に長い魚は 24×24 */
const FRAMES = new Map(
  (JSON.parse(readFileSync(join(ROOT, 'docs', 'fish-roster.json'), 'utf-8')) as { id: string; frame: [number, number] }[])
    .map((f) => [f.id, f.frame]),
);
const sheets = readdirSync(DIR).filter((f) => f.endsWith('.png'));

/** PNG の幅と高さ（IHDR の 16〜23 バイト目） */
function pngSize(file: string): [number, number] {
  const b = readFileSync(join(DIR, file));
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

describe('魚の絵のシート', () => {
  it('シートがある', () => {
    expect(sheets.length).toBeGreaterThan(0);
  });

  it('シートの名前がすべて魚の表の ID', () => {
    const ids = new Set(FISH.map((f) => f.id));
    for (const file of sheets) expect(ids.has(file.replace(/\.png$/, '')), file).toBe(true);
  });

  it('1 コマの大きさが、名簿の魚は名簿どおり、ほかは普通・珍しい魚 32×16、大物 48×24', () => {
    for (const file of sheets) {
      const fish = FISH.find((f) => `${f.id}.png` === file);
      const [w, h] = FRAMES.get(file.replace(/\.png$/, '')) ?? (fish?.big ? [48, 24] : [32, 16]);
      expect(sheetLayout(...pngSize(file)), file).toMatchObject({ w, h });
    }
  });

  it('コイは 4 コマ、ほかは 12 コマ', () => {
    expect(sheetLayout(...pngSize('koi.png')).columns).toBe(4);
    const twelve = [
      'aburahaya', 'akaei', 'amago', 'anago', 'aoriika', 'ayu', 'blackbass', 'bluegill', 'bora',
      'dojo', 'funa', 'hirame', 'hoshigarei', 'hotokedojo', 'ishidai', 'ishigarei', 'iwana', 'iwashi',
      'kamatsuka', 'kasago', 'kawahagi', 'kawamutsu', 'kue', 'kurodai', 'maaji', 'madako',
      'magochi', 'mahaze', 'mebaru', 'medaka', 'mejina', 'namazu', 'nanukazame', 'nigoi', 'nijimasu',
      'oikawa', 'osansho', 'raigyo', 'shirogisu', 'suzuki', 'takahaya', 'tamoroko', 'tenagaebi', 'tobihaze',
      'ugui', 'unagi', 'utsubo', 'zarigani',
      'suppon', 'mokuzugani', 'gigi', 'sawagani', 'houbou', 'kurumaebi', 'gazami', 'iseebi', 'oniokoze', 'kobudai',
      'kusafugu', 'masaba', 'sayori', 'akakamasu', 'gonzui', 'kouika', 'tatsunootoshigo', 'tachiuo',
      'madai', 'katsuo', 'shiira', 'tobiuo', 'bashoukajiki', 'akashumokuzame', 'manbou', 'kuromaguro', 'jinbeizame',
      'kakurekumanomi', 'nanyouhagi', 'tsunodashi', 'hanaminokasago', 'harisenbon', 'kanmuribudai', 'chinanago', 'meganemochinouo',
      'chouchinankou', 'mendako', 'ryuuguunotsukai', 'takaashigani', 'shiirakansu', 'kinmedai', 'demenigisu', 'daiouika',
    ];
    for (const id of twelve) expect(sheetLayout(...pngSize(`${id}.png`)).columns, id).toBe(12);
  });

  it('fish-sprites.json の対応が assets/fish の PNG と一致', () => {
    const map = JSON.parse(readFileSync(join(ROOT, 'fish-sprites.json'), 'utf-8')) as Record<string, string>;
    expect(Object.values(map).sort()).toEqual([...sheets].sort());
    for (const [from, to] of Object.entries(map)) expect(from).toBe(`fish/${to}`);
  });
});

describe('図鑑だけの魚の絵（assets/fish-zukan）', () => {
  const zukanDir = join(ROOT, 'assets', 'fish-zukan');
  const zukan = readdirSync(zukanDir).filter((f) => f.endsWith('.png'));

  it('モクズガニは図鑑だけ正面の絵がある', () => {
    expect(zukan).toEqual(['mokuzugani.png']);
  });

  it('同じ魚のふだんの絵と、コマの大きさも数も同じ', () => {
    for (const file of zukan) {
      const b = readFileSync(join(zukanDir, file));
      expect(sheetLayout(b.readUInt32BE(16), b.readUInt32BE(20)), file).toEqual(sheetLayout(...pngSize(file)));
    }
  });

  it('zukan-fish-sprites.json の対応が assets/fish-zukan の PNG と一致', () => {
    const map = JSON.parse(readFileSync(join(ROOT, 'zukan-fish-sprites.json'), 'utf-8')) as Record<string, string>;
    expect(Object.values(map).sort()).toEqual([...zukan].sort());
  });
});

describe('影の中で光る色（GLOW_COLORS）', () => {
  const forge = join(ROOT, 'pixel-asset-forge');

  /** 光る所の用途の色（forge の palette/uses/fish/<ID>.json）。チョウチンアンコウは竿先の光、ジンベエザメは背の点 */
  const GLOW_USES: Record<string, string[]> = { chouchinankou: ['light', 'light_core'], jinbeizame: ['dot'] };

  it('光るのは チョウチンアンコウ と ジンベエザメ だけ', () => {
    expect(Object.keys(GLOW_COLORS)).toEqual(Object.keys(GLOW_USES));
  });

  it('その魚の光の色と同じで、どのコマの絵にもある', () => {
    for (const [id, colors] of Object.entries(GLOW_COLORS)) {
      const swatches = JSON.parse(readFileSync(join(forge, 'palette', 'swatches', `${id}.json`), 'utf-8')) as Record<string, { hex: string }>;
      const uses = GLOW_USES[id]!;
      expect(colors).toEqual(uses.map((use) => swatches[`${id}_sw_${use}`]!.hex));
      const dir = join(forge, 'assets', 'fish', id);
      const frames = readdirSync(dir).filter((f) => f.endsWith('.txt'));
      expect(frames).toHaveLength(24);
      for (const file of frames) {
        const lines = readFileSync(join(dir, file), 'utf-8').split('\n');
        const names = lines.filter((l) => l.startsWith('# map:')).flatMap((l) => l.slice(6).trim().split(/\s+/)).map((v) => v.split('='));
        const light = names.filter(([, name]) => uses.some((use) => name === `${id}_${use}`)).map(([char]) => char!);
        const pixels = lines.filter((l) => !l.startsWith('#')).join('');
        expect(light.some((char) => pixels.includes(char)), file).toBe(true);
      }
    }
  });
});
