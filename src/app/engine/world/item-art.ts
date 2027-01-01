import { CanvasTexture, SRGBColorSpace } from "three";

/**
 * The items' drawings in the game's ink and flat colours (the drift smoke's look:
 * kart3d/drift-fx.ts), painted once on a canvas
 */
export const INK = "#2b2540";

/** A square image of `size` px drawn by `draw` (none without a canvas: the tests) */
export function inkTexture(
  size: number,
  draw: (c: CanvasRenderingContext2D) => void
): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d");
  if (c) {
    draw(c);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** A ring, inked on both sides, its middle radius `r` and its width `w` */
function inkedRing(
  c: CanvasRenderingContext2D,
  r: number,
  w: number,
  color: string,
  dash: number[] = []
) {
  for (const [width, style] of [
    [w + 10, INK],
    [w, color],
  ] as const) {
    c.beginPath();
    c.setLineDash(style === INK ? [] : dash);
    c.lineWidth = width;
    c.strokeStyle = style;
    c.arc(128, 128, r, 0, Math.PI * 2);
    c.stroke();
  }
  c.setLineDash([]);
}

/** The lightning's mark on the ground: where it will strike, a bolt in its middle */
export const strikeMark = () =>
  inkTexture(256, (c) => {
    c.fillStyle = "rgba(43, 37, 64, 0.35)";
    c.beginPath();
    c.arc(128, 128, 112, 0, Math.PI * 2);
    c.fill();
    inkedRing(c, 112, 14, "#ffd83d");
    c.beginPath();
    for (const [x, y] of [
      [146, 62],
      [92, 138],
      [124, 138],
      [108, 196],
      [166, 116],
      [132, 116],
    ]) {
      c.lineTo(x, y);
    }
    c.closePath();
    c.lineJoin = "round";
    c.lineWidth = 12;
    c.strokeStyle = INK;
    c.stroke();
    c.fillStyle = "#fff6c9";
    c.fill();
  });

/** The ring closing in on it as the time runs out */
export const strikeTimer = () =>
  inkTexture(256, (c) => inkedRing(c, 114, 10, "#fffdf2"));
