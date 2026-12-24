import type { Point } from "../../models/point";

/**
 * L'herbe devenue forêt (la fin du Roi champignon : le kart est minuscule) : des tiges
 * hautes comme des arbres, espacées pour qu'un petit kart passe partout, et une clairière
 * au milieu. Pur : où sont les tiges, ce qu'elles arrêtent, par où file le roi.
 */

/** La forêt va jusque-là (px), rien si près du milieu, l'écart entre deux tiges */
export const FOREST_RADIUS = 176;
export const FOREST_CLEAR = 22;
export const STEM_GAP = 27;
/** Le pied d'une tige (px) */
export const STEM_RADIUS = 2.6;

export interface GrassStem extends Point {
  /** Sa hauteur (part de la plus grande), son tour (rad), sa sorte (0..2) */
  tall: number;
  turn: number;
  kind: number;
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

export class GrassForest {
  readonly stems: GrassStem[] = [];
  /** Les tiges par case de STEM_GAP px (blocs lus à chaque pas) */
  private readonly cells = new Map<number, GrassStem[]>();

  constructor(readonly middle: Point) {
    // (un quinconce secoué, toujours le même : la vue est faite avant le combat)
    let seed = 1789;
    const random = () => {
      seed = (seed * 16_807) % 2_147_483_647;
      return seed / 2_147_483_647;
    };
    const rows = Math.ceil(FOREST_RADIUS / (STEM_GAP * 0.87));
    for (let j = -rows; j <= rows; j++) {
      for (let i = -rows - 1; i <= rows + 1; i++) {
        const u = (i + (j % 2 === 0 ? 0 : 0.5)) * STEM_GAP;
        const v = j * STEM_GAP * 0.87;
        const x = u + (random() - 0.5) * STEM_GAP * 0.42;
        const y = v + (random() - 0.5) * STEM_GAP * 0.42;
        const far = Math.hypot(x, y);
        const tall = 0.62 + random() * 0.38;
        const turn = random() * Math.PI * 2;
        const pick = random();
        if (far < FOREST_CLEAR || far > FOREST_RADIUS) {
          continue;
        }
        const kind = pick < 0.6 ? 0 : pick < 0.86 ? 1 : 2;
        const stem = { x: middle.x + x, y: middle.y + y, tall, turn, kind };
        this.stems.push(stem);
        const key = this.key(stem.x, stem.y);
        const cell = this.cells.get(key);
        if (cell) {
          cell.push(stem);
        } else {
          this.cells.set(key, [stem]);
        }
      }
    }
  }

  private key(x: number, y: number, di = 0, dj = 0): number {
    const i = Math.floor((x - this.middle.x) / STEM_GAP) + di + 32;
    const j = Math.floor((y - this.middle.y) / STEM_GAP) + dj + 32;
    return j * 64 + i;
  }

  /**
   * Contre le pied d'une tige : de combien pousser (px) ce qui y touche, dehors et
   * toujours un peu de côté (du sien) : on glisse autour ; null : rien n'y touche
   */
  around(at: Point & { vx: number; vy: number }, past: number): Point | null {
    const reach = STEM_RADIUS + past;
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        for (const stem of this.cells.get(this.key(at.x, at.y, di, dj)) ?? []) {
          const dx = at.x - stem.x;
          const dy = at.y - stem.y;
          const d = Math.hypot(dx, dy);
          if (d >= reach) {
            continue;
          }
          const ux = d > 0.01 ? dx / d : 1;
          const uy = d > 0.01 ? dy / d : 0;
          const side = at.vx * -uy + at.vy * ux >= 0 ? 1 : -1;
          const out = Math.min(2.5, reach - d);
          const slide = Math.min(0.7, out);
          return {
            x: ux * out - uy * side * slide,
            y: uy * out + ux * side * slide,
          };
        }
      }
    }
    return null;
  }

  /** (x, y) est à moins de `past` px du pied d'une tige */
  blocked(x: number, y: number, past = 0): boolean {
    const reach = STEM_RADIUS + past;
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        for (const stem of this.cells.get(this.key(x, y, di, dj)) ?? []) {
          if (Math.hypot(x - stem.x, y - stem.y) < reach) {
            return true;
          }
        }
      }
    }
    return false;
  }

  /** Le cap le plus proche de `want` qui passe entre les tiges, sans demi-tour sec */
  steer(at: Point, facing: number, want: number, past: number): number {
    let best = facing;
    let least = Infinity;
    for (let k = -6; k <= 6; k++) {
      const way = facing + k * 0.24;
      let cost = Math.abs(wrap(way - want)) + Math.abs(k) * 0.05;
      for (const d of [5, 11, 18]) {
        if (
          this.blocked(at.x + Math.sin(way) * d, at.y + Math.cos(way) * d, past)
        ) {
          cost += 8 / d;
        }
      }
      if (cost < least) {
        least = cost;
        best = way;
      }
    }
    return wrap(best);
  }
}
