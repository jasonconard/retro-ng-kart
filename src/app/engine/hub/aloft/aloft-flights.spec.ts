import { TestBed } from "@angular/core/testing";
import { Object3D, type Scene } from "three";
import { Driver } from "../../models/driver";
import type { DriverJson } from "../../models/gameData";
import { Difficulty } from "../../models/rules";
import { AudioService } from "../../services/audio.service";
import { DriverService } from "../../services/driver.service";
import { RacerService } from "../../services/racer.service";
import { CHALLENGES } from "../challenges/challenge-catalog";
import { HubProps } from "../hub-props";
import { TunnelTerrain } from "../hub-tunnels";
import { Island } from "../island";
import { SKY_ISLETS, UPDRAFTS } from "../progression/glide-places";
import {
  type Updraft,
  draftTip,
  glideTop,
  skyIsletSurfaces,
} from "../progression/glider";
import { aloftLids, aloftPlace, aloftWall, skyIslet } from "./aloft-places";
import {
  DESCENT_COUNT,
  DESCENT_MEDALS,
  DESCENT_RINGS,
  DragonDescent,
} from "./aloft-race";
import { SkyPilot, wayTo } from "./testing/sky-pilot";

interface NodeFs {
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding?: string): string | Uint8Array;
}

/** Celui du Grand Planétaire ne mène à aucune île : il ramène sur sa terrasse */
const CAPE = "cap-planetaire";
/** Les vols, d'où vers où : les courants dans l'ordre */
const FLIGHTS = UPDRAFTS.filter(({ id }) => id !== CAPE).map((draft) => ({
  draft,
  to: skyIslet(
    draft.id === "gres-gorge"
      ? "gres-nuage"
      : draft.id === "gres-colonne"
        ? "gres-temple"
        : draft.id.replace("vers-", ""),
  ),
}));

const CLASSES = [
  Difficulty.cc50,
  Difficulty.cc100,
  Difficulty.cc150,
  Difficulty.cc200,
];

/** Où l'on se met pour décoller : au pied du courant, ou au bord de l'île d'où il part */
function foot(draft: Updraft): [number, number, number] {
  const under = SKY_ISLETS.find(
    (one) =>
      one.top === draft.base &&
      Math.hypot(one.x - draft.x, one.y - draft.y) < one.radius + draft.radius,
  );
  if (!under) {
    return [draft.x, draft.y, draft.base + 20];
  }
  const away = Math.hypot(under.x - draft.x, under.y - draft.y);
  const share = (under.radius - 24) / away;
  return [
    under.x + (draft.x - under.x) * share,
    under.y + (draft.y - under.y) * share,
    under.top + 2,
  ];
}

