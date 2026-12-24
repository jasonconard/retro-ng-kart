import { NEIGHBOURS, TILE, TILES, tileAt } from "./neon-stage";

/**
 * Les figures de la piste de DJ Néon : quelles dalles virent au rouge. Jamais plus de la
 * moitié, jamais toute la largeur ; de chaque dalle rouge, une dalle sûre touche un côté.
 * Celle où est le kart est toujours du lot : rester planté ne protège pas. Pur.
 */
export type Figure =
  | "damier"
  | "bandes"
  | "colonnes"
  | "diagonales"
  | "croix"
  | "anneau"
  | "moitie";

export const FIGURES: readonly Figure[] = [
  "damier",
  "bandes",
  "colonnes",
  "diagonales",
  "croix",
  "anneau",
  "moitie",
];

/** Au plus cette part des dalles, rouges à la fois */
export const RED_MOST = 0.55;

const even = (n: number) => ((n % 2) + 2) % 2 === 0;
const third = (n: number) => ((n % 3) + 3) % 3;

/** Une dalle fait-elle partie de la figure ? `turn` : sa variante */
function inFigure(figure: Figure, i: number, j: number, turn: number): boolean {
  switch (figure) {
    case "damier": {
      return even(i + j + turn);
    }
    case "bandes": {
      return even(j + turn);
    }
    case "colonnes": {
      return even(i + turn);
    }
    case "diagonales": {
      return third(turn > 2 ? i + j + turn : i - j + turn) === 0;
    }
    case "croix": {
      const cross = Math.abs(i) <= 1 !== Math.abs(j) <= 1;
      return even(turn) === cross;
    }
    case "anneau": {
      const ring = Math.max(Math.abs(i), Math.abs(j)) === 2;
      return even(turn) === ring;
    }
    case "moitie": {
      // (la moitié d'un quartier sur deux, comme les parts d'une tarte)
      const a = Math.atan2(j, i) + Math.PI + 0.01;
      return even(Math.floor((a / Math.PI) * 4) + turn);
    }
  }
}

/** La figure entière : vrai, la dalle vire au rouge */
export function redTiles(figure: Figure, turn: number): boolean[] {
  return TILES.map(({ i, j }) => inFigure(figure, i, j, turn));
}

/** Elle se quitte à temps : pas trop de rouge, une dalle sûre à côté de chacune */
export function fair(red: readonly boolean[]): boolean {
  const count = red.filter(Boolean).length;
  return (
    count > 0 &&
    count <= TILES.length * RED_MOST &&
    red.every((on, k) => !on || NEIGHBOURS[k].some((n) => !red[n]))
  );
}

/** Les figures jouables (leurs variantes), une fois pour toutes */
const PLAYABLE: readonly {
  figure: Figure;
  turn: number;
  red: readonly boolean[];
}[] = FIGURES.flatMap((figure) =>
  Array.from({ length: 6 }, (_, turn) => ({
    figure,
    turn,
    red: redTiles(figure, turn),
  }))
).filter(({ red }) => fair(red));

export const playable = () => PLAYABLE;

/**
 * La prochaine figure : tirée au sort parmi celles qui prennent la dalle du kart (`under`,
 * -1 : n'importe laquelle), jamais celle d'avant
 */
export function drawFigure(
  under: number,
  last: Figure | null,
  random: () => number
): { figure: Figure; red: readonly boolean[] } {
  const reach = PLAYABLE.filter(
    ({ figure, red }) => figure !== last && (under < 0 || red[under])
  );
  const list = reach.length > 0 ? reach : PLAYABLE;
  return list[Math.min(list.length - 1, Math.floor(random() * list.length))];
}

/**
 * Les bonnes dalles : sûres, à portée du kart (`reach` px), plutôt devant lui, jamais
 * celle où il est déjà. `count` au plus, écartées l'une de l'autre
 */
export function goldTiles(
  kart: { x: number; y: number; way: number },
  red: readonly boolean[],
  reach: number,
  count: number,
  random: () => number,
  skip: (k: number) => boolean = () => false
): number[] {
  const under = tileAt(kart.x, kart.y);
  const rated = [
    ...rate(kart, reach, random, false),
    ...rate(kart, reach, random, true),
  ].filter(
    ({ k, score }) => score > -Infinity && !red[k] && k !== under && !skip(k)
  );
  const out: number[] = [];
  for (const { k } of rated) {
    // (une dalle déjà prise est tout près d'elle-même)
    const near = out.some(
      (o) =>
        Math.hypot(TILES[o].x - TILES[k].x, TILES[o].y - TILES[k].y) <
        TILE * 1.9
    );
    if (!near) {
      out.push(k);
    }
    if (out.length >= count) {
      break;
    }
  }
  return out;
}

/**
 * Les dalles notées, la meilleure d'abord : assez loin pour qu'il faille y aller, assez
 * près pour y être à temps (moins loin derrière lui : il doit tourner). `late` : le nez
 * dans le bord, tout ce qui est à portée, bien après les autres
 */
function rate(
  kart: { x: number; y: number; way: number },
  reach: number,
  random: () => number,
  late: boolean
): { k: number; score: number }[] {
  return TILES.map((tile, k) => {
    const dx = tile.x - kart.x;
    const dy = tile.y - kart.y;
    const away = Math.hypot(dx, dy);
    const ahead =
      away > 0 ? (Math.sin(kart.way) * dx + Math.cos(kart.way) * dy) / away : 0;
    const most = late ? reach : reach * (0.72 + 0.28 * ahead);
    const fits = away > TILE * 0.9 && away < most;
    return { k, score: fits ? ahead + random() * 1.1 : -Infinity };
  }).sort((a, b) => b.score - a.score);
}
