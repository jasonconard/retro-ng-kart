import { beforeAll, describe, expect, it } from "vitest";
import { CARNET_PLACES } from "../carnet/carnet-catalog";
import { LAND as AIRPORT } from "../airport/airport-layout";
import {
  FLAT as BALLOONS_FLAT,
  MID as BALLOONS,
} from "../balloons/balloons-layout";
import { EDGE as BAYOU_EDGE, MID as BAYOU } from "../bayou/bayou-layout";
import { inGolf } from "../golf/golf-layout";
import {
  FLAT as CRATER_FLAT,
  MID as CRATER,
} from "../meteorite/meteorite-layout";
import {
  BACK as STADIUM_BACK,
  MID as STADIUM,
} from "../stadium/stadium-layout";
import { decodeBossArenas } from "../boss/boss-catalog";
import { Island } from "../island";
import { LowPolyBuilder } from "../../world/lowpoly";
import { type Challenge, CHALLENGES } from "./challenge-catalog";
import { rotationOf } from "./challenge-courses";
import { drawSign } from "./challenge-sign";
import { duringRun } from "./course-treats";
import { CHALLENGE_SIGNS } from "./challenge-signs.data";
import { REFERENCE_TIMES } from "./challenge-times.data";
import { CourseGround, closedRaceBoxes, featureBoxes } from "./course-ground";
import type { CragGround } from "../progression/climber";
import { auditChallenge } from "./testing/challenge-audit";
import { type TakenSpot, takenSpots } from "./testing/challenge-spots";
import { gameCrags } from "./testing/game-crags";

/** Les défis qui partent d'un point de l'île (pas l'ascension : climb-sites.spec.ts) */
const STARTED = CHALLENGES.filter((c) => c.start && c.kind !== "climb");
const round =
  (mid: { x: number; y: number }, r: number) => (x: number, y: number) =>
    Math.hypot(x - mid.x, y - mid.y) < r;
const routeOf = (c: Challenge) => c.trial ?? c.theme?.course.route ?? null;

async function realGround(): Promise<{
  ground: CourseGround;
  spots: TakenSpot[];
  crags: CragGround;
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
  for (const { start } of STARTED) {
    await island.ensureAround(start!.x, start!.y, 6000);
  }
  globalThis.fetch = original;
  const json = <T>(name: string) =>
    JSON.parse(fs.readFileSync(`${dir}${name}.json`, "utf8") as string) as T;
  const ground = new CourseGround(island, {
    circuits: [
      ...featureBoxes(json<Parameters<typeof featureBoxes>[0]>("features")),
      ...closedRaceBoxes(json<Parameters<typeof closedRaceBoxes>[0]>("races")),
    ],
    bosses: decodeBossArenas(island.info.bosses),
    spots: ((island.info.hintSteles ?? []) as { x: number; y: number }[]).map(
      (s) => [s.x, s.y, 90] as const
    ),
  });
  return {
    ground,
    spots: takenSpots(json<Parameters<typeof takenSpots>[0]>("arenas")),
    crags: gameCrags(island.info, (x, y) => island.heightAt(x, y)),
  };
}

describe("la relecture des défis, sur les données de l'île", () => {
  let ground: CourseGround;
  let spots: TakenSpot[];
  let crags: CragGround;

  beforeAll(async () => {
    ({ ground, spots, crags } = await realGround());
  }, 120_000);

  for (const challenge of STARTED) {
    it(`${challenge.id} : départ, panneau, donneur, portes et objets bien placés`, () => {
      expect(auditChallenge(ground, spots, challenge)).toEqual([]);
    });
  }

  // (les rochers du jeu ne sont pas dans les données de l'île : le nid de l'aigle, les
  // tremplins des montgolfières)
  it("ne fait passer aucun tracé dans un rocher", () => {
    const hits = new Set<string>();
    for (const challenge of STARTED) {
      const path = routeOf(challenge)?.path ?? [];
      for (let i = 1; i < path.length; i++) {
        const [[ax, ay], [bx, by]] = [path[i - 1], path[i]];
        const length = Math.hypot(bx - ax, by - ay) || 1;
        for (let s = 0; s < length; s += 6) {
          for (const side of [-14, 0, 14]) {
            const x = ax + ((bx - ax) * s - (by - ay) * side) / length;
            const y = ay + ((by - ay) * s + (bx - ax) * side) / length;
            if (crags.at(x, y) > ground.heightAt(x, y) + 4) {
              hits.add(
                `${challenge.id} : ${Math.round(ax)}, ${Math.round(ay)}`
              );
            }
          }
        }
      }
    }
    expect([...hits]).toEqual([]);
  });
});

