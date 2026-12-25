import type { Racer } from "../../models/racer";
import type { TunnelTerrain } from "../hub-tunnels";

/**
 * Les fuites d'un lieu à étages : où un kart, parti d'une voie, tombe par un trou entre deux
 * tabliers. Tout ce que les roues touchent est parcouru de proche en proche, un pas de PAS px
 * dans les huit sens, à la hauteur d'où l'on vient (comme TunnelTerrain le demande au kart) :
 * un mur arrête, une chute de plus de `drop` px est notée. Rien du jeu ne l'importe.
 */

export interface Leak {
  /** D'où l'on tombe (px de la carte, hauteur), de combien, et où */
  x: number;
  y: number;
  h: number;
  fall: number;
  toX: number;
  toY: number;
}

type Kart = Pick<Racer, "x" | "y" | "h">;
/** Les murs du lieu lui-même (…Blocks) : le kart ne peut pas aller en (x, y) */
export type Solid = (from: Kart, x: number, y: number) => boolean;

/** Une chute de plus de tant (px) : une fuite */
export const DROP = 5;

/**
 * Depuis `start`, sans quitter les tabliers. `seen` : les cases déjà vues, d'une voie à
 * l'autre du même lieu (jamais deux fois la même)
 */
export function leaks(
  terrain: TunnelTerrain,
  start: readonly [number, number, number],
  {
    solid = () => false,
    pace = 1,
    seen = new Set<string>(),
    limit = 400_000,
  }: {
    solid?: Solid;
    pace?: number;
    seen?: Set<string>;
    limit?: number;
  } = {}
): { leaks: Leak[]; cells: number } {
  const key = (i: number, j: number, h: number) =>
    `${i},${j},${Math.round(h / 8)}`;
  const [i0, j0] = [start[0], start[1]].map((v) => Math.round(v / pace));
  const out: Leak[] = [];
  const queue: [number, number, number][] = [[i0, j0, start[2]]];
  if (seen.has(key(i0, j0, start[2]))) {
    return { leaks: out, cells: 0 };
  }
  for (let at = 0; at < queue.length && at < limit; at++) {
    const [i, j, h] = queue[at];
    const [x, y] = [i * pace, j * pace];
    for (let n = 0; n < 9; n++) {
      const [di, dj] = [(n % 3) - 1, Math.floor(n / 3) - 1];
      const [tx, ty] = [x + di * pace, y + dj * pace];
      terrain.attend(h);
      if (terrain.ground(tx, ty) <= 0 || solid({ x, y, h }, tx, ty)) {
        continue;
      }
      const to = terrain.rideAt(tx, ty);
      if (h - to > DROP) {
        out.push({ x, y, h, fall: h - to, toX: tx, toY: ty });
        continue;
      }
      const name = key(i + di, j + dj, to);
      terrain.attend(to);
      if (to - h > 2.5 * pace || seen.has(name) || !terrain.perchedAt(tx, ty)) {
        continue;
      }
      seen.add(name);
      queue.push([i + di, j + dj, to]);
    }
  }
  return { leaks: out, cells: queue.length };
}

/** Ces fuites en grappes (à moins de `r` px l'une de l'autre) : une ligne chacune */
export function gathered(
  found: readonly Leak[],
  origin: { x: number; y: number },
  r = 14
): string[] {
  const out: { at: Leak; n: number }[] = [];
  for (const one of found) {
    const near = out.find(
      ({ at }) =>
        Math.hypot(at.x - one.x, at.y - one.y) < r && Math.abs(at.h - one.h) < 8
    );
    if (near) {
      near.n++;
    } else {
      out.push({ at: one, n: 1 });
    }
  }
  return out.map(
    ({ at, n }) =>
      `${(at.x - origin.x).toFixed(0)}, ${(at.y - origin.y).toFixed(0)}, ${at.h.toFixed(0)} (−${at.fall.toFixed(0)}) ×${n}`
  );
}
