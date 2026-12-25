import {
  type BufferGeometry,
  InstancedMesh,
  Mesh,
  Object3D,
  Scene,
} from "three";
import type { Driver } from "../../models/driver";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { ROAM_CLASS } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import type { RacerService } from "../../services/racer.service";
import { wayTo } from "../aloft/testing/sky-pilot";
import { HUB_LIGHT } from "../hub-light";
import { HubProps } from "../hub-props";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { KartClimb } from "../progression/kart-climb";
import { nookOf } from "../progression/nooks";
import {
  clashes,
  driving,
  propsAround,
  readIsland,
} from "../tiny/island-bench";
import { CELESTE, STARGAZERS, orreryNpcs } from "./orrery-folk";
import ground from "./orrery-ground.json";
import {
  BEACONS,
  DOME,
  LAMPS,
  LANDING,
  LEVEL,
  METEORS,
  ORRERY_PLACE,
  PARAPET,
  PLANETS,
  RING,
  RING_PIERS,
  RUNWAY,
  SPYGLASSES,
  STARS,
  STAR_R,
  SUN,
  TENTS,
  TENT_R,
  around,
  inOrrery,
  orreryBlocks,
  orreryDecks,
  orreryLights,
  planetPush,
  planetTurn,
  ringZ,
  starLights,
} from "./orrery-layout";
import {
  armModel,
  campModel,
  farModel,
  groundsModel,
  headModel,
  sunModel,
} from "./orrery-models";
import {
  STAR_PRIZE,
  STAR_TIME,
  type StarEvent,
  StarRound,
} from "./orrery-round";
import { OrreryView } from "./orrery-view";

type Way = readonly (readonly number[])[];
/** Le tour de l'anneau, pris en biais là où il touche terre */
const lap = (side: 1 | -1): number[][] => [
  around(RING.r + 60, RING.low - side * 0.72),
  around(RING.r + 28, RING.low - side * 0.4),
  around(RING.r + 6, RING.low - side * 0.1),
  ...Array.from({ length: 34 }, (_, k) =>
    around(RING.r, RING.low + side * (0.1 + (k / 33) * (2 * Math.PI - 0.24)))
  ),
];
const RUN: Way = [
  [RUNWAY.from[0] - RUNWAY.way[0] * 26, RUNWAY.from[1] - RUNWAY.way[1] * 26],
  RUNWAY.from,
  RUNWAY.to,
  [RUNWAY.to[0] + RUNWAY.way[0] * 230, RUNWAY.to[1] + RUNWAY.way[1] * 230],
];
/** À travers la coupole, autour de son pied, d'une porte à l'autre */
const through = (from: number, to: number): number[][] => [
  [DOME.x + Math.cos(from) * 84, DOME.y + Math.sin(from) * 84],
  [DOME.x + Math.cos(from) * 40, DOME.y + Math.sin(from) * 40],
  [
    DOME.x + Math.cos((from + to) / 2) * 27,
    DOME.y + Math.sin((from + to) / 2) * 27,
  ],
  [DOME.x + Math.cos(to) * 40, DOME.y + Math.sin(to) * 40],
  [DOME.x + Math.cos(to) * 84, DOME.y + Math.sin(to) * 84],
];

