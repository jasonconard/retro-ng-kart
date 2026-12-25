import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Point } from "../../models/point";
import type { Driver } from "../../models/driver";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { Difficulty, GameMode } from "../../models/rules";
import { createAi, gridRacer } from "../../race/starting-grid";
import { RacerService } from "../../services/racer.service";
import { PAD_BOOST } from "../hub-boost";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { COURSE_NEEDS } from "../progression/abilities";
import { SHRINK_SCALE, TINY_WORLD } from "../progression/shrink";
import { HubRace, type HubRaceHost } from "../race/hub-race";
import { crosses, insidePolygon } from "../race/hub-race-data";
import { clashes, driving, propsAround, readIsland } from "./island-bench";
import {
  TINY_CIRCUIT,
  TINY_LAP,
  TINY_LOG,
  TINY_PETALS,
  TINY_PUDDLES,
  TINY_RACE,
  TINY_REACH,
  TINY_ROCKS,
  TINY_SHORTCUTS,
  TINY_TRACK,
  TRACK_HALF,
  fromTiny,
  inTiny,
  onPetal,
  onTrack,
  rockDepth,
  tinyBlocks,
  tinyCourse,
  tinyGround,
  tinyHeight,
  tinyRoad,
  tinySite,
} from "./tiny-course";
import { tinyTrack } from "./tiny-course-models";
import { TINY_CLEARINGS } from "./tiny-ground";

const course = tinyCourse();
const small = SHRINK_SCALE;
/** Sa taille dans le repère du tracé */
const own = small / TINY_WORLD;

