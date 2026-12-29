import { TestBed } from "@angular/core/testing";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { ROAM_CLASS } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { DriverService } from "../../services/driver.service";
import { RacerService } from "../../services/racer.service";
import { CARNET_PLACES } from "../carnet/carnet-catalog";
import { CHALLENGES } from "../challenges/challenge-catalog";
import { TrialProgress } from "../challenges/challenge-rules";
import { TunnelTerrain } from "../hub-tunnels";
import { Island } from "../island";
import { CLIMB_FOLK, climbNpcs } from "./climb-folk";
import { CLIMB_WALLS } from "./climb-places";
import { CLIMB_MEDALS, CLIMB_RUNS } from "./climb-run";
import { siteGeometry } from "./climb-site-models";
import {
  CLIMB_SITES,
  ClimbSite,
  climbSite,
  onMap,
  onSite,
  siteWalls,
  wayOf,
} from "./climb-sites";
import { chestSpot } from "./climb-view";
import {
  Climber,
  ClimbEvent,
  ClimbInput,
  ClimbWall,
  wallPoint,
  wallTop,
} from "./climber";
import { KartClimb } from "./kart-climb";

const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as {
    readFileSync(path: string): Uint8Array;
    readFileSync(path: string, encoding: string): string;
  };

/** La vraie île, ses régions autour des lieux (route-planner.spec.ts) */
async function realIsland(): Promise<Island> {
  const fs = await nodeFs();
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string) => {
    try {
      return new Response(fs.readFileSync(String(url)) as unknown as BodyInit);
    } catch {
      return new Response(null, { status: 404 });
    }
  }) as typeof fetch;
  const island = await Island.load("src/assets/hub/island1/");
  for (const site of CLIMB_SITES) {
    await island.ensureAround(site.x, site.y, 900);
  }
  globalThis.fetch = original;
  return island;
}

const NOTHING: ClimbInput = {
  forward: false,
  back: false,
  left: false,
  right: false,
  jump: false,
  may: true,
};
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
const luckOf = (seed: number) => {
  let s = seed;
  return () => (s = (s * 16_807) % 2_147_483_647) / 2_147_483_647;
};

/** Un chemin (repère du lieu) : des points au sol, puis la paroi à prendre */
type Way = readonly (readonly [number, number] | string)[];
const WAYS: Record<ClimbSite["id"], Way> = {
  ermitage: [
    "ermitage-1",
    [10, 40],
    [150, 62],
    [216, 150],
    [220, 278],
    "ermitage-2",
    [100, 268],
    [-20, 246],
    [-155, 238],
    "ermitage-3",
    [-155, 340],
    [-160, 420],
    [-150, 455],
    "ermitage-4",
    [-48, 455],
  ],
  jardin: ["jardin-lierre", [0, 60]],
  grotte: ["grotte-glace", [0, 60], [0, 130]],
  fresques: ["fresques-roche", [-60, 38], [100, 40]],
};

