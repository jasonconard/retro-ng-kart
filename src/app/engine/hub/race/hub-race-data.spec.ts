import { BufferAttribute, Color, Object3D } from "three";
import { Racer } from "../../models/racer";
import { Driver } from "../../models/driver";
import { ISLAND_KART_SIZE, bumpKarts } from "../../race/kart-bumps";
import { gridPlaces } from "../../race/starting-grid";
import {
  DOME_LOOK,
  DOME_PIT_LOOK,
  DOME_PROFILE,
  RAIL_PROFILE,
  RAIL_STEP,
  DOME_STEP,
  HubDome,
  domeGeometry,
  domeRing,
  domeShown,
} from "./hub-dome";
import {
  HubRaceEntry,
  crosses,
  decodeRace,
  insidePolygon,
  loadRaces,
} from "./hub-race-data";

/** A small race as tools/hub/circuit_races.py writes one: a square lap of 100 px */
function entry(): HubRaceEntry {
  const line: number[] = [];
  const side = 20;
  for (let i = 0; i < side; i++) {
    line.push(1000 + i * 5, 2000);
  }
  for (let i = 0; i < side; i++) {
    line.push(1100, 2000 + i * 5);
  }
  for (let i = 0; i < side; i++) {
    line.push(1100 - i * 5, 2100);
  }
  for (let i = 0; i < side; i++) {
    line.push(1000, 2100 - i * 5);
  }
  return {
    id: "square",
    name: "Carré",
    start: { x: 1000, y: 2030, direction: 180 },
    grid: [
      [978, 2030],
      [1022, 2040],
    ],
    checkpoints: [
      [1048, 1980, 1048, 2020],
      [1080, 2048, 1120, 2048],
      [1048, 2080, 1048, 2120],
      [980, 2002, 1020, 2002],
    ],
    gates: [
      [1048, 1970, 1048, 2030],
      [1070, 2048, 1130, 2048],
      [1048, 2070, 1048, 2130],
      [970, 2002, 1030, 2002],
    ],
    line,
    clearance: line.filter((_, i) => i % 2 === 0).map(() => 20),
    checkpointIndexes: [10, 30, 51, 0],
    boxes: [
      [1030, 1990],
      [1030, 2010],
    ],
    music: "assets/m4a/square.m4a",
    musicVolume: 0.4,
    dome: [940, 1940, 1160, 1940, 1160, 2160, 940, 2160],
    box: [940, 1940, 1160, 2160],
  };
}

