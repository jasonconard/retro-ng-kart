import { FLOOR_Z, HOLD, HOLD_LINE, onMap } from "../eastcoast/cargo-layout";
import { HIGH, HUT, damSolid, hutFrame, roomAt } from "../dam/dam-layout";
import {
  GROTTO,
  GROTTO_WALLS,
  caveFloor,
  grottoTop,
  inGrotto,
} from "../grotto/grotto-layout";
import { IslandTunnel, tunnelFloor, tunnelPoint } from "../hub-tunnels";
import {
  BRANCH,
  FLOORS,
  MOUTH,
  OLD_TREE,
  OldTree,
  ROOT_SOLIDS,
  TREE_HOLLOW,
  TREE_WALLS,
  fromTree,
  inTree,
} from "../oldtree/old-tree";
import {
  MUSEUM,
  MUSEUM_DOORS,
  inMuseum,
  museumSolid,
} from "../museum/museum-layout";
import { DOME, DOORS, DOOR_HALF, LEVEL } from "../orrery/orrery-layout";
import { Nook, Nooks, fromNook, inGallery, inNook } from "../progression/nooks";
import { TINY_WORLD } from "../progression/shrink";
import {
  ALTAR,
  HEART_HOLLOW,
  MASSES,
  SANCTUARY,
  SANCTUARY_WALLS,
  SHRINE,
  Sanctuary,
  Z,
  fromSanctuary,
  fromShrine,
  inSanctuary,
  inShrine,
  massDepth,
  massTop,
} from "../sanctuary/sanctuary";
import { alongLine, pieceClear, pieceFloor } from "../tiny/hollow";
import {
  TINY_HOUSES,
  TINY_VILLAGE,
  TinyVillage,
  fromVillage,
  inVillage,
  wallDepth,
} from "../tiny/tiny-village";

/**
 * LES PLANS D'INTÉRIEUR, pour la minimap : sous un toit, la carte de l'île ne montre que
 * ce toit. Chaque lieu couvert rend ici le plan de l'ÉTAGE où est le kart, lu dans les
 * mêmes murs que ceux qui l'arrêtent. Pur, sans three.js ; le dessin : hub-minimap.
 */

/** Ce qu'il y a en un point du plan */
export enum Plan {
  /** La matière, dehors */
  rock,
  floor,
  road,
  water,
  /** Le vide : un étage plus bas */
  drop,
  /** Plus haut que le kart : un mur, une terrasse */
  ledge,
  /** Posé là : une maison, un meuble */
  thing,
}

export interface PlanMark {
  x: number;
  y: number;
  kind: "exit" | "climb";
}

export interface InteriorPlan {
  /** Le lieu et l'étage : un dessin par clé */
  key: string;
  /** Son cadre sur la carte (px) : x0, y0, x1, y1 */
  box: readonly [number, number, number, number];
  /** La demi-largeur montrée autour du kart (px) */
  view: number;
  /** Un point du plan ne vaut pas la peine d'être plus petit (px ; un sol long à lire) */
  grain?: number;
  /** L'étage, à partir de 1, et combien il y en a (un seul : rien d'écrit) */
  storey: readonly [number, number];
  at(x: number, y: number): Plan;
  marks: readonly PlanMark[];
}

type Finder = (x: number, y: number, h: number) => InteriorPlan | null;

const ONE = [1, 1] as const;
const around = (x: number, y: number, r: number) =>
  [x - r, y - r, x + r, y + r] as const;
const exit = ({ x, y }: { x: number; y: number }): PlanMark => ({
  x,
  y,
  kind: "exit",
});

/** Un plan par clé, fait une seule fois */
class Shelf {
  private readonly plans = new Map<string, InteriorPlan>();
  get(key: string, make: () => Omit<InteriorPlan, "key">): InteriorPlan {
    let plan = this.plans.get(key);
    if (!plan) {
      plan = { key, ...make() };
      this.plans.set(key, plan);
    }
    return plan;
  }
}

