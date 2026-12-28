import { BufferAttribute } from "three";

/*
 * Les images que presque tous les matériaux de l'île lisent (les lueurs, le masque des
 * ombres), données en tampons de nombres quand le jeu tourne en WebGPU. Sur iPad, un
 * étage de shader qui lit une image met 0,3 à 0,4 s de plus à se compiler, quelle que
 * soit sa taille (13 ms avec un tampon, mesuré le 2026-12-28) : 130 étages, près d'une
 * minute du premier chargement. En WebGL 2 (secours), les images restent.
 *
 * Ce module n'importe que three ; lus par hub/tsl/hub-functions.tsl.ts.
 */

/** Un tampon d'entiers lu par les shaders */
export const wordBuffer = (words: Uint32Array, name: string) => {
  const attribute = new BufferAttribute(words, 1);
  attribute.name = name;
  return attribute;
};

const linear = (c: number) =>
  c <= 0.040_45 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;

/** Un canal sRGB (0..255) en racine de sa lumière, sur 10 bits (le shader : un carré) */
const ROOTS = Uint32Array.from({ length: 256 }, (_, k) =>
  Math.round(Math.sqrt(linear(k / 255)) * 1023)
);

/**
 * La carte des lueurs en un tampon : une entrée par case de l'île (la colonne et la
 * ligne de sa place dans l'image, 16 bits chacune ; 0 : noire), puis les texels
 * (RGB, 10 bits chacun). Sans image encore : un texel noir
 */
export function packGlow(
  slots: readonly number[],
  across: number,
  image: { data: ArrayLike<number>; width: number; height: number } | null
): Uint32Array {
  const texels = image ? image.width * image.height : 1;
  const words = new Uint32Array(slots.length + texels);
  slots.forEach((slot, k) => {
    words[k] = (slot % across) | (Math.floor(slot / across) << 16);
  });
  if (image) {
    packGlowTexels(words, slots.length, image.data);
  }
  return words;
}

/** Les texels (RGBA, sRGB) écrits dans le tampon à partir de `start` */
export function packGlowTexels(
  words: Uint32Array,
  start: number,
  data: ArrayLike<number>
) {
  for (let k = start, p = 0; k < words.length; k++, p += 4) {
    words[k] =
      ROOTS[data[p]] | (ROOTS[data[p + 1]] << 10) | (ROOTS[data[p + 2]] << 20);
  }
}