describe("les vols vers les îles du ciel, sur la vraie île", () => {
  let island: Island;
  let terrain: TunnelTerrain;
  let drivers: Driver[];

  // (de vrais vols, pas à pas : longs sur une machine chargée)
  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;
    vi.stubGlobal("fetch", async (url: string) => {
      const ok = fs.existsSync(url);
      return {
        ok,
        json: async () =>
          ok ? JSON.parse(fs.readFileSync(url, "utf8") as string) : [],
        arrayBuffer: async () => {
          const bytes = fs.readFileSync(url) as Uint8Array;
          return bytes.buffer.slice(
            bytes.byteOffset,
            bytes.byteOffset + bytes.byteLength,
          );
        },
      };
    });
    island = await Island.load("src/assets/hub/island1/");
    await Promise.all(
      [...SKY_ISLETS, ...UPDRAFTS].map(({ x, y }) =>
        island.ensureAround(x, y, 1500),
      ),
    );
    // (la vraie hauteur des piliers et des arbres)
    new HubProps(island, new Object3D() as Scene, 2600);
    island.info.platforms = [
      ...(island.info.platforms ?? []),
      ...skyIsletSurfaces(SKY_ISLETS),
      ...aloftLids(),
    ];
    terrain = new TunnelTerrain(island);
    terrain.perches = aloftWall;
    const data = JSON.parse(
      fs.readFileSync("src/assets/json/gamedata.json", "utf8") as string,
    ) as { drivers: DriverJson[] };
    drivers = data.drivers.map((one) => Driver.fromJson(one));
  }, 60_000);

  afterAll(() => vi.unstubAllGlobals());

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: { playSound: () => undefined, stopSound: () => undefined },
        },
      ],
    });
    TestBed.inject(RacerService).terrain = terrain;
  });

  const pilot = (driver = drivers[0], drafts: readonly Updraft[] = UPDRAFTS) =>
    new SkyPilot(
      TestBed.inject(RacerService),
      TestBed.inject(DriverService),
      terrain,
      driver,
      drafts,
    );

  /** Le pilote le moins agile, le moins rapide */
  const clumsy = () =>
    drivers.reduce((a, b) =>
      a.stats.handling + a.stats.speed <= b.stats.handling + b.stats.speed
        ? a
        : b,
    );

  it("chaque île s'atteint de son courant, même maladroit, avec de la marge", () => {
    const report: string[] = [];
    // (dans toutes les cylindrées : en 50cc on tombait avant d'arriver)
    for (const { draft, to } of FLIGHTS) {
      for (const difficulty of CLASSES) {
        for (const error of [-8, 0, 8]) {
          const driver = error ? drivers[0] : clumsy();
          const one = pilot(driver);
          one.difficulty = difficulty;
          one.error = error;
          one.put(...foot(draft), 0);
          const from = one.racer.h;
          // (il quitte le courant 14 px sous son sommet)
          const up = one.climb(draft, draft.top - 14);
          const start = one.ticks;
          const down = up && one.landOn(to);
          if (!down) {
            report.push(
              `${draft.id} ${driver.name} ${difficulty} ${error} : parti ${from.toFixed(0)}, monté ${up} (${start}), ` +
                `fini ${one.racer.x.toFixed(0)}, ${one.racer.y.toFixed(0)}, ${one.racer.h.toFixed(0)} pour ${to.top}`,
            );
          }
        }
      }
    }
    expect(report).toEqual([]);
  });

  it("le courant du cap ramène sur la terrasse du Grand Planétaire, dans toutes les cylindrées", () => {
    const draft = UPDRAFTS.find(({ id }) => id === CAPE)!;
    const to = {
      ...skyIslet("nid"),
      id: CAPE,
      x: 20_540,
      y: 1510,
      radius: 90,
      top: island.heightAt(20_540, 1510),
    };
    for (const difficulty of CLASSES) {
      const one = pilot();
      one.difficulty = difficulty;
      one.put(draft.x, draft.y, draft.base + 20, 0);
      expect(one.climb(draft, draft.top - 14), `${difficulty}`).toBe(true);
      expect(
        one.landOn(to),
        `${difficulty} : ${one.racer.x}, ${one.racer.y}, ${one.racer.h}`,
      ).toBe(true);
    }
  });

  it("un joueur qui découvre : saut gardé, il monte jusqu'en haut presque sans tourner", () => {
    const report: string[] = [];
    for (const { draft } of FLIGHTS) {
      const [x, y, h] = foot(draft);
      const isle = SKY_ISLETS.some((one) => one.top === draft.base);
      for (const [k, difficulty] of [...CLASSES, ...CLASSES].entries()) {
        const one = pilot();
        one.difficulty = difficulty;
        // (dans tous les sens ; d'une île : à peu près vers le courant)
        const way = isle ? wayTo({ x, y }, draft) + (k - 3.5) * 9 : k * 45;
        one.put(x, y, h, way);
        let high = 0;
        for (let i = 0; i < 1200 && high < draft.top - 14; i++) {
          // (un petit coup de volant de temps en temps, d'un côté ou de l'autre)
          const tap = i % 90 > 72 ? (Math.trunc(i / 90) + k) % 2 || -1 : 0;
          one.step({ held: true, gas: k >= 4, steer: tap });
          high = Math.max(high, one.racer.h);
        }
        if (high < draft.top - 14) {
          report.push(
            `${draft.id} ${difficulty} ${Math.round(way)} : ${Math.round(high)}`,
          );
        }
      }
    }
    expect(report).toEqual([]);
  });

  it("arrive au-dessus du bord avec 15 px au moins", () => {
    for (const { draft, to } of FLIGHTS) {
      const one = pilot();
      one.put(...foot(draft), 0);
      expect(one.climb(draft, draft.top - 14), draft.id).toBe(true);
      let spare = -1;
      for (let k = 0; k < 2400; k++) {
        const gas = one.glider.hovering && one.faces(to);
        one.step({ way: wayTo(one.racer, to), held: true, gas });
        if (Math.hypot(one.racer.x - to.x, one.racer.y - to.y) <= to.radius) {
          spare = one.racer.h - to.top;
          break;
        }
      }
      expect(spare, draft.id).toBeGreaterThan(15);
    }
  });

  it("rien au-dessus d'un circuit, d'une arène de boss, ni sur un défi", async () => {
    const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;
    const { circuits } = JSON.parse(
      fs.readFileSync("src/assets/hub/island1/races.json", "utf8") as string,
    ) as { circuits: { id: string; checkpoints: number[][] }[] };
    const { bosses } = JSON.parse(
      fs.readFileSync("src/assets/hub/island1/island.json", "utf8") as string,
    ) as { bosses: { id: string; x: number; y: number; radius: number }[] };
    const hits: string[] = [];
    for (const one of [...SKY_ISLETS, ...UPDRAFTS]) {
      const gap = (x: number, y: number) =>
        Math.hypot(one.x - x, one.y - y) - one.radius;
      for (const { id, checkpoints } of circuits) {
        if (
          checkpoints.some(
            ([x0, y0, x1, y1]) => gap((x0 + x1) / 2, (y0 + y1) / 2) < 100,
          )
        ) {
          hits.push(`${one.id} : circuit ${id}`);
        }
      }
      for (const boss of bosses) {
        if (gap(boss.x, boss.y) < boss.radius) {
          hits.push(`${one.id} : boss ${boss.id}`);
        }
      }
      for (const { id, start, jump, route } of CHALLENGES) {
        const points: ({ x: number; y: number } | readonly number[] | null)[] =
          [start, jump?.start ?? null, ...(route?.points ?? [])];
        // (une île du ciel passe 150 px au-dessus : seul un pied de courant gêne)
        if (
          "base" in one &&
          points.some((at) => {
            const [x, y] = at === null ? [] : "x" in at ? [at.x, at.y] : at;
            return x !== undefined && y !== undefined && gap(x, y) < 0;
          })
        ) {
          hits.push(`${one.id} : défi ${id}`);
        }
      }
    }
    expect(hits).toEqual([]);
  });

  it("sans planeur, aucune île : ni du sol, ni d'un saut, ni de l'île d'avant", () => {
    for (const islet of SKY_ISLETS) {
      // (tout ce qu'on peut rouler à 260 px à la ronde reste 40 px plus bas)
      let best = -Infinity;
      for (let r = 0; r <= islet.radius + 260; r += 20) {
        for (let a = 0; a < Math.PI * 2; a += 0.15) {
          const x = islet.x + Math.cos(a) * r;
          const y = islet.y + Math.sin(a) * r;
          best = Math.max(best, island.groundHeight(x, y));
        }
      }
      expect(islet.top - best, islet.id).toBeGreaterThan(
        islet.id === "gres-nuage" ? -20 : 40,
      );
    }
    // (au pied de chaque courant, la touche gardée ne fait que sauter)
    for (const { draft } of FLIGHTS) {
      const one = pilot();
      one.may = false;
      one.put(...foot(draft), 0);
      const from = one.racer.h;
      let high = from;
      for (let k = 0; k < 200; k++) {
        one.step({ held: true });
        high = Math.max(high, one.racer.h);
      }
      expect(high - from, draft.id).toBeLessThan(20);
    }
  });

  it("de chaque île on repart en sautant, sans voile : au sol, ou dans l'eau", () => {
    for (const islet of SKY_ISLETS) {
      const { spot } = aloftPlace(islet.id);
      for (const way of [0, 90, 180, 270]) {
        const one = pilot();
        one.may = false;
        one.put(islet.x + spot.u, islet.y + spot.v, islet.top + 20, way);
        expect(one.racer.h).toBeGreaterThanOrEqual(islet.top);
        let aside = 0;
        // (il longe ce qu'il touche : un joueur tournerait)
        for (let k = 0; k < 1500 && one.racer.h > islet.top - 20; k++) {
          if (one.racer.againstWall) {
            aside = 60;
          }
          one.step({ gas: true, way: way + (aside-- > 0 ? 80 : 0) });
        }
        for (let k = 0; k < 900 && one.racer.airborne; k++) {
          one.step({});
        }
        const at = `${islet.id} ${way}`;
        expect(one.racer.airborne, at).toBe(false);
        expect(one.racer.h, at).toBeLessThan(islet.top - 20);
      }
    }
  });

  it("du belvédère, un pilier cache le courant de la gorge : son panache dépasse", () => {
    const eye = [25_440, 19_900, island.groundHeight(25_440, 19_900) + 22];
    const draft = UPDRAFTS[0];
    /** Le plus bas point de sa colonne qu'on voit d'ici */
    let low = Infinity;
    for (let z = draft.base; z < 900 && low === Infinity; z += 5) {
      let clear = true;
      for (let k = 4; k < 196 && clear; k++) {
        const s = k / 200;
        const [x, y, h] = [draft.x, draft.y, z].map(
          (to, n) => eye[n] + (to - eye[n]) * s,
        );
        clear = Math.max(island.groundHeight(x, y), island.solidTop(x, y)) < h;
      }
      low = clear ? z : low;
    }
    expect(low).toBeGreaterThan(draft.top);
    expect(draftTip(draft) - low).toBeGreaterThan(100);
  });

  it("la Descente du Dragon : l'or pour un bon pilote, le bronze pour un distrait", () => {
    const fly = (
      error: number,
      slow: number,
      driver: Driver,
      difficulty = Difficulty.cc100,
    ) => {
      const one = pilot(driver);
      one.difficulty = difficulty;
      one.through = true;
      const race = new DragonDescent();
      one.slow = slow;
      const temple = skyIslet("gres-temple");
      one.put(temple.x - 24, temple.y, temple.top + 30, 270);
      const events: string[] = [];
      let prevH = one.racer.h;
      for (let k = 0; k < 6000; k++) {
        const ring = DESCENT_RINGS[race.next];
        const aim = { x: ring[0], y: ring[1] };
        const gap = Math.hypot(aim.x - one.racer.x, aim.y - one.racer.y);
        one.error = error * Math.sin(k / 90);
        const over = one.racer.h + 5 - ring[2];
        one.step({
          gas: true,
          held: one.racer.airborne,
          way: wayTo(one.racer, aim),
          dive: over > 4 + gap * 0.15,
        });
        const event = race.step({ ...one.racer, prevH } as never, 1 / 60);
        prevH = one.racer.h;
        if (event) {
          events.push(event);
          if (event === "end" || event === "lost") {
            break;
          }
          one.racer.accelerationLevel = Math.max(
            one.racer.accelerationLevel,
            glideTop(
              TestBed.inject(DriverService).getCarMaxSpeed(one.racer),
              one.racer.difficulty,
            ),
          );
        }
      }
      return { events, race };
    };
    const good = fly(0, 4, drivers[0]);
    const loose = fly(10, 14, drivers[0]);
    const slow = fly(6, 12, clumsy());
    expect(good.events.at(-1)).toBe("end");
    expect(good.events.filter((one) => one === "ring")).toHaveLength(
      DESCENT_COUNT - 1,
    );
    expect(good.race.time).toBeLessThan(DESCENT_MEDALS[0].time - 1.5);
    for (const run of [loose, slow]) {
      expect(run.events.at(-1)).toBe("end");
      expect(run.race.time).toBeLessThan(DESCENT_MEDALS[2].time);
    }
    // (les mêmes médailles pour toutes : en 200cc elle ne se finissait pas)
    for (const difficulty of CLASSES) {
      const run = fly(0, 4, drivers[0], difficulty);
      expect(run.events.at(-1)).toBe("end");
      expect(run.race.time).toBeLessThan(DESCENT_MEDALS[0].time - 1);
      expect(run.race.time).toBeGreaterThan(good.race.time - 1);
    }
  }, 30_000);
});
