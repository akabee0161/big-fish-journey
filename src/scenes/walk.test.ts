import { expect, test } from 'vitest';
import { AREA_ORDER } from '../data/areas';
import worldJson from '../data/world.json';
import { bigFishOf } from '../game/progress';
import { emptySave, type SaveData } from '../save/save';
import { loadWorld } from '../world/map';
import { SAIL_STOPS } from '../world/sail';
import type { GameContext } from './context';
import { MIN_SHOW_TIME } from './dismiss';
import { SAIL_FADE, menuCards } from './sail-menu';
import { createWalkScene } from './walk';

test('船で着いた位置の保存で、別のタブで進んだ釣果を消さない（保存済みの最新のセーブに位置だけ足す）', () => {
  const [port, offshore] = SAIL_STOPS;
  const caught = Object.fromEntries(AREA_ORDER.slice(0, AREA_ORDER.indexOf('offshore')).map((a) => [bigFishOf(a).id, 1]));
  let stored: SaveData = { ...emptySave(), caught, player: offshore!.dock };
  const ctx = {
    map: loadWorld(worldJson),
    save: stored,
    persist(save: SaveData) { ctx.save = stored = save; },
    latestSave: () => stored,
    go: () => {},
    rng: () => 0.5,
  } as unknown as GameContext;
  const scene = createWalkScene(ctx);

  scene.onPointer({ kind: 'down', x: 135, y: 240 - 2 * 16, id: 1 }); // 主人公は画面のまん中。2 マス上の船首を押す
  scene.update(MIN_SHOW_TIME + 0.01);
  stored = { ...stored, caught: { ...caught, madai: 2 } }; // 行き先の画面を出している間に、別のタブで釣った
  const card = menuCards([{ area: 'port', open: true }])[0]!;
  scene.onPointer({ kind: 'down', x: card.x + 5, y: card.y + 5, id: 1 });
  scene.update(SAIL_FADE);

  expect(stored.player).toEqual(port!.dock);
  expect(stored.caught).toEqual({ ...caught, madai: 2 });
});
