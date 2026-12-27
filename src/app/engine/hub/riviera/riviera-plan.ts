import { type Bar, type Post, Solids } from "../eastcoast/solids";
import {
  ACCESS,
  CAFES,
  CLEAR,
  CLUB,
  FOUNTAIN,
  type Facing,
  GATE,
  KIOSK,
  LAMP_TALL,
  LIGHT,
  PALACE,
  PALACE_FOUNTAIN,
  PALMS,
  PALM_TALL,
  PAVE,
  PENNANT,
  PENNANT_ROWS,
  PITS,
  PLAZA_LAMPS,
  PODIUM,
  QUAY,
  RAIL_TALL,
  STAND,
  STANDS,
  type Spot,
  type Spot3,
  TOWER,
  TUNNEL,
  WET_EDGES,
  alongQuay,
  inside,
  nearRiviera,
  pitAt,
  quayEdge,
} from "./riviera-layout";

/**
 * Ce que le Grand Prix Riviera place d'après sa piste : la galerie, l'arche, les fanions,
 * le garde-corps, les réverbères ; et ce qui arrête le kart. L'axe est celui du tablier
 * d'island.json, de la réception du saut au tremplin : la piste bouge, les décors suivent.
 */

/** L'axe de la piste, mesuré en px depuis la réception du saut */
export class Track {
  private readonly marks: readonly number[];
  readonly long: number;

  constructor(readonly line: readonly Spot3[]) {
    const marks = [0];
    for (let k = 1; k < line.length; k++) {
      const [a, b] = [line[k - 1], line[k]];
      marks.push(marks[k - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    this.marks = marks;
    this.long = marks.at(-1);
  }

  /** Un point de l'axe à `s` px, `off` px à droite du sens de la course (< 0 : à gauche) */
  at(s: number, off = 0) {
    const { line, marks } = this;
    let k = 1;
    while (k < line.length - 1 && marks[k] < s) {
      k++;
    }
    const [p, q] = [line[k - 1], line[k]];
    const t = (s - marks[k - 1]) / (marks[k] - marks[k - 1]);
    // (la direction d'un point à l'autre, sans à-coup)
    const turn = (n: number): Spot => {
      const [a, b] = [
        line[Math.max(0, n - 1)],
        line[Math.min(line.length - 1, n + 1)],
      ];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    };
    const [u, v] = [turn(k - 1), turn(k)];
    const way = Math.atan2(u[1] + (v[1] - u[1]) * t, u[0] + (v[0] - u[0]) * t);
    return {
      x: p[0] + (q[0] - p[0]) * t - Math.sin(way) * off,
      y: p[1] + (q[1] - p[1]) * t + Math.cos(way) * off,
      z: p[2] + (q[2] - p[2]) * t,
      way,
    };
  }

  /** L'endroit de l'axe le plus proche : à combien (px), sa hauteur, où (px) */
  near(x: number, y: number): { away: number; z: number; s: number } {
    const { line, marks } = this;
    const out = { away: Infinity, z: 0, s: 0 };
    for (let k = 1; k < line.length; k++) {
      const [a, b] = [line[k - 1], line[k]];
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const t = Math.min(
        1,
        Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))
      );
      const away = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
      if (away < out.away) {
        out.away = away;
        out.z = a[2] + (b[2] - a[2]) * t;
        out.s = marks[k - 1] + (marks[k] - marks[k - 1]) * t;
      }
    }
    return out;
  }
}

/** Un bloc : son contour convexe, la hauteur d'où l'on passe par-dessus */
export interface Block {
  name: string;
  points: readonly Spot[];
  over: number;
}
/** Un rectangle tourné : `u` dans le sens `way` */
const turned = (
  name: string,
  { x, y, way }: Facing,
  u: number,
  v: number,
  over: number
): Block => {
  const [c, s] = [Math.cos(way), Math.sin(way)];
  const corners: readonly Spot[] = [
    [-u, -v],
    [u, -v],
    [u, v],
    [-u, v],
  ];
  return {
    name,
    points: corners.map(([a, b]) => [x + a * c - b * s, y + a * s + b * c]),
    over,
  };
};
const rect = (name: string, x: Spot, y: Spot, over: number): Block =>
  turned(
    name,
    { x: (x[0] + x[1]) / 2, y: (y[0] + y[1]) / 2, way: 0 },
    (x[1] - x[0]) / 2,
    (y[1] - y[0]) / 2,
    over
  );
const around = (
  name: string,
  { x, y, r }: { x: number; y: number; r: number },
  over: number
): Block => ({
  name,
  points: Array.from({ length: 10 }, (_, k) => {
    const a = (k / 10) * Math.PI * 2;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r] as const;
  }),
  over,
});

