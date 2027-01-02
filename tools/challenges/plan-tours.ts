/**
 * Les GRANDS TOURS (2026-01, demande du joueur) : un duel fait un tour complet d'une
 * partie de sa région et revient à son départ ; un contre-la-montre la traverse par le
 * grand chemin, de son lieu de départ à celui d'arrivée. Ses étapes sont dessinées à la
 * main (tour-stops.ts) ; l'outil les bouge un peu, les relie par le chemin le plus facile (les routes
 * d'abord, jamais l'eau, un solide, un domaine fermé, ni deux fois le même endroit),
 * l'adoucit, pose ses portes, puis le fait CONDUIRE : gardé s'il finit sans un choc.
 *
 *   npx esbuild tools/challenges/plan-tours.ts --bundle --platform=node --format=esm \
 *     --outfile=/tmp/plan-tours.mjs --log-level=warning --tsconfig=tsconfig.json \
 *     && node /tmp/plan-tours.mjs duel-nord trial-nord… [--graine=n] [--duree=s] \
 *        [--evite=fichier] [--vise=s] [--mini=s] [--hors=facteur] [--large=px]
 *
 * Lancés avec --duree=20 ; les pentes avec --pente=0.75 --large=18 (0.72 au littoral).
 *
 * Écrit une ligne JSON par défi (le meilleur). Rien n'est changé dans le jeu :
 * les tracés proposés sont rangés dans tours.json (check-tours.ts les contrôle). `--evite` : des sorties d'avant (les duels),
 * dont le tracé est évité.
 */
import { plants, FreeMap, random } from "./bare-ground";
import { readFileSync } from "node:fs";
import { CARNET_PLACES } from "../../src/app/engine/hub/carnet/carnet-catalog";
import { CHALLENGES } from "../../src/app/engine/hub/challenges/challenge-catalog";
import type {
  CourseGate,
  TrialCourse,
} from "../../src/app/engine/hub/challenges/challenge-courses";
import { gatePosts } from "../../src/app/engine/hub/challenges/challenge-courses";
import { closedRaceBoxes } from "../../src/app/engine/hub/challenges/course-ground";
import {
  TRIAL_GRADE,
  courseFaults,
  pathFreeAt,
} from "../../src/app/engine/hub/challenges/course-planner";
import {
  amidRoad,
  laneTrouble,
} from "../../src/app/engine/hub/challenges/roadside";
import { walkRoute } from "../../src/app/engine/hub/challenges/route-planner";
import {
  STYLES,
  driveHard,
  driveRoute,
} from "../../src/app/engine/hub/challenges/testing/challenge-drives";
import { zoneBiomes } from "../../src/app/engine/hub/challenges/zone-biomes";
import type { TunnelTerrain } from "../../src/app/engine/hub/hub-tunnels";
import { bench } from "./bench-ground";
import { DIR, routeGrip } from "./tool-ground";
import { TOUR_ENDS, TOUR_STOPS } from "./tour-stops";
import { wayAlong } from "./way";

/** Deux façons de déraper pour choisir ; toutes, pour le tracé retenu */
const HANDS = [STYLES[0], STYLES[6]];

const args = process.argv.slice(2);
const option = (name: string) =>
  args.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const ids = args.filter((a) => !a.startsWith("--"));
const seed = Number(option("graine") ?? 0);
/** Le temps de recherche par défi (s), la durée visée au pilote propre (s) */
const BUDGET = Number(option("duree") ?? 60) * 1000;
const AIM = Number(option("vise") ?? 72);
const SHORTEST = Number(option("mini") ?? 62);
const MARGIN = 700;
/** La pente permise hors des routes */
const GRADE = Number(option("pente") ?? TRIAL_GRADE - 0.05);
/** Hors des routes : tant de fois plus cher ; la place de chaque côté (px) */
const OFF_ROAD = Number(option("hors") ?? 3.2);
const ROOM = Number(option("large") ?? 22);
const CELL = 16;

const { ground, island, pilot, service } = await bench();
const races = JSON.parse(readFileSync(`${DIR}races.json`, "utf8"));
const closed = closedRaceBoxes(races);
const avoided: [number, number][] = (option("evite") ?? "")
  .split(",")
  .filter(Boolean)
  .flatMap((file) =>
    readFileSync(file, "utf8")
      .split("\n")
      .filter((line) => line.startsWith("{"))
      .flatMap((line) => JSON.parse(line).route.path as [number, number][])
  );
