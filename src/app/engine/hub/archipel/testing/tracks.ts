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

/** Une piste retorse : des virages serrés, une chicane, une montée, un pont */
export const twisty = () =>
  lay(at(-448, -320), [
    ["straight"],
    ["chicane", { side: -1 }],
    ["tight"],
    ["climb"],
    ["bridge"],
    ["climb", { rise: -1 }],
    ["tight"],
    ["chicane", { side: -1 }],
    ["straight"],
    ["tight"],
    ["straight"],
    ["straight"],
    ["straight"],
    ["straight"],
    ["tight"],
  ]);

/** La même pièce, prise par son autre bout */
export const reversed = (piece: Piece): Piece => {
  const end = endOf(piece);
  // (ce qui décale la piste sans la tourner la décale du même côté à l'envers)
  const same = piece.kind === "chicane" || piece.kind === "loop";
  return {
    ...piece,
    ...end,
    dir: (end.dir + 180) % 360,
    side: same || !piece.side ? piece.side : (-piece.side as 1 | -1),
    rise: -piece.rise as 1 | -1,
  };
};
/** La même boucle, toutes ses pièces à l'envers sauf la première (elle donne le sens) */
export const backwards = ([first, ...rest]: Piece[]): Piece[] => [
  first,
  ...rest.map((piece) => reversed(piece)),
];

/** Deux loopings, un sur chaque longueur */
export const loops = () =>
  lay(at(-350, -256), [
    ["loop"],
    ["turn"],
    ["turn"],
    ["loop"],
    ["turn"],
    ["turn"],
  ]);

/** Quatre parois, entre elles des planches et des tremplins */
export const walls = () =>
  lay(at(-384, -128), [
    ["boost", { side: 0 }],
    ["wall"],
    ["ramp"],
    ["wall"],
    ["boost", { side: 1 }],
    ["wall"],
    ["ramp"],
    ["wall"],
  ]);

/** Les trois pièges, des deux côtés, l'un d'eux sur un pont */
export const trapped = () =>
  lay(at(-384, -512), [
    ["spikes"],
    ["press", { side: -1 }],
    ["shock"],
    ["straight"],
    ["turn"],
    ["climb"],
    ["turn"],
    ["straight"],
    ["press"],
    ["spikes", { side: -1 }],
    ["shock", { side: -1 }],
    ["turn"],
    ["climb", { rise: -1 }],
    ["turn"],
  ]);

/** Un tour et son raccourci, d'une fourche à celle qui réunit les deux chemins */
export const forked = (level = 0): Piece[] => {
  const main = lay(at(-384, -512, 0, level), [
    ["straight"],
    ["fork"],
    ["straight"],
    ["turn"],
    ["straight"],
    ["turn"],
    ["straight"],
  ]);
  const after = lay(
    at(384, -256, 180, level),
    [["straight"], ["turn"], ["straight"], ["turn"]],
    20
  );
  const [cut] = lay(at(-128, 0, 90, level), [["straight"]], 30);
  return [...main, MERGE(level), ...after, cut];
};
/** La seconde fourche, prise par son arrivée : son tronc au nord */
const MERGE = (level: number): Piece => ({
  id: 10,
  kind: "fork",
  ...at(384, -256, 0, level),
  side: -1,
  rise: 1,
});