// ---- Le vieil arbre ----

/** Le vide est jugé un peu au-dessus du sol (unités du petit monde) */
const OVER = 3;
/** Deux sols d'un même étage : pas plus loin que ça */
const SAME = 8;

function treePlan(level: number): Omit<InteriorPlan, "key"> {
  const floor = FLOORS[level];
  const marks: PlanMark[] = TREE_WALLS.filter((_, k) => k === level).map(
    ({ x, y }) => ({ x, y, kind: "climb" })
  );
  if (level === 0) {
    const way = (MOUTH.way * Math.PI) / 180;
    marks.push(
      exit(fromTree(Math.sin(way) * MOUTH.r, -Math.cos(way) * MOUTH.r))
    );
  } else if (level === 2) {
    marks.push(exit(fromTree(...BRANCH.points.at(-1)!)));
  }
  return {
    box: around(OLD_TREE.x, OLD_TREE.y, (level === 2 ? 490 : 265) * TINY_WORLD),
    view: 105 * TINY_WORLD,
    storey: [level + 1, FLOORS.length],
    marks,
    at: (x, y) => {
      const { u, v } = inTree(x, y);
      if (
        level === 0 &&
        ROOT_SOLIDS.some((one) => Math.hypot(u - one.u, v - one.v) < one.r)
      ) {
        return Plan.thing;
      }
      let found = Plan.rock;
      for (const piece of TREE_HOLLOW.pieces) {
        if (pieceClear(piece, u, v, floor + OVER) <= 0) {
          continue;
        }
        if (Math.abs(pieceFloor(piece, u, v) - floor) < SAME) {
          return Plan.floor;
        }
        found = Plan.drop;
      }
      return level === 2 &&
        found === Plan.rock &&
        alongLine(BRANCH.points, u, v).away < BRANCH.half
        ? Plan.floor
        : found;
    },
  };
}

function treeFinder(): Finder {
  const shelf = new Shelf();
  const tree = new OldTree();
  return (x, y, h) => {
    if (!tree.inside(x, y, h) && !tree.onBranch(x, y, h)) {
      return null;
    }
    const level = OldTree.level(h);
    return shelf.get(`arbre-${level}`, () => treePlan(level));
  };
}

// ---- Les terriers, Chapeau-Bas ----

function nookPlan(nook: Nook): Omit<InteriorPlan, "key"> {
  const middle = fromNook(nook, 0, nook.long / 2);
  return {
    box: around(middle.x, middle.y, nook.long * 0.8 * TINY_WORLD),
    view: 36 * TINY_WORLD,
    storey: ONE,
    marks: [exit(fromNook(nook, 0, 0))],
    at: (x, y) => {
      const { u, v } = inNook(nook, x, y);
      return v > -6 && inGallery(nook, u, v, 0) ? Plan.floor : Plan.rock;
    },
  };
}

function nookFinder(): Finder {
  const shelf = new Shelf();
  const nooks = new Nooks();
  return (x, y, h) => {
    const nook = nooks.inside(x, y, h);
    return nook && shelf.get(nook.id, () => nookPlan(nook));
  };
}

function villageFinder(): Finder {
  const shelf = new Shelf();
  const village = new TinyVillage();
  const V = TINY_VILLAGE;
  return (x, y, h) =>
    village.inside(x, y, h)
      ? shelf.get(V.id, () => ({
          box: around(V.x, V.y, (V.outer + 8) * TINY_WORLD),
          view: 62 * TINY_WORLD,
          storey: ONE,
          marks: [exit(fromVillage(0, -V.outer))],
          at: (px, py) => {
            const { u, v } = inVillage(px, py);
            if (
              TINY_HOUSES.some(
                (one) => Math.hypot(u - one.u, v - one.v) < one.r
              )
            ) {
              return Plan.thing;
            }
            return Math.hypot(u, v) < V.outer && wallDepth(u, v, 0) <= 0
              ? Plan.floor
              : Plan.rock;
          },
        }))
      : null;
}

