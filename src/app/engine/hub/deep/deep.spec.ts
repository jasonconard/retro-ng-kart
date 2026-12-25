import {
  CHEST_REACH,
  DEEP_CHESTS,
  DEEP_GATES,
  DEEP_ORIGIN,
  DEEP_PATHS,
  DEEP_SIZE,
  DEEP_ZONES,
  PASSAGE,
  deepSeenFromIsland,
  deepZone,
  deepZoneAt,
  deepZoneName,
  toLine,
} from "./deep-layout";
import { DeepGround } from "./deep-ground";
import { DEEP_FOLK, DEEP_PAGES } from "./deep-lore";
import { DEEP_MAP_SIZE, deepMapPixels } from "./deep-map";
import { DEEP_MODELS, addSolids, builtRoom, deepBuilt } from "./deep-places";
import {
  PEARL_RINGS,
  PearlRound,
  RING_COUNT,
  ROUND_MEDALS,
  roundMedal,
} from "./deep-race";
import { deepScatter } from "./deep-scatter";
import {
  DiveWater,
  deepTop,
  diveMotion,
  diveStep,
  noDiveKeys,
} from "../progression/dive";

/** Le fond avec tous ses décors pleins, comme en jeu (deep-view.ts) */
function world() {
  const ground = new DeepGround();
  const built = deepBuilt(ground);
  const rooms = built.map((one) => ({
    u: one.u,
    v: one.v,
    r: builtRoom(one.kind) * one.scale,
  }));
  const decors = [...built, ...deepScatter(ground, rooms)];
  for (const decor of decors) {
    addSolids(ground, decor);
  }
  return { ground, decors };
}
const { ground, decors } = world();

const STEP = 15;
const RISE = 14;
const N = DEEP_SIZE / STEP;
const LAYERS = 44;

/** Partout où un kart peut nager en partant du passage des coraux, sans rien traverser */
function reach(closed: (u: number, v: number) => boolean = () => false) {
  const seen = new Uint8Array(N * N * LAYERS);
  const at = (i: number, j: number, k: number) => (k * N + j) * N + i;
  const free = (i: number, j: number, k: number) => {
    if (i < 0 || j < 0 || k < 0 || i >= N || j >= N || k >= LAYERS) {
      return false;
    }
    const u = i * STEP;
    const v = j * STEP;
    const h = -6 - k * RISE;
    return (
      h >= ground.floorAt(u, v) - 1 && !closed(u, v) && !ground.solid(u, v, h)
    );
  };
  const gate = DEEP_GATES[0];
  const start = [gate.u / STEP, gate.v / STEP, 5].map((x) => Math.round(x));
  const queue = [start];
  seen[at(start[0], start[1], start[2])] = 1;
  while (queue.length > 0) {
    const [i, j, k] = queue.pop()!;
    for (const [x, y, z] of [
      [i + 1, j, k],
      [i - 1, j, k],
      [i, j + 1, k],
      [i, j - 1, k],
      [i, j, k + 1],
      [i, j, k - 1],
    ]) {
      if (free(x, y, z) && !seen[at(x, y, z)]) {
        seen[at(x, y, z)] = 1;
        queue.push([x, y, z]);
      }
    }
  }
  return (u: number, v: number, h: number, near: number) => {
    const r = Math.ceil(near / STEP);
    const i = Math.round(u / STEP);
    const j = Math.round(v / STEP);
    const k = Math.round((-6 - h) / RISE);
    for (let z = k - 2; z <= k + 2; z++) {
      for (let y = j - r; y <= j + r; y++) {
        for (let x = i - r; x <= i + r; x++) {
          if (
            z >= 0 &&
            z < LAYERS &&
            Math.hypot(x * STEP - u, y * STEP - v) < near &&
            seen[at(x, y, z)]
          ) {
            return true;
          }
        }
      }
    }
    return false;
  };
}

