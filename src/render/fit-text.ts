/**
 * 名前が枠に収まる、いちばん大きな文字の大きさ（整数の px）を返す。
 * basePx で収まるなら basePx のまま。収まらないときだけ小さくし、minPx より小さくはしない。
 * measure は、文字の大きさ px のときの文字列の横幅を返す
 */
export function fitFontSize(measure: (px: number) => number, basePx: number, maxWidth: number, minPx = 8): number {
  for (let px = basePx; px > minPx; px--) {
    if (measure(px) <= maxWidth) return px;
  }
  return minPx;
}

/**
 * ctx.font を「収まる大きさの太字」にして、その大きさを返す（描く直前に呼ぶ。textAlign などは変えない）
 */
export function fitFont(ctx: CanvasRenderingContext2D, text: string, basePx: number, maxWidth: number): number {
  const px = fitFontSize(
    (size) => {
      ctx.font = `bold ${size}px sans-serif`;
      // 図鑑の詳細を開いている間は、一覧の文字を何もしない描画先（measureText が空を返す）へ描く。そのときは幅 0 で、基本の大きさのまま
      return ctx.measureText(text)?.width ?? 0;
    },
    basePx,
    maxWidth,
  );
  ctx.font = `bold ${px}px sans-serif`;
  return px;
}