// ---- Le sanctuaire et son petit temple ----

/** Les hauteurs où l'on roule (au-dessus de sa base) ; la tour est à celle de `first` */
const TERRACES = [Z.deep, Z.deck, Z.first, Z.second] as const;
/** Ses objets : dressés sur le sol, jamais un sol */
const UPRIGHT: ReadonlySet<string> = new Set([
  "colonne",
  "stele",
  "brasero",
  "gardien",
  "fanal",
]);
/** Plus haut que ça : une marche qu'on ne monte pas */
const CLIMBED = 7;

function terraceOf(z: number): number {
  let level = 0;
  for (const [k, top] of TERRACES.entries()) {
    if (z >= top - CLIMBED) {
      level = k;
    }
  }
  return level;
}

function sanctuaryPlan(level: number): Omit<InteriorPlan, "key"> {
  const z = TERRACES[level];
  const reach = SANCTUARY.reach;
  return {
    box: around(SANCTUARY.x, SANCTUARY.y, reach),
    view: 135,
    storey: ONE,
    marks: [
      ...SANCTUARY_WALLS.map(({ x, y }): PlanMark => ({ x, y, kind: "climb" })),
      exit(fromSanctuary(-60, -190)),
    ],
    at: (x, y) => {
      const { u, v } = inSanctuary(x, y);
      let top = -Infinity;
      let kind = "";
      for (const mass of MASSES) {
        // (ce qui passe au-dessus de la tête n'est pas sur le plan)
        if (massDepth(mass, u, v) < 0 || (mass.z0 ?? -Infinity) > z + 14) {
          continue;
        }
        const height = massTop(mass, v);
        if (height > top) {
          top = height;
          kind = mass.kind;
        }
      }
      if (top === -Infinity) {
        return Plan.rock;
      }
      if (UPRIGHT.has(kind)) {
        return Plan.thing;
      }
      if (kind === "bassin" && top < Z.water) {
        return Plan.water;
      }
      if (top > z + CLIMBED) {
        return Plan.ledge;
      }
      return top < z - 3 * CLIMBED ? Plan.drop : Plan.floor;
    },
  };
}

function shrinePlan(): Omit<InteriorPlan, "key"> {
  const at = fromSanctuary(SHRINE.u, SHRINE.v);
  const mouth = fromShrine(0, -SHRINE.r / TINY_WORLD);
  return {
    box: around(at.x, at.y, SHRINE.r + 1),
    view: 95 * TINY_WORLD,
    storey: ONE,
    marks: [exit(fromSanctuary(mouth.u, mouth.v))],
    at: (x, y) => {
      const { u, v } = inSanctuary(x, y);
      const { s, t } = inShrine(u, v);
      if (Math.hypot(s - ALTAR.u, t - ALTAR.v) < ALTAR.r) {
        return Plan.thing;
      }
      return Math.hypot(u - SHRINE.u, v - SHRINE.v) < SHRINE.r &&
        HEART_HOLLOW.clear(s, t, OVER) > 0
        ? Plan.floor
        : Plan.rock;
    },
  };
}

function sanctuaryFinder(): Finder {
  const shelf = new Shelf();
  const place = new Sanctuary();
  return (x, y, h) => {
    if (
      Math.abs(x - SANCTUARY.x) > SANCTUARY.reach ||
      Math.abs(y - SANCTUARY.y) > SANCTUARY.reach
    ) {
      return null;
    }
    if (place.inside(x, y, h)) {
      return shelf.get("temple", shrinePlan);
    }
    const { u, v } = inSanctuary(x, y);
    // (à partir du parvis ; dehors, la carte de l'île)
    if (!MASSES.some((mass) => massDepth(mass, u, v) >= 0) || v < -190) {
      return null;
    }
    // (la rampe et le parvis mènent au pont : le même plan)
    const level = Math.max(terraceOf(h - SANCTUARY.base), v < -132 ? 1 : 0);
    return shelf.get(`sanctuaire-${level}`, () => sanctuaryPlan(level));
  };
}

