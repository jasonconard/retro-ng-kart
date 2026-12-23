import type { Point } from "../../models/point";
import type { Racer } from "../../models/racer";
import type { IslandSite } from "../island";
import { ATOLL, islet, toIslet } from "../islets/islets";
import {
  type HubRaceCourse,
  type HubRaceEntry,
  RACES_FORMAT,
  decodeRace,
} from "../race/hub-race-data";

/**
 * LA COURSE DES VAGUES, façon Wave Race 64 : un circuit sur la mer autour de l'atoll
 * aux champignons (islets.ts), le kart amphibie prêté à tous. Une bouée rouge se passe
 * à droite, une jaune à gauche : chaque bouée réussie donne un cran de puissance
 * (POWER_MAX au plus, un peu plus de vitesse), une ratée vide la jauge, sans éliminer.
 * La mer se lève avec le temps de la course (`seaState`) : calme, houle, tempête, la
 * même pour tous. Pur : ni dessin (wave-race-view.ts), ni horloge.
 */

export const WAVE_RACE = "wave-race";
export const POWER_MAX = 5;
/** Les pilotes de l'ordinateur ne montent pas plus haut : le joueur peut les battre */
export const POWER_AI = 3;
/** Un cran : autant de vitesse de pointe en plus */
export const POWER_STEP = 0.035;

/** Le tracé autour du milieu de l'atoll (u vers l'est, v vers le nord, px), en tour */
const PATH: readonly (readonly [number, number])[] = [
  [-150, -430],
  [200, -450],
  [480, -380],
  [660, -180],
  [640, 90],
  [460, 190],
  [300, 110],
  [185, 57],
  [90, 52],
  [20, 55],
  [-50, 30],
  [-110, -40],
  [-164, -103],
  [-250, -150],
  [-430, -110],
  [-600, 40],
  [-800, 60],
  [-900, -120],
  [-820, -330],
  [-560, -420],
];
/** Les bouées : leur place sur le tour (point de PATH, et part vers le suivant) */
const BUOYS: readonly (readonly [number, "red" | "yellow"])[] = [
  [1, "red"],
  [2, "yellow"],
  [3, "red"],
  [4, "yellow"],
  [5.2, "red"],
  [13.6, "yellow"],
  [14.6, "red"],
  [15.7, "yellow"],
  [17, "red"],
  [18, "yellow"],
];
/** La coque éventrée qu'on traverse : sa place sur le tour */
const WRECK_AT = 18.75;
export const WRECK = { half: 64, long: 104, thick: 8 } as const;

/** La ligne passe à cette distance des bouées (px), un point tous les LINE_STEP px */
const PASS = 34;
const LINE_STEP = 6;
const CHECKPOINTS = 10;
const GATE = 125;
const LAGOON_GATE = 62;
const DOME = 190;

export interface Buoy extends Point {
  color: "red" | "yellow";
  /** Le point de la ligne à sa hauteur */
  index: number;
  /** Le sens de la course là (carte, unité) */
  dx: number;
  dy: number;
}

