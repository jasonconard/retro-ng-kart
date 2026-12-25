import { type BufferGeometry, Object3D, Scene } from "three";
import type { Driver } from "../../models/driver";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { Difficulty } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import type { RacerService } from "../../services/racer.service";
import { wayTo } from "../aloft/testing/sky-pilot";
import { HubProps } from "../hub-props";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { cragAt } from "../progression/climber";
import { KartClimb } from "../progression/kart-climb";
import {
  clashes,
  driving,
  propsAround,
  readIsland,
} from "../tiny/island-bench";
import { FAIR_CROWD, STROLLERS, fairNpcs } from "./fair-folk";
import {
  ALLEY,
  ALLEY_HALF,
  BOOTHS,
  CAROUSEL,
  FAIR,
  FIELDS,
  FLOOR,
  PINS,
  RAMP,
  TARGET,
  TENT,
  WHEEL,
  fairCrags,
  fairStrips,
  onAlley,
} from "./fair-layout";
import { FairRides, WHEEL_STEP, barsOpen, cabinAt, ringAt } from "./fair-rides";
import { FairView } from "./fair-view";
import { type FairNews, HubFair } from "./hub-fair";
import { openLoops } from "../testing/open-bottoms";
import { pinModel } from "./fair-models";
import { LYING, Quilles } from "./quilles";

const TAU = Math.PI * 2;
/** Un kart posé, pour les règles seules */
const kart = (x: number, y: number, h: number) => ({
  x,
  y,
  h,
  airborne: false,
});

describe("les manèges de la foire", () => {
  it("la nacelle emporte le kart jusqu'en haut et le ramène en bas", () => {
    const rides = new FairRides();
    const out = { dx: 0, dy: 0, turn: 0, cabin: -1 };
    const one = kart(WHEEL.x + 3, WHEEL.y - 2, FLOOR + WHEEL.low);
    let top = 0;
    const lap = Math.round(TAU / WHEEL_STEP);
    for (let k = 0; k < lap; k++) {
      one.h = rides.at(one.x, one.y, one.h);
      rides.tick(one, out);
      expect(out.cabin).toBe(0);
      one.x += out.dx;
      one.y += out.dy;
      top = Math.max(top, one.h);
    }
    expect(top).toBeCloseTo(FLOOR + WHEEL.low + 2 * WHEEL.r, 1);
    expect(one.x).toBeCloseTo(WHEEL.x + 3, 1);
    expect(one.y).toBe(WHEEL.y - 2);
  });

  it("ses barres : ouvertes en bas et tout en haut, fermées entre les deux", () => {
    const rides = new FairRides();
    const cabin = { u: 0, z: 0 };
    let open = 0;
    for (let k = 0; k < 360; k++) {
      rides.wheel = (k / 360) * TAU;
      const { u, z } = cabinAt(rides.wheel, 0, cabin);
      const from = kart(WHEEL.x + u, WHEEL.y + 11, z);
      const free = !rides.blocks(from, from.x, WHEEL.y + 14);
      expect(free).toBe(barsOpen(z));
      open += free ? 1 : 0;
      // (jamais par les flancs)
      const side = kart(WHEEL.x + u + 13, WHEEL.y, z);
      expect(rides.blocks(side, WHEEL.x + u + 16, WHEEL.y)).toBe(true);
    }
    // (une bonne fenêtre pour monter : au moins 4 s en bas)
    expect((open / 2 / 360) * WHEEL.lap).toBeGreaterThan(4);
    // Sous une nacelle déjà haute : le sol, libre
    rides.wheel = 0.9;
    const { u } = cabinAt(rides.wheel, 0, cabin);
    expect(rides.at(WHEEL.x + u, WHEEL.y, FLOOR)).toBeNaN();
  });

  it("le manège tourne avec le kart, cap compris, sans le jeter dehors", () => {
    const rides = new FairRides();
    const out = { dx: 0, dy: 0, turn: 0, cabin: -1 };
    const one = kart(CAROUSEL.x + 38, CAROUSEL.y, CAROUSEL.top);
    let turned = 0;
    for (let k = 0; k < CAROUSEL.lap * 60; k++) {
      rides.tick(one, out);
      one.x += out.dx;
      one.y += out.dy;
      turned += out.turn;
      expect(Math.hypot(one.x - CAROUSEL.x, one.y - CAROUSEL.y)).toBeCloseTo(
        38
      );
    }
    expect(turned).toBeCloseTo(360);
    expect(one.x).toBeCloseTo(CAROUSEL.x + 38);
    // (les bêtes : on n'entre pas, on en sort)
    expect(rides.blocks(one, CAROUSEL.x + 20, CAROUSEL.y)).toBe(true);
    expect(
      rides.blocks(
        kart(CAROUSEL.x + 10, CAROUSEL.y, CAROUSEL.top),
        CAROUSEL.x + 12,
        CAROUSEL.y
      )
    ).toBe(false);
  });
});