describe("races.json (hub-race-data)", () => {
  it("reads a race in the island's frame", () => {
    const course = decodeRace(entry());
    expect(course).not.toBeNull();
    expect(course.id).toBe("square");
    expect(course.start).toEqual({ x: 1000, y: 2030, direction: 180 });
    expect(course.grid).toEqual([
      { x: 978, y: 2030 },
      { x: 1022, y: 2040 },
    ]);
    expect(course.checkpoints[0]).toEqual({
      a: { x: 1048, y: 1980 },
      b: { x: 1048, y: 2020 },
    });
    // (the lines driven through: the checkpoints' drawn on, the racing line's own)
    expect(course.racingLine.sealedCheckpoints[0].a).toEqual({
      x: 1048,
      y: 1970,
    });
    expect(course.racingLine.points.length).toBe(80);
    expect(course.racingLine.points[21]).toEqual({ x: 1100, y: 2005 });
    expect(course.racingLine.clearance.length).toBe(80);
    expect(course.racingLine.checkpointIndexes).toEqual([10, 30, 51, 0]);
    expect(course.dome.length).toBe(4);
  });

  it("reads the stretches of its line passing over another one, if any", () => {
    expect(decodeRace(entry()).over).toEqual([]);
    const eight = entry();
    eight.over = [[12, 24]];
    expect(decodeRace(eight).over).toEqual([[12, 24]]);
    // (out of the line, or not a pair: left out, the race still read)
    eight.over = [
      [12, 24],
      [70, 79],
      [3] as unknown as [number, number],
      [-1, 5],
    ];
    expect(decodeRace(eight).over).toEqual([
      [12, 24],
      [70, 79],
    ]);
  });

  it("reads its item boxes and its music; an older file has none", () => {
    const race = decodeRace(entry());
    expect(race.boxes).toEqual([
      { x: 1030, y: 1990 },
      { x: 1030, y: 2010 },
    ]);
    expect(race.music).toBe("assets/m4a/square.m4a");
    expect(race.musicVolume).toBe(0.4);
    const old = entry();
    delete old.boxes;
    delete old.music;
    delete old.musicVolume;
    const without = decodeRace(old);
    expect(without.boxes).toEqual([]);
    expect(without.music).toBeNull();
    expect(without.musicVolume).toBe(0.5);
  });

  it("reads its volcano's eruptions, if any; a broken one is left out", () => {
    // (Jungle Volcanique's, tools/hub/circuit_races.py eruptions)
    expect(decodeRace(entry()).volcano).toBeUndefined();
    const volcanic = entry();
    volcanic.volcano = {
      x: 1050,
      y: 2050,
      craterRadius: 30,
      rise: 29.5,
      every: [6500, 11_000],
      bombs: 4,
      targets: [1030, 2000, 1100, 2040],
    };
    expect(decodeRace(volcanic).volcano).toEqual({
      x: 1050,
      y: 2050,
      craterRadius: 30,
      rise: 29.5,
      every: [6500, 11_000],
      bombs: 4,
      targets: [
        [1030, 2000],
        [1100, 2040],
      ],
    });
    volcanic.volcano.targets = [];
    const broken = decodeRace(volcanic);
    expect(broken).not.toBeNull();
    expect(broken.volcano).toBeUndefined();
  });

  it("reads a track's levels: its checkpoints', its boxes', its line's, its falls' rule", () => {
    // (Gorge rouage's race, tools/hub/gorge_race.py; the other races have none)
    const plain = decodeRace(entry());
    expect(plain.checkpoints.every((c) => c.h === undefined)).toBe(true);
    expect(plain.boxes.every((box) => box.level === undefined)).toBe(true);
    expect(plain.racingLine.heights).toBeUndefined();
    expect(plain.fallsToCheckpoint).toBeUndefined();
    const count = entry().line.length / 2;
    const levelled = decodeRace({
      ...entry(),
      levels: [50, 270, 270, 50],
      boxLevels: [50, 270],
      heights: Array.from({ length: count }, (_, i) => (i < 40 ? 50 : 270)),
      falls: "checkpoint",
    });
    expect(levelled.checkpoints.map((c) => c.h)).toEqual([50, 270, 270, 50]);
    expect(levelled.racingLine.sealedCheckpoints.map((c) => c.h)).toEqual([
      50, 270, 270, 50,
    ]);
    expect(levelled.boxes).toEqual([
      { x: 1030, y: 1990, level: 50 },
      { x: 1030, y: 2010, level: 270 },
    ]);
    expect(levelled.racingLine.heights).toHaveLength(count);
    expect(levelled.heights).toEqual(levelled.racingLine.heights);
    expect(levelled.fallsToCheckpoint).toBe(true);
    // (levels that do not match the checkpoints: none read)
    const short = decodeRace({ ...entry(), levels: [50, 270] });
    expect(short.checkpoints.every((c) => c.h === undefined)).toBe(true);
  });

  it("the grid is the races' own, turned with the circuit", () => {
    // (a kart heads (sin, cos) of its direction: 180 heads -y, the pole on its left)
    const course = decodeRace(entry());
    const grid = gridPlaces(course.start, 2);
    expect(grid[0].x).toBeCloseTo(course.grid[0].x, 6);
    expect(grid[0].y).toBeCloseTo(course.grid[0].y, 6);
    expect(grid[1].x).toBeCloseTo(course.grid[1].x, 6);
    expect(grid[1].y).toBeCloseTo(course.grid[1].y, 6);
  });

  it("refuses a race that does not hold together", () => {
    const broken: ((e: HubRaceEntry) => void)[] = [
      (e) => (e.line = e.line.slice(0, 20)),
      (e) => (e.clearance = e.clearance.slice(1)),
      (e) => (e.gates = e.gates.slice(1)),
      (e) => (e.checkpointIndexes = [10, 30, 51, 400]),
      (e) => (e.dome = [0, 0, 10, 0]),
      (e) => (e.grid = []),
      (e) => (e.line[5] = Number.NaN),
      (e) => (e.start = { x: 0, y: 0, direction: undefined }),
      (e) => (e.id = ""),
    ];
    for (const breakIt of broken) {
      const e = entry();
      breakIt(e);
      expect(decodeRace(e)).toBeNull();
    }
  });

  it("no file, another format: no race on the island (the maps apart)", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    fetchSpy.mockResolvedValueOnce({ ok: false } as Response);
    expect(await loadRaces("races.json")).toEqual([]);
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ format: 99, circuits: [entry()] }),
    } as Response);
    expect(await loadRaces("races.json")).toEqual([]);
    fetchSpy.mockRejectedValueOnce(new Error("offline"));
    expect(await loadRaces("races.json")).toEqual([]);
    const bad = entry();
    bad.dome = [];
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ format: 1, circuits: [entry(), bad] }),
    } as Response);
    const races = await loadRaces("races.json");
    expect(races.map((race) => race.id)).toEqual(["square"]);
    fetchSpy.mockRestore();
  });

  it("insidePolygon: a dome with a notch", () => {
    const dome = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 50, y: 40 },
      { x: 0, y: 100 },
    ];
    expect(insidePolygon(dome, 50, 20)).toBe(true);
    expect(insidePolygon(dome, 10, 80)).toBe(true);
    expect(insidePolygon(dome, 90, 80)).toBe(true);
    // (in the notch, and out of the box)
    expect(insidePolygon(dome, 50, 80)).toBe(false);
    expect(insidePolygon(dome, -1, 50)).toBe(false);
    expect(insidePolygon(dome, 50, 101)).toBe(false);
  });

  it("crosses: a step through a line, not past its ends", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 0, y: 10 };
    expect(crosses(-1, 5, 1, 5, a, b)).toBe(true);
    expect(crosses(1, 5, -1, 5, a, b)).toBe(true);
    expect(crosses(-1, 11, 1, 11, a, b)).toBe(false);
    expect(crosses(-3, 5, -1, 5, a, b)).toBe(false);
    expect(crosses(0, -5, 0, 20, a, b)).toBe(false);
  });
});