/** Le temps de calcul (ms) : la machine est partagée */
const spent = () => process.cpuUsage().user / 1000;
/** Les circuits ouverts : on les contourne plutôt */
const tracks = (races.circuits as { box: number[] }[]).map(({ box }) => box);
const onTrack = (x: number, y: number) =>
  tracks.some(([x0, y0, x1, y1]) => x > x0 && y > y0 && x < x1 && y < y1);
/** Les tabliers et plateformes de l'île : ceux du coin seulement (bien plus vite) */
interface Deck {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
const decks = (service.terrain as TunnelTerrain).platforms as unknown as {
  ready: Deck[];
};
const allDecks = decks.ready;
const round = (n: number) => Math.round(n * 10) / 10;
type Point = [number, number];
type Passage = Pick<FreeMap, "open">;
const around = (at: number[]) => at.flatMap((dx) => at.map((dy) => [dx, dy]));
const NEAR = around([-5, 0, 5]);
const FINE = around([-8, -4, 0, 4, 8]);

/** La carte des coûts autour d'un défi, et le chemin le moins cher d'un point à l'autre */
class CostMap {
  readonly cols: number;
  readonly rows: number;
  readonly cost: Float32Array;
  private readonly seen: Float32Array;
  private readonly came: Int32Array;

  constructor(
    readonly box: readonly [number, number, number, number],
    readonly free: Passage,
    biomes: ReadonlySet<string>,
    shut: readonly (readonly [number, number, number])[]
  ) {
    const [x0, y0, x1, y1] = box;
    this.cols = Math.floor((x1 - x0) / CELL);
    this.rows = Math.floor((y1 - y0) / CELL);
    this.cost = new Float32Array(this.cols * this.rows);
    this.seen = new Float32Array(this.cols * this.rows);
    this.came = new Int32Array(this.cols * this.rows);
    for (let j = 0; j < this.rows; j++) {
      for (let i = 0; i < this.cols; i++) {
        const [x, y] = [x0 + i * CELL, y0 + j * CELL];
        if (!free.open(x, y)) continue;
        const road = ground.road(x, y) || ground.bridge(x, y);
        const home = biomes.has(island.biomeAt(x, y)?.id ?? "");
        let c = road ? 1 : OFF_ROAD;
        if (!home) c *= 1.6;
        if (ground.reserved(x, y)) c *= 1.5;
        if (onTrack(x, y)) c *= 4;
        this.cost[j * this.cols + i] = c;
      }
    }
    for (const [x, y, r] of shut) this.paint([[x, y]], r, 0);
    for (const [x, y] of avoided) this.paint([[x, y]], 90, 1.5);
  }

  /** Ces points et leurs abords : tant de fois plus chers (0 : fermés) */
  paint(points: readonly Point[], r: number, k: number, on = this.cost) {
    const done = new Set<number>();
    const n = Math.ceil(r / CELL);
    for (const [x, y] of points) {
      const [ci, cj] = this.cellOf(x, y);
      for (let j = cj - n; j <= cj + n; j++) {
        for (let i = ci - n; i <= ci + n; i++) {
          if (i < 0 || j < 0 || i >= this.cols || j >= this.rows) continue;
          const at = j * this.cols + i;
          if (Math.hypot(i - ci, j - cj) * CELL > r || done.has(at)) continue;
          done.add(at);
          on[at] *= k;
        }
      }
    }
  }

  cellOf(x: number, y: number): Point {
    return [
      Math.round((x - this.box[0]) / CELL),
      Math.round((y - this.box[1]) / CELL),
    ];
  }

  /** La case ouverte la plus proche (null : trop loin) */
  nearest(x: number, y: number, reach = 220, onRoad = 0.35): number | null {
    const [ci, cj] = this.cellOf(x, y);
    const n = Math.ceil(reach / CELL);
    let best: number | null = null;
    let least = Infinity;
    for (
      let j = Math.max(0, cj - n);
      j <= Math.min(this.rows - 1, cj + n);
      j++
    ) {
      for (
        let i = Math.max(0, ci - n);
        i <= Math.min(this.cols - 1, ci + n);
        i++
      ) {
        const c = this.cost[j * this.cols + i];
        if (c === 0) continue;
        // (un bout de route tout près plutôt que l'herbe)
        const d = Math.hypot(i - ci, j - cj) * (c < 1.5 ? onRoad : 1);
        if (d < least) [least, best] = [d, j * this.cols + i];
      }
    }
    return best;
  }

