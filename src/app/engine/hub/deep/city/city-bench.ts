import { Driver } from "../../../models/driver";
import { DriverJson } from "../../../models/gameData";
import type { Racer } from "../../../models/racer";
import type { Difficulty, Rules } from "../../../models/rules";
import { createAi, gridRacer } from "../../../race/starting-grid";
import type { DiveWater } from "../../progression/dive";
import { DeepGround } from "../deep-ground";
import { DEEP_ORIGIN } from "../deep-layout";
import { addSolids, builtRoom, deepBuilt } from "../deep-places";
import { DeepDecor, deepScatter } from "../deep-scatter";
import { cityCourse } from "./city-course";
import { CityKarts, CityRace, cityHost } from "./city-race";

/* Le banc de la course sous-marine, pour ses tests (rien du jeu ne l'importe) */

/** Le fond avec tous ses décors pleins, comme en jeu */
export function deepWorld(): { ground: DeepGround; decors: DeepDecor[] } {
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

export function deepWater(ground: DeepGround): DiveWater {
  const { x: ox, y: oy } = DEEP_ORIGIN;
  return {
    surface: ground.surface,
    floorAt: (x, y) => ground.floorAt(x - ox, y - oy),
    solid: (x, y, h) => ground.solid(x - ox, y - oy, h),
    current: (x, y, h, out) => ground.current(x - ox, y - oy, h, out),
  };
}

export async function cityDrivers(): Promise<Driver[]> {
  const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
    readFileSync(path: string, encoding: string): string;
  };
  const data = JSON.parse(
    fs.readFileSync("src/assets/json/gamedata.json", "utf8")
  ) as { drivers: DriverJson[] };
  return data.drivers.map((one) => Driver.fromJson(one));
}

/** Une course toute seule : le « joueur » est conduit par l'autopilote */
export function benchRace(
  ground: DeepGround,
  drivers: Driver[],
  difficulty: Difficulty,
  laps = 3
) {
  const course = cityCourse();
  const water = deepWater(ground);
  const events = { bump: 0, floor: 0, surface: 0 };
  const carried: { name: string; why: string; at: number[] }[] = [];
  const bumps: number[][] = [];
  const karts = new CityKarts(course, water, (racer, event) => {
    if (event) {
      events[event]++;
      if (event === "bump") {
        bumps.push([
          Math.round(racer.x - DEEP_ORIGIN.x),
          Math.round(racer.y - DEEP_ORIGIN.y),
          Math.round(racer.h),
        ]);
      }
    }
  });
  const grid = Array.from({ length: 8 }, (_, i) =>
    gridRacer(
      course.checkpoints,
      difficulty,
      drivers[i % drivers.length],
      course.grid[i],
      course.start.direction,
      { name: `k${i}`, ai: i < 7 ? createAi(i, 7) : null }
    )
  );
  const racers = [grid[7], ...grid.slice(0, 7)];
  const rules = {
    mode: "race",
    difficulty,
    laps,
    countdown: false,
    items: false,
    opponents: 7,
  } as unknown as Rules;
  const host = cityHost(course, karts, water, {
    playerActions: () => ({}),
    cancelDrift: () => undefined,
    carried: (racer: Racer, _now, why) =>
      carried.push({
        name: racer.name,
        why,
        at: [racer.x - DEEP_ORIGIN.x, racer.y - DEEP_ORIGIN.y, racer.h].map(
          Math.round
        ),
      }),
  });
  const race = new CityRace(course, rules, racers, host, 0, karts);
  race.selfDriven = true;
  return { race, racers, events, carried, bumps, course };
}