export interface WaveCourse {
  buoys: Buoy[];
  /** La coque : son milieu, le sens où on la traverse (carte, unité) */
  wreck: Point & { dx: number; dy: number };
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Le tour lissé (Catmull-Rom), en px de carte, un point tous les LINE_STEP px */
function track(): { points: Point[]; at: (stop: number) => number } {
  const { x, y } = islet("atoll");
  const n = PATH.length;
  const fine: { x: number; y: number; stop: number }[] = [];
  for (let k = 0; k < n; k++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((o) => PATH[(k + o + n) % n]);
    for (let s = 0; s < 60; s++) {
      const t = s / 60;
      const [u, v] = [0, 1].map(
        (i) =>
          0.5 *
          (2 * b[i] +
            (c[i] - a[i]) * t +
            (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t +
            (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t * t * t)
      );
      fine.push({ x: x + u, y: y - v, stop: k + t });
    }
  }
  const total = fine.reduce((sum, p, i) => {
    const q = fine[(i + 1) % fine.length];
    return sum + Math.hypot(q.x - p.x, q.y - p.y);
  }, 0);
  const count = Math.round(total / LINE_STEP);
  const points: Point[] = [];
  const stops: number[] = [];
  let i = 0;
  let walked = 0;
  for (let k = 0; k < count; k++) {
    const want = (k * total) / count;
    for (;;) {
      const p = fine[i];
      const q = fine[(i + 1) % fine.length];
      const step = Math.hypot(q.x - p.x, q.y - p.y);
      if (walked + step >= want) {
        const t = (want - walked) / (step || 1);
        points.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
        stops.push(p.stop);
        break;
      }
      walked += step;
      i++;
    }
  }
  return {
    points,
    at: (stop) =>
      Math.max(
        0,
        stops.findIndex((one) => one >= stop)
      ),
  };
}

/** Le sens de la ligne en `index` (carte, unité) */
function way(points: readonly Point[], index: number): [number, number] {
  const n = points.length;
  const a = points[(index - 3 + n) % n];
  const b = points[(index + 3) % n];
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return [(b.x - a.x) / l, (b.y - a.y) / l];
}

/** Sa droite, en regardant dans ce sens (carte, y vers le sud) */
const right = ([dx, dy]: readonly [number, number]): [number, number] => [
  -dy,
  dx,
];

/** Le contour convexe des points, écarté de `margin` px (le dôme) */
function around(points: readonly Point[], margin: number): Point[] {
  const cx = points.reduce((sum, p) => sum + p.x, 0) / points.length;
  const cy = points.reduce((sum, p) => sum + p.y, 0) / points.length;
  const ring: Point[] = [];
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    const [ux, uy] = [Math.cos(a), Math.sin(a)];
    const reach = Math.max(
      ...points.map((p) => (p.x - cx) * ux + (p.y - cy) * uy)
    );
    ring.push({ x: reach + margin, y: a });
  }
  // (les droites d'appui de deux directions voisines se coupent : un sommet)
  return ring.map((one, k) => {
    const two = ring[(k + 1) % ring.length];
    const det = Math.sin(two.y - one.y);
    return {
      x: cx + (one.x * Math.sin(two.y) - two.x * Math.sin(one.y)) / det,
      y: cy + (two.x * Math.cos(one.y) - one.x * Math.cos(two.y)) / det,
    };
  });
}

/** Le circuit, prêt à courir (HubService l'ajoute à ceux de races.json) */
export function waveCourse(): HubRaceCourse {
  const { points: base, at } = track();
  const n = base.length;
  const buoys: Buoy[] = BUOYS.map(([stop, color]) => {
    const index = at(stop);
    const [dx, dy] = way(base, index);
    return { ...base[index], color, index, dx, dy };
  });
  const wreckIndex = at(WRECK_AT);
  // La ligne idéale : à droite des rouges, à gauche des jaunes, droit dans la coque
  const lagoon = (index: number) => {
    const [u, v] = toIslet(islet("atoll"), base[index].x, base[index].y);
    return Math.hypot(u, v) < ATOLL.ring + ATOLL.half + 40;
  };
  const marks = [
    ...buoys.map((one) => ({
      index: one.index,
      off: one.color === "red" ? PASS : -PASS,
    })),
    { index: wreckIndex - 14, off: 0 },
    { index: wreckIndex + 14, off: 0 },
    { index: 0, off: 0 },
    { index: at(6), off: 0 },
    { index: at(12.9), off: 0 },
  ].sort((a, b) => a.index - b.index);
  const line = base.map((p, i) => {
    const later = marks.findIndex((one) => one.index > i);
    const k = (later > 0 ? later : marks.length) - 1;
    const from = marks[k];
    const to = marks[(k + 1) % marks.length];
    const span = (to.index - from.index + n) % n || n;
    const off =
      from.off +
      (to.off - from.off) * smooth(((i - from.index + n) % n) / span);
    const [rx, ry] = right(way(base, i));
    return { x: p.x + rx * off, y: p.y + ry * off };
  });
  const indexes = Array.from(
    { length: CHECKPOINTS },
    (_, k) => Math.round(((k + 1) * n) / CHECKPOINTS) % n
  );
  const gates = indexes.map((index) => {
    const [rx, ry] = right(way(base, index));
    const half = lagoon(index) ? LAGOON_GATE : GATE;
    const { x, y } = base[index];
    return [x - rx * half, y - ry * half, x + rx * half, y + ry * half];
  });
  const [dx, dy] = way(base, 0);
  const [rx, ry] = right([dx, dy]);
  const dome = around(base, DOME);
  const xs = dome.map((p) => p.x);
  const ys = dome.map((p) => p.y);
  const entry: HubRaceEntry = {
    id: WAVE_RACE,
    name: "Course des vagues",
    start: {
      ...base[0],
      direction: ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360,
    },
    grid: Array.from({ length: 8 }, (_, k) => {
      const back = 18 + 15 * k;
      const side = k % 2 ? 24 : -24;
      return [
        base[0].x - dx * back + rx * side,
        base[0].y - dy * back + ry * side,
      ];
    }),
    checkpoints: gates,
    gates,
    line: line.flatMap((p) => [p.x, p.y]),
    clearance: line.map((_, i) => (lagoon(i) ? 20 : 27)),
    checkpointIndexes: indexes,
    music: "assets/m4a/pixel-speedster.m4a",
    musicVolume: 0.5,
    dome: dome.flatMap((p) => [p.x, p.y]),
    box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
  };
  const course = decodeRace(entry);
  if (!course) {
    throw new Error(`course des vagues : tracé refusé (${RACES_FORMAT})`);
  }
  const [wx, wy] = way(base, wreckIndex);
  return {
    ...course,
    waves: { buoys, wreck: { ...base[wreckIndex], dx: wx, dy: wy } },
  };
}

/** Son arche, sur le sable de l'atoll : l'îlot trouvé, elle est sur la carte */
export function waveSite(): IslandSite {
  const { x, y } = islet("atoll");
  const a = 4.5;
  return {
    id: WAVE_RACE,
    name: "Course des vagues",
    kind: "race",
    unsigned: true,
    quiet: true,
    secret: "ilot-atoll",
    x: x + Math.cos(a) * ATOLL.ring,
    y: y - Math.sin(a) * ATOLL.ring,
    h: ATOLL.top,
    archWay: [-Math.sin(a), -Math.cos(a), 52],
  };
}

/** Dans un flanc de la coque : un mur (on passe entre les deux) */
export function inWreck(wreck: WaveCourse["wreck"], x: number, y: number) {
  const along = (x - wreck.x) * wreck.dx + (y - wreck.y) * wreck.dy;
  const across = -(x - wreck.x) * wreck.dy + (y - wreck.y) * wreck.dx;
  return (
    Math.abs(along) < WRECK.long / 2 &&
    Math.abs(across) > WRECK.half - WRECK.thick &&
    Math.abs(across) < WRECK.half + WRECK.thick
  );
}

/** Les moments de la mer : temps de course (s), force du vent */
const SEA: readonly (readonly [number, number])[] = [
  [0, 0.35],
  [48, 0.35],
  [62, 1],
  [100, 1],
  [116, 1.7],
];

/** La force de la mer à ce temps de course (s) : calme, houle, puis tempête */
export function seaState(time: number): number {
  let [t0, a] = SEA[0];
  for (const [t1, b] of SEA) {
    if (time < t1) {
      return a + (b - a) * smooth(Math.max(0, (time - t0) / (t1 - t0 || 1)));
    }
    [t0, a] = [t1, b];
  }
  return a;
}

/** Ce que le HUD montre de la jauge du joueur */
export interface WaveHud {
  power: number;
  max: number;
  /** La prochaine bouée : le côté où passer */
  side: "left" | "right";
  /** La dernière : réussie, ratée (un court moment), null sinon */
  last: "good" | "missed" | null;
}

interface Rider {
  power: number;
  /** Le point de la ligne où il en est */
  index: number;
  /** La prochaine bouée */
  next: number;
  last: "good" | "missed" | null;
  until: number;
}

const FLASH = 1100;
/** Autour de sa place d'avant (points de la ligne) ; au-delà, cherché partout */
const WINDOW = 18;
const LOST = 260;

/** La règle des bouées, à chaque pas : la jauge de chacun */
export class WaveBuoys {
  private readonly riders = new Map<Racer, Rider>();

  constructor(
    private readonly course: WaveCourse,
    private readonly line: readonly Point[],
    /** Une bouée passée : réussie ou non, la jauge après */
    private readonly passed: (
      racer: Racer,
      good: boolean,
      power: number
    ) => void = () => undefined
  ) {}

  tick(racers: readonly Racer[], now: number) {
    for (const racer of racers) {
      this.follow(racer, now);
    }
  }

  private follow(racer: Racer, now: number) {
    const { buoys } = this.course;
    const n = this.line.length;
    let rider = this.riders.get(racer);
    if (!rider) {
      rider = {
        power: 0,
        index: this.nearest(racer),
        next: 0,
        last: null,
        until: 0,
      };
      this.riders.set(racer, rider);
    }
    rider.index = this.nearest(racer, rider.index);
    // (juste passée : le point suivant de la ligne à sa hauteur, pas un tour avant)
    const buoy = buoys[rider.next];
    const past = (rider.index - buoy.index + n) % n;
    if (past >= 1 && past < n / 4) {
      const lateral =
        -(racer.x - buoy.x) * buoy.dy + (racer.y - buoy.y) * buoy.dx;
      const good = buoy.color === "red" ? lateral > 0 : lateral < 0;
      const max = racer.ai ? POWER_AI : POWER_MAX;
      rider.power = good ? Math.min(max, rider.power + 1) : 0;
      rider.next = (rider.next + 1) % buoys.length;
      rider.last = good ? "good" : "missed";
      rider.until = now + FLASH;
      this.passed(racer, good, rider.power);
    }
    racer.surge = 1 + rider.power * POWER_STEP;
  }

  private nearest(racer: Racer, from?: number): number {
    const n = this.line.length;
    const reach = from === undefined ? n / 2 : WINDOW;
    let best = 0;
    let least = Infinity;
    for (let o = -reach; o <= reach; o++) {
      const i = ((((from ?? 0) + Math.round(o)) % n) + n) % n;
      const p = this.line[i];
      const d = Math.hypot(p.x - racer.x, p.y - racer.y);
      if (d < least) {
        least = d;
        best = i;
      }
    }
    return from !== undefined && least > LOST ? this.nearest(racer) : best;
  }

  /** La prochaine bouée de ce kart */
  next(racer: Racer): Buoy {
    return this.course.buoys[this.riders.get(racer)?.next ?? 0];
  }

  hud(racer: Racer, now: number): WaveHud {
    const rider = this.riders.get(racer);
    return {
      power: rider?.power ?? 0,
      max: POWER_MAX,
      side: this.next(racer).color === "red" ? "right" : "left",
      last: rider && now < rider.until ? rider.last : null,
    };
  }

  /** La course finie : plus de jauge */
  release() {
    for (const racer of this.riders.keys()) {
      racer.surge = undefined;
    }
    this.riders.clear();
  }
}