describe("les lieux à grimper", () => {
  let island: Island;
  let terrain: TunnelTerrain;
  let kart: KartClimb;
  let climber: Climber;
  let service: RacerService;
  let drivers: DriverService;
  let driver: Driver;
  let racer: Racer;
  let events: ClimbEvent[];
  let ground: (x: number, y: number) => number;

  beforeAll(async () => {
    island = await realIsland();
  }, 480_000);

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: { playSound: () => undefined, stopSound: () => undefined },
        },
      ],
    });
    service = TestBed.inject(RacerService);
    drivers = TestBed.inject(DriverService);
    const data = JSON.parse(
      (await nodeFs()).readFileSync("src/assets/json/gamedata.json", "utf8")
    ) as { drivers: DriverJson[] };
    driver = Driver.fromJson(data.drivers[0]);
    terrain = new TunnelTerrain(island);
    kart = new KartClimb();
    terrain.crags = kart.crags;
    climber = kart.climber;
    service.terrain = terrain;
    service.obstacle = (one, x, y) => kart.into(one, x, y);
    ground = (x, y) => terrain.heightAt(x, y);
    events = [];
  });
  afterEach(() => {
    service.terrain = null;
    service.obstacle = null;
  });

  function put(site: ClimbSite, x: number, y: number, turn: number) {
    const at = onMap(site, x, y);
    racer = gridRacer([], ROAM_CLASS, driver, at, wayOf(site, turn), {});
    racer.x = racer.prevX = at.x;
    racer.y = racer.prevY = at.y;
    service.resetHeight(racer);
    climber.reset();
    events = [];
  }

  /** Un pas du jeu, comme HubService */
  function step(input: ClimbInput) {
    const event = climber.tick(racer, input, ground);
    if (event) {
      events.push(event);
    }
    if (climber.on) {
      return;
    }
    if (event && event !== "refused") {
      racer.accelerationLevel = drivers.getCarMaxSpeed(racer) * climber.pace;
      return;
    }
    if (input.jump) {
      service.jump(racer);
    }
    service.move(
      racer,
      input.forward
        ? MoveAction.go_forward
        : input.back
          ? MoveAction.go_backward
          : MoveAction.no_move
    );
    service.rotate(
      racer,
      input.left
        ? RotateDirection.left
        : input.right
          ? RotateDirection.right
          : RotateDirection.front
    );
    service.updateHeight(racer);
  }

  const height = (site: ClimbSite) => racer.h - site.base;
  const wallOf = (id: string): ClimbWall =>
    CLIMB_WALLS.find((wall) => wall.id === id)!;

  /**
   * La montée d'un bon pilote : la trajectoire jouée en jeu à la manette (27,0 s en 100cc, 22 en 200cc) — large
   * avant chaque paroi, et droit dedans sans s'arrêter pour s'aligner
   */
  const TIDY: Way = [
    "ermitage-1",
    [70, 45],
    [200, 120],
    [262, 205],
    [256, 262],
    "ermitage-2",
    [70, 262],
    [-60, 215],
    [-120, 205],
    [-152, 245],
    "ermitage-3",
    [-168, 360],
    [-184, 405],
    [-168, 440],
    "ermitage-4",
    [-48, 455],
  ];

  /**
   * Un pilote qui suit le chemin d'un lieu (`tidy` : la trajectoire d'un bon pilote). `slow` : il ne regarde que tous les tant de
   * pas ; `wild` : il vise de travers d'autant (degrés, px). Rend ses pas, −1 : pas arrivé
   */
  function climbUp(
    site: ClimbSite,
    pilot: { slow: number; wild: number; luck: () => number; tidy?: boolean },
    most = 60 * 150,
    each?: () => boolean
  ): number {
    // (chronométré, il passe la ligne d'arrivée : il ne s'arrête pas devant)
    const way: Way = [
      ...(pilot.tidy ? TIDY : WAYS[site.id]),
      ...(each ? [[0, 455] as const] : []),
    ];
    let at = 0;
    let held = NOTHING;
    let error = 0;
    let backing = 0;
    let stuck = { x: racer.x, y: racer.y, k: 0 };
    for (let k = 0; k < most; k++) {
      const goal = way[at] as Way[number] | undefined;
      if (goal === undefined) {
        return k;
      }
      const here = onSite(site, racer.x, racer.y);
      const spot = typeof goal === "string" ? null : goal;
      const wall = typeof goal === "string" ? wallOf(goal) : null;
      if (wall) {
        if (racer.h >= wallTop(wall) - 1 && !climber.on) {
          at++;
          continue;
        }
      } else if (spot && Math.hypot(here.x - spot[0], here.y - spot[1]) < 26) {
        at++;
        continue;
      }
      // (tombé d'un replat : il reprend le chemin à la paroi d'en dessous)
      if (!climber.on && !racer.airborne) {
        const back = way.findIndex(
          (one) =>
            typeof one === "string" && racer.h < wallTop(wallOf(one)) - 20
        );
        if (back !== -1 && back < at) {
          // (depuis le pied, ou depuis le début de son replat)
          at = back;
          while (at > 0 && typeof way[at - 1] !== "string") {
            at--;
          }
          continue;
        }
      }
      if (k % pilot.slow === 0) {
        error = (pilot.luck() - 0.5) * 2 * pilot.wild;
        let left: number;
        // (loin de quoi : le rayon du virage qu'il lui reste à faire)
        let far = 60;
        if (climber.climb) {
          const { u, dir } = climber.climb;
          left = Math.max(-30, Math.min(30, -u * 2)) + error - dir;
        } else if (wall && pilot.tidy) {
          const { u } = wallPoint(wall, racer.x, racer.y);
          const turn = Math.max(-25, Math.min(25, u * 1.2));
          left = wrap(wall.way - turn - racer.rotation);
        } else {
          let target: { x: number; y: number };
          if (wall) {
            const { d, u } = wallPoint(wall, racer.x, racer.y);
            // (devant la paroi : d'abord bien en face, à 45 px, puis dedans)
            const lined = Math.abs(u) < wall.width / 2 - 8 && d < 0;
            const a = (wall.way * Math.PI) / 180;
            const off = lined ? 6 : -45;
            target = {
              x: wall.x + Math.sin(a) * off,
              y: wall.y + Math.cos(a) * off,
            };
          } else {
            target = onMap(site, spot![0], spot![1]);
          }
          const aim =
            (Math.atan2(target.x - racer.x, target.y - racer.y) * 180) /
            Math.PI;
          left = wrap(aim + error - racer.rotation);
          far = Math.hypot(target.x - racer.x, target.y - racer.y);
        }
        // (en 200cc il lève le pied avant un virage serré, et freine s'il va trop vite)
        const bend =
          0.035 *
          (far /
            (2 * Math.max(0.05, Math.sin((Math.abs(left) * Math.PI) / 180))));
        const allowed = Math.max(0.55, (bend * 0.5) / (1 + bend / 12));
        held = {
          ...NOTHING,
          forward:
            climber.on || (Math.abs(left) < 75 && racer.speed <= allowed),
          back: !climber.on && !racer.airborne && racer.speed > allowed * 1.2,
          left: left > 4,
          right: left < -4,
        };
        if (Math.abs(left) >= 75) {
          held.forward = Math.abs(racer.speed) < 0.5;
        }
      }
      // (bloqué une seconde et demie : il recule un peu)
      if (k - stuck.k > 90) {
        if (
          !climber.on &&
          Math.hypot(racer.x - stuck.x, racer.y - stuck.y) < 5
        ) {
          backing = 45;
        }
        stuck = { x: racer.x, y: racer.y, k };
      }
      step(
        backing-- > 0 && !climber.on
          ? { ...NOTHING, back: true, left: held.right, right: held.left }
          : held
      );
      if (each?.()) {
        return k;
      }
    }
    return -1;
  }

  // ---- Les faces frôlées ----

  it("une face frôlée : longée, jamais dessus d'un coup, avec ou sans griffes", () => {
    const luck = luckOf(77);
    for (const site of CLIMB_SITES) {
      const { points } = site.massifs[0];
      const middle = points.reduce(
        (sum, [x, y]) => [
          sum[0] + x / points.length,
          sum[1] + y / points.length,
        ],
        [0, 0]
      );
      for (const [k, [x0, y0]] of points.entries()) {
        const [x1, y1] = points[(k + 1) % points.length];
        for (const slant of [0, 4, 10]) {
          // (à 6 px de la face, presque parallèle à elle, tourné un peu vers elle)
          const [mx, my] = [(x0 * 3 + x1) / 4, (y0 * 3 + y1) / 4];
          const long = Math.hypot(x1 - x0, y1 - y0);
          let [nx, ny] = [(y1 - y0) / long, (x0 - x1) / long];
          if ((mx - middle[0]) * nx + (my - middle[1]) * ny < 0) {
            [nx, ny] = [-nx, -ny];
          }
          put(site, mx + nx * 6, my + ny * 6, 0);
          if (kart.crags.at(racer.x, racer.y) > racer.h + 8) {
            continue;
          }
          const a = onMap(site, x0, y0);
          const b = onMap(site, x1, y1);
          const along = (Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI;
          const inward = onMap(site, middle[0], middle[1]);
          const toward =
            (Math.atan2(inward.x - racer.x, inward.y - racer.y) * 180) /
            Math.PI;
          racer.rotation = along + Math.sign(wrap(toward - along)) * slant;
          let { h } = racer;
          for (let t = 0; t < 240; t++) {
            step({
              ...NOTHING,
              forward: true,
              jump: luck() < 0.02,
              may: false,
            });
            expect(
              racer.h - h,
              `${site.id} face ${k} biais ${slant}`
            ).toBeLessThan(25);
            ({ h } = racer);
          }
        }
      }
    }
  });

  // ---- Les données ----

  it("tiennent debout : contours convexes, parois au ras d'un rocher, tout dans son cercle", () => {
    expect(CLIMB_SITES.length).toBe(4);
    expect(new Set(CLIMB_WALLS.map((one) => one.look))).toEqual(
      new Set(["lierre", "roche", "glace"])
    );
    for (const site of CLIMB_SITES) {
      for (const { points } of site.massifs) {
        const turns = points.map((p, k) => {
          const q = points[(k + 1) % points.length];
          const r = points[(k + 2) % points.length];
          return (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]);
        });
        const convex = turns.every((t) => t > 0) || turns.every((t) => t < 0);
        expect(convex, site.id + JSON.stringify(points)).toBe(true);
        for (const [x, y] of points) {
          expect(
            Math.hypot(x - site.middle[0], y - site.middle[1])
          ).toBeLessThan(site.reach);
        }
      }
      for (const wall of siteWalls(site)) {
        // (derrière elle, son replat ; devant, celui d'en dessous ou le sol)
        const a = (wall.way * Math.PI) / 180;
        for (const u of [-0.45, 0, 0.45]) {
          const at = (d: number) => {
            const x = wall.x + Math.sin(a) * d + Math.cos(a) * u * wall.width;
            const y = wall.y + Math.cos(a) * d - Math.sin(a) * u * wall.width;
            return ground(x, y);
          };
          expect(at(6), wall.id).toBe(wallTop(wall));
          expect(at(30), wall.id).toBe(wallTop(wall));
          expect(Math.abs(at(-10) - wall.base), wall.id).toBeLessThan(9);
          expect(Math.abs(at(-40) - wall.base), wall.id).toBeLessThan(16);
        }
      }
      expect(CARNET_PLACES.some((one) => one.id === site.place)).toBe(true);
    }
  });

  it("ne sont sur rien d'autre : route, eau, course, défi, personnage", () => {
    const info = island.info;
    for (const site of CLIMB_SITES) {
      const middle = onMap(site, ...site.middle);
      const away = (x: number, y: number) =>
        Math.hypot(x - middle.x, y - middle.y) - site.reach;
      for (const road of info.roads) {
        for (const [x, y] of road) {
          expect(away(x, y)).toBeGreaterThan(60);
        }
      }
      for (const challenge of CHALLENGES) {
        if (CLIMB_RUNS.some((run) => run.id === challenge.id)) {
          continue;
        }
        const { start, finish, trial } = challenge;
        for (const one of [start, finish, ...(trial?.gates ?? [])]) {
          if (one) {
            expect(away(one.x, one.y), challenge.id).toBeGreaterThan(40);
          }
        }
      }
      for (const npc of info.npcs ?? []) {
        expect(away(npc.x, npc.y), npc.id).toBeGreaterThan(0);
      }
      for (const { points } of site.massifs) {
        for (const [x, y] of points) {
          const at = onMap(site, x, y);
          expect(island.isWater(at.x, at.y), site.id).toBe(false);
        }
      }
    }
  });

  it("aucune paroi ni son rocher sur une route ou un sentier", () => {
    const { roads, roadHalves } = island.info;
    for (const wall of CLIMB_WALLS) {
      const a = (wall.way * Math.PI) / 180;
      let least = Infinity;
      for (const [k, road] of roads.entries()) {
        for (let n = 1; n < road.length; n++) {
          const [x0, y0] = road[n - 1];
          const [x1, y1] = road[n];
          for (let t = 0; t <= 1; t += 0.125) {
            const x = x0 + (x1 - x0) * t - wall.x;
            const y = y0 + (y1 - y0) * t - wall.y;
            const deep = x * Math.sin(a) + y * Math.cos(a);
            const side = x * Math.cos(a) - y * Math.sin(a);
            // (le rocher, et 40 px libres devant la bande)
            const out = Math.hypot(
              Math.max(0, -40 - deep, deep - wall.depth),
              Math.max(0, Math.abs(side) - wall.rock / 2)
            );
            least = Math.min(least, out - (roadHalves?.[k] ?? 0));
          }
        }
      }
      expect(least, wall.id).toBeGreaterThan(20);
    }
  });

  it("dominent le relief autour d'eux : ni pente ni saut n'y mène", () => {
    for (const site of CLIMB_SITES) {
      const first = site.massifs[0];
      let most = -Infinity;
      for (const [k, a] of first.points.entries()) {
        const b = first.points[(k + 1) % first.points.length];
        const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
        // (vers le dehors, dans quelque sens que tourne le contour)
        const side =
          (site.middle[0] - a[0]) * (b[1] - a[1]) -
            (site.middle[1] - a[1]) * (b[0] - a[0]) >
          0
            ? -1
            : 1;
        const [nx, ny] = [
          (side * (b[1] - a[1])) / long,
          (-side * (b[0] - a[0])) / long,
        ];
        for (let t = 0; t <= 1; t += 0.1) {
          for (const out of [3, 20, 45, 80, 120]) {
            const at = onMap(
              site,
              a[0] + (b[0] - a[0]) * t + nx * out,
              a[1] + (b[1] - a[1]) * t + ny * out
            );
            most = Math.max(most, island.heightAt(at.x, at.y) - site.base);
          }
        }
      }
      expect(first.top - most, site.id).toBeGreaterThan(45);
    }
  });

  // ---- La conduite ----

  it("s'atteignent en grimpant, d'une conduite propre", () => {
    for (const site of CLIMB_SITES) {
      put(site, site.walls[0].x, -88, 0);
      const ticks = climbUp(site, { slow: 1, wild: 0, luck: luckOf(3) });
      expect(ticks, site.id).toBeGreaterThan(0);
      expect(height(site), site.id).toBe(site.summit.z);
      expect(events.filter((one) => one === "fall")).toEqual([]);
      expect(events.filter((one) => one === "top").length).toBe(
        site.walls.length
      );
    }
  });

  it("s'atteignent par un joueur moyen, qui réagit tard et vise de travers", () => {
    for (const site of CLIMB_SITES) {
      let done = 0;
      let falls = 0;
      let slowest = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const luck = luckOf(seed * 7919);
        put(site, site.walls[0].x + (luck() - 0.5) * 50, -88, 0);
        const ticks = climbUp(site, { slow: 14, wild: 24, luck });
        if (ticks > 0) {
          done++;
          slowest = Math.max(slowest, ticks);
        }
        falls += events.filter((one) => one === "fall").length;
      }
      console.log(site.id, done, "/ 20,", falls, "chutes,", slowest / 60);
      expect(done, site.id).toBe(20);
    }
  });

  it("restent fermés sans les griffes, par tous les côtés, à fond et en sautant", () => {
    for (const site of CLIMB_SITES) {
      const [mx, my] = site.middle;
      let most = -Infinity;
      for (let k = 0; k < 48; k++) {
        const a = (k / 48) * Math.PI * 2;
        for (const from of [90, 200]) {
          const r = site.reach + from;
          put(
            site,
            mx + Math.sin(a) * r,
            my + Math.cos(a) * r,
            // (vers le milieu : `turn` tourne vers la gauche, −x)
            (Math.atan2(Math.sin(a), -Math.cos(a)) * 180) / Math.PI
          );
          if (racer.h > site.base + site.walls[0].height - 20) {
            continue;
          }
          for (let i = 0; i < 700; i++) {
            step({
              ...NOTHING,
              may: false,
              forward: true,
              jump: i % 40 === 0,
              left: i > 400 && i % 90 < 30,
            });
            // (à côté du rocher ou dessus : la montagne d'en face ne compte pas)
            const at = onSite(site, racer.x, racer.y);
            if (Math.hypot(at.x - mx, at.y - my) < site.reach) {
              most = Math.max(most, height(site));
            }
          }
        }
      }
      console.log(site.id, "au plus haut sans griffes", most);
      expect(most, site.id).toBeLessThan(site.massifs[0].top - 20);
    }
  }, 240_000);

  it("laissent redescendre sans les griffes, d'où qu'on soit en haut", () => {
    for (const site of CLIMB_SITES) {
      const luck = luckOf(77);
      for (let k = 0; k < 30; k++) {
        // (posé n'importe où sur un replat, dans n'importe quel sens)
        const level = site.walls[k % site.walls.length];
        const top = level.from + level.height;
        do {
          const [x, y] = site.middle;
          put(
            site,
            x + (luck() - 0.5) * 2 * site.reach,
            y + (luck() - 0.5) * 2 * site.reach,
            luck() * 360
          );
        } while (height(site) !== top);
        // (il vise le pied de la première paroi, et recule quand il bute)
        const foot = onMap(site, site.walls[0].x, -120);
        const door = onMap(site, 0, 70);
        let ticks = 0;
        let backing = 0;
        let last = { x: racer.x, y: racer.y };
        const from = onSite(site, racer.x, racer.y);
        while (ticks < 60 * 60 && !(height(site) < 60 && !racer.airborne)) {
          // (dans la grotte : sa porte d'abord)
          const here = onSite(site, racer.x, racer.y);
          const inCave =
            site.id === "grotte" && here.y > 74 && Math.abs(here.x) < 62;
          const goal = inCave ? door : foot;
          const aim =
            (Math.atan2(goal.x - racer.x, goal.y - racer.y) * 180) / Math.PI;
          const left = wrap(aim - racer.rotation);
          if (ticks % 60 === 59) {
            if (Math.hypot(racer.x - last.x, racer.y - last.y) < 6) {
              backing = 50 + Math.floor(luck() * 40);
            }
            last = { x: racer.x, y: racer.y };
          }
          const back = backing-- > 0;
          step({
            ...NOTHING,
            may: false,
            forward: !back,
            back,
            left: left > 4 !== back,
            right: left < -4 !== back,
          });
          ticks++;
        }
        expect(
          ticks,
          `${site.id} ${k} ${from.x.toFixed(0)} ${from.y.toFixed(0)}`
        ).toBeLessThan(60 * 60);
      }
    }
  }, 240_000);

  it("ne coincent jamais un kart, quoi qu'on fasse, et une chute ne coûte rien", () => {
    const site = climbSite("ermitage");
    const luck = luckOf(11);
    for (let trial = 0; trial < 40; trial++) {
      const wall = site.walls[trial % 4];
      const a = (wall.turn * Math.PI) / 180;
      put(
        site,
        wall.x + Math.sin(a) * 55,
        wall.y - Math.cos(a) * 55,
        wall.turn
      );
      for (let k = 0; k < 40; k++) {
        const input = {
          ...NOTHING,
          forward: luck() < 0.75,
          back: luck() < 0.15,
          left: luck() < 0.3,
          right: luck() < 0.3,
          jump: luck() < 0.05,
        };
        for (let i = 0; i < 15; i++) {
          step({ ...input, jump: input.jump && i === 0 });
          expect(Number.isFinite(racer.x + racer.y + racer.h)).toBe(true);
        }
      }
      for (let i = 0; i < 700; i++) {
        step(NOTHING);
      }
      expect(climber.on).toBe(false);
      expect(racer.airborne).toBe(false);
      const from = { x: racer.x, y: racer.y };
      let best = 0;
      for (const way of ["back", "forward"] as const) {
        for (let i = 0; i < 120; i++) {
          step({ ...NOTHING, [way]: true });
          best = Math.max(best, Math.hypot(racer.x - from.x, racer.y - from.y));
        }
      }
      expect(best, `essai ${trial}`).toBeGreaterThan(12);
    }
  });

  // ---- Ce qu'on y trouve ----

  it("gardent leurs trésors et leurs habitants sur leurs replats, à portée de roues", () => {
    for (const site of CLIMB_SITES) {
      for (const wall of siteWalls(site)) {
        if (!wall.treasure) {
          continue;
        }
        const at = chestSpot(wall);
        expect(ground(at.x, at.y), wall.id).toBe(wallTop(wall));
      }
      expect(siteWalls(site).some((wall) => wall.treasure)).toBe(true);
    }
    expect(CLIMB_FOLK.length).toBe(5);
    for (const npc of climbNpcs()) {
      const site = climbSite(CLIMB_FOLK.find((one) => one.id === npc.id)!.site);
      const levels = site.walls.map((one) => site.base + one.from + one.height);
      expect(levels, npc.id).toContain(ground(npc.x, npc.y));
      expect(npc.lines.length).toBe(npc.linesEn!.length);
    }
  });

  it("tiennent le budget de triangles, de près et de loin", () => {
    for (const { id } of CLIMB_SITES) {
      const count = (far: boolean) =>
        siteGeometry(id, far).getAttribute("position").count / 3;
      expect(count(false), id).toBeLessThan(9000);
      expect(count(true), id).toBeLessThan(2600);
    }
  });

  // ---- L'ascension chronométrée ----

  it("l'ascension : toutes ses portes en chemin, des médailles à la mesure", () => {
    const run = CLIMB_RUNS[0];
    const site = climbSite("ermitage");
    const ride = (pilot: {
      slow: number;
      wild: number;
      luck: () => number;
      tidy?: boolean;
    }) => {
      put(site, 0, -88, 0);
      const progress = new TrialProgress(run);
      let end = false;
      const ticks = climbUp(site, pilot, 60 * 150, () => {
        end ||= progress.step(racer.x, racer.y) === "finish";
        return end;
      });
      expect(end).toBe(true);
      return ticks / 60;
    };
    const clean = ride({ slow: 1, wild: 0, luck: luckOf(1), tidy: true });
    const plain = Array.from({ length: 12 }, (_, k) =>
      ride({ slow: 14, wild: 24, luck: luckOf(k * 101 + 9) })
    ).sort((a, b) => a - b);
    expect(Math.abs(clean - run.time)).toBeLessThan(2);
    // (l'or se mérite : pas pour un pilote distrait)
    expect(plain[0]).toBeGreaterThan(run.time * CLIMB_MEDALS[2]);
    expect(plain[8]).toBeLessThan(run.time * CLIMB_MEDALS[0]);
    expect(CLIMB_MEDALS[2]).toBeGreaterThan(1.05);
  });
});