describe("le grand fond", () => {
  const reached = reach();

  it("est fermé de tous côtés : la roche dépasse la surface sur son bord", () => {
    for (let k = 0; k <= DEEP_SIZE; k += 20) {
      for (const [u, v] of [
        [k, 0],
        [k, DEEP_SIZE],
        [0, k],
        [DEEP_SIZE, k],
      ]) {
        expect(ground.floorAt(u, v)).toBeGreaterThan(8);
      }
    }
  });

  it("tous ses lieux s'atteignent : passages, zones, coffres, pages, habitants", () => {
    const missed: string[] = [];
    const see = (name: string, u: number, v: number, near: number, up = 6) => {
      if (!reached(u, v, ground.floorAt(u, v) + up, near)) {
        missed.push(name);
      }
    };
    for (const gate of DEEP_GATES) {
      see(`passage ${gate.id}`, gate.u, gate.v, 12);
    }
    // (le boyau de la grotte, à part : grotto/grotto.spec.ts)
    for (const zone of DEEP_ZONES.filter(({ id }) => id !== "boyau")) {
      see(`zone ${zone.id}`, zone.u, zone.v, 60, 20);
    }
    for (const chest of DEEP_CHESTS.filter(
      ({ u, v }) => deepZoneAt(u, v).id !== "boyau"
    )) {
      see(`coffre ${chest.id}`, chest.u, chest.v, CHEST_REACH, chest.up + 6);
    }
    for (const page of DEEP_PAGES) {
      see(`page ${page.id}`, page.u, page.v, page.r, 40);
    }
    for (const one of DEEP_FOLK) {
      see(`habitant ${one.id}`, one.u, one.v, 45);
    }
    expect(missed).toEqual([]);
  });

  it("cache le village : on n'y entre que par le passage de la fosse", () => {
    const shut = reach((u, v) => {
      const way = toLine(PASSAGE, u, v);
      return way.d < 90 && way.t > 0.3 && way.t < 0.6;
    });
    const { u, v, floor } = deepZone("village");
    expect(shut(u, v, floor + 60, 100)).toBe(false);
    expect(reached(u, v, floor + 60, 100)).toBe(true);
  });

  it("ses chemins sont libres et se roulent d'un bout à l'autre", () => {
    const blocked: string[] = [];
    for (const [k, path] of DEEP_PATHS.entries()) {
      for (let i = 0; i + 1 < path.length; i++) {
        const [au, av] = path[i];
        const [bu, bv] = path[i + 1];
        const steps = Math.ceil(Math.hypot(bu - au, bv - av) / 6);
        for (let s = 0; s <= steps; s++) {
          const u = au + ((bu - au) * s) / steps;
          const v = av + ((bv - av) * s) / steps;
          // (ils finissent au milieu des places : le temple, le galion se contournent)
          if (
            i > 0 &&
            i + 2 < path.length &&
            ground.hit(u, v, ground.floorAt(u, v) + 1)
          ) {
            blocked.push(`${k} : ${Math.round(u)}, ${Math.round(v)}`);
          }
        }
      }
    }
    expect(blocked).toEqual([]);
  });

  it("pose ses habitants sur le sol, hors des murs, et ses modèles existent", () => {
    for (const one of DEEP_FOLK) {
      expect(DEEP_MODELS[one.model], one.model).toBeDefined();
      const hit = ground.hit(
        one.u,
        one.v,
        ground.floorAt(one.u, one.v) + one.up + 1
      );
      expect(hit, one.id).toBeNull();
      expect(one.lines.length).toBeGreaterThan(1);
    }
    for (const decor of decors) {
      expect(DEEP_MODELS[decor.kind], decor.kind).toBeDefined();
    }
  });

  it("arrive toujours au clair, devant la colonne de bulles", () => {
    for (const gate of DEEP_GATES) {
      const a = (gate.way * Math.PI) / 180;
      for (const d of [58, 80, 110]) {
        const u = gate.u + Math.sin(a) * d;
        const v = gate.v + Math.cos(a) * d;
        const h = ground.floorAt(u, v) + 34;
        expect(ground.solid(u, v, h), `${gate.id} à ${d}`).toBe(false);
        expect(h).toBeLessThan(-40);
      }
      expect(deepZoneAt(gate.u, gate.v).id).toBe(gate.zone);
    }
  });

  it("un point du fond vu de l'île : la mer de son passage, le nom de sa zone", () => {
    for (const gate of DEEP_GATES) {
      const seen = deepSeenFromIsland(
        DEEP_ORIGIN.x + gate.u,
        DEEP_ORIGIN.y + gate.v
      );
      expect(seen).toMatchObject({ ...gate.sea, zone: { id: gate.zone } });
      expect(deepSeenFromIsland(gate.sea.x, gate.sea.y)).toBeNull();
    }
    expect(deepZoneName(deepZone("epaves"), true)).toBe("The Wreck Graveyard");
    expect(deepZoneName(deepZone("epaves"), false)).toBe(
      "Le Cimetière d'épaves"
    );
  });

  it("se dessine sur sa carte, le village caché tant qu'on ne l'a pas vu", () => {
    const before = deepMapPixels(ground, false);
    const after = deepMapPixels(ground, true);
    const { u, v } = deepZone("village");
    const at = (x: number, y: number) =>
      (Math.floor((y / DEEP_SIZE) * DEEP_MAP_SIZE) * DEEP_MAP_SIZE +
        Math.floor((x / DEEP_SIZE) * DEEP_MAP_SIZE)) *
      4;
    expect(before[at(u, v)]).not.toBe(after[at(u, v)]);
    // (ni son contour : la même roche partout autour de lui)
    for (let y = v - 300; y <= v + 300; y += 10) {
      for (let x = u - 250; x <= u + 300; x += 10) {
        expect(before[at(x, y)], `${x}, ${y}`).toBe(before[at(u, v)]);
      }
    }
    for (const zone of ["coraux", "fosse", "epaves"] as const) {
      const { u: x, v: y } = deepZone(zone);
      expect(before[at(x, y)]).toBe(after[at(x, y)]);
    }
  });
});

