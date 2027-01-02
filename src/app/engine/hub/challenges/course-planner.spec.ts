import { CARNET_REGIONS, CarnetRegionId } from "../carnet/carnet-catalog";
import { zoneBiomes } from "./zone-biomes";
import { Island } from "../island";
import { decodeBossArenas } from "../boss/boss-catalog";
import {
  COURSES,
  CourseKind,
  DriftCourse,
  JumpCourse,
  RegionCourses,
  TrialCourse,
  applyOverrides,
} from "./challenge-courses";
import { CourseGround, closedRaceBoxes, featureBoxes } from "./course-ground";
import { THEME_COURSES } from "./theme-courses";
import { THEME_TABLE } from "./theme-table";
import { themeFaults } from "./theme-planner";
import {
  PlanGround,
  courseFaults,
  planDrift,
  planJump,
  planTrial,
  pathFreeAt,
} from "./course-planner";

/** A flat meadow (5 000 px square) with a lake in its middle and a rock wall */
function meadow(): PlanGround {
  const lake = (x: number, y: number) => Math.hypot(x - 2500, y - 2500) < 500;
  const wall = (x: number, y: number) =>
    x > 3600 && x < 3640 && y > 1000 && y < 4000;
  return {
    inside: (x, y) => x >= 0 && y >= 0 && x <= 5000 && y <= 5000,
    heightAt: () => 10,
    wet: lake,
    blocked: wall,
    covered: () => false,
    bridge: () => false,
    road: () => false,
    reserved: () => false,
  };
}

describe("le placement des défis (sur un pré de test)", () => {
  it("pose un drift en portes sur le plat, loin du lac", () => {
    const ground = meadow();
    const drift = planDrift(ground, 2500, 2500);
    expect(drift).not.toBeNull();
    expect(drift!.gates.length).toBeGreaterThanOrEqual(7);
    expect(courseFaults(ground, "drift", drift!)).toEqual([]);
    for (const gate of drift!.gates) {
      expect(Math.hypot(gate.x - 2500, gate.y - 2500)).toBeGreaterThan(500);
    }
  });

  it("pose un tremplin, son élan et ses trois cibles au sec", () => {
    const ground = meadow();
    const jump = planJump(ground, 1000, 1000);
    expect(jump).not.toBeNull();
    expect(jump!.targets.length).toBe(3);
    expect(courseFaults(ground, "jump", jump!)).toEqual([]);
  });

  it("trace un contre-la-montre qui contourne le lac et le mur", () => {
    const ground = meadow();
    const trial = planTrial(ground, [1700, 2500], [4300, 2500]);
    expect(trial).not.toBeNull();
    expect(courseFaults(ground, "trial", trial!)).toEqual([]);
    for (const [x, y] of trial!.path) {
      expect(pathFreeAt(ground, x, y, 1)).toBe(true);
    }
    // (plus long que la ligne droite : il fait le tour)
    expect(trial!.length).toBeGreaterThan(2600);
    expect(trial!.gates.length).toBeGreaterThanOrEqual(4);
  });

  it("garde une zone reprise à la main à la place de celle générée", () => {
    const generated = COURSES.campagne!;
    const mine: DriftCourse = {
      start: { x: 1, y: 2, rotation: 0 },
      gates: [],
    };
    const merged = applyOverrides(
      { campagne: generated },
      { campagne: { drift: mine } }
    );
    expect(merged.campagne!.drift).toBe(mine);
    expect(merged.campagne!.jump).toBe(generated.jump);
  });
});

/** The island's data read from the disk (the test runs in Node) */
async function realIsland(): Promise<{
  island: Island;
  ground: CourseGround;
}> {
  const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
    readFileSync(path: string, encoding?: string): string | Uint8Array;
  };
  const dir = "src/assets/hub/island1/";
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string) => {
    try {
      return new Response(fs.readFileSync(String(url)) as unknown as BodyInit);
    } catch {
      return new Response(null, { status: 404 });
    }
  }) as typeof fetch;
  const island = await Island.load(dir);
  for (const courses of Object.values(COURSES)) {
    for (const course of Object.values(courses ?? {})) {
      const c = course as { start: { x: number; y: number } };
      await island.ensureAround(c.start.x, c.start.y, 6000);
    }
  }
  globalThis.fetch = original;
  const features = JSON.parse(
    fs.readFileSync(`${dir}features.json`, "utf8") as string
  ) as { circuits: { box: [number, number, number, number] }[] };
  // (les circuits courus sur l'île dans un domaine fermé, races.json `box`)
  const races = JSON.parse(
    fs.readFileSync(`${dir}races.json`, "utf8") as string
  ) as { circuits: { id: string; box?: [number, number, number, number] }[] };
  const ground = new CourseGround(island, {
    circuits: [...featureBoxes(features), ...closedRaceBoxes(races)],
    bosses: decodeBossArenas(island.info.bosses),
    spots: ((island.info.hintSteles ?? []) as { x: number; y: number }[]).map(
      (s) => [s.x, s.y, 90] as const
    ),
  });
  return { island, ground };
}

