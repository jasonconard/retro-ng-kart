import { hexToRgb } from "./lightmap";

/** Ground under this value is a wall (same threshold as the karts' physics) */
const WALL = 0.05;

/**
 * Water of a circuit (1 = water), one value per map pixel, row by row: the map's pixels
 * close to one of the water colors, plus the walls touching them (within `margin`
 * pixels: the banks drawn around the water, so the karts can fall in).
 *
 * @param pixels the map's pixels (RGBA, row by row)
 * @param mapGrounds grounds, mapGrounds[x][y] (0 = wall)
 */
export function computeWaterMap(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  colors: string[],
  tolerance: number,
  mapGrounds: number[][],
  margin = 2
): Uint8Array {
  const water = new Uint8Array(width * height);
  const targets = colors.map((color) => hexToRgb(color).map((c) => c * 255));
  for (let i = 0; i < width * height; i++) {
    const r = pixels[i * 4];
    const g = pixels[i * 4 + 1];
    const b = pixels[i * 4 + 2];
    for (const [tr, tg, tb] of targets) {
      if (
        Math.abs(r - tr) <= tolerance &&
        Math.abs(g - tg) <= tolerance &&
        Math.abs(b - tb) <= tolerance
      ) {
        water[i] = 1;
        break;
      }
    }
  }

  // The banks: walls next to the water
  const banks: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (water[y * width + x] || (mapGrounds[x]?.[y] ?? 0) > WALL) {
        continue;
      }
      if (hasWaterAround(water, width, height, x, y, margin)) {
        banks.push(y * width + x);
      }
    }
  }
  for (const i of banks) {
    water[i] = 1;
  }
  return water;
}

function hasWaterAround(
  water: Uint8Array,
  width: number,
  height: number,
  x: number,
  y: number,
  margin: number
): boolean {
  for (let dy = -margin; dy <= margin; dy++) {
    const ny = y + dy;
    if (ny < 0 || ny >= height) {
      continue;
    }
    for (let dx = -margin; dx <= margin; dx++) {
      const nx = x + dx;
      if (nx >= 0 && nx < width && water[ny * width + nx]) {
        return true;
      }
    }
  }
  return false;
}
