/**
 * Les grilles d'une île construite : ses biomes peints, son relief adouci ; un octet
 * par point du terrain (0 : rien). Le pinceau ne les modifie jamais sur place : chaque
 * coup en rend une neuve, l'ancienne reste pour « Annuler ».
 */
import { PLOT_SIZE } from "./plot-shape";

/** Un point tous les tant de px, comme le terrain de l'île */
export const LAND_CELL = 16;
export const LAND_SIDE = PLOT_SIZE / LAND_CELL + 1;
const POINTS = LAND_SIDE * LAND_SIDE;
const MIDDLE = PLOT_SIZE / 2;

export type LandGrid = Uint8Array;

/**
 * Les biomes qu'on peut peindre (island.json) ; la peinture garde leur rang + 1 : en
 * ajouter à la fin seulement, ne jamais les déplacer
 */
export const PAINTS = [
  "meadow",
  "sakura",
  "snow",
  "desert",
  "mushroom",
  "bamboo",
  "redcanyon",
  "forest",
  "volcano",
  "swamp",
  "beach",
  "taiga",
  "tundra",
  "rock",
  "jungle",
  "gorge",
  "crystalwaste",
  "wasteland",
  "forgevalley",
  "basalt",
  "blacksand",
  "sandstone",
  "city",
] as const;
export type Paint = (typeof PAINTS)[number];

export const paintIndex = (paint: Paint) => PAINTS.indexOf(paint) + 1;

export const emptyGrid = (): LandGrid => new Uint8Array(POINTS);
export const isEmpty = (grid: LandGrid) => grid.every((value) => value === 0);

/** Le point de la grille le plus proche d'un endroit de l'île ; -1 : dehors */
export function gridAt(x: number, y: number): number {
  const i = Math.round((x + MIDDLE) / LAND_CELL);
  const j = Math.round((y + MIDDLE) / LAND_CELL);
  return i < 0 || j < 0 || i >= LAND_SIDE || j >= LAND_SIDE
    ? -1
    : j * LAND_SIDE + i;
}

/** L'endroit d'un point de la grille (px depuis le milieu de l'île) */
export const placeOf = (k: number) => ({
  x: (k % LAND_SIDE) * LAND_CELL - MIDDLE,
  y: Math.floor(k / LAND_SIDE) * LAND_CELL - MIDDLE,
});

/** Un tirage de 0 à 1 par point, toujours le même */
function grain(k: number): number {
  let h = Math.imul(k + 1, 0x9e_37_79_b1);
  h = Math.imul(h ^ (h >>> 15), 0x85_eb_ca_77);
  return ((h ^ (h >>> 13)) >>> 0) / 4_294_967_296;
}

export interface Brush {
  /** Son rayon (px) */
  radius: number;
  /** De 0 (net) à 1 (flou) */
  edge: number;
}

/** Chaque point touché par un trait de pinceau, et combien (0 à 1) */
function* stroke(
  from: { x: number; y: number },
  to: { x: number; y: number },
  { radius, edge }: Brush
): Generator<[number, number]> {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const long2 = dx * dx + dy * dy;
  const cell = (value: number) => (value + MIDDLE) / LAND_CELL;
  const reach = Math.max(radius, LAND_CELL * 0.75);
  const clip = (value: number) => Math.max(0, Math.min(LAND_SIDE - 1, value));
  const [i0, i1] = [
    clip(Math.ceil(cell(Math.min(from.x, to.x) - reach))),
    clip(Math.floor(cell(Math.max(from.x, to.x) + reach))),
  ];
  const [j0, j1] = [
    clip(Math.ceil(cell(Math.min(from.y, to.y) - reach))),
    clip(Math.floor(cell(Math.max(from.y, to.y) + reach))),
  ];
  const core = 1 - 0.85 * edge;
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const x = i * LAND_CELL - MIDDLE - from.x;
      const y = j * LAND_CELL - MIDDLE - from.y;
      const t =
        long2 > 0 ? Math.max(0, Math.min(1, (x * dx + y * dy) / long2)) : 0;
      const r = Math.hypot(x - dx * t, y - dy * t) / reach;
      if (r <= 1) {
        yield [
          j * LAND_SIDE + i,
          r <= core ? 1 : (1 - r) / Math.max(1e-6, 1 - core),
        ];
      }
    }
  }
}

/**
 * Un trait peint d'un biome ; au bord flou, de moins en moins de points pris. Rend la
 * même grille s'il ne change rien
 */
