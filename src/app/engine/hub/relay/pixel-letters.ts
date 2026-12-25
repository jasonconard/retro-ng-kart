import type { LowPolyBuilder, Vec } from "../../world/lowpoly";

/**
 * Des lettres en points, comme au générique d'un vieux jeu : cinq de large, sept de haut, un
 * accent au-dessus. Chaque rang d'une lettre est posé d'un trait (deux triangles par trait) :
 * une enseigne se lit sans image ni matière de plus.
 */

/** Sept rangs de haut en bas, cinq points chacun (16 : le point de gauche) */
const GLYPHS: Readonly<Record<string, readonly number[]>> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 14],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  X: [17, 17, 10, 4, 10, 17, 17],
  Z: [31, 1, 2, 4, 8, 16, 31],
  "4": [2, 6, 10, 18, 31, 2, 2],
  " ": [],
};
/** L'accent, un rang au-dessus */
const ACCENTS: Readonly<Record<string, readonly [string, readonly number[]]>> =
  {
    É: ["E", [2, 4]],
    Ô: ["O", [4, 10]],
  };

/** Une lettre a son dessin */
export const canWrite = (text: string): boolean =>
  [...text].every((one) => one in GLYPHS || one in ACCENTS);

/** La largeur d'un mot (points) */
export const wordWide = (text: string) => text.length * 6 - 1;

/**
 * Un mot centré : `at(x, z)` place un point de l'enseigne (x vers la droite de qui la lit, z
 * vers le haut, en px) ; `dot` : la taille d'un point
 */
export function write(
  b: LowPolyBuilder,
  text: string,
  dot: number,
  color: string,
  at: (x: number, z: number) => Vec,
  bright = false
) {
  const left = (-wordWide(text) / 2) * dot;
  for (const [n, letter] of [...text].entries()) {
    const [base, accent] = ACCENTS[letter] ?? [letter, []];
    const rows = [...accent, ...GLYPHS[base]];
    for (const [k, row] of rows.entries()) {
      const top = (3.5 + accent.length - k) * dot;
      for (let from = 0; from < 5; from++) {
        if (!(row & (16 >> from))) {
          continue;
        }
        let to = from + 1;
        while (to < 5 && row & (16 >> to)) {
          to++;
        }
        const [x0, x1] = [from, to].map((v) => left + (n * 6 + v) * dot);
        const p = [
          at(x0, top - dot),
          at(x1, top - dot),
          at(x1, top),
          at(x0, top),
        ];
        b.tri(p[0], p[1], p[2], color, true, bright);
        b.tri(p[0], p[2], p[3], color, true, bright);
        from = to;
      }
    }
  }
}