describe("les quilles du chapiteau", () => {
  /** Il traverse le jeu à `off` px du milieu ; rend les comptes annoncés */
  const roll = (off: number, speed = 2.6) => {
    const quilles = new Quilles();
    const told: number[] = [];
    for (let k = 0; k < 600; k++) {
      const y = TENT.y - 60 + k * speed;
      const count = quilles.tick(1000 / 60, {
        x: TENT.x + off,
        y,
        vx: 0,
        vy: speed,
        over: 0.5,
      });
      if (count !== null) {
        told.push(count);
      }
    }
    return { told, quilles };
  };

  it("bien au milieu : le strike ; à côté : quelques-unes ; puis elles se relèvent", () => {
    for (const off of [-1, 0, 1]) {
      const { told, quilles } = roll(off);
      expect(told, `à ${off} px`).toEqual([10]);
      expect(quilles.down).toBe(0);
    }
    const wide = roll(14).told[0];
    expect(wide).toBeGreaterThan(0);
    expect(wide).toBeLessThan(10);
    expect(roll(40).told).toEqual([]);
  });

  it("frappées, elles volent devant le kart : un petit arc, d'autant plus loin qu'il va vite", () => {
    const flight = (speed: number) => {
      const quilles = new Quilles();
      const [first] = quilles.pins;
      const kart = { x: first.x, y: first.y - 30, vx: 0, vy: speed, over: 0.5 };
      let high = 0;
      let ahead = 0;
      let hit = -1;
      for (let k = 0; k < 240; k++) {
        kart.y += speed;
        quilles.tick(1000 / 60, kart);
        if (first.since >= 0 && hit < 0) {
          hit = k;
        }
        high = Math.max(high, first.up);
        if (hit >= 0 && k <= hit + 12) {
          ahead += first.y + first.oy > kart.y ? 1 : 0;
        }
      }
      return { first, high, ahead, quilles };
    };
    const [slow, mid, fast] = [0.4, 1.7, 2.6].map(flight);
    for (const { first, high, ahead } of [mid, fast]) {
      expect(high).toBeGreaterThan(3);
      expect(high).toBeLessThan(14);
      expect(ahead).toBe(13);
      // (dans le sens du kart, un tour entier, puis couchée, arrêtée au sol)
      expect(first.oy).toBeGreaterThan(Math.abs(first.ox) * 4);
      expect(first.tilt).toBeCloseTo(LYING + Math.PI * 2, 5);
      expect(first.up).toBe(0);
      expect(Math.hypot(first.vx, first.vy)).toBeLessThan(0.01);
    }
    expect(fast.first.oy).toBeGreaterThan(mid.first.oy * 1.4);
    expect(fast.first.oy).toBeLessThan(TENT.r * 0.8);
    // (au pas : elle bascule, presque sur place)
    expect(slow.high).toBeLessThan(2.5);
    expect(slow.first.oy).toBeLessThan(9);
    expect(slow.first.tilt).toBeCloseTo(LYING, 5);
    // (et tout se remet en place)
    fast.quilles.reset();
    for (const pin of fast.quilles.pins) {
      expect([pin.ox, pin.oy, pin.up, pin.tilt]).toEqual([0, 0, 0, 0]);
    }
    // (fermée au pied ; plus haut, chaque pièce est posée sur le dessus d'une autre)
    expect(openLoops(pinModel()).filter((one) => one.z < 1)).toEqual([]);
  });

  it("un kart qui vole au-dessus ne touche à rien", () => {
    const quilles = new Quilles();
    quilles.tick(16, { ...PINS[0], vx: 0, vy: 3, over: 20 });
    expect(quilles.down).toBe(0);
  });
});