// ---- La grotte, la hutte, la coupole, la soute ----

const grottoFinder = (): Finder => {
  const shelf = new Shelf();
  return (x, y, h) => {
    if (!inGrotto(x, y, h)) {
      return null;
    }
    const high = h > 60;
    return shelf.get(`grotte-${high ? 1 : 0}`, () => ({
      box: around(GROTTO.x, GROTTO.y, 210),
      view: 130,
      storey: [high ? 2 : 1, 2],
      marks: GROTTO_WALLS.map(({ x: wx, y: wy }) => ({
        x: wx,
        y: wy,
        kind: "climb",
      })),
      at: (px, py) => {
        if (!inGrotto(px, py, 0)) {
          return Plan.rock;
        }
        const top = grottoTop(px, py, 0);
        if (Number.isNaN(caveFloor(px - GROTTO.x, py - GROTTO.y))) {
          return Plan.water;
        }
        if (top > 60) {
          return high ? Plan.floor : Plan.ledge;
        }
        return high ? Plan.drop : Plan.floor;
      },
    }));
  };
};

const hutFinder = (): Finder => {
  const shelf = new Shelf();
  return (x, y, h) =>
    Math.hypot(x - HUT.x, y - HUT.y) < HUT.r && h < HIGH + HUT.lintel
      ? shelf.get("hutte", () => ({
          box: around(HUT.x, HUT.y, HUT.r + 6),
          view: HUT.r + 4,
          storey: ONE,
          marks: [-1, 1].map((side) =>
            exit({
              x: HUT.x + HUT.ux * HUT.r * side,
              y: HUT.y + HUT.uy * HUT.r * side,
            })
          ),
          at: (px, py) => {
            if (!damSolid(px, py, HIGH)) {
              return Math.hypot(px - HUT.x, py - HUT.y) < HUT.r
                ? Plan.floor
                : Plan.rock;
            }
            const { u, v } = hutFrame(px, py);
            return Math.hypot(u, v) < roomAt(8) - 6 ? Plan.thing : Plan.rock;
          },
        }))
      : null;
};

const domeFinder = (): Finder => {
  const shelf = new Shelf();
  const out = DOME.r + 2;
  return (x, y, h) =>
    Math.hypot(x - DOME.x, y - DOME.y) < DOME.r - 4 &&
    h > LEVEL - 10 &&
    h < LEVEL + DOME.wall
      ? shelf.get("coupole", () => ({
          box: around(DOME.x, DOME.y, out),
          view: out,
          storey: ONE,
          marks: DOORS.map((a) =>
            exit({
              x: DOME.x + DOME.r * Math.cos(a),
              y: DOME.y + DOME.r * Math.sin(a),
            })
          ),
          at: (px, py) => {
            const r = Math.hypot(px - DOME.x, py - DOME.y);
            if (r < 8) {
              return Plan.thing;
            }
            const a = Math.atan2(py - DOME.y, px - DOME.x);
            const door = DOORS.some(
              (d) => Math.cos(a - d) > Math.cos(DOOR_HALF)
            );
            return r < DOME.r - 5 || (door && r < out) ? Plan.floor : Plan.rock;
          },
        }))
      : null;
};

const museumFinder = (): Finder => {
  const shelf = new Shelf();
  const { x: mx, y: my, inner, outer } = MUSEUM;
  return (x, y, h) =>
    inMuseum(x, y, h)
      ? shelf.get("musee", () => ({
          box: around(mx, my, outer + 4),
          view: outer + 4,
          storey: ONE,
          marks: MUSEUM_DOORS.map((a) =>
            exit({ x: mx + Math.cos(a) * outer, y: my + Math.sin(a) * outer })
          ),
          at: (px, py) => {
            const r = Math.hypot(px - mx, py - my);
            if (!museumSolid(px, py, 0)) {
              return r < outer ? Plan.floor : Plan.rock;
            }
            return r < inner ? Plan.thing : Plan.rock;
          },
        }))
      : null;
};