describe("Au ras des pâquerettes, le tracé", () => {
  it("un tour court, une grille de huit derrière la ligne, dans son dôme", () => {
    expect(TINY_LAP).toBeGreaterThan(1300);
    expect(TINY_LAP).toBeLessThan(1900);
    expect(course.grid.length).toBe(8);
    const a = (course.start.direction * Math.PI) / 180;
    for (const p of course.grid) {
      const back =
        (p.x - course.start.x) * Math.sin(a) +
        (p.y - course.start.y) * Math.cos(a);
      expect(back).toBeLessThan(-6 * TINY_WORLD);
      const at = inTiny(p.x, p.y);
      expect(rockDepth(at.x, at.y, 1)).toBeLessThan(0);
      expect(tinyGround(p.x, p.y)).toBe(1);
    }
    for (const p of [...course.racingLine.points, ...course.grid]) {
      expect(insidePolygon(course.dome, p.x, p.y)).toBe(true);
    }
    const [x0, y0, x1, y1] = course.box;
    expect(Math.max(TINY_CIRCUIT.x - x0, x1 - TINY_CIRCUIT.x)).toBeLessThan(
      TINY_REACH.u + 1
    );
    expect(Math.max(TINY_CIRCUIT.y - y0, y1 - TINY_CIRCUIT.y)).toBeLessThan(
      TINY_REACH.v + 1
    );
    expect(COURSE_NEEDS[TINY_RACE]).toEqual(["rapetisser"]);
  });

  it("la ligne des adversaires reste sur la piste, au large des obstacles et des flaques", () => {
    for (const { x, y } of course.racingLine.points) {
      expect(tinyGround(x, y)).toBe(1);
      const at = inTiny(x, y);
      expect(rockDepth(at.x, at.y, own)).toBeLessThan(-1.5);
    }
  });

  it("jamais toute la largeur : la moitié de la piste au moins reste libre partout", () => {
    for (let s = 0; s < TINY_LAP; s += 2) {
      let run = 0;
      let widest = 0;
      let wet = 0;
      for (let off = -TRACK_HALF; off <= TRACK_HALF; off += 0.5) {
        const { x, y } = onTrack(s, off);
        const at = fromTiny(x, y);
        const puddle = tinyGround(at.x, at.y) < 1;
        wet += puddle && Math.abs(off) < TRACK_HALF - 1 ? 0.5 : 0;
        run = puddle || rockDepth(x, y, 0) > 0 ? 0 : run + 0.5;
        widest = Math.max(widest, run);
      }
      expect(widest, `${s}`).toBeGreaterThanOrEqual(TRACK_HALF);
      expect(wet, `${s}`).toBeLessThanOrEqual(TRACK_HALF);
    }
    // (les pétales : courts, moins de la moitié de la piste, en ligne droite)
    for (const petal of TINY_PETALS) {
      expect(petal.half * 2).toBeLessThan(TRACK_HALF);
      expect(petal.long).toBeLessThan(10);
      const at = fromTiny(petal.x, petal.y);
      expect(onPetal(at.x, at.y)).toBe(true);
      const k = TINY_TRACK.findIndex(
        (p) =>
          Math.hypot(p.x - petal.x, p.y - petal.y) < TRACK_HALF &&
          Math.abs((petal.x - p.x) * p.dx + (petal.y - p.y) * p.dy) < 3
      );
      const a = TINY_TRACK[k - 4];
      const b = TINY_TRACK[k + 8];
      expect(a.dx * b.dx + a.dy * b.dy).toBeGreaterThan(0.95);
    }
    expect(TINY_PUDDLES.length).toBeGreaterThan(2);
  });

  it("chaque porte coupée une seule fois par la ligne ; un raccourci n'en saute aucune", () => {
    const line = course.racingLine.points;
    const cuts = (gates: typeof course.checkpoints, points: Point[]) =>
      gates.map(
        (gate) =>
          points.filter((p, i) => {
            const q = points[i + 1];
            return q && crosses(p.x, p.y, q.x, q.y, gate.a, gate.b);
          }).length
      );
    const lap = [...line, line[0]];
    expect(cuts(course.checkpoints, lap)).toEqual(
      course.checkpoints.map(() => 1)
    );
    expect(cuts(course.racingLine.sealedCheckpoints!, lap)).toEqual(
      course.checkpoints.map(() => 1)
    );
    const at = (p: Point) => {
      let best = 0;
      for (const [i, q] of TINY_TRACK.entries()) {
        const o = TINY_TRACK[best];
        if (
          Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(o.x - p.x, o.y - p.y)
        ) {
          best = i;
        }
      }
      return best;
    };
    for (const { id, a, b, half } of TINY_SHORTCUTS) {
      const [from, to] = [at(a), at(b)];
      expect(to, id).toBeGreaterThan(from);
      for (const gate of course.racingLine.checkpointIndexes!) {
        expect(gate > from && gate < to, id).toBe(false);
      }
      expect(
        cuts(course.checkpoints, [
          fromTiny(a.x, a.y),
          fromTiny(b.x, b.y),
        ]).every((n) => n === 0)
      ).toBe(true);
      // (plus court que la piste, libre d'un bout à l'autre pour un petit kart)
      const long = Math.hypot(b.x - a.x, b.y - a.y);
      expect(long, id).toBeLessThan(((to - from) * TINY_LAP) / 350 - 15);
      for (let t = 0; t <= 1; t += 0.01) {
        const [x, y] = [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t];
        const at = fromTiny(x, y);
        expect(rockDepth(x, y, own), `${id} ${t}`).toBeLessThan(-2);
        expect(tinyRoad(at.x, at.y), `${id} ${t}`).toBe(true);
      }
      expect(half * 2).toBeLessThan(TRACK_HALF);
    }
  });

  it("un petit kart n'est jamais coincé, un grand couche l'herbe", () => {
    const kart = (x: number, y: number, size: number) =>
      ({
        ...fromTiny(x, y),
        h: tinyHeight(fromTiny(x, y).x, fromTiny(x, y).y),
        size,
      }) as unknown as Racer;
    for (const rock of TINY_ROCKS) {
      for (const size of [small]) {
        const racer = kart(rock.x + 0.01, rock.y, size);
        const depth = (x: number, y: number) => {
          const at = inTiny(x, y);
          return rockDepth(at.x, at.y, own);
        };
        for (let i = 0; i < 90; i++) {
          let best: [number, number, number] | null = null;
          for (let k = 0; k < 16; k++) {
            const a = (k / 16) * Math.PI * 2;
            const [x, y] = [
              racer.x + Math.sin(a) * 0.5 * TINY_WORLD,
              racer.y + Math.cos(a) * 0.5 * TINY_WORLD,
            ];
            const deep = depth(x, y);
            if (!tinyBlocks(racer, x, y) && (!best || deep < best[2])) {
              best = [x, y, deep];
            }
          }
          expect(best, `${rock.kind} ${size}`).not.toBeNull();
          [racer.x, racer.y] = best!;
        }
        expect(
          depth(racer.x, racer.y),
          `${rock.kind} ${size}`
        ).toBeLessThanOrEqual(0);
      }
    }
    const stem = TINY_ROCKS.find((one) => one.kind === "stem")!;
    const from = { x: stem.x - 9, y: stem.y };
    const to = fromTiny(stem.x, stem.y);
    expect(tinyBlocks(kart(from.x, from.y, small), to.x, to.y)).toBe(true);
    expect(tinyBlocks(kart(from.x, from.y, 1), to.x, to.y)).toBe(false);
    expect(TINY_LOG.half).toBeGreaterThan(4);
  });
});

