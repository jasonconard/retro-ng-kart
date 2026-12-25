/** Des pistes d'essai (les specs de l'archipel) */
import { Piece, PieceKind, Pose, endOf } from "../pieces";

export type Part = [PieceKind, Partial<Piece>?];

export const at = (x: number, y: number, dir = 0, level = 0): Pose => ({
  x,
  y,
  dir,
  level,
});

/** Des pièces l'une au bout de l'autre, depuis `from` */
export function lay(from: Pose, parts: Part[], id = 1): Piece[] {
  const pieces: Piece[] = [];
  let pose = from;
  for (const [kind, more] of parts) {
    const piece: Piece = { id: id++, kind, side: 1, rise: 1, ...pose, ...more };
    pieces.push(piece);
    pose = endOf(piece);
  }
  return pieces;
}

/** Un ovale au sol */
export const ring = () =>
  lay(at(-256, -128), [
    ["straight"],
    ["turn"],
    ["turn"],
    ["straight"],
    ["turn"],
    ["turn"],
  ]);

/** Un huit : la branche est-ouest passe au-dessus de la branche nord-sud */
export const eight = () =>
  lay(at(0, -256), [
    ["straight"],
    ["straight"],
    ["turn"],
    ["climbTurn"],
    ["turn"],
    ["bridge"],
    ["bridge"],
    ["turn", { side: -1 }],
    ["climbTurn", { side: -1, rise: -1 }],
    ["turn", { side: -1 }],
  ]);

/** Quatre virages, sans une seule ligne droite */
export const round = () =>
  lay(at(-256, 0), [["turn"], ["turn"], ["turn"], ["turn"]]);
