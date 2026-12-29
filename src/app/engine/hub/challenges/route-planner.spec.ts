import { HARD_TIMES, REFERENCE_TIMES } from "./challenge-times.data";
import { Island } from "../island";
import { TunnelTerrain, tunnelFloor, tunnelPoint } from "../hub-tunnels";
import { bossChallenges } from "../boss/boss-catalog";
import { CARNET_PLACES } from "../carnet/carnet-catalog";
import { CHALLENGES } from "./challenge-catalog";
import { START_RADIUS } from "./challenge.service";
import { SITE_CLEAR } from "./challenge-starts";
import { CourseGround } from "./course-ground";
import { freeAt } from "./course-planner";
import { challengeRamps } from "./hub-challenge-courses";
import { ARROW_LIFT, layArrow, routeArrows } from "./route-arrows";
import { ROUTE_COURSES, RouteCourse } from "./route-courses";
import {
  ROUTE_STEP,
  RoadPoint,
  resample,
  roadGraph,
  roadPath,
  routeGateStands,
  smoothPath,
  walkRoute,
} from "./route-planner";
import { RoutePath } from "./theme-rules";

describe("le plus court chemin par les routes (sur des routes de test)", () => {
  const info = {
    // (une route droite, un sentier qui en part, un autre isolé, une allée trop étroite)
    roads: [
      [
        [0, 0],
        [500, 0],
        [1000, 0],
      ],
      [
        [505, 20],
        [500, 600],
      ],
      [
        [3000, 3000],
        [3000, 3500],
      ],
      [
        [0, 10],
        [500, 600],
      ],
    ] as [number, number][][],
    roadHalves: [26, 13, 13, 5],
  };

  it("suit la route puis le sentier qui la touche, jamais tout droit", () => {
    const path = roadPath(roadGraph(info), [0, 0], [500, 600])!;
    expect(path.map(([x, y]) => [x, y])).toEqual([
      [0, 0],
      [500, 0],
      [505, 20],
      [500, 600],
    ]);
    expect(path.at(-1)![2]).toBe(13);
  });

  it("ne trouve rien entre deux réseaux qui ne se touchent pas", () => {
    expect(roadPath(roadGraph(info), [0, 0], [3000, 3500])).toBeNull();
  });

  it("arrondit le carrefour sans quitter la route, les deux bouts gardés", () => {
    const path = roadPath(roadGraph(info), [0, 0], [500, 600])!;
    const line = resample(smoothPath(path), ROUTE_STEP);
    expect(line[0].slice(0, 2)).toEqual([0, 0]);
    expect(
      Math.hypot(line.at(-1)![0] - 500, line.at(-1)![1] - 600)
    ).toBeLessThan(ROUTE_STEP);
    for (const [x, y] of line) {
      expect(offRoad(path, x, y)).toBeLessThan(26);
    }
  });
});

/** La distance d'un point à une ligne brisée (px) */
function offRoad(
  road: readonly (readonly number[])[],
  x: number,
  y: number
): number {
  let near = Infinity;
  for (let i = 1; i < road.length; i++) {
    const [ax, ay] = road[i - 1];
    const dx = road[i][0] - ax;
    const dy = road[i][1] - ay;
    const t = Math.max(
      0,
      Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))
    );
    near = Math.min(near, Math.hypot(ax + dx * t - x, ay + dy * t - y));
  }
  return near;
}

/** The island's data read from the disk (the test runs in Node), its regions there */
async function realIsland(
  around: readonly (readonly [number, number])[]
): Promise<Island> {
  const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
    readFileSync(path: string): Uint8Array;
  };
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string) => {
    try {
      return new Response(fs.readFileSync(String(url)) as unknown as BodyInit);
    } catch {
      return new Response(null, { status: 404 });
    }
  }) as typeof fetch;
  const island = await Island.load("src/assets/hub/island1/");
  for (const [x, y] of around) {
    await island.ensureAround(x, y, 400);
  }
  globalThis.fetch = original;
  // (les tremplins des défis : des sols du kart, comme dans le jeu)
  island.info.platforms = [
    ...(island.info.platforms ?? []),
    ...challengeRamps(),
  ];
  return island;
}

