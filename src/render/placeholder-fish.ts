// 絵の無い魚の仮の絵の寸法。描くのは placeholder.ts。

/** 体の幅と高さ、尾の幅と高さ。尾は体の右に付く */
export function placeholderFishSize(big: boolean, scale: number): { w: number; h: number; tailW: number; tailH: number } {
  const w = (big ? 36 : 24) * scale;
  const h = (big ? 16 : 10) * scale;
  return { w, h, tailW: h * 0.7, tailH: h * 1.4 };
}
