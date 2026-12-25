import type { Point } from "../../models/point";
import type { Crag } from "../progression/climber";
import type { BossArena } from "./boss-catalog";

/**
 * La Scène de DJ Néon, au sommet du Toit Néon (Retro City) : un disque de lumière tendu
 * au-dessus du parking, le temps du combat seulement. Le toit, ses voitures, sa Bataille
 * et ses portes restent ce qu'ils sont ; l'île n'est pas touchée (tools/hub inchangé).
 * neon-stage.spec.ts compare la scène au vrai toit : elle passe au-dessus de tout ce qui
 * y est posé, et son dôme reste à l'intérieur du parapet. Pur.
 *
 * Tout est compté depuis le milieu de l'arène, x à l'est, y au sud, en px.
 */

export const NEON_ID = "dj-neon";

/** Le milieu de la tour (tools/hub/circuits.py, « rooftop-arena ») ; son toit est à 575 */
export const NEON_ARENA: BossArena = {
  id: NEON_ID,
  name: "DJ Néon",
  zone: "ville",
  x: 5056,
  y: 10_400,
  radius: 290,
  direction: 90,
  // (au-dessus des lampadaires du niveau haut : 593 + 22)
  floor: 621,
};

/** L'entrée : l'héliport, au milieu du parking du bas (un anneau, comme les autres boss) */
export const NEON_DOOR = { x: 5006, y: 10_400, h: 585, r: 40 } as const;

/** La scène va un peu plus loin que le dôme (radius + 26) */
export const STAGE_RADIUS = 324;
/** Sa platine, au milieu : on n'y roule pas */
export const BOOTH = 38;

/** Le sol de la scène, pour les roues (hub-tunnels.ts `crags`) */
export const stageCrag = (arena: BossArena = NEON_ARENA): Crag => ({
  kind: "round",
  x: arena.x,
  y: arena.y,
  r: STAGE_RADIUS,
  top: arena.floor ?? NEON_ARENA.floor!,
});

/** Où flotte son image en attendant (depuis le milieu de l'arène, sous la scène à venir) */
export const WAITING = {
  x: NEON_DOOR.x - NEON_ARENA.x,
  y: NEON_DOOR.y - NEON_ARENA.y,
  z: NEON_DOOR.h - NEON_ARENA.floor! + 14,
} as const;

/** Les arènes de l'île, la sienne comprise */
export function withNeonStage(arenas: readonly BossArena[]): BossArena[] {
  const own = arenas.some((arena) => arena.id === NEON_ID)
    ? arenas
    : [...arenas, NEON_ARENA];
  return own.map((arena) =>
    arena.id === NEON_ID ? { ...arena, door: { ...NEON_DOOR } } : arena
  );
}

// ---- Les dalles ----

/** Une dalle (px) ; de -SIDE à SIDE dans chaque sens, sans les coins ni la platine */
export const TILE = 80;
export const SIDE = 3;

export interface Tile extends Point {
  /** Sa colonne, son rang (-SIDE..SIDE) */
  i: number;
  j: number;
}

export const TILES: readonly Tile[] = (() => {
  const out: Tile[] = [];
  for (let j = -SIDE; j <= SIDE; j++) {
    for (let i = -SIDE; i <= SIDE; i++) {
      const corner = Math.abs(i) === SIDE && Math.abs(j) === SIDE;
      if (!corner && !(i === 0 && j === 0)) {
        out.push({ i, j, x: i * TILE, y: j * TILE });
      }
    }
  }
  return out;
})();

const INDEX = new Map(TILES.map((tile, k) => [`${tile.i} ${tile.j}`, k]));

/** La dalle (son rang dans TILES) d'une case, -1 : aucune */
export const tileOf = (i: number, j: number): number =>
  INDEX.get(`${i} ${j}`) ?? -1;

/** La dalle sous (x, y) ; au bord, la plus proche ; -1 : la platine */
export function tileAt(x: number, y: number): number {
  const most = (v: number) =>
    Math.max(-SIDE, Math.min(SIDE, Math.round(v / TILE)));
  let i = most(x);
  let j = most(y);
  if (Math.abs(i) === SIDE && Math.abs(j) === SIDE) {
    // (un coin : la dalle d'à côté, du côté où l'on est le plus)
    if (Math.abs(x) > Math.abs(y)) {
      j = Math.sign(j) * (SIDE - 1);
    } else {
      i = Math.sign(i) * (SIDE - 1);
    }
  }
  return tileOf(i, j);
}

/** Les dalles qui touchent celle-ci par un côté */
export const NEIGHBOURS: readonly (readonly number[])[] = TILES.map(
  ({ i, j }) =>
    [
      tileOf(i + 1, j),
      tileOf(i - 1, j),
      tileOf(i, j + 1),
      tileOf(i, j - 1),
    ].filter((k) => k >= 0)
);

// ---- Les enceintes et leurs prises ----

/** Les enceintes : contre le bord, aux quatre coins de la scène ; leur rayon */
export const SPEAKER_AWAY = 284;
export const SPEAKER_RADIUS = 26;
const spot = (degrees: number, away: number): Point => {
  const a = (degrees * Math.PI) / 180;
  return { x: Math.cos(a) * away, y: Math.sin(a) * away };
};
export const SPEAKERS: readonly Point[] = [45, 135, 225, 315].map((a) =>
  spot(a, SPEAKER_AWAY)
);

/**
 * Où tombe la prise de chaque enceinte (deux places, tour à tour) : près de la platine ou
 * près du bord, jamais à mi-chemin : qui tourne en rond sans viser passe à côté
 */
export const PLUGS: readonly (readonly [Point, Point])[] = [
  [spot(22, 118), spot(66, 226)],
  [spot(114, 230), spot(158, 122)],
  [spot(200, 120), spot(248, 228)],
  [spot(294, 226), spot(338, 116)],
];

/** Ses caisses : à l'écart des prises */
export function neonBoxes(arena: BossArena): Point[] {
  return Array.from({ length: 8 }, (_, k) => {
    const { x, y } = spot(k * 45, k % 2 > 0 ? 170 : 184);
    return { x: arena.x + x, y: arena.y + y };
  });
}