  way(from: number, to: number, cost: Float32Array): Point[] | null {
    const { cols, rows, seen, came } = this;
    seen.fill(Infinity);
    came.fill(-1);
    const [gi, gj] = [to % cols, Math.floor(to / cols)];
    const keys: number[] = [];
    const heap: number[] = [];
    const push = (node: number, key: number) => {
      let k = heap.length;
      heap.push(node);
      keys.push(key);
      while (k > 0) {
        const up = (k - 1) >> 1;
        if (keys[up] <= key) break;
        heap[k] = heap[up];
        keys[k] = keys[up];
        k = up;
      }
      heap[k] = node;
      keys[k] = key;
    };
    const pop = (): number => {
      const top = heap[0];
      const node = heap.pop()!;
      const key = keys.pop()!;
      const n = heap.length;
      if (n > 0) {
        let k = 0;
        for (;;) {
          let c = 2 * k + 1;
          if (c >= n) break;
          if (c + 1 < n && keys[c + 1] < keys[c]) c++;
          if (keys[c] >= key) break;
          heap[k] = heap[c];
          keys[k] = keys[c];
          k = c;
        }
        heap[k] = node;
        keys[k] = key;
      }
      return top;
    };
    const shut = new Uint8Array(cols * rows);
    seen[from] = 0;
    push(from, 0);
    while (heap.length > 0) {
      const at = pop();
      if (shut[at]) continue;
      shut[at] = 1;
      if (at === to) break;
      const [i, j] = [at % cols, Math.floor(at / cols)];
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const [a, b] = [i + di, j + dj];
          if (a < 0 || b < 0 || a >= cols || b >= rows) continue;
          const next = b * cols + a;
          if (cost[next] === 0 || shut[next]) continue;
          const g =
            seen[at] + ((cost[at] + cost[next]) / 2) * (di && dj ? 1.414 : 1);
          if (g < seen[next]) {
            seen[next] = g;
            came[next] = at;
            push(next, g + Math.hypot(a - gi, b - gj));
          }
        }
      }
    }
    if (!shut[to]) return null;
    const out: Point[] = [];
    for (let n = to; n >= 0; n = came[n]) {
      out.push([
        this.box[0] + (n % cols) * CELL,
        this.box[1] + Math.floor(n / cols) * CELL,
      ]);
    }
    return out.reverse();
  }
}

/** La ligne adoucie en longues courbes, là où il y a la place */
function soften(line: Point[], free: Passage): Point[] {
  let out = wayAlong(line).points(20);
  for (const [span, rounds] of [
    [6, 12],
    [4, 12],
    [2, 10],
  ]) {
    for (let r = 0; r < rounds; r++) {
      out = out.map((p, i): Point => {
        const k = Math.min(span, i, out.length - 1 - i);
        if (k === 0) return p;
        const [a, b] = [out[i - k], out[i + k]];
        const q: Point = [
          p[0] * 0.5 + (a[0] + b[0]) * 0.25,
          p[1] * 0.5 + (a[1] + b[1]) * 0.25,
        ];
        return free.open(q[0], q[1]) ? q : p;
      });
    }
    out = wayAlong(out).points(20);
  }
  return out;
}

/** La part du tracé qui repasse à côté de lui-même (hors du départ et de l'arrivée) */
function twice(line: Point[], gap = 130): number {
  let n = 0;
  for (let i = 15; i < line.length - 25; i++) {
    for (let k = i + 30; k < line.length - 25; k++) {
      if (
        Math.abs(line[i][0] - line[k][0]) < gap &&
        Math.hypot(line[i][0] - line[k][0], line[i][1] - line[k][1]) < gap
      ) {
        n++;
        break;
      }
    }
  }
  return n / line.length;
}