const holdFinder = (): Finder => {
  const shelf = new Shelf();
  const line = HOLD_LINE.map(([u, v]) => onMap(u, v));
  const [first, last] = [line[0], line.at(-1)!];
  const xs = line.map(([x]) => x);
  const ys = line.map(([, y]) => y);
  return (x, y, h) =>
    Math.abs(h - FLOOR_Z) < 12 && alongLine(line, x, y).away < HOLD.half + 2
      ? shelf.get("soute", () => ({
          box: [
            Math.min(...xs) - 24,
            Math.min(...ys) - 24,
            Math.max(...xs) + 24,
            Math.max(...ys) + 24,
          ],
          view: 130,
          storey: ONE,
          marks: [first, last].map(([px, py]) => exit({ x: px, y: py })),
          at: (px, py) =>
            alongLine(line, px, py).away < HOLD.half ? Plan.floor : Plan.rock,
        }))
      : null;
};

// ---- Les tunnels, les galeries de la mine ----

/** Deux tunnels bout à bout ou qui se croisent au même niveau n'ont qu'un plan */
function touching(a: IslandTunnel, b: IslandTunnel): boolean {
  return [
    [a, b],
    [b, a],
  ].some(([one, other]) =>
    [one.a, one.b].some(([x, y, z]) => {
      const p = tunnelPoint(other, x, y);
      return (
        Math.abs(p.s) <= other.width + 8 &&
        p.t >= -8 &&
        p.t <= p.length + 8 &&
        Math.abs(tunnelFloor(other, p.t, p.length) - z) < 24
      );
    })
  );
}

/** Les tunnels par réseaux (leurs rangs) */
export function tunnelNets(tunnels: readonly IslandTunnel[]): number[][] {
  const nets: number[][] = [];
  const seen = new Set<number>();
  for (const start of tunnels.keys()) {
    if (seen.has(start)) {
      continue;
    }
    seen.add(start);
    const net = [start];
    for (const k of net) {
      for (const other of tunnels.keys()) {
        if (!seen.has(other) && touching(tunnels[k], tunnels[other])) {
          seen.add(other);
          net.push(other);
        }
      }
    }
    nets.push(net);
  }
  return nets;
}

function tunnelFinder(tunnels: readonly IslandTunnel[]): Finder {
  const shelf = new Shelf();
  const nets = tunnelNets(tunnels);
  const within = (tunnel: IslandTunnel, x: number, y: number) => {
    const p = tunnelPoint(tunnel, x, y);
    return Math.abs(p.s) <= tunnel.half && p.t >= 0 && p.t <= p.length
      ? p
      : null;
  };
  return (x, y, h) => {
    const at = nets.findIndex((net) =>
      net.some((k) => {
        const p = within(tunnels[k], x, y);
        return p && Math.abs(tunnelFloor(tunnels[k], p.t, p.length) - h) < 24;
      })
    );
    if (at < 0) {
      return null;
    }
    return shelf.get(`tunnel-${at}`, () => {
      const net = nets[at].map((k) => tunnels[k]);
      const ends = net.flatMap(({ a, b }) => [a, b]);
      const xs = ends.map(([px]) => px);
      const ys = ends.map(([, py]) => py);
      const pad = 90;
      return {
        box: [
          Math.min(...xs) - pad,
          Math.min(...ys) - pad,
          Math.max(...xs) + pad,
          Math.max(...ys) + pad,
        ],
        view: 260,
        storey: ONE,
        // (un bout fermé donne sur la roche, ou sur la galerie d'après)
        marks: net.flatMap(({ a, b, shut }) =>
          [a, b]
            .filter((_, k) => !shut?.[k])
            .map(([px, py]) => exit({ x: px, y: py }))
        ),
        at: (px, py) =>
          net.some((tunnel) => within(tunnel, px, py)) ? Plan.road : Plan.rock,
      };
    });
  };
}