/** Le tunnel sous la montagne de Frost Peak, pour les flèches sous terre */
const TUNNEL = [18_091, 5714, 18_905, 5775] as const;

describe("les itinéraires, sur les données de l'île", () => {
  let island: Island;
  let terrain: TunnelTerrain;
  let ground: CourseGround;

  beforeAll(async () => {
    island = await realIsland([
      ...ROUTE_COURSES.flatMap((route) =>
        route.path.filter((_, i) => i % 8 === 0)
      ),
      [TUNNEL[0], TUNNEL[1]],
      [TUNNEL[2], TUNNEL[3]],
    ]);
    terrain = new TunnelTerrain(island);
    ground = new CourseGround(island);
  }, 120_000);

  /** Le tracé roulé, chaque flèche : ses points au-dessus de la chaussée (px) */
  function clearances(points: RouteCourse["points"]): number[] {
    const out: number[] = [];
    const m = new Float32Array(16);
    for (const arrow of routeArrows(points)) {
      layArrow(arrow, (x, y) => island.heightAt(x, y), m, 0);
      for (const f of [-0.5, 0, 0.5]) {
        for (const r of [-0.5, 0, 0.5]) {
          const x = m[12] + m[0] * r + m[4] * f;
          const y = -(m[13] + m[1] * r + m[5] * f);
          const z = m[14] + m[2] * r + m[6] * f;
          out.push(z - terrain.at(arrow.z, () => terrain.rideAt(x, y)));
        }
      }
    }
    return out;
  }

  it("va de la Bergerie des Estives au Refuge du Grand Névé, et d'autres paires de lieux", () => {
    expect(ROUTE_COURSES.length).toBeGreaterThanOrEqual(4);
    expect(ROUTE_COURSES[0].from).toBe("Bergerie des Estives");
    expect(ROUTE_COURSES[0].to).toBe("Refuge du Grand Névé");
    for (const route of ROUTE_COURSES) {
      const from = CARNET_PLACES.find((p) => p.name === route.from)!;
      const to = CARNET_PLACES.find((p) => p.name === route.to)!;
      expect(from.region, route.id).toBe(route.region);
      const gap = (p: { x: number; y: number }, q: { x: number; y: number }) =>
        Math.hypot(p.x - q.x, p.y - q.y);
      expect(gap(route.start, from.points[0]), route.id).toBeLessThan(450);
      expect(gap(route.finish, to.points[0]), route.id).toBeLessThan(250);
    }
  });

  for (const route of ROUTE_COURSES) {
    it(`« ${route.from} → ${route.to} » suit de vraies routes, sans eau, mur ni falaise`, () => {
      // (roulé de bout en bout sur le sol du kart : la même chaussée que publiée)
      const line = route.points.map(([x, y, , half]): RoadPoint => [
        x,
        y,
        half,
      ]);
      const walked = walkRoute(terrain, line);
      expect(walked.faults).toEqual([]);
      for (const [i, point] of walked.points.entries()) {
        expect(Math.abs(point[2] - route.points[i][2])).toBeLessThan(0.6);
      }
      // (chaque point sur la chaussée d'une route de l'île)
      const roads = island.info.roads.map((road, i) => ({
        road,
        half: island.info.roadHalves?.[i] ?? 26,
      }));
      for (const [x, y] of route.points) {
        expect(
          roads.some(({ road, half }) => offRoad(road, x, y) <= half * 0.8),
          `(${x}, ${y})`
        ).toBe(true);
      }
      expect(new RoutePath(route.path).length).toBeCloseTo(route.length, -1);
    });

    it(`« ${route.from} → ${route.to} » : ses portes et son départ dégagés`, () => {
      expect(route.gates.length).toBeGreaterThanOrEqual(3);
      for (const gate of [...route.gates, route.finish]) {
        const at = route.points.find(([x, y]) => x === gate.x && y === gate.y)!;
        expect(routeGateStands(ground, gate, at[3]), route.id).toBe(true);
      }
      const { x, y } = route.start;
      expect(freeAt(ground, x, y, 0.6)).toBe(true);
      // (pas déplacé hors de la route, ni confondu avec un autre défi)
      for (const site of island.info.sites) {
        if (site.kind !== "place") {
          expect(Math.hypot(site.x - x, site.y - y)).toBeGreaterThan(
            SITE_CLEAR
          );
        }
      }
      for (const other of CHALLENGES) {
        if (other.start && other.id !== route.id) {
          expect(
            Math.hypot(other.start.x - x, other.start.y - y),
            other.id
          ).toBeGreaterThan(2 * START_RADIUS);
        }
      }
    });

    it(`« ${route.from} → ${route.to} » : ses flèches posées sur la chaussée`, () => {
      const over = clearances(route.points);
      expect(Math.min(...over)).toBeGreaterThan(ARROW_LIFT * 0.5);
      expect(Math.max(...over)).toBeLessThan(ARROW_LIFT + 3);
      for (const arrow of routeArrows(route.points)) {
        const half = Math.min(
          ...route.points
            .filter(([x, y]) => Math.hypot(x - arrow.x, y - arrow.y) < 30)
            .map((p) => p[3])
        );
        expect(arrow.width).toBeLessThan(half);
      }
    });
  }

  it("pose les flèches sur le sol d'un tunnel, pas sur la montagne au-dessus", () => {
    const [ax, ay, bx, by] = TUNNEL;
    const tunnel = island.info.tunnels![0];
    const line = resample(
      [
        [ax, ay, 26],
        [bx, by, 26],
      ],
      ROUTE_STEP
    );
    const points = line.map(([x, y, half]): RouteCourse["points"][number] => {
      const p = tunnelPoint(tunnel, x, y);
      return [x, y, tunnelFloor(tunnel, p.t, p.length), half];
    });
    const middle = points[Math.floor(points.length / 2)];
    expect(island.heightAt(middle[0], middle[1])).toBeGreaterThan(
      middle[2] + 30
    );
    const m = new Float32Array(16);
    for (const arrow of routeArrows(points)) {
      layArrow(arrow, (x, y) => island.heightAt(x, y), m, 0);
      expect(m[14] - arrow.z).toBeGreaterThanOrEqual(ARROW_LIFT - 0.01);
      expect(m[14] - arrow.z).toBeLessThan(ARROW_LIFT + 9);
    }
  });

  it("n'entre pas dans les trois défis qui réveillent un boss", () => {
    for (const route of ROUTE_COURSES) {
      const base = bossChallenges(route.region);
      expect(base).toHaveLength(3);
      expect(base.some((c) => c.id === route.id)).toBe(false);
    }
  });

  it("donne des médailles atteignables, de plus en plus serrées", () => {
    for (const route of ROUTE_COURSES) {
      const { medals } = CHALLENGES.find((c) => c.id === route.id)!;
      // (l'or : sous une conduite propre sans pièces ni dérapage, à la rondeur près, mais
      // le kart par défaut le tient en se donnant du mal ; jamais plus vite que le kart)
      expect(medals[2]).toBeLessThanOrEqual(REFERENCE_TIMES[route.id] + 0.3);
      expect(medals[2]).toBeGreaterThan(HARD_TIMES[route.id]);
      expect(route.length / medals[2]).toBeLessThan(158);
      expect(medals[1]).toBeGreaterThan(medals[2]);
      expect(medals[0]).toBeGreaterThan(medals[1]);
    }
  });
});
