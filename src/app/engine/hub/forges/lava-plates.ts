import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
} from "three";
import { chance } from "../riviera/riviera-shapes";

/** Son côté (texels), ses plaques, l'écart (texels) d'une fente au cœur d'une plaque */
const SIDE = 128;
const PLATES = 26;
const HEART = 13;

/**
 * Les plaques de la croûte, en un carreau qui se répète : rouge, loin d'une fente (0 : la
 * fente) ; vert, la teinte de la plaque ; bleu, un bruit doux.
 */
export function platesTexture(): DataTexture {
  const spots = Array.from({ length: PLATES }, (_, k) => [
    chance(k, 11) * SIDE,
    chance(k, 23) * SIDE,
    chance(k, 37),
  ]);
  const wrap = (d: number) => {
    const a = Math.abs(d) % SIDE;
    return Math.min(a, SIDE - a);
  };
  const wave = (i: number, j: number, a: number, b: number, c: number) =>
    Math.sin(((i * a + j * b) / SIDE) * Math.PI * 2 + c);
  const pixels = new Uint8Array(SIDE * SIDE * 4);
  for (let j = 0; j < SIDE; j++) {
    for (let i = 0; i < SIDE; i++) {
      let [first, second, tint] = [Infinity, Infinity, 0];
      for (const [x, y, one] of spots) {
        const d = Math.hypot(wrap(i - x), wrap(j - y));
        if (d < first) {
          [second, first, tint] = [first, d, one];
        } else if (d < second) {
          second = d;
        }
      }
      const soft =
        wave(i, j, 2, 1, 0) +
        wave(i, j, -1, 3, 2) +
        0.7 * wave(i, j, 4, -2, 1) +
        0.5 * wave(i, j, 3, 5, 4);
      const k = (j * SIDE + i) * 4;
      pixels[k] = 255 * Math.min(1, (second - first) / HEART);
      pixels[k + 1] = 255 * tint;
      pixels[k + 2] = 255 * Math.min(1, Math.max(0, 0.5 + soft / 5));
      pixels[k + 3] = 255;
    }
  }
  const texture = new DataTexture(pixels, SIDE, SIDE);
  texture.name = "forges-plaques";
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