/** De quelle profondeur (x, y) est dans un bloc (< 0 : dehors) */
export function depthIn({ points }: Block, x: number, y: number): number {
  let least = Infinity;
  for (let k = 0; k < points.length; k++) {
    const a = points[k];
    const b = points[(k + 1) % points.length];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    least = Math.min(
      least,
      (dx * (y - a[1]) - dy * (x - a[0])) / Math.hypot(dx, dy)
    );
  }
  return least;
}

/** La part du kart */
const BODY = 3;

export class RivieraPlan {
  readonly track: Track;
  /** La galerie, d'un portail à l'autre (px de l'axe) */
  readonly tunnel: Spot;
  /** Le garde-corps au bord de l'eau, ouvert là où la piste passe */
  readonly rails: readonly (readonly [Spot, Spot])[];
  readonly gate: ReturnType<Track["at"]>;
  readonly lamps: readonly Spot[];
  /** Les rangs de fanions : le pied de chaque mât, à gauche puis à droite */
  readonly pennants: readonly (readonly [Spot, Spot])[];
  readonly planters: readonly Facing[];
  readonly blocks: readonly Block[];
  private readonly thin: Solids;

  constructor(line: readonly Spot3[]) {
    const track = new Track(line);
    this.track = track;
    this.tunnel = [track.near(...TUNNEL.from).s, track.near(...TUNNEL.to).s];
    this.gate = track.at(track.near(...GATE.at).s);
    this.rails = WET_EDGES.flatMap((k) => this.railOn(k));
    this.pennants = PENNANT_ROWS.map((y) => {
      const { s } = track.near(3160, y);
      const [l, r] = [-1, 1].map((side) => track.at(s, side * PENNANT.off));
      return [
        [l.x, l.y],
        [r.x, r.y],
      ];
    });
    this.lamps = [
      ...WET_EDGES.flatMap((k) =>
        alongQuay(k, 74, 9).map(({ x, y }) => [x, y] as const)
      ),
      ...PLAZA_LAMPS,
    ].filter(([x, y]) => this.free(x, y, 4));
    this.planters = WET_EDGES.flatMap((k) =>
      alongQuay(k, 74, 10).map(({ way }, n, all) => {
        // (entre deux réverbères)
        const [a, b] = [all[n], all[Math.min(n + 1, all.length - 1)]];
        return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, way };
      })
    ).filter(
      ({ x, y }) =>
        this.free(x, y, 9) &&
        this.lamps.every(([a, b]) => Math.hypot(a - x, b - y) > 14)
    );
    this.blocks = this.buildBlocks();
    this.thin = new Solids(this.bars(), this.posts());
  }

  /** Rien d'autre là, à `room` px près : ni la piste, ni l'accès, ni un décor posé */
  private free(x: number, y: number, room: number): boolean {
    const far = (px: number, py: number, gap: number) =>
      Math.hypot(px - x, py - y) > gap + room;
    return (
      inside(QUAY, x, y) &&
      this.track.near(x, y).away > CLEAR + room &&
      far(LIGHT.foot.x, LIGHT.foot.y, 14) &&
      far(TOWER.x, TOWER.y, 14) &&
      far(PODIUM.x, PODIUM.y, 28) &&
      far(3297, 10_854, 26) &&
      (x < ACCESS.x[0] ||
        x > ACCESS.x[1] ||
        y < ACCESS.y[0] ||
        y > ACCESS.y[1]) &&
      PALMS.every(([px, py]) => far(px, py, 5)) &&
      CAFES.every(
        (one) =>
          far(one.x, one.y, 15) &&
          one.tables.every(([px, py]) => far(px, py, 6))
      )
    );
  }

  private railOn(k: number): (readonly [Spot, Spot])[] {
    const [a, b] = quayEdge(k);
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [ux, uy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    const at = (s: number): Spot => [
      a[0] + ux * s - uy * 3,
      a[1] + uy * s + ux * 3,
    ];
    const out: (readonly [Spot, Spot])[] = [];
    const count = Math.round(long / 10);
    let from = -1;
    let last = -1;
    for (let n = 0; n <= count + 1; n++) {
      const s = (Math.min(n, count) / count) * long;
      const open = n <= count && this.track.near(...at(s)).away > CLEAR + 2;
      if (open) {
        from = from < 0 ? s : from;
        last = s;
      } else if (from >= 0) {
        if (last > from) {
          out.push([at(from), at(last)]);
        }
        from = -1;
      }
    }
    return out;
  }

  private buildBlocks(): Block[] {
    const { x, y, u, v, rotunda, terrace, stoop } = PALACE;
    return [
      rect("palace", [x + u[0], x + rotunda.u], [y - v, y + v], PALACE.eave),
      rect(
        "terrasse",
        [x + rotunda.u, x + terrace.u],
        [y + terrace.v[0], y + terrace.v[1]],
        PALACE.noble
      ),
      rect(
        "perron",
        [x + stoop.u - stoop.half + 6, x + stoop.u + stoop.half - 6],
        [y + v, y + v + 10 + stoop.deep],
        PALACE.ground
      ),
      ...STANDS.map((ends) =>
        rect("tribune", [STAND.x, STAND.x + STAND.deep], ends, STAND.roof)
      ),
      ...Array.from({ length: PITS.count }, (_, k) => {
        const pit = pitAt(k);
        return rect(
          "stand",
          [pit.x - PITS.deep / 2, pit.x + PITS.deep / 2],
          [pit.y - 20, pit.y + 20],
          30
        );
      }),
      around("phare", LIGHT.foot, 40),
      turned("tour", { ...TOWER, way: 0 }, TOWER.half, TOWER.half, TOWER.tall),
      turned("podium", { ...PODIUM, way: 0 }, PODIUM.v, PODIUM.u, 26),
      turned("yacht-club", { ...CLUB, way: 0 }, CLUB.u, CLUB.v, 44),
      around("fontaine", FOUNTAIN, 16),
      around("fontaine du palace", PALACE_FOUNTAIN, PALACE_FOUNTAIN.z + 9),
      ...CAFES.map((one) => turned("café", one, KIOSK.u, KIOSK.v, 26)),
      ...[-1, 1].map((side) =>
        turned(
          "arche",
          this.gateFoot(side),
          GATE.half,
          GATE.half,
          this.gate.z + GATE.top
        )
      ),
    ];
  }

  gateFoot(side: number): Facing {
    const { x, y, way } = this.gate;
    return {
      x: x - Math.sin(way) * side * GATE.off,
      y: y + Math.cos(way) * side * GATE.off,
      way,
    };
  }

  /** Les murets (eastcoast/solids.ts) : le garde-corps, le rocher de la galerie */
  bars(): Bar[] {
    const [from, to] = this.tunnel;
    const rock = (off: number): Bar[] =>
      Array.from({ length: 10 }, (_, k) => {
        const p = this.track.at(from + (k * (to - from)) / 10, off);
        const q = this.track.at(from + ((k + 1) * (to - from)) / 10, off);
        return { a: [p.x, p.y], b: [q.x, q.y], half: 5, over: p.z + 80 };
      });
    return [
      ...this.rails.map(([a, b]) => ({
        a,
        b,
        half: 1,
        over: PAVE + RAIL_TALL,
      })),
      ...rock(66),
      ...rock(-84),
    ];
  }

  posts(): Post[] {
    const post = (x: number, y: number, r: number, tall: number): Post => ({
      x,
      y,
      r,
      over: PAVE + tall,
    });
    return [
      ...PALMS.map(([x, y, size]) => post(x, y, 1.8 * size, PALM_TALL * size)),
      ...this.lamps.map(([x, y]) => post(x, y, 1, LAMP_TALL)),
      ...this.planters.map(({ x, y }) => post(x, y, 3.5, 7)),
      ...CAFES.flatMap(({ tables }) =>
        tables.map(([x, y]) => post(x, y, 2.6, 12))
      ),
      ...this.pennants.flat().map(([x, y]) => post(x, y, 1, PENNANT.tall)),
    ];
  }

  /** Le kart ne peut pas aller là ; déjà dedans, il en sort */
  stops(
    racer: { x: number; y: number; h: number },
    x: number,
    y: number
  ): boolean {
    if (!nearRiviera(x, y)) {
      return false;
    }
    if (this.thin.blocks(racer, x, y)) {
      return true;
    }
    for (const block of this.blocks) {
      if (racer.h < block.over) {
        const deep = depthIn(block, x, y) + BODY;
        if (deep > 0 && deep > depthIn(block, racer.x, racer.y) + BODY) {
          return true;
        }
      }
    }
    return false;
  }

  /** Sur le circuit ou sur son quai : le nom à l'écran */
  inside(x: number, y: number, h: number): boolean {
    if (!nearRiviera(x, y)) {
      return false;
    }
    if (inside(QUAY, x, y)) {
      return true;
    }
    const { away, z } = this.track.near(x, y);
    return away < CLEAR && h > z - 12;
  }
}