describe("le Grand Planétaire", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let terrain: TunnelTerrain;
  let service: RacerService;
  let drivers: Driver[];
  let clock = 0;
  /** (l'île régénérée : tools/hub/north_orrery.py ; sinon rien à rouler encore) */
  let laid = false;

  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    ({ island, read } = await readIsland([
      { ...SUN, r: 1100 },
      ...ground.trails.slice(0, 2).flatMap((line) =>
        [0.35, 0.7, 1].map((t) => {
          const [x, y] = line[Math.floor((line.length - 1) * t)];
          return { x, y, r: 400 };
        })
      ),
    ]));
    laid = Math.abs(island.heightAt(SUN.x, SUN.y + 200) - LEVEL) < 1;
    new HubProps(island, new Object3D() as Scene, 2600);
  }, 120_000);

  beforeEach(() => {
    ({ service, drivers } = driving(read));
    terrain = new TunnelTerrain(island);
    const kart = new KartClimb();
    terrain.crags = kart.crags;
    clock = 0;
    service.terrain = terrain;
    service.obstacle = (one, x, y) =>
      kart.into(one, x, y) || orreryBlocks(one, x, y, clock);
  });

  /** Il suit ces points au volant (`pace` : pas plus vite) ; où il s'arrête, ses sauts */
  const drive = (points: Way, pace = Infinity, limit = 4000) => {
    const spots = points.map(([x, y]) => ({ x, y }));
    const racer: Racer = gridRacer(
      [],
      ROAM_CLASS,
      drivers[0],
      spots[0],
      wayTo(spots[0], spots[1]),
      {}
    );
    racer.accelerationLevel = 0;
    terrain.place(racer.x, racer.y, undefined);
    terrain.attend(island.heightAt(racer.x, racer.y));
    service.resetHeight(racer);
    const round = new StarRound();
    const events: StarEvent[] = [];
    let [next, slow, ticks, top, flights, wet] = [1, 0, 0, -Infinity, 0, 0];
    for (; ticks < limit && next < spots.length; ticks++) {
      racer.prevX = racer.x;
      racer.prevY = racer.y;
      clock += 1 / 60;
      const to = spots[next];
      const after = spots[next + 1];
      if (
        Math.hypot(to.x - racer.x, to.y - racer.y) < 13 ||
        (after &&
          Math.hypot(after.x - racer.x, after.y - racer.y) <
            Math.hypot(after.x - to.x, after.y - to.y))
      ) {
        next++;
      }
      const goal = spots[Math.min(next, spots.length - 1)];
      const off = ((wayTo(racer, goal) - racer.rotation + 540) % 360) - 180;
      terrain.attend(racer.h);
      service.move(
        racer,
        (Math.abs(off) > 28 && racer.speed > 0.8) || racer.speed > pace
          ? MoveAction.no_move
          : MoveAction.go_forward
      );
      service.rotate(
        racer,
        Math.abs(off) < 4
          ? RotateDirection.front
          : off > 0
            ? RotateDirection.left
            : RotateDirection.right
      );
      const push = planetPush(racer, clock);
      if (
        push &&
        !service.blocked(racer, racer.x + push.dx, racer.y + push.dy)
      ) {
        racer.x += push.dx;
        racer.y += push.dy;
      }
      terrain.follow(racer.x, racer.y, racer.h, racer.airborne);
      flights += service.updateHeight(racer) === "takeOff" ? 1 : 0;
      top = Math.max(top, racer.h - LEVEL);
      wet += racer.h < 20 ? 1 : 0;
      const event = round.tick(racer);
      if (event) {
        events.push(event);
      }
      slow +=
        ticks > 60 &&
        Math.hypot(racer.x - racer.prevX, racer.y - racer.prevY) < 0.02
          ? 1
          : 0;
    }
    return {
      racer,
      done: next === spots.length,
      slow,
      top,
      flights,
      events,
      ticks,
      wet,
    };
  };
  const where = ({ racer, ticks }: { racer: Racer; ticks: number }) =>
    `${racer.x.toFixed(0)}, ${racer.y.toFixed(0)}, ${racer.h.toFixed(1)} à ${ticks}`;

  it("la place est libre : ni circuit, ni arène, ni autre lieu", () => {
    for (const [x, y, r] of [
      [SUN.x, SUN.y, 260],
      [DOME.x, DOME.y, 100],
      [LANDING.x, LANDING.y, LANDING.r],
    ]) {
      expect(
        clashes(island, read, { x, y, r, own: ["grand-planetaire"] }).filter(
          (one) => !["terrier-planetaire", "terriers"].includes(one)
        ),
        `${x}, ${y}`
      ).toEqual([]);
    }
    expect(orreryNpcs().map((npc) => npc.id)).toEqual([CELESTE.id]);
    expect(CELESTE.lines.length).toBe(CELESTE.linesEn.length);
    expect(inOrrery(ORRERY_PLACE.x, ORRERY_PLACE.y, LEVEL)).toBe(true);
    expect(inOrrery(ORRERY_PLACE.x + 900, ORRERY_PLACE.y, LEVEL)).toBe(false);
  });

  it("sa terrasse est de niveau, rien de semé dessus ni sur l'élan, le vol et la réception", () => {
    if (!laid) {
      return;
    }
    const off: string[] = [];
    const flat = (name: string, x: number, y: number, z = LEVEL) => {
      const apart = island.heightAt(x, y) - z;
      if (Math.abs(apart) > 0.3) {
        off.push(`${name} ${x}, ${y} : ${apart.toFixed(1)}`);
      }
    };
    for (const [px, py, r] of ground.pads) {
      for (let k = 0; k < 40; k++) {
        const d = (r - 22) * Math.sqrt(k / 39);
        flat("sol", px + d * Math.cos(k * 2.4), py + d * Math.sin(k * 2.4));
      }
    }
    for (const one of [CELESTE, ...STARGAZERS]) {
      flat("quelqu'un", one.x, one.y);
    }
    for (const [x, y] of [...LAMPS, ...SPYGLASSES, ...STARS]) {
      flat("posé", x, y);
    }
    for (const { x, y } of TENTS) {
      flat("tente", x, y);
    }
    const nook = nookOf("terrier-planetaire")!;
    flat("terrier", nook.x, nook.y);
    flat("terrier", nook.x, nook.y + nook.long * 0.8);
    flat("réception", LANDING.x, LANDING.y, LANDING.level);
    for (const [x, y, z] of PARAPET) {
      if (Math.abs(island.heightAt(x, y) - z) > 2) {
        off.push(`muret ${x}, ${y} : ${island.heightAt(x, y).toFixed(1)}`);
      }
    }
    for (const { x, y, r, z } of METEORS) {
      if (Math.abs(island.heightAt(x, y) - z) > 1.5) {
        off.push(`météorite ${x}, ${y} : ${island.heightAt(x, y).toFixed(1)}`);
      }
      expect(r).toBeGreaterThan(8);
    }
    expect(off).toEqual([]);
    const soft = new Set([
      "birds",
      "grass",
      "flowers",
      "pebbles",
      "butterflies",
    ]);
    const [[ax, ay], [bx, by]] = [RUN[0], RUN[3]];
    const long = Math.hypot(bx - ax, by - ay);
    const near = propsAround(island, 20_420, 1560, 620).filter(
      ({ x, y, type }) => {
        if (soft.has(type)) {
          return false;
        }
        const t = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long;
        const away =
          Math.abs((y - ay) * (bx - ax) - (x - ax) * (by - ay)) / long;
        return (
          ground.pads.some(([px, py, r]) => Math.hypot(x - px, y - py) < r) ||
          (t > -60 && t < long + 80 && away < 44)
        );
      }
    );
    expect(near).toEqual([]);
  });

  it("personne sur les étoiles, l'anneau, la piste ni dans une porte", () => {
    const off: string[] = [];
    const [first] = orreryDecks()[1].line;
    for (const [name, x, y, r] of [
      ...[CELESTE, ...STARGAZERS].map(
        (p) => ["quelqu'un", p.x, p.y, 4] as const
      ),
      ...LAMPS.map(([x, y]) => ["lampe", x, y, 2] as const),
      ...SPYGLASSES.map(([x, y]) => ["lunette", x, y, 4] as const),
      ...TENTS.map((p) => ["tente", p.x, p.y, TENT_R * p.size] as const),
    ]) {
      const d = Math.hypot(x - SUN.x, y - SUN.y);
      if (Math.abs(d - RING.r) < RING.half + r + 6 || d < RING.r) {
        off.push(`${name} ${x}, ${y} sur l'anneau`);
      }
      if (
        STARS.some(([sx, sy]) => Math.hypot(x - sx, y - sy) < STAR_R + r + 8)
      ) {
        off.push(`${name} ${x}, ${y} sur une étoile`);
      }
      const away = Math.hypot(x - DOME.x, y - DOME.y);
      if (away < DOME.r + 4) {
        off.push(`${name} ${x}, ${y} dans la coupole`);
      }
      const side = Math.abs(
        (y - first[1]) * RUNWAY.way[0] - (x - first[0]) * RUNWAY.way[1]
      );
      const t = (x - first[0]) * RUNWAY.way[0] + (y - first[1]) * RUNWAY.way[1];
      if (t > -26 && t < RUNWAY.long && side < RUNWAY.half + r + 1) {
        off.push(`${name} ${x}, ${y} sur la piste`);
      }
    }
    // (les étoiles : hors de l'anneau et de ses piliers, loin des planètes qui roulent)
    for (const [x, y] of STARS) {
      const d = Math.hypot(x - SUN.x, y - SUN.y);
      expect(Math.abs(d - RING.r), `${x}, ${y}`).toBeGreaterThan(
        RING.half + STAR_R
      );
      expect(d).toBeGreaterThan(PLANETS[1].orbit + PLANETS[1].r);
    }
    expect(off).toEqual([]);
  });

  it("les planètes : aucune n'en touche une autre, ni l'anneau, ni la coupole ; on passe sous les hautes", () => {
    const rolling = PLANETS.filter((one) => one.rolls);
    expect(rolling.length).toBe(2);
    for (let k = 0; k + 1 < rolling.length; k++) {
      const [a, b] = [rolling[k], rolling[k + 1]];
      // (un kart passe entre deux qui se croisent)
      expect(b.orbit - b.r - (a.orbit + a.r)).toBeGreaterThan(18);
    }
    for (const one of PLANETS.filter(({ rolls }) => !rolls)) {
      expect(one.z - one.r - LEVEL, one.id).toBeGreaterThan(14);
    }
    const giant = PLANETS.at(-1)!;
    expect(giant.z - giant.r - LEVEL).toBeGreaterThan(RING.high + 14);
    expect(PLANETS[2].orbit + PLANETS[2].r).toBeLessThan(RING.r - RING.half);
    expect(
      Math.hypot(DOME.x - SUN.x, DOME.y - SUN.y) - giant.orbit - giant.r * 2.1
    ).toBeGreaterThan(DOME.r);
    // (la vitesse d'une planète qui roule : bien moins que le kart au pas)
    for (const { orbit, lap: turn } of rolling) {
      expect((orbit * 2 * Math.PI) / turn / 60).toBeLessThan(0.15);
    }
  });

  it("une planète pousse le kart arrêté sur sa route, sans jamais le prendre", () => {
    if (!laid) {
      return;
    }
    for (const one of PLANETS.filter(({ rolls }) => rolls)) {
      const kart = { h: LEVEL, x: 0, y: 0 };
      [kart.x, kart.y] = around(one.orbit + 0.5, planetTurn(one, 6));
      for (let k = 0; k < 60 * 30; k++) {
        const time = k / 60;
        const push = planetPush(kart, time);
        if (push) {
          expect(
            orreryBlocks(kart, kart.x + push.dx, kart.y + push.dy, time)
          ).toBe(false);
          kart.x += push.dx;
          kart.y += push.dy;
        }
        const [x, y] = around(one.orbit, planetTurn(one, time));
        expect(Math.hypot(kart.x - x, kart.y - y)).toBeGreaterThan(one.r + 2);
      }
      // (au-dessus d'elle : rien)
      const [x, y] = around(one.orbit, planetTurn(one, 0));
      expect(planetPush({ x, y, h: LEVEL + 40 }, 0)).toBeNull();
    }
  });

  it("l'anneau : fermé, doux, on y monte au ras du sol ; son tour se fait dans les deux sens, plein gaz comme au pas", () => {
    const [ring] = orreryDecks();
    expect(ring.line[0][0]).toBeCloseTo(ring.line.at(-1)![0], 6);
    for (let k = 1; k < ring.line.length; k++) {
      const [a, b] = [ring.line[k - 1], ring.line[k]];
      expect(
        Math.abs(b[2] - a[2]) / Math.hypot(b[0] - a[0], b[1] - a[1])
      ).toBeLessThan(0.13);
    }
    if (!laid) {
      return;
    }
    for (const side of [1, -1] as const) {
      for (const pace of [Infinity, 0.2]) {
        const run = drive(lap(side), pace, 14_000);
        expect(run.done, `${side}, ${pace} : ${where(run)}`).toBe(true);
        expect(run.slow).toBe(0);
        expect(run.top).toBeGreaterThan(RING.high - 1);
      }
    }
  });

  it("on passe sous l'anneau, entre ses piliers ; son flanc bas arrête le kart, qui repart", () => {
    if (!laid) {
      return;
    }
    const high = RING.low + Math.PI;
    for (const da of [-1.1, -0.35, 0, 0.8, 1.05]) {
      if (RING_PIERS.some((a) => Math.abs(a - high - da) < 0.12)) {
        continue;
      }
      const run = drive([
        around(RING.r + 60, high + da),
        around(RING.r, high + da),
        around(RING.r - 34, high + da),
      ]);
      expect(run.done, `${da} : ${where(run)}`).toBe(true);
      expect(run.slow).toBe(0);
      expect(run.top, `${da}`).toBeLessThan(3);
    }
    for (const pace of [Infinity, 0.2]) {
      const a = RING.low + 1;
      const run = drive([around(230, a), around(150, a)], pace, 900);
      expect(run.done).toBe(false);
      expect(run.top).toBeLessThan(2);
      const { racer } = run;
      const d = Math.hypot(racer.x - SUN.x, racer.y - SUN.y);
      for (let k = 0; k < 90; k++) {
        terrain.attend(racer.h);
        service.move(racer, MoveAction.go_backward);
        service.rotate(racer, RotateDirection.front);
        service.updateHeight(racer);
      }
      expect(Math.hypot(racer.x - SUN.x, racer.y - SUN.y)).toBeGreaterThan(
        d + 5
      );
    }
  });

  it("tombé de l'anneau, d'un côté ou de l'autre, on repart", () => {
    if (!laid) {
      return;
    }
    for (let n = 2; n < 15; n++) {
      const a = RING.low + (n / 16) * 2 * Math.PI;
      // (au dehors, la rambarde le retient partout ailleurs)
      for (const r of n < 3 || n > 13
        ? [RING.r - 34, RING.r + 44]
        : [RING.r - 34]) {
        const run = drive(
          [
            ...lap(1).slice(0, 3 + Math.floor((n / 16) * 34)),
            around(r, a + 0.12),
            around(r, a + 0.5),
          ],
          1.6
        );
        expect(run.done, `${n}, ${r} : ${where(run)}`).toBe(true);
      }
    }
  });

  it("la coupole se traverse d'une porte à l'autre ; son mur arrête", () => {
    if (!laid) {
      return;
    }
    const [east, south, west] = [0, Math.PI / 2, Math.PI];
    for (const [a, b] of [
      [south, east],
      [east, south],
      [west, south],
      [south, west],
    ]) {
      for (const pace of [Infinity, 0.2]) {
        const run = drive(through(a, b), pace, 3000);
        expect(run.done, `${a} ${b} ${pace} : ${where(run)}`).toBe(true);
        expect(run.top).toBeLessThan(2);
      }
    }
    const a = Math.PI / 4;
    const run = drive(
      [
        [DOME.x + Math.cos(a) * 95, DOME.y + Math.sin(a) * 95],
        [DOME.x, DOME.y],
      ],
      Infinity,
      400
    );
    expect(run.done).toBe(false);
    expect(
      Math.hypot(run.racer.x - DOME.x, run.racer.y - DOME.y)
    ).toBeGreaterThan(DOME.r);
  });

  it("la piste d'envol retombe sur la lande, jamais à l'eau ; au pas, on glisse au bout sans rester accroché", () => {
    if (!laid) {
      return;
    }
    const run = drive(RUN);
    expect(run.done, where(run)).toBe(true);
    expect(run.flights).toBeGreaterThan(0);
    expect(run.wet).toBe(0);
    expect(run.top).toBeGreaterThan(RUNWAY.rise);
    for (const pace of [0.2, 0.6, 1.2]) {
      const walk = drive(RUN, pace, 9000);
      expect(walk.done, `${pace} : ${where(walk)}`).toBe(true);
      expect(walk.slow).toBe(0);
      expect(walk.wet).toBe(0);
    }
    // (et on remonte par le petit sentier)
    for (const pace of [1.6, 0.2]) {
      const back = drive(ground.trails[2], pace, 9000);
      expect(back.done, where(back)).toBe(true);
      expect(back.slow).toBe(0);
    }
  });

  it("le muret garde la falaise : lancé vers la mer, on s'y arrête", () => {
    if (!laid) {
      return;
    }
    for (const x of [20_010, 20_120, 20_250, 20_340, 20_530, 20_590]) {
      const run = drive(
        [
          [x, 1420],
          [x, 1250],
        ],
        Infinity,
        500
      );
      expect(run.done, `${x}`).toBe(false);
      expect(run.wet, `${x} : ${where(run)}`).toBe(0);
    }
  });

  it("la Grande Casserole : les sept étoiles plein gaz, dans le temps", () => {
    if (!laid) {
      return;
    }
    const run = drive([[19_975, 1610], ...STARS, [20_520, 1440]], 1.6);
    expect(run.events, where(run)).toEqual([
      ...Array.from({ length: STARS.length - 1 }, () => "etoile"),
      "gagne",
    ]);
    expect(run.ticks).toBeLessThan(STAR_TIME * 0.7);
  });

  it("le compte des étoiles : dans l'ordre ; une autre ne fait rien ; le temps passé, elles s'éteignent", () => {
    const on = (k: number, h = LEVEL) => ({
      x: STARS[k][0],
      y: STARS[k][1],
      h,
    });
    const away = { x: 0, y: 0, h: 0 };
    const round = new StarRound();
    expect(round.tick(on(3))).toBeNull();
    expect(round.tick(on(0, LEVEL + 30))).toBeNull();
    expect(round.tick(on(0))).toBe("etoile");
    expect(round.tick(on(4))).toBeNull();
    expect(round.next).toBe(1);
    const said = Array.from({ length: STAR_TIME }, () => round.tick(away));
    expect(said.filter(Boolean)).toEqual(["perdu"]);
    expect(round.count).toBe(0);
    const all = STARS.map((_, k) => round.tick(on(k)));
    expect(all.at(-1)).toBe("gagne");
    expect(round.next).toBe(-1);
    expect(STAR_PRIZE.coins).toBeGreaterThan(0);
  });

  it("ses deux pistes se roulent, dans les deux sens, et rejoignent le réseau", () => {
    if (!laid) {
      return;
    }
    for (const line of ground.trails.slice(0, 2)) {
      for (const way of [line, [...line].reverse()]) {
        for (const pace of [Infinity, 0.5]) {
          const run = drive(way, pace, 24_000);
          expect(run.done, `${pace} : ${where(run)}`).toBe(true);
          expect(run.slow).toBe(0);
        }
      }
      const [x, y] = line.at(-1)!;
      const others = island.info.roads.filter((way) =>
        way.some(([a, b]) => Math.hypot(a - x, b - y) < 45)
      );
      expect(others.length).toBeGreaterThan(1);
    }
  });

  it("dessiné : ce qui se roule a son dessin ; de près et de loin dans son budget ; la nuit, des repères", () => {
    const count = (one: BufferGeometry) =>
      one.getAttribute("position").count / 3;
    const near = [
      groundsModel(),
      campModel(),
      headModel(),
      sunModel(),
      ...PLANETS.map((one) => armModel(one)),
    ].map(count);
    const away = [
      farModel(),
      headModel(true),
      sunModel(true),
      ...PLANETS.filter(({ rolls }) => !rolls).map((one) =>
        armModel(one, true)
      ),
    ].map(count);
    const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
    expect(sum(near), near.join(", ")).toBeLessThan(26_000);
    expect(sum(away), away.join(", ")).toBeLessThan(1700);
    // (un tablier est dessiné ici, pas par hub-decks.ts : sous chaque point, une face)
    const at = groundsModel().getAttribute("position").array;
    for (const { line } of orreryDecks()) {
      for (let k = 1; k + 1 < line.length; k += 4) {
        const [x, y, z] = [
          line[k][0] - SUN.x + 0.7,
          SUN.y - line[k][1] + 0.4,
          line[k][2],
        ];
        let found = false;
        for (let i = 0; i < at.length && !found; i += 9) {
          const [ax, ay, az, bx, by, bz, cx, cy, cz] = at.slice(i, i + 9);
          const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
          if (Math.abs(d) < 1e-6) {
            continue;
          }
          const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d;
          const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
          found =
            u >= 0 &&
            v >= 0 &&
            u + v <= 1 &&
            Math.abs(u * az + v * bz + (1 - u - v) * cz - z) < 0.6;
        }
        expect(found, `${line[k]}`).toBe(true);
      }
    }
    const [scene, far] = [new Scene(), new Scene()];
    const round = new StarRound();
    const view = new OrreryView(scene, far, 2200, round);
    expect(scene.children.every((one) => one.visible)).toBe(true);
    const halos = scene.getObjectByName("planetaire-halos") as InstancedMesh;
    const fixed = orreryLights().length + starLights().length;
    expect(halos.count).toBe(fixed + STARS.length);
    const size = (mesh: InstancedMesh, k: number) =>
      Math.abs(mesh.instanceMatrix.array[k * 16]);
    const night = HUB_LIGHT.uNight.value;
    HUB_LIGHT.uNight.value = 0;
    round.tick({ x: STARS[0][0], y: STARS[0][1], h: LEVEL });
    view.render(0.016, 3, SUN.x, SUN.y, null);
    // (le jour : les étoiles allumées et celle qui attend, rien d'autre)
    const lit = Array.from(
      { length: halos.count },
      (_, k) => size(halos, k) > 0
    );
    expect(lit.filter(Boolean).length).toBe(2);
    expect([lit[fixed], lit[fixed + 1]]).toEqual([true, true]);
    HUB_LIGHT.uNight.value = 1;
    view.render(0.016, 3, SUN.x + 9000, SUN.y, null);
    const beacons = far.getObjectByName(
      "planetaire-reperes-loin"
    ) as InstancedMesh;
    expect(beacons.visible).toBe(true);
    expect(beacons.count).toBe(BEACONS.length + 1 + PLANETS.length);
    for (let k = 0; k < beacons.count; k++) {
      expect(size(beacons, k)).toBeGreaterThan(100);
    }
    expect(scene.children.filter((one) => one.visible)).toEqual([]);
    // (la planète dessinée est là où elle arrête le kart)
    view.render(0.016, 20, SUN.x, SUN.y, null);
    scene.updateMatrixWorld(true);
    const sea = PLANETS[1];
    const [x, y] = around(sea.orbit, planetTurn(sea, 20));
    const ball = scene
      .getObjectByName("planetaire")!
      .children.flatMap((one) => one.children)
      .filter((one) => one instanceof Mesh)[1];
    expect(ball.matrixWorld.elements[12]).toBeCloseTo(x, 3);
    expect(ball.matrixWorld.elements[13]).toBeCloseTo(-y, 3);
    HUB_LIGHT.uNight.value = night;
    view.dispose();
    expect(scene.children.length + far.children.length).toBe(0);
    expect(ringZ(RING.low)).toBeCloseTo(LEVEL + 0.3, 6);
  });
});
