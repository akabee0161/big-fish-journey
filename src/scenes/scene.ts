import type { Viewport } from '../render/viewport';

/** x・y は論理座標。isPrimary は、ほかに触れている指が無いときに押した指 */
export type PointerInput = { kind: 'down' | 'move' | 'up' | 'cancel'; x: number; y: number; id: number; isPrimary?: boolean };

export type Scene = {
  update(dt: number): void;
  /** px: ドット絵の層（論理解像度）。ui: 文字の層（画面の解像度。論理座標で描けるよう変換済み） */
  draw(px: CanvasRenderingContext2D, ui: CanvasRenderingContext2D, vp: Viewport): void;
  onPointer(e: PointerInput): void;
};

let current: Scene | null = null;

export function setScene(scene: Scene): void {
  current = scene;
}

export function currentScene(): Scene | null {
  return current;
}
