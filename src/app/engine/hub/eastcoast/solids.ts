import type { Racer } from "../../models/racer";

/**
 * Ce qui arrête le kart sur la côte est (l'avion-cargo, la Côte noire) : des murets, des
 * poteaux, toujours dessinés. Rangés par carreau : à chaque pas, une poignée seulement. Pur.
 */

type Point = readonly [number, number];

export interface Bar {
  a: Point;
  b: Point;
  /** La moitié de son épaisseur ; la hauteur (carte) d'où l'on passe par-dessus */
  half: number;
  over: number;
}
export interface Post {
  x: number;
  y: number;
  r: number;
  over: number;
}

/** La part du kart */
const BODY = 3;
const TILE = 128;

export function offBar(a: Point, b: Point, x: number, y: number): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.min(
    1,
    Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))
  );
  return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
}

export class Solids {
  private readonly tiles = new Map<number, Bar[]>();

  constructor(bars: readonly Bar[], posts: readonly Post[]) {
    for (const bar of bars) {
      this.shelve(bar);
    }
    for (const { x, y, r, over } of posts) {
      this.shelve({ a: [x, y], b: [x, y], half: r, over });
    }
  }

  private shelve(bar: Bar) {
    const reach = bar.half + BODY;
    const cut = (v: number) => Math.floor(v / TILE);
    const { a, b } = bar;
    for (
      let i = cut(Math.min(a[0], b[0]) - reach);
      i <= cut(Math.max(a[0], b[0]) + reach);
      i++
    ) {
      for (
        let j = cut(Math.min(a[1], b[1]) - reach);
        j <= cut(Math.max(a[1], b[1]) + reach);
        j++
      ) {
        const key = j * 4096 + i;
        const tile = this.tiles.get(key);
        if (tile) {
          tile.push(bar);
        } else {
          this.tiles.set(key, [bar]);
        }
      }
    }
  }

  /** Le kart ne peut pas aller là. Déjà dedans, il en sort */
  blocks(racer: Pick<Racer, "x" | "y" | "h">, x: number, y: number): boolean {
    const tile = this.tiles.get(
      Math.floor(y / TILE) * 4096 + Math.floor(x / TILE)
    );
    if (!tile) {
      return false;
    }
    for (const { a, b, half, over } of tile) {
      const away = offBar(a, b, x, y);
      if (
        away < half + BODY &&
        racer.h < over &&
        away < offBar(a, b, racer.x, racer.y)
      ) {
        return true;
      }
    }
    return false;
  }
}