describe("la foire posée sur la prairie", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let terrain: TunnelTerrain;
  let service: RacerService;
  let drivers: Driver[];
  let fair: HubFair;
  let climb: KartClimb;
  const news: FairNews[] = [];
  const prizes: string[] = [];
  /** (l'île régénérée : tools/hub/prairie_fair.py ; sinon rien à rouler encore) */
  let laid = false;

  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    ({ island, read } = await readIsland([{ ...FAIR, r: 1500 }]));
    laid =
      Math.abs(island.heightAt(FAIR.x, 13_560) - FLOOR) < 1 &&
      Math.abs(island.heightAt(TARGET.x, TARGET.y) - TARGET.z) < 1;
    new HubProps(island, new Object3D() as Scene, 2600);
    island.info.platforms = [...(island.info.platforms ?? []), ...fairStrips()];
  }, 120_000);

  beforeEach(() => {
    ({ service, drivers } = driving(read));
    terrain = new TunnelTerrain(island);
    climb = new KartClimb();
    news.length = prizes.length = 0;
    fair = new HubFair({
      tell: (one) => news.push(one),
      prize: (one) => prizes.push(one),
    });
    fair.show(new Scene(), new Scene(), 1200);
    terrain.crags = climb.crags;
    terrain.nooks = fair;
    service.terrain = terrain;
    service.obstacle = (one, x, y) =>
      climb.into(one, x, y) || fair.blocks(one, x, y);
  });

  afterEach(() => fair.hide());

  const put = (x: number, y: number, way: number, h = FLOOR) => {
    const racer = gridRacer(
      [],
      Difficulty.cc200,
      drivers[0],
      { x, y },
      way,
      {}
    );
    racer.x = racer.prevX = x;
    racer.y = racer.prevY = y;
    racer.heading = racer.rotation = way;
    terrain.attend(h);
    service.resetHeight(racer);
    return racer;
  };

  /** Un pas, aux branchements de HubService ; `to` : le point visé */
  const step = (
    racer: Racer,
    gas: MoveAction,
    to: { x: number; y: number } | null = null
  ) => {
    racer.prevX = racer.x;
    racer.prevY = racer.y;
    const off = to
      ? ((wayTo(racer, to) - racer.rotation + 540) % 360) - 180
      : 0;
    terrain.attend(racer.h);
    service.move(racer, gas);
    service.rotate(
      racer,
      Math.abs(off) < 4
        ? RotateDirection.front
        : off > 0
          ? RotateDirection.left
          : RotateDirection.right
    );
    const before = terrain.platform;
    terrain.follow(racer.x, racer.y, racer.h, racer.airborne);
    terrain.attend(racer.h);
    service.updateHeight(racer);
    const strips = terrain.platforms!;
    const on = strips.strip(terrain.platform);
    if (on?.boost && terrain.platform !== before && !racer.airborne) {
      service.setBonus(racer, on.boost[0], on.boost[1]);
    }
    const left = strips.strip(before);
    if (
      left?.launch &&
      racer.airborne &&
      racer.airTicks === 0 &&
      strips.leftByEnd(before, racer.x, racer.y)
    ) {
      racer.vz = left.launch;
    }
    const carried = fair.tick(racer);
    if (carried) {
      racer.x += carried.dx;
      racer.y += carried.dy;
      racer.rotation += carried.turn;
      racer.heading += carried.turn;
    }
  };

  it("les mêmes nombres que le générateur, la place libre", async () => {
    const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
      readFileSync(path: string, encoding: string): string;
    };
    const tool = fs.readFileSync("tools/hub/prairie_fair.py", "utf8");
    const list = (name: string) =>
      JSON.parse(
        new RegExp(String.raw`^${name} = ([\s\S]*?)\n(?=#|\w)`, "m")
          .exec(tool)![1]
          .replaceAll("(", "[")
          .replaceAll(")", "]")
      ) as unknown;
    expect(list("FLOOR")).toBe(FLOOR);
    expect(list("ALLEY")).toEqual(ALLEY);
    expect(list("WHEEL")).toEqual([WHEEL.x, WHEEL.y, WHEEL.r]);
    expect(list("CAROUSEL")).toEqual([CAROUSEL.x, CAROUSEL.y, CAROUSEL.r]);
    expect(list("TENT")).toEqual([TENT.x, TENT.y, TENT.r]);
    expect(list("TARGET")).toEqual([
      TARGET.x,
      TARGET.y,
      TARGET.rings[2],
      TARGET.z,
    ]);
    expect(list("RAMP")).toEqual([
      RAMP.a.slice(0, 2),
      RAMP.b.slice(0, 2),
      RAMP.half,
    ]);
    expect(list("FIELDS")).toEqual(
      FIELDS.map(({ x, y, u, v, turn, z }) => [x, y, u, v, turn, z])
    );
    expect(clashes(island, read, { ...FAIR, own: ["foire"] })).toEqual([]);
  });

  it("rien ne barre l'allée, la voie de la roue ni le tremplin ; rien ne se croise", () => {
    const crags = fairCrags();
    const free = (x: number, y: number, room: number) =>
      crags.every((crag) =>
        Array.from({ length: 12 }, (_, k) => (k / 12) * TAU).every((a) =>
          Number.isNaN(
            cragAt(crag, x + Math.cos(a) * room, y + Math.sin(a) * room)
          )
        )
      );
    for (let s = 0; s <= 880; s += 8) {
      for (const off of [-ALLEY_HALF + 4, 0, ALLEY_HALF - 4]) {
        const { x, y } = onAlley(s, off);
        expect(free(x, y, 3), `${s} ${off}`).toBe(true);
      }
    }
    for (let y = 13_475; y < 13_720; y += 5) {
      expect(free(WHEEL.x, y, 9), `voie ${y}`).toBe(true);
    }
    for (const { x, y } of PINS) {
      expect(free(x, y, 30)).toBe(true);
    }
    for (const { x, y } of FAIR_CROWD) {
      expect(free(x, y, 1.2), `visiteur ${x} ${y}`).toBe(true);
    }
    for (const { path } of STROLLERS) {
      for (const [x, y] of path) {
        expect(free(x, y, 1.5)).toBe(true);
      }
    }
    // Les baraques loin des manèges et des champs
    for (const { x, y } of BOOTHS) {
      expect(Math.hypot(x - WHEEL.x, y - WHEEL.y)).toBeGreaterThan(80);
      expect(Math.hypot(x - CAROUSEL.x, y - CAROUSEL.y)).toBeGreaterThan(70);
      expect(Math.hypot(x - TENT.x, y - TENT.y)).toBeGreaterThan(TENT.r + 24);
      for (const { x: fx, y: fy, u, v, turn } of FIELDS) {
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        const a = Math.abs((x - fx) * c + (y - fy) * s) - u;
        const b = Math.abs(-(x - fx) * s + (y - fy) * c) - v;
        expect(Math.max(a, b), `baraque ${x} ${y}`).toBeGreaterThan(18);
      }
    }
    if (laid) {
      const solid = propsAround(island, FAIR.x, 13_560, 260)
        .filter(({ x, y }) => y > 13_490 && Math.abs(x - 12_330) < 380)
        .map((one) => one.type);
      expect(solid).toEqual([]);
    }
    expect(new Set(fairNpcs().map((npc) => npc.id)).size).toBe(3);
  });

  it("en 200cc : il monte dans une nacelle, fait le tour, ressort par le bas", () => {
    if (!laid) {
      return;
    }
    fair.rides.wheel = 0;
    const racer = put(WHEEL.x, WHEEL.y - 40, 0);
    let k = 0;
    // (il lève le pied en approchant, et freine sur le plancher)
    for (; k < 400 && racer.y < WHEEL.y - 6; k++) {
      step(
        racer,
        racer.speed < 0.6 ? MoveAction.go_forward : MoveAction.no_move
      );
    }
    for (; k < 400 && racer.speed > 0.05; k++) {
      step(racer, MoveAction.go_backward);
    }
    expect(Math.abs(racer.y - WHEEL.y)).toBeLessThan(WHEEL.deep);
    let top = 0;
    const lap = Math.round(TAU / WHEEL_STEP);
    for (; k < lap; k++) {
      step(racer, MoveAction.no_move);
      top = Math.max(top, racer.h);
      expect(racer.airborne).toBe(false);
    }
    expect(news.filter((one) => one.kind === "aboard").length).toBe(1);
    expect(prizes).toContain("roue");
    expect(top).toBeGreaterThan(FLOOR + 2 * WHEEL.r);
    for (let n = 0; n < 150; n++) {
      step(racer, MoveAction.go_forward);
    }
    expect(racer.y).toBeGreaterThan(WHEEL.y + 30);
    expect(racer.h).toBeLessThan(FLOOR + 3);
  });

  it("les barres tiennent un kart qui insiste ; là-haut elles le laissent partir", () => {
    if (!laid) {
      return;
    }
    fair.rides.wheel = 0.6;
    const { u, z } = cabinAt(0.6, 0, { u: 0, z: 0 });
    const racer = put(WHEEL.x + u, WHEEL.y, 0, z);
    expect(racer.h).toBeCloseTo(z);
    let left = 0;
    for (let k = 0; k < 2400 && !racer.airborne; k++) {
      step(racer, MoveAction.go_forward);
      left = racer.h;
    }
    expect(racer.airborne).toBe(true);
    expect(left).toBeGreaterThan(FLOOR + 2 * WHEEL.r - 6);
    for (let k = 0; k < 900 && racer.airborne; k++) {
      step(racer, MoveAction.no_move);
    }
    expect(racer.airborne).toBe(false);
  });

  it("le tremplin mène à la cible, à toutes les allures de la balade", () => {
    if (!laid) {
      return;
    }
    const way = wayTo(
      { x: RAMP.a[0], y: RAMP.a[1] },
      { x: RAMP.b[0], y: RAMP.b[1] }
    );
    const report: string[] = [];
    for (const driver of [0, 3, 6]) {
      for (const run of [40, 90, 150]) {
        const a = (way * Math.PI) / 180;
        const racer = put(
          RAMP.a[0] - Math.sin(a) * run,
          RAMP.a[1] - Math.cos(a) * run,
          way
        );
        racer.driver = drivers[driver] ?? drivers[0];
        let flown = 0;
        for (let k = 0; k < 900; k++) {
          step(racer, MoveAction.go_forward);
          flown = racer.airborne ? flown + 1 : flown;
          if (flown > 20 && !racer.airborne) {
            break;
          }
        }
        report.push(
          `${driver} ${run} : ${ringAt(racer.x, racer.y)} (${Math.round(racer.x)}, ${Math.round(racer.y)}, ${Math.round(racer.h)}) ${flown} pas`
        );
      }
    }
    expect(
      report.filter((one) => one.includes(": -1")),
      report.join("\n")
    ).toEqual([]);
  });

  it("dessinée : ses pièces finies, un budget de triangles, de loin bien moins", () => {
    const [scene, far] = [new Scene(), new Scene()];
    const view = new FairView(scene, far, 1200, new FairRides(), new Quilles());
    const count = (root: Scene) => {
      let triangles = 0;
      root.traverseVisible((one) => {
        const { geometry } = one as unknown as {
          geometry?: BufferGeometry;
        };
        if (geometry) {
          const at = geometry.getAttribute("position");
          triangles += at.count / 3;
          expect([...at.array].every(Number.isFinite)).toBe(true);
        }
      });
      return Math.round(triangles);
    };
    view.render(0.016, 0.5, FAIR.x, FAIR.y);
    const near = count(scene);
    view.render(0.016, 0.5, FAIR.x + 6000, FAIR.y);
    const distant = [count(scene), count(far)];
    expect(near).toBeLessThan(75_000);
    expect(distant[0]).toBe(0);
    expect(distant[1]).toBeLessThan(9000);
    view.dispose();
    expect(scene.children.length + far.children.length).toBe(0);
  });
});