describe("the dome (hub-dome)", () => {
  const square = [
    { x: 0, y: 0 },
    { x: 400, y: 0 },
    { x: 400, y: 400 },
    { x: 0, y: 400 },
  ];

  it("is dark under ground (a pit's race, the toxic lab's), blue elsewhere", () => {
    const parent = new Object3D();
    const flat = () => 0;
    const blue = new HubDome(parent, square, flat, 0);
    const dark = new HubDome(parent, square, flat, 0, DOME_PIT_LOOK);
    const colour = (dome: HubDome, key: "uColor" | "uGlow") =>
      (dome.mesh.material.uniforms[key].value as Color).getHex();
    expect(colour(blue, "uColor")).toBe(DOME_LOOK.color);
    expect(colour(dark, "uColor")).toBe(DOME_PIT_LOOK.color);
    expect(colour(dark, "uGlow")).toBe(DOME_PIT_LOOK.glow);
    // (its glow far darker than the storm's light)
    const light = (hex: number) =>
      new Color(hex).getHSL({ h: 0, s: 0, l: 0 }).l;
    expect(light(DOME_PIT_LOOK.glow)).toBeLessThan(light(DOME_LOOK.glow));
    blue.dispose();
    dark.dispose();
  });

  it("cuts its outline's long sides: the wall follows the relief", () => {
    const ring = domeRing(square);
    expect(ring.length).toBe(4 * Math.ceil(400 / DOME_STEP));
    expect(ring[0]).toEqual({ x: 0, y: 0 });
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeLessThanOrEqual(DOME_STEP);
    });
  });

  it("pour une course : une barrière basse, au plus près du relief", () => {
    const ring = domeRing(square, RAIL_STEP);
    expect(ring).toHaveLength(4 * Math.ceil(400 / RAIL_STEP));
    const position = domeGeometry(ring, () => 5, [], RAIL_PROFILE).getAttribute(
      "position"
    );
    const heights = Array.from({ length: position.count }, (_, k) =>
      position.getZ(k)
    );
    expect(Math.max(...heights)).toBe(5 + 16);
    expect(Math.min(...heights)).toBeLessThan(0);
  });

  it("has no wall inside a building", () => {
    const ring = domeRing(square);
    const flat = () => 0;
    const whole = domeGeometry(ring, flat).getIndex().count;
    const box = [-1e6, -1e6, 1e6, 1e6];
    expect(domeGeometry(ring, flat, [box]).getIndex().count).toBe(0);
    expect(
      domeGeometry(ring, flat, [[1e6, 1e6, 2e6, 2e6]]).getIndex().count
    ).toBe(whole);
  });

  it("stands on the ground, a closed wall leaning in toward its faded top", () => {
    const ring = domeRing(square);
    const heightAt = (x: number, y: number) => x * 0.1 + y * 0.05;
    const geometry = domeGeometry(ring, heightAt);
    const rows = DOME_PROFILE.length;
    const position = geometry.getAttribute("position") as BufferAttribute;
    const fade = geometry.getAttribute("aFade") as BufferAttribute;
    const ground = geometry.getAttribute("aGround") as BufferAttribute;
    expect(position.count).toBe((ring.length + 1) * rows);
    expect(geometry.getIndex().count).toBe(ring.length * (rows - 1) * 6);
    ring.forEach((p, c) => {
      const foot = c * rows;
      // (the scene's y is the map's -y; its foot under the ground there)
      expect(position.getX(foot)).toBeCloseTo(p.x, 4);
      expect(position.getY(foot)).toBeCloseTo(-p.y, 4);
      expect(position.getZ(foot)).toBeLessThan(heightAt(p.x, p.y));
      expect(ground.getX(foot)).toBeCloseTo(position.getZ(foot), 4);
      const top = foot + rows - 1;
      expect(position.getZ(top)).toBeGreaterThan(heightAt(p.x, p.y) + 200);
      expect(fade.getX(top)).toBe(0);
      expect(fade.getX(foot)).toBe(1);
      // (its top nearer the middle than its foot)
      const toMiddle = (k: number) =>
        Math.hypot(position.getX(k) - 200, position.getY(k) + 200);
      expect(toMiddle(top)).toBeLessThan(toMiddle(foot));
    });
    // (the last column is the first one again: the wall closed)
    const last = ring.length * rows;
    expect(position.getX(last)).toBeCloseTo(position.getX(0), 4);
    expect(position.getY(last)).toBeCloseTo(position.getY(0), 4);
    geometry.dispose();
  });

  it("rises when the race starts, sinks back when it ends", () => {
    expect(domeShown(0, false)).toBe(0);
    expect(domeShown(100_000, false)).toBe(1);
    expect(domeShown(0, true)).toBe(1);
    expect(domeShown(100_000, true)).toBe(0);
    const half = domeShown(300, false);
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(1);
  });
});