export function paintStroke(
  grid: LandGrid,
  from: { x: number; y: number },
  to: { x: number; y: number },
  brush: Brush,
  value: number
): LandGrid {
  let out: LandGrid | null = null;
  for (const [k, share] of stroke(from, to, brush)) {
    if (grid[k] !== value && share > grain(k) * 0.98) {
      out ??= new Uint8Array(grid);
      out[k] = value;
    }
  }
  return out ?? grid;
}

/** Un trait qui adoucit (ou, `force` négative, qui rend sa forme au relief) */
export function softStroke(
  grid: LandGrid,
  from: { x: number; y: number },
  to: { x: number; y: number },
  brush: Brush,
  force: number
): LandGrid {
  let out: LandGrid | null = null;
  for (const [k, share] of stroke(from, to, brush)) {
    const value = Math.max(
      0,
      Math.min(255, Math.round(grid[k] + force * share * 255))
    );
    if (value !== grid[k]) {
      out ??= new Uint8Array(grid);
      out[k] = value;
    }
  }
  return out ?? grid;
}

const AROUND = [-1, 1, -LAND_SIDE, LAND_SIDE] as const;

/**
 * Tout ce qui touche ce point et porte le même biome, rempli. `biomes` : ce que montre
 * l'île à chaque point (land.ts : le rang + 1, 0 la mer)
 */
export function fill(
  grid: LandGrid,
  biomes: LandGrid,
  at: number,
  value: number
): LandGrid {
  const was = biomes[at];
  if (at < 0 || !was || was === value) {
    return grid;
  }
  const out = new Uint8Array(grid);
  const seen = new Uint8Array(POINTS);
  const next = [at];
  seen[at] = 1;
  while (next.length > 0) {
    const k = next.pop();
    out[k] = value;
    for (const step of AROUND) {
      const near = k + step;
      // (le large borde l'île : jamais d'un bord de la grille à l'autre)
      if (
        near >= 0 &&
        near < POINTS &&
        seen[near] === 0 &&
        biomes[near] === was
      ) {
        seen[near] = 1;
        next.push(near);
      }
    }
  }
  return out;
}

/** Les limites de biomes lissées sous le pinceau : chaque point suit ses voisins */
export function evenStroke(
  grid: LandGrid,
  biomes: LandGrid,
  from: { x: number; y: number },
  to: { x: number; y: number },
  brush: Brush
): LandGrid {
  let out: LandGrid | null = null;
  const counts = new Uint8Array(PAINTS.length + 1);
  for (const [k] of stroke(from, to, { ...brush, edge: 0 })) {
    if (biomes[k] === 0) {
      continue;
    }
    counts.fill(0);
    const [i, j] = [k % LAND_SIDE, Math.floor(k / LAND_SIDE)];
    for (let b = Math.max(0, j - 2); b <= Math.min(LAND_SIDE - 1, j + 2); b++) {
      for (
        let a = Math.max(0, i - 2);
        a <= Math.min(LAND_SIDE - 1, i + 2);
        a++
      ) {
        counts[biomes[b * LAND_SIDE + a]]++;
      }
    }
    counts[0] = 0;
    let best = biomes[k];
    for (let value = 1; value < counts.length; value++) {
      if (counts[value] > counts[best]) {
        best = value;
      }
    }
    if (best !== biomes[k]) {
      out ??= new Uint8Array(grid);
      out[k] = best;
    }
  }
  return out ?? grid;
}

// ---- L'enregistrement : des suites (valeur, longueur), en texte ----

export function packGrid(grid: LandGrid): string {
  let bytes = "";
  for (let k = 0; k < grid.length;) {
    let run = 1;
    while (run < 255 && grid[k + run] === grid[k]) {
      run++;
    }
    bytes += String.fromCodePoint(grid[k], run);
    k += run;
  }
  return btoa(bytes);
}

/** La grille relue ; null : abîmée. `top` : la plus grande valeur permise */
export function unpackGrid(text: unknown, top: number): LandGrid | null {
  if (typeof text !== "string" || text.length > POINTS * 3) {
    return null;
  }
  let bytes: string;
  try {
    bytes = atob(text);
  } catch {
    return null;
  }
  const grid = emptyGrid();
  let at = 0;
  for (let k = 0; k + 1 < bytes.length; k += 2) {
    const value = bytes.codePointAt(k);
    const run = bytes.codePointAt(k + 1);
    if (value > top || at + run > POINTS) {
      return null;
    }
    grid.fill(value, at, at + run);
    at += run;
  }
  return at === POINTS ? grid : null;
}
