/**
 * A kart's hitbox from its sprite sheet: the drawn pixels (not the transparent ones)
 * of the view from behind give its width, of the side view its length.
 */
export interface Hitbox {
  /** Map pixels, from the middle */
  halfWidth: number;
  halfLength: number;
}

/** Defaults (an average kart) when the sheet can't be read */
export const DEFAULT_HITBOX: Hitbox = { halfWidth: 1.7, halfLength: 1.9 };

/** Under this alpha, a pixel is not drawn */
const DRAWN_ALPHA = 40;

/** Drawn width (pixels) of a cell of the sheet */
export function drawnWidth(
  alpha: (x: number, y: number) => number,
  left: number,
  top: number,
  size: number
): number {
  let min = Infinity;
  let max = -Infinity;
  for (let y = top; y < top + size; y++) {
    for (let x = left; x < left + size; x++) {
      if (alpha(x, y) > DRAWN_ALPHA) {
        min = Math.min(min, x);
        max = Math.max(max, x);
      }
    }
  }
  return max >= min ? max - min + 1 : 0;
}

/**
 * The hitbox from the sheet's alpha (10 cells per row): the race view from behind
 * (row 0, column 2) and, with a turntable, its side view (view 24: row 7, column 0).
 * The sprite is drawn `planeSize` map pixels wide for a cell.
 */
export function measureHitbox(
  alpha: (x: number, y: number) => number,
  sheetSize: number,
  planeSize: number,
  hasTurntable: boolean
): Hitbox {
  const cell = sheetSize / 10;
  const scale = planeSize / cell / 2;
  const back = drawnWidth(alpha, 2 * cell, 0, cell);
  const side = hasTurntable ? drawnWidth(alpha, 0, 7 * cell, cell) : 0;
  return {
    halfWidth: back ? back * scale : DEFAULT_HITBOX.halfWidth,
    halfLength: side ? side * scale : DEFAULT_HITBOX.halfLength,
  };
}

/** The hitbox of a loaded sprite sheet (read through a canvas) */
export function hitboxOfImage(
  image: CanvasImageSource & { width: number; height: number },
  planeSize: number,
  hasTurntable: boolean
): Hitbox {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const data = context.getImageData(0, 0, image.width, image.height).data;
    return measureHitbox(
      (x, y) => data[(y * image.width + x) * 4 + 3],
      image.width,
      planeSize,
      hasTurntable
    );
  } catch {
    return DEFAULT_HITBOX;
  }
}