describe("bumpKarts", () => {
  const kart = (x: number, y: number, weight: number, ai = true) =>
    new Racer({
      driver: { stats: { weight } } as Driver,
      rotation: 0,
      x,
      y,
      speed: 0,
      ai: ai
        ? { lineIndex: 0, offset: 0, skill: 1, stuckTicks: 0, recoverTicks: 0 }
        : null,
    });

  it("pushes two karts apart, the light one further", () => {
    const light = kart(100, 100, 1);
    const heavy = kart(102, 100, 6);
    const moves = new Map<Racer, number>();
    bumpKarts(
      [light, heavy],
      () => false,
      (racer, dx) => {
        racer.x += dx;
        moves.set(racer, (moves.get(racer) ?? 0) + dx);
      }
    );
    expect(moves.get(light)).toBeLessThan(0);
    expect(moves.get(heavy)).toBeGreaterThan(0);
    expect(Math.abs(moves.get(light))).toBeGreaterThan(moves.get(heavy));
  });

  it("bumps the island's bigger karts from further away", () => {
    const touching = (size?: number) => {
      let touched = 0;
      bumpKarts(
        [kart(100, 100, 3), kart(104.5, 100, 3)],
        () => false,
        () => undefined,
        () => touched++,
        undefined,
        undefined,
        size
      );
      return touched;
    };
    expect(touching()).toBe(0);
    expect(touching(ISLAND_KART_SIZE)).toBe(1);
  });

  it("leaves a kart carried by the magnet alone", () => {
    const a = kart(100, 100, 3);
    const b = kart(101, 100, 3);
    let pushed = 0;
    bumpKarts(
      [a, b],
      (racer) => racer === a,
      () => pushed++
    );
    expect(pushed).toBe(0);
  });
});
