import { LOGICAL_H, LOGICAL_W, computeViewport, fitCanvas, screenToLogical } from './render/viewport';
import { currentScene, setScene } from './scenes/scene';
import worldJson from './data/world.json';
import type { GameContext } from './scenes/context';
import { unlockAudio } from './audio/context';
import { loadFishSprites } from './render/fish-sprites';
import { loadIllustSprites } from './render/illust-sprites';
import { loadPeopleSprites } from './render/people-sprites';
import { loadPlayerSprites } from './render/player-sprites';
import { loadReelSprites } from './render/reel-sprites';
import { loadTileSprites } from './render/tile-sprites';
import type { Fish } from './core/types';
import { createCaughtScene } from './scenes/caught';
import { createClearScene } from './scenes/clear';
import { createEndingScene } from './scenes/ending';
import { createChooseScene } from './scenes/choose';
import { createReelScene, type ReelArg } from './scenes/reel';
import { createZukanScene } from './scenes/zukan';
import { createTitleScene } from './scenes/title';
import { createWalkScene } from './scenes/walk';
import { latestSave, loadSave, safeStorage, writeSave } from './save/save';
import type { Celebration } from './game/progress';
import { loadWorld } from './world/map';

/** 1 フレームの最大の時間（秒）。別のアプリから戻ったときに一気に進まないため */
const MAX_DT = 0.05;

const canvas = document.getElementById('game') as HTMLCanvasElement;
const screen = canvas.getContext('2d')!;
const stage = document.getElementById('stage')!;

const pixelLayer = document.createElement('canvas');
pixelLayer.width = LOGICAL_W;
pixelLayer.height = LOGICAL_H;
const px = pixelLayer.getContext('2d')!;
// 文字の層。画面と同じ大きさで、ドット絵の層を貼った後に重ねる
const uiLayer = document.createElement('canvas');
const ui = uiLayer.getContext('2d')!;

function resize(): void {
  const dpr = window.devicePixelRatio || 1;
  const { cssW, cssH } = fitCanvas(stage.clientWidth, stage.clientHeight);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  canvas.width = Math.max(1, Math.round(cssW * dpr));
  canvas.height = Math.max(1, Math.round(cssH * dpr));
  uiLayer.width = canvas.width;
  uiLayer.height = canvas.height;
}
window.addEventListener('resize', resize);
resize();

function toLogical(e: PointerEvent) {
  const r = canvas.getBoundingClientRect();
  const sx = ((e.clientX - r.left) / r.width) * canvas.width;
  const sy = ((e.clientY - r.top) / r.height) * canvas.height;
  return screenToLogical(computeViewport(canvas.width, canvas.height), sx, sy);
}

function forward(kind: 'down' | 'move' | 'up' | 'cancel') {
  return (e: PointerEvent) => {
    const p = toLogical(e);
    currentScene()?.onPointer({ kind, x: p.x, y: p.y, id: e.pointerId, isPrimary: e.isPrimary });
  };
}
// iPhone は指で触れた瞬間の処理では音を許さず、離したときの処理で許すことがあるため、両方で呼ぶ
canvas.addEventListener('pointerdown', () => unlockAudio());
canvas.addEventListener('pointerup', () => unlockAudio());
canvas.addEventListener('pointerdown', forward('down'));
canvas.addEventListener('pointermove', (e) => { if (e.buttons & 1 || e.pointerType === 'touch') forward('move')(e); });
canvas.addEventListener('pointerup', forward('up'));
canvas.addEventListener('pointercancel', forward('cancel'));
// 指が画面の外へ出たら離したことにする
canvas.addEventListener('pointerleave', forward('up'));

const storage = safeStorage(() => localStorage);

/** 直前の書き込みが失敗したか（失敗したら、保存より memory の方が新しい） */
let lastWriteFailed = false;

const ctx: GameContext = {
  map: loadWorld(worldJson),
  save: loadSave(storage),
  persist(save) {
    ctx.save = save;
    lastWriteFailed = !writeSave(storage, save);
  },
  latestSave: () => latestSave(storage, ctx.save, lastWriteFailed),
  go(to, arg) {
    switch (to) {
      case 'reel':
        setScene(createReelScene(ctx, arg as ReelArg));
        return;
      case 'zukan':
        setScene(createZukanScene(ctx));
        return;
      case 'clear':
        setScene(createClearScene(ctx, arg as Celebration));
        return;
      case 'ending':
        setScene(createEndingScene(ctx));
        return;
      case 'caught': {
        const a = arg as { fish: Fish; firstTime: boolean };
        setScene(createCaughtScene(ctx, a.fish, a.firstTime));
        return;
      }
      case 'choose':
        setScene(createChooseScene(ctx));
        return;
      case 'title':
        setScene(createTitleScene(ctx));
        return;
      case 'walk':
        setScene(createWalkScene(ctx));
        return;
    }
    const never: never = to; // 場面の名前を足して case を忘れると、型の検査で落ちる
    return never;
  },
  rng: Math.random,
  escapes: 0,
};
// 魚・タイル・主人公・頼む人・背景の絵を読み込んでからタイトルへ。読めなくても（例外は出ない）仮の絵でタイトルへ進む
// 会話の立ち絵は大きいので、タイトルへ進んでから読み始める（ドット絵の読み込みを遅らせず、タイトルも待たせない）
void Promise.all([loadFishSprites(), loadTileSprites(), loadPlayerSprites(), loadPeopleSprites(), loadReelSprites()]).then(() => {
  ctx.go('title');
  loadIllustSprites();
});

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, MAX_DT);
  last = now;
  const scene = currentScene();
  if (scene) {
    if (!document.hidden) scene.update(dt);
    const vp = computeViewport(canvas.width, canvas.height);
    px.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
    ui.setTransform(1, 0, 0, 1, 0, 0);
    ui.clearRect(0, 0, uiLayer.width, uiLayer.height);
    // 文字の層は、論理座標で描くと画面の解像度で出るようにする
    ui.setTransform(vp.scale, 0, 0, vp.scale, vp.offsetX, vp.offsetY);
    scene.draw(px, ui, vp);
    screen.setTransform(1, 0, 0, 1, 0, 0);
    screen.fillStyle = '#071428';
    screen.fillRect(0, 0, canvas.width, canvas.height);
    screen.imageSmoothingEnabled = false;
    screen.drawImage(pixelLayer, vp.offsetX, vp.offsetY, LOGICAL_W * vp.scale, LOGICAL_H * vp.scale);
    screen.drawImage(uiLayer, 0, 0);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