describe("Au ras des pâquerettes sur la vraie île", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let service: RacerService;
  let drivers: Driver[];

  beforeAll(async () => {
    ({ island, read } = await readIsland([{ ...TINY_CIRCUIT, r: 700 }]));
  }, 60_000);

  afterEach(() => {
    vi.useRealTimers();
  });

  const inBox = function* (step: number) {
    for (let u = -TINY_REACH.u; u <= TINY_REACH.u; u += step) {
      for (let v = -TINY_REACH.v; v <= TINY_REACH.v; v += step) {
        const [x, y] = [TINY_CIRCUIT.x + u, TINY_CIRCUIT.y + v];
        if (insidePolygon(course.dome, x, y)) {
          yield { x, y };
        }
      }
    }
  };

  it("en forêt, hors des routes et de l'eau, son relief relevé est celui de l'île", () => {
    for (const { x, y } of inBox(2)) {
      const where = `${x} ${y}`;
      expect(Math.abs(island.heightAt(x, y) - tinyHeight(x, y)), where) //
        .toBeLessThan(0.25);
      expect(island.isRoad(x, y), where).toBe(false);
      expect(island.isWater(x, y), where).toBe(false);
      expect(island.waterDepth(x, y), where).toBeLessThanOrEqual(0);
      expect(island.solidAt(x, y), where).toBe(false);
      expect(island.biomeAt(x, y).id, where).toBe(TINY_CIRCUIT.biome);
    }
    const site = tinySite();
    expect(Math.abs(island.heightAt(site.x, site.y) - site.h)).toBeLessThan(1);
    expect(island.solidAt(site.x, site.y)).toBe(false);
  });

  it("sa clairière sans décor, hors de tous les autres domaines", () => {
    const clearing = TINY_CLEARINGS.find((one) => one.x === TINY_CIRCUIT.x)!;
    for (const p of course.dome) {
      expect(Math.hypot(p.x - clearing.x, p.y - clearing.y)).toBeLessThan(
        clearing.r
      );
    }
    expect(propsAround(island, clearing.x, clearing.y, clearing.r)).toEqual([]);
    expect(
      clashes(island, read, { ...TINY_CIRCUIT, r: clearing.r, own: [] })
    ).toEqual([]);
    // (loin des autres départs)
    for (const site of island.info.sites) {
      expect(
        Math.hypot(site.x - TINY_CIRCUIT.x, site.y - TINY_CIRCUIT.y)
      ).toBeGreaterThan(400);
    }
  });

  for (const [name, difficulty] of [
    ["50cc", Difficulty.cc50],
    ["100cc", Difficulty.cc100],
    ["150cc", Difficulty.cc150],
    ["200cc", Difficulty.cc200],
  ] as const) {
    it(`sept adversaires rapetissés, trois tours à ${name} : tous arrivés`, () => {
      ({ service, drivers } = driving(read));
      const result = bench(difficulty);
      expect(result.home, JSON.stringify(result)).toBe(7);
      expect(result.carried, JSON.stringify(result)).toEqual([]);
      expect(result.lap, JSON.stringify(result)).toBeLessThan(45);
      expect(result.lap, JSON.stringify(result)).toBeGreaterThan(8);
    }, 60_000);
  }

  function bench(difficulty: Difficulty) {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "performance"],
    });
    vi.advanceTimersByTime(1000);
    const terrain = new TunnelTerrain(island);
    terrain.trail = tinyGround;
    service.terrain = terrain;
    const racers = Array.from({ length: 8 }, (_, i) =>
      gridRacer(
        course.checkpoints,
        difficulty,
        drivers[i],
        course.grid[(i + 7) % 8],
        course.start.direction,
        i ? { ai: createAi(i - 1, 7) } : {}
      )
    );
    service.course = {
      checkpoints: course.checkpoints,
      racingLine: course.racingLine,
    };
    for (const racer of racers) {
      racer.size = small;
      service.resetHeight(racer);
    }
    const carried: string[] = [];
    let petals = 0;
    const host: HubRaceHost = {
      applyActions: (racer, actions) => {
        terrain.attend(racer.h);
        for (const action of [MoveAction.go_backward, MoveAction.go_forward]) {
          if (actions[action]) {
            service.move(racer, action);
          }
        }
        racer.braking = !!actions[MoveAction.brake_turn];
        if (racer.braking) {
          service.move(racer, MoveAction.brake_turn);
        }
        if (actions[MoveAction.no_move]) {
          service.move(racer, MoveAction.no_move);
          service.cancelDrift(racer);
        }
        if (actions[MoveAction.turn_left]) {
          service.rotate(racer, RotateDirection.left);
        }
        if (actions[MoveAction.turn_right]) {
          service.rotate(racer, RotateDirection.right);
        }
        if (actions[MoveAction.no_turn]) {
          service.rotate(racer, RotateDirection.front);
        }
        const pressed = !!actions[MoveAction.jump] && !racer.jumpHeld;
        racer.jumpHeld = !!actions[MoveAction.jump];
        if (!racer.jumpHeld) {
          service.driftTurbo(racer);
        } else if (pressed && !racer.airborne) {
          service.jump(racer);
        }
      },
      updateHeight: (racer) => {
        terrain.attend(racer.h);
        service.updateHeight(racer);
        if (onPetal(racer.x, racer.y)) {
          service.setBonus(racer, PAD_BOOST.boost, PAD_BOOST.time);
          petals++;
        }
      },
      resetHeight: (racer) => service.resetHeight(racer),
      cancelDrift: (racer) => service.cancelDrift(racer),
      push: (racer, dx, dy) => service.push(racer, dx, dy),
      setBonus: (racer, amount, time) => service.setBonus(racer, amount, time),
      playerActions: () => ({}),
      heightAt: (x, y) => terrain.heightAt(x, y),
      ground: (x, y) => terrain.ground(x, y),
      isWater: () => false,
      isRoad: tinyRoad,
      carried: (racer, _now, why) => carried.push(`${racer.driver.id}: ${why}`),
    };
    let now = 10_000;
    const race = new HubRace(
      course,
      {
        mode: GameMode.race,
        laps: 3,
        difficulty,
        opponents: 7,
        countdown: false,
      },
      racers,
      host,
      now
    );
    service.obstacle = (racer, x, y) =>
      tinyBlocks(racer, x, y) || race.blocks(racer, x, y);
    const opponents = racers.slice(1);
    let ticks = 0;
    let walls = 0;
    while (ticks < 12_000 && opponents.some((r) => r.finishTime === null)) {
      now += 1000 / 60;
      vi.advanceTimersByTime(1000 / 60);
      race.tick(now);
      walls += opponents.filter((r) => r.againstWall).length;
      ticks++;
    }
    service.terrain = null;
    service.obstacle = null;
    service.course = null;
    const home = opponents.filter((r) => r.finishTime !== null);
    return {
      home: home.length,
      carried,
      lap: ticks / 60 / 3,
      best: Math.min(...home.map((r) => r.finishTime! / 3000)),
      walls,
      petals,
    };
  }
});

describe("Au ras des pâquerettes, le dessin", () => {
  it("léger : moins de 8 000 triangles de près, 2 000 de loin, au-dessus du sol", () => {
    for (const [near, most] of [
      [true, 8000],
      [false, 2000],
    ] as const) {
      const geometry = tinyTrack(near);
      const position = geometry.getAttribute("position");
      expect(position.count / 3).toBeLessThan(most);
      expect([...position.array].every((one) => Number.isFinite(one))).toBe(
        true
      );
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      expect(max.x - min.x).toBeLessThan((2 * TINY_REACH.u) / TINY_WORLD + 40);
      expect(max.z).toBeLessThan(75);
      geometry.dispose();
    }
  });
});