describe("la relecture des défis, sur le catalogue", () => {
  // (le chemin lui-même, pas seulement ses portes : un tour traversait le golf, un autre
  // le Camp des Montgolfières)
  it("ne fait traverser aucun lieu à un grand tour", () => {
    const places: Record<string, (x: number, y: number) => boolean> = {
      golf: (x, y) => inGolf(x, y, 0),
      "avion-cargo": (x, y) => Math.hypot(x - 26_300, y - 10_380) < 240,
      montgolfières: round(BALLOONS, BALLOONS_FLAT),
      stade: round(STADIUM, STADIUM_BACK),
      bayou: round(BAYOU, BAYOU_EDGE),
      cratère: round(CRATER, CRATER_FLAT),
      aéroport: (x, y) =>
        x > AIRPORT[0] && y > AIRPORT[1] && x < AIRPORT[2] && y < AIRPORT[3],
    };
    const crossed = new Set<string>();
    for (const challenge of STARTED.filter(({ id }) => duringRun(id))) {
      for (const [x, y] of routeOf(challenge)!.path) {
        for (const [name, holds] of Object.entries(places)) {
          if (holds(x, y)) crossed.add(`${challenge.id} : ${name}`);
        }
      }
    }
    expect([...crossed]).toEqual([]);
  });

  it("donne à chacun la durée d'une conduite propre en 200cc, de 15 à 50 s, un grand tour une minute au moins", () => {
    for (const challenge of STARTED) {
      const time = REFERENCE_TIMES[challenge.id];
      const route = routeOf(challenge);
      if (!route) continue;
      const tour = duringRun(challenge.id);
      expect(time, challenge.id).toBeGreaterThan(tour ? 60 : 15);
      expect(time, challenge.id).toBeLessThan(tour ? 82 : 50);
      // (un tracé refait sans être remesuré : une allure impossible)
      expect(route.length / time, challenge.id).toBeLessThan(165);
      expect(route.length / time, challenge.id).toBeGreaterThan(70);
      if (challenge.lower && challenge.kind !== "duel") {
        expect(challenge.medals[0], challenge.id).toBeLessThan(
          tour ? 115 : 100
        );
      }
    }
  });

  it("finit chaque tracé au lieu dont il porte le nom", () => {
    for (const challenge of STARTED) {
      const route = routeOf(challenge);
      if (!route) continue;
      for (const [name, at] of [
        [route.from, route.start],
        [route.to, route.finish],
      ] as const) {
        const place = CARNET_PLACES.find((p) => p.name === name);
        expect(place, `${challenge.id} : ${name}`).toBeTruthy();
        const d = Math.min(
          ...place!.points.map((p) => Math.hypot(p.x - at.x, p.y - at.y))
        );
        expect(d, `${challenge.id} : ${name}`).toBeLessThan(720);
      }
    }
  });

  it("n'a ni deux fois le même nom, ni deux fois le même tracé", () => {
    const names = CHALLENGES.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
    const pairs = STARTED.flatMap((c) => {
      const route = routeOf(c);
      return route ? [[route.from, route.to].sort().join(" / ")] : [];
    });
    expect(new Set(pairs).size).toBe(pairs.length);
  });

  it("tourne chaque panneau vers son départ, posé sur le sol, sans gros maillage", () => {
    for (const challenge of CHALLENGES) {
      const sign = CHALLENGE_SIGNS[challenge.id];
      if (!sign) continue;
      const b = new LowPolyBuilder(() => 0, 1);
      b.albedo = true;
      drawSign(b, challenge, sign, () => sign[2]);
      const mesh = b.mesh()!;
      const position = mesh.geometry.getAttribute("position");
      expect(position.count / 3, challenge.id).toBeLessThan(260);
      let [low, high] = [Infinity, -Infinity];
      for (let i = 0; i < position.count; i++) {
        low = Math.min(low, position.getZ(i));
        high = Math.max(high, position.getZ(i));
      }
      expect(low, challenge.id).toBeLessThanOrEqual(sign[2]);
      expect(high - sign[2], challenge.id).toBeGreaterThan(25);
      // (on le voit en face, arrêté sur le départ, le parcours devant soi)
      const start = challenge.start!;
      const toward = rotationOf(sign[0] - start.x, sign[1] - start.y);
      const turn = Math.abs(((toward - challenge.rotation + 540) % 360) - 180);
      expect(turn, `${challenge.id} : derrière le kart`).toBeLessThan(130);
    }
  });
});