/** Un pilote : il vise l'anneau suivant, comme un joueur, et garde la hauteur */
function drive(skill: number): { time: number; bumps: number } | null {
  const round = new PearlRound();
  const water: DiveWater = {
    surface: 0,
    floorAt: (x, y) => ground.floorAt(x, y),
    solid: (x, y, h) => ground.solid(x, y, h),
    current: (x, y, h, out) => ground.current(x, y, h, out),
  };
  const first = PEARL_RINGS[0];
  const a = (first.way * Math.PI) / 180;
  const body = {
    x: first.u - Math.sin(a) * 45,
    y: first.v - Math.cos(a) * 45,
    h: first.h - 6,
    prevH: first.h - 6,
    rotation: first.way,
    heading: first.way,
    angle: a,
    speed: 0,
  };
  const motion = diveMotion();
  const keys = noDiveKeys();
  let bumps = 0;
  for (let tick = 0; tick < 60 * 80; tick++) {
    const ring = PEARL_RINGS[round.next];
    const r = (ring.way * Math.PI) / 180;
    // (visé un peu après son milieu, pour le traverser)
    const tx = ring.u + Math.sin(r) * 12;
    const ty = ring.v + Math.cos(r) * 12;
    const want = (Math.atan2(tx - body.x, ty - body.y) * 180) / Math.PI;
    const gap = ((want - body.rotation + 540) % 360) - 180;
    keys.forward = tick % 10 < skill;
    keys.left = gap > 5;
    keys.right = gap < -5;
    keys.up = body.h + 4 < ring.h - 2;
    if (diveStep(body, motion, keys, water, deepTop(80)) === "bump") {
      bumps++;
    }
    if (round.step(body.x, body.y, body.h, 1 / 60) === "end") {
      return { time: round.time, bumps };
    }
  }
  return null;
}

describe("la Ronde des perles", () => {
  it("a ses anneaux dans l'eau libre", () => {
    for (const [k, ring] of PEARL_RINGS.entries()) {
      expect(ring.h - 20, `anneau ${k}`).toBeGreaterThan(
        ground.floorAt(ring.u, ring.v) - 8
      );
      expect(ring.h).toBeLessThan(-30);
      expect(ground.solid(ring.u, ring.v, ring.h - 4), `anneau ${k}`).toBe(
        false
      );
    }
  });

  it("se finit : l'or pour un pilote sans faute, une médaille en prenant son temps", () => {
    const fast = drive(10);
    const calm = drive(7);
    expect(fast).not.toBeNull();
    expect(calm).not.toBeNull();
    expect(roundMedal(fast!.time)).toBe("or");
    expect(roundMedal(calm!.time)).not.toBeNull();
    expect(calm!.time).toBeGreaterThan(fast!.time);
    // (l'or laisse un peu de marge sur ce pilote)
    expect(ROUND_MEDALS[0].time).toBeGreaterThan(fast!.time * 1.05);
    expect(ROUND_MEDALS[0].time).toBeLessThan(fast!.time * 1.35);
  });

  it("ne compte que l'anneau attendu, et s'arrête si elle dure trop", () => {
    const round = new PearlRound();
    const cross = (k: number) => {
      const ring = PEARL_RINGS[k];
      const a = (ring.way * Math.PI) / 180;
      let event = null;
      for (let d = -8; d <= 8; d += 2) {
        event =
          round.step(
            ring.u + Math.sin(a) * d,
            ring.v + Math.cos(a) * d,
            ring.h - 4,
            0.02
          ) ?? event;
      }
      return event;
    };
    expect(cross(3)).toBeNull();
    expect(cross(0)).toBe("start");
    expect(cross(2)).toBeNull();
    expect(cross(1)).toBe("ring");
    expect(round.step(0, 0, 0, 100)).toBe("lost");
    expect(round.running).toBe(false);
    for (let k = 0; k < RING_COUNT; k++) {
      cross(k);
    }
    expect(cross(RING_COUNT)).toBe("end");
    expect(round.next).toBe(0);
  });
});