// ---- Les grands halls, le vaisseau, la station ----

/** Ce que l'île sait de son sol (Island) */
export interface PlanGround {
  isRoad(x: number, y: number): boolean;
  solidAt(x: number, y: number): boolean;
}

/** px : au-delà d'autant du bord d'un hall, sa façade */
const FACADE = 24;

function hallFinder(
  halls: readonly (readonly number[])[],
  ground: PlanGround
): Finder {
  const shelf = new Shelf();
  return (x, y) => {
    const at = halls.findIndex(
      ([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1
    );
    if (at < 0) {
      return null;
    }
    const [x0, y0, x1, y1] = halls[at];
    const small = Math.min(x1 - x0, y1 - y0);
    return shelf.get(`hall-${at}`, () => ({
      box: [x0 - FACADE, y0 - FACADE, x1 + FACADE, y1 + FACADE],
      view: Math.max(90, Math.min(420, small * 0.7)),
      storey: ONE,
      marks: [],
      at: (px, py) => {
        if (px < x0 || px > x1 || py < y0 || py > y1) {
          return ground.isRoad(px, py) ? Plan.road : Plan.rock;
        }
        if (ground.isRoad(px, py)) {
          return Plan.road;
        }
        return ground.solidAt(px, py) ? Plan.thing : Plan.floor;
      },
    }));
  };
}

/** Un volume en l'air (le vaisseau, la station) : ses planchers vus d'en haut */
export interface PlanVolume {
  id: string;
  box: readonly number[];
  /** Le sol le plus bas, et le plafond */
  low: number;
  high: number;
  /** Son plancher le plus haut sous `level` (null : le vide) */
  floor(x: number, y: number, level: number): { h: number } | null;
  exits: readonly { x: number; y: number }[];
}

function volumeFinder(volume: PlanVolume): Finder {
  const shelf = new Shelf();
  const [x0, y0, x1, y1] = volume.box;
  return (x, y, h) =>
    x >= x0 &&
    x <= x1 &&
    y >= y0 &&
    y <= y1 &&
    h >= volume.low - 200 &&
    h <= volume.high
      ? shelf.get(volume.id, () => ({
          box: [x0, y0, x1, y1],
          view: 420,
          grain: 9,
          storey: ONE,
          marks: volume.exits.map(exit),
          at: (px, py) => {
            const floor = volume.floor(px, py, volume.high);
            return floor && floor.h > volume.low - 200 ? Plan.road : Plan.rock;
          },
        }))
      : null;
}

// ---- Tous ----

export interface InteriorWorld {
  tunnels: readonly IslandTunnel[];
  halls: readonly (readonly number[])[];
  ground: PlanGround;
  volumes: readonly PlanVolume[];
}

export class Interiors {
  /** Du plus petit au plus grand : un terrier dans un hall est d'abord un terrier */
  private readonly finders: readonly Finder[];

  constructor(world: InteriorWorld) {
    this.finders = [
      nookFinder(),
      villageFinder(),
      treeFinder(),
      sanctuaryFinder(),
      grottoFinder(),
      hutFinder(),
      domeFinder(),
      museumFinder(),
      holdFinder(),
      ...world.volumes.map(volumeFinder),
      tunnelFinder(world.tunnels),
      hallFinder(world.halls, world.ground),
    ];
  }

  /** Le plan où est le kart ; null : dehors */
  at(x: number, y: number, h: number): InteriorPlan | null {
    for (const find of this.finders) {
      const plan = find(x, y, h);
      if (plan) {
        return plan;
      }
    }
    return null;
  }
}
