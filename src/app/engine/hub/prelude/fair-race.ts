import { Difficulty, GameMode, type Rules } from "../../models/rules";
import type { BoostPad } from "../hub-boost";
import { WAYS } from "../kermesse/kermesse-ground.data";
import {
  type HubRaceCourse,
  type HubRaceEntry,
  decodeRace,
} from "../race/hub-race-data";
import type { RaceTreats } from "../race/race-treats";

/**
 * LA COURSE DES VOISINS, la petite piste de la kermesse : deux tours, quatre voisins qui
 * ne se pressent pas, des boîtes, des pièces et des planches. Le Tapis volant
 * (fair-rules.ts) roule sur la même. Son tracé vient de tools/hub/kermesse.py ; posée par
 * le jeu, comme les autres petites courses (tiny-course.ts).
 */

export const FAIR_RACE = "course-voisins";
export const FAIR_RACE_NAME = "La Course des Voisins";
const FLOOR = 16;

type Pair = readonly [number, number];
const { half: HALF, line: LOOP } = WAYS.at(-1)!;
/** La ligne d'arrivée, sous le portique (kermesse-layout.ts GANTRY) */
const FINISH: Pair = [11_610, 21_525];
/** Le départ du Tapis volant, au milieu de la ligne droite du sud */
const CARPET_START: Pair = [11_457, 21_961];

/** Un point tous les `step` px de la boucle, depuis celui le plus près de `from` */
function lapFrom(from: Pair, step: number): Pair[] {
  const ring = LOOP.slice(1);
  const n = ring.length;
  const far = ring.map(([x, y]) => Math.hypot(x - from[0], y - from[1]));
  const first = far.indexOf(Math.min(...far));
  const cum = [0];
  const at = (k: number) => ring[(first + k) % n];
  for (let k = 1; k <= n; k++) {
    const [a, b] = [at(k - 1), at(k)];
    cum.push(cum[k - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[n];
  const count = Math.round(total / step);
  let k = 1;
  return Array.from({ length: count }, (_, i) => {
    const want = (i * total) / count;
    while (cum[k] < want) {
      k++;
    }
    const [a, b] = [at(k - 1), at(k)];
    const t = (want - cum[k - 1]) / (cum[k] - cum[k - 1] || 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] as const;
  });
}

/** Le tour du Tapis volant, refermé */
const carpet = lapFrom(CARPET_START, 32);
export const FAIR_LAP: readonly Pair[] = [...carpet, carpet[0]];

/** Une planche sur un seul bord de la piste, dans l'axe des lignes droites */
export const FAIR_PADS: readonly BoostPad[] = [
  [11_560, 21_976, 0, FLOOR, FLOOR],
  [11_690, 21_926, -13, FLOOR, FLOOR],
  [11_735, 21_517, -176, FLOOR, FLOOR],
];

/** Ses bas-côtés : au-delà, un kart est ramené sur la piste (px du milieu) */
const VERGE = HALF + 34;
/**
 * Sur la piste ou ses bas-côtés : elle est de sable battu, l'île ne la compte pas parmi
 * ses routes (HubRaceHost.isRoad, comme tinyRoad)
 */
export function fairRoad(x: number, y: number): boolean {
  if (x < 11_000 || x > 12_160 || y < 21_350 || y > 22_140) {
    return false;
  }
  for (let k = 1; k < FAIR_LAP.length; k++) {
    const a = FAIR_LAP[k - 1];
    const dx = FAIR_LAP[k][0] - a[0];
    const dy = FAIR_LAP[k][1] - a[1];
    const t = Math.max(
      0,
      Math.min(
        1,
        ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)
      )
    );
    if (Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) < VERGE) {
      return true;
    }
  }
  return false;
}

const row = (x: number, y: number, dx: number, dy: number) =>
  Array.from(
    { length: 5 },
    (_, k) => [x + dx * k, y + dy * k, FLOOR + 5] as const
  );
/** (en face des planches, puis au bout de la ligne d'arrivée) */
export const FAIR_TREATS: RaceTreats = {
  hops: [],
  pads: FAIR_PADS,
  coins: [
    ...row(11_530, 21_948, 16, 0),
    ...row(11_780, 21_548, -16, -1),
    ...row(11_530, 21_516, -16, 2),
  ],
};

export const FAIR_RULES: Rules = {
  mode: GameMode.race,
  items: true,
  laps: 2,
  difficulty: Difficulty.cc100,
  opponents: 4,
  countdown: true,
  aiSkill: 0.8,
};

const LINE_STEP = 5;
const GRID = { first: 26, slot: 14, side: 13 };

/** Le circuit, prêt à courir (HubService l'ajoute à ceux de races.json) */
export function fairCourse(): HubRaceCourse {
  const line = lapFrom(FINISH, LINE_STEP);
  const n = line.length;
  /** À `k` points de l'arrivée : la place, le sens de la course */
  const spot = (k: number, off = 0) => {
    const i = ((k % n) + n) % n;
    const [a, b] = [line[(i - 2 + n) % n], line[(i + 2) % n]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [dx, dy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    return { x: line[i][0] - dy * off, y: line[i][1] + dx * off, dx, dy };
  };
  const indexes = [1, 2, 3, 4, 5, 6, 7, 0].map((k) => Math.round((k * n) / 8));
  const gate = (past: number) =>
    indexes.map((i) => {
      const [a, b] = [spot(i, -HALF - past), spot(i, HALF + past)];
      return [a.x, a.y, b.x, b.y];
    });
  const start = spot(0);
  const slots = Array.from({ length: 5 }, (_, k) => {
    const back = Math.round((GRID.first + GRID.slot * k) / LINE_STEP);
    const { x, y } = spot(-back, k % 2 ? GRID.side : -GRID.side);
    return [x, y] as [number, number];
  });
  // (le dôme : la piste, ses gradins, un peu d'herbe)
  const dome = Array.from({ length: 24 }, (_, k) => {
    const a = (k / 24) * Math.PI * 2;
    return [11_581 + Math.cos(a) * 560, 21_745 + Math.sin(a) * 375];
  });
  const boxes = [0.22, 0.47, 0.73].flatMap((t) =>
    [-18, 0, 18].map((off) => {
      const { x, y } = spot(Math.round(t * n), off);
      return [x, y] as [number, number];
    })
  );
  const entry: HubRaceEntry = {
    id: FAIR_RACE,
    name: FAIR_RACE_NAME,
    start: {
      x: start.x,
      y: start.y,
      direction: ((Math.atan2(start.dx, start.dy) * 180) / Math.PI + 360) % 360,
    },
    grid: slots,
    checkpoints: gate(3),
    gates: gate(40),
    line: line.flatMap(([x, y]) => [x, y]),
    clearance: line.map(() => HALF - 4),
    checkpointIndexes: indexes,
    boxes,
    music: "assets/m4a/pixel-speedster.m4a",
    musicVolume: 0.45,
    dome: dome.flat(),
    box: [11_021, 21_370, 12_141, 22_120],
  };
  const course = decodeRace(entry);
  if (!course) {
    throw new Error("Course des Voisins : tracé refusé");
  }
  return course;
}