/** A course's points (starts, gates, ramp, targets) */
function pointsOf(kind: CourseKind, course: RegionCourses[CourseKind]) {
  const points: [number, number][] = [[course!.start.x, course!.start.y]];
  if (kind === "jump") {
    const jump = course as JumpCourse;
    points.push([jump.ramp.a[0], jump.ramp.a[1]]);
    points.push(...jump.targets.map((t) => [t.x, t.y] as [number, number]));
  } else {
    for (const gate of (course as DriftCourse | TrialCourse).gates) {
      points.push([gate.x, gate.y]);
    }
  }
  return points;
}

describe("les défis de chaque zone, sur les données de l'île", () => {
  let ground: CourseGround;
  let island: Island;

  beforeAll(async () => {
    ({ ground, island } = await realIsland());
  }, 120_000);

  it("donne un drift, un saut et un contre-la-montre à chaque zone", () => {
    for (const region of CARNET_REGIONS) {
      const courses = COURSES[region.id];
      expect(courses?.drift, region.id).toBeTruthy();
      expect(courses?.jump, region.id).toBeTruthy();
      // (le littoral aussi depuis l'étape 2 : vers la Pointe aux Mouettes)
      expect(courses?.trial, region.id).toBeTruthy();
    }
  });

  it("pose drifts et sauts dans un biome de leur zone, contre-la-montre d'une minute ou plus", () => {
    for (const region of CARNET_REGIONS) {
      const biomes = zoneBiomes(region.id);
      const courses = COURSES[region.id] ?? {};
      for (const kind of ["drift", "jump"] as const) {
        const start = courses[kind]?.start;
        if (start) {
          const biome = island.biomeAt(start.x, start.y)?.id ?? "";
          expect(biomes, `${region.id} ${kind} : ${biome}`).toContain(biome);
        }
      }
      expect(courses.trial?.length ?? 0, region.id).toBeLessThanOrEqual(10_000);
      expect(courses.trial?.length ?? 7e3, region.id).toBeGreaterThan(6500);
    }
  });

  for (const region of CARNET_REGIONS) {
    it(`pose les défis de « ${region.name} » sur un terrain praticable`, () => {
      const courses = COURSES[region.id as CarnetRegionId] ?? {};
      for (const kind of ["trial", "drift", "jump"] as const) {
        const course = courses[kind];
        if (course) {
          expect(
            courseFaults(ground, kind, course),
            `${region.id} ${kind}`
          ).toEqual([]);
        }
      }
    });
  }

  it("ne pose pas deux parcours de drift ou de saut l'un sur l'autre", () => {
    const all: { id: string; points: [number, number][] }[] = [];
    for (const [region, courses] of Object.entries(COURSES)) {
      for (const kind of ["drift", "jump"] as const) {
        const course = courses?.[kind];
        if (course) {
          all.push({ id: `${region} ${kind}`, points: pointsOf(kind, course) });
        }
      }
    }
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        let near = Infinity;
        for (const [ax, ay] of all[i].points) {
          for (const [bx, by] of all[j].points) {
            near = Math.min(near, Math.hypot(ax - bx, ay - by));
          }
        }
        expect(near, `${all[i].id} / ${all[j].id}`).toBeGreaterThan(150);
      }
    }
  });
});

describe("les défis thématiques de chaque zone, sur les données de l'île", () => {
  let ground: CourseGround;
  let island: Island;

  beforeAll(async () => {
    ({ ground, island } = await realIsland());
  }, 120_000);

  it("pose chaque défi du tableau des zones, un relais dans chaque zone", () => {
    for (const region of CARNET_REGIONS) {
      const zone = THEME_COURSES[region.id];
      expect(zone?.relay, `${region.id} relais`).toBeTruthy();
      for (const entry of THEME_TABLE[region.id] ?? []) {
        expect(
          zone?.themes.find((t) => t.family === entry.family),
          `${region.id} ${entry.family}`
        ).toBeTruthy();
      }
    }
  });

  for (const region of CARNET_REGIONS) {
    it(`pose les défis thématiques de « ${region.name} » sur un terrain praticable`, () => {
      const zone = THEME_COURSES[region.id];
      const biomes = zoneBiomes(region.id);
      for (const theme of zone?.themes ?? []) {
        expect(themeFaults(ground, theme), theme.id).toEqual([]);
        // (son départ dans un biome de la zone, ou près d'un de ses lieux)
        const biome = island.biomeAt(theme.start.x, theme.start.y)?.id ?? "";
        expect(biomes, `${theme.id} : ${biome}`).toContain(biome);
        if (theme.route) {
          // (un duel : un grand tour)
          const [least, most] =
            theme.family === "duel" ? [6500, 10_000] : [1200, 5200];
          expect(theme.route.length, theme.id).toBeLessThanOrEqual(most);
          expect(theme.route.length, theme.id).toBeGreaterThanOrEqual(least);
        }
        // (le donneur près du départ)
        expect(
          Math.hypot(theme.npc.x - theme.start.x, theme.npc.y - theme.start.y),
          theme.id
        ).toBeLessThan(160);
      }
      const relay = zone?.relay;
      if (relay) {
        expect(ground.blocked(relay.x, relay.y), `${region.id} relais`).toBe(
          false
        );
        expect(ground.wet(relay.x, relay.y), `${region.id} relais`).toBe(false);
      }
    });
  }
});