for (const id of ids) {
  const challenge = CHALLENGES.find((c) => c.id === id)!;
  const old = (challenge.trial ?? challenge.theme!.course.route)!;
  const npc = challenge.theme?.course.npc;
  const loop = challenge.kind === "duel" && !TOUR_ENDS[id];
  const { start } = old;
  const end0 = TOUR_ENDS[id];
  const finish = end0 ? { x: end0[0], y: end0[1] } : old.finish;
  const all = [[start.x, start.y], [finish.x, finish.y], ...TOUR_STOPS[id]];
  const [xs, ys] = [0, 1].map((k) => all.map((p) => p[k]));
  const box = [
    Math.max(0, Math.min(...xs) - MARGIN),
    Math.max(0, Math.min(...ys) - MARGIN),
    Math.min(1792 * 16, Math.max(...xs) + MARGIN),
    Math.min(1536 * 16, Math.max(...ys) + MARGIN),
  ] as const;
  decks.ready = allDecks.filter(
    (d) => d.x1 > box[0] && d.y1 > box[1] && d.x0 < box[2] && d.y0 < box[3]
  );
  const inClosed = (x: number, y: number) =>
    closed.some(
      ([x0, y0, x1, y1]) =>
        x > x0 - 40 && y > y0 - 40 && x < x1 + 40 && y < y1 + 40
    );
  // (un ruisseau est plus fin qu'une case : ses abords aussi)
  const passes = (x: number, y: number) =>
    !inClosed(x, y) &&
    FINE.every(
      ([dx, dy]) =>
        !ground.blocked(x + dx, y + dy) &&
        (ground.bridge(x + dx, y + dy) || !ground.wet(x + dx, y + dy))
    ) &&
    NEAR.every(([dx, dy]) =>
      pathFreeAt(ground, x + dx, y + dy, ground.road(x, y) ? 0.84 : GRADE)
    );
  const [wide, narrow] = [ROOM, 10].map(
    (room) => new FreeMap(box, room, passes)
  );
  // (une route, un pont : sa chaussée suffit)
  const free: Passage = {
    open: (x, y) =>
      wide.open(x, y) ||
      (narrow.open(x, y) &&
        (ground.road(x, y) ||
          ground.bridge(x, y) ||
          Math.hypot(x - start.x, y - start.y) < 300)),
  };
  const biomes = new Set(zoneBiomes(challenge.region));
  const shut = CHALLENGES.flatMap((c) => {
    const n = c.theme?.course.npc;
    return n && c.id !== id ? [[n.x, n.y, 44] as const] : [];
  });
  if (npc) shut.push([npc.x, npc.y, 34]);
  const map = new CostMap(box, free, biomes, shut);
  const places = CARNET_PLACES.filter((p) => !p.apart).flatMap((p) =>
    p.points.slice(0, 1).map((q) => ({
      name: p.name,
      x: q.x,
      y: q.y,
      reach: Math.max(260, Math.min(520, p.radius)),
      home: p.region === challenge.region,
    }))
  );
  const wanted = TOUR_STOPS[id];
  const from = map.nearest(start.x, start.y, 220, 1);
  const goal = loop ? from : map.nearest(finish.x, finish.y);
  if (from === null || goal === null) {
    console.log(`# ${id} : départ ou arrivée fermé`);
    continue;
  }
  const rnd = random(
    991 + seed * 7919 + id.length * 97 + id.charCodeAt(7) * 13
  );
  const t0 = spent();
  const pace = 133;
  const found: {
    line: Point[];
    score: number;
    passed: string[];
    road: number;
  }[] = [];
  let tries = 0;
  const lost: Record<string, number> = {};
  const lose = (why: string) => (lost[why] = (lost[why] ?? 0) + 1);
  while (tries < 60 && spent() - t0 < BUDGET * 0.6) {
    tries++;
    // (les points dessinés d'abord, puis bougés un peu)
    const shake = tries === 1 ? 0 : 60 + rnd() * 260;
    const stops: number[] = [];
    for (const [x, y] of wanted) {
      const near = Math.hypot(x - start.x, y - start.y) < 350 ? 0.05 : 1;
      const cell = map.nearest(
        x + (rnd() - 0.5) * shake * near,
        y + (rnd() - 0.5) * shake * near,
        320
      );
      if (cell !== null && cell !== stops.at(-1)) stops.push(cell);
      else if (tries === 1) console.log(`# ${id} : fermé en ${x}, ${y}`);
    }
    if (stops.length < 2) {
      lose("lieux");
      continue;
    }
    const cost = [...map.cost];
    const line: Point[] = [];
    let ok = true;
    const legs = [from, ...stops, goal];
    for (let k = 1; k < legs.length && ok; k++) {
      const leg = map.way(legs[k - 1], legs[k], cost);
      if (!leg) {
        if (tries === 1)
          console.log(`# ${id} : pas de chemin vers l'étape ${k}`);
        ok = false;
        break;
      }
      line.push(...(k > 1 ? leg.slice(1) : leg));
      // (ne pas y revenir)
      map.paint(
        leg.slice(6, -6).filter((_, i) => i % 4 === 0),
        130,
        5,
        cost
      );
    }
    if (!ok || line.length < 40) {
      lose("chemin");
      continue;
    }
    // (les crochets : un aller-retour jusqu'à un point est coupé)
    for (let k = 1; k < line.length - 1; k++) {
      let cut = 0;
      for (let m = Math.min(line.length - 1, k + 60); m > k + 6; m--) {
        if (Math.hypot(line[m][0] - line[k][0], line[m][1] - line[k][1]) < 40) {
          cut = m;
          break;
        }
      }
      if (cut) line.splice(k + 1, cut - k - 1);
    }
    if (loop) {
      // (un vrai tour : il revient à la grille, puis franchit la ligne juste après)
      const lead = line.filter((_, i) => i * CELL < 420);
      line.push(...lead.slice(1));
    }
    if (line.length < 40) {
      lose("replié");
      continue;
    }
    line[0] = [start.x, start.y];
    const soft = soften(line, free);
    const way = wayAlong(soft);
    const time = way.length / pace;
    if (time < SHORTEST - 20 || time > AIM * 1.5) {
      lose(time < AIM ? "court" : "long");
      continue;
    }
    const again = twice(soft);
    if (again > 0.06) {
      lose("deux fois");
      continue;
    }
    let road = 0;
    let home = 0;
    let bends = 0;
    for (let i = 2; i < soft.length - 2; i++) {
      const [x, y] = soft[i];
      if (ground.road(x, y) || ground.bridge(x, y)) road++;
      if (biomes.has(island.biomeAt(x, y)?.id ?? "")) home++;
    }
    for (let s = 80; s < way.length - 80; s += 30) {
      if (Math.abs(way.turn(s - 50, s + 50)) > 62) bends++;
    }
    road /= soft.length;
    home /= soft.length;
    const passed = places
      .filter((p) =>
        soft.some(([x, y]) => Math.hypot(x - p.x, y - p.y) < p.reach)
      )
      .map((p) => p.name);
    const score =
      passed.length * 7 +
      road * 60 +
      home * 30 -
      again * 200 -
      bends * 3 -
      Math.abs(time - AIM) * 0.5;
    found.push({ line: soft, score, passed, road });
  }
  found.sort((a, b) => b.score - a.score);
  let best: { score: number; text: string; out: unknown } | null = null;
  const why: string[] = [];
  for (const { line, score, passed, road } of found.slice(0, 60)) {
    if (spent() - t0 > BUDGET || (best && best.score > score)) break;
    let way = wayAlong(line);
    const gateAt = (s: number, half: number): CourseGate => {
      const p = way.at(s);
      return {
        x: round(p.x),
        y: round(p.y),
        z: round(ground.heightAt(p.x, p.y)),
        rotation: round(p.rotation),
        half,
      };
    };
    const good = (g: CourseGate, last = false) =>
      !ground.bridge(g.x, g.y) &&
      (last || !ground.reserved(g.x, g.y)) &&
      gatePosts(g).every(
        ([x, y]) =>
          pathFreeAt(ground, x, y, TRIAL_GRADE + 0.3) &&
          !ground.road(x, y) &&
          !ground.bridge(x, y)
      );
    const seek = (s: number, shifts: number[], last = false) => {
      for (const d of shifts) {
        for (const half of [76, 60, 52, 46, 40, 34, 29]) {
          const g = gateAt(s + d, half);
          if (good(g, last)) return { g, s: s + d };
        }
      }
      return null;
    };
    const end = seek(
      way.length - 20,
      Array.from({ length: loop ? 14 : 24 }, (_, k) => -k * 18),
      true
    );
    if (!end) {
      why.push("arrivée");
      continue;
    }
    const count = Math.round(end.s / 820);
    const gates: CourseGate[] = [];
    for (let k = 1; k < count; k++) {
      const g = seek(
        (end.s * k) / count,
        [0, 40, -40, 80, -80, 130, -130, 180, -180, 240, -240, 300, -300]
      );
      if (g) gates.push(g.g);
    }
    if (gates.length < count * 0.6) {
      why.push(`${gates.length} portes sur ${count}`);
      continue;
    }
    const cut = way.points(4).filter((_, i) => i * 4 <= end.s);
    cut.push([end.g.x, end.g.y]);
    way = wayAlong(cut);
    const route: TrialCourse = {
      from: old.from,
      to: loop ? old.from : old.to,
      start: { x: start.x, y: start.y, rotation: round(way.at(40).rotation) },
      gates,
      finish: end.g,
      path: way.points(40).map(([x, y]) => [round(x), round(y)]),
      length: Math.round(way.length),
      cleared: true,
    };
    const faults = [
      ...courseFaults(ground, "trial", route),
      ...walkRoute(
        service.terrain as TunnelTerrain,
        route.path.map(([x, y]) => [x, y, 26])
      ).faults,
    ];
    if (laneTrouble(ground, route.start, false) > 0)
      faults.push(`devant, cap ${route.start.rotation}`);
    if (amidRoad(ground, route.start.x, route.start.y)) faults.push("départ");
    if (faults.length > 0) {
      why.push(`${faults.length} : ${faults[0]}`);
      continue;
    }
    const clean = driveRoute(pilot(), route, 170);
    if (!clean.ok || clean.walls > 0 || clean.wet > 0) {
      why.push(
        `propre ${clean.note} ${clean.walls} chocs, ${clean.wet} s d'eau`
      );
      continue;
    }
    if (clean.time < SHORTEST) {
      why.push(`${clean.time.toFixed(1)} s`);
      continue;
    }
    const hard = HANDS.map((style) =>
      driveRoute(pilot(), route, 170, { coins: [], style })
    )
      .filter((run) => run.ok && run.walls === 0)
      .reduce((a, b) => (b.time < a.time ? b : a), clean);
    const other = driveRoute(pilot("loki"), route, 170);
    if (!other.ok || other.walls > 0) {
      why.push(`loki ${other.note} ${other.walls}`);
      continue;
    }
    const felled = plants.filter(([x, y]) =>
      route.path.some(([a, b]) => Math.hypot(a - x, b - y) < 34)
    ).length;
    const gain = clean.time - hard.time;
    const total =
      score +
      Math.min(6, gain) * 4 -
      felled * 0.15 -
      Math.abs(clean.time - AIM) * 0.4;
    if (!best || total > best.score) {
      best = {
        score: total,
        text: `${clean.time.toFixed(1)} s (dérapant ${hard.time.toFixed(1)}), ${route.length} px, ${gates.length} portes, route ${Math.round(road * 100)} %, ${felled} plantes, par : ${passed.join(", ")}`,
        out: {
          id,
          clean: round(clean.time),
          hard: round(hard.time),
          road: Math.round(road * 100),
          felled,
          again: Math.round(twice(line) * 100),
          passed,
          route,
          grip: routeGrip(island, route.path),
        },
      };
    }
  }
  if (best) {
    // (le meilleur, conduit de toutes les façons)
    const out = best.out as { hard: number; route: TrialCourse };
    const run = driveHard(() => pilot(), out.route, 170, []);
    if (run.ok && run.walls === 0) out.hard = round(run.time);
    best.text = `dérapant ${out.hard} ; ${best.text}`;
  }
  console.log(
    `# ${id} : ${tries} essais, ${found.length} tracés ${JSON.stringify(lost)}, ${((spent() - t0) / 1000).toFixed(0)} s ; ${best?.text ?? `RIEN\n#   ${why.slice(0, 10).join("\n#   ")}`}`
  );
  if (best) console.log(JSON.stringify(best.out));
}
