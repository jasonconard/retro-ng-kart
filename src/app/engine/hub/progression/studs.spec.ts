import { Mesh, Scene } from "three";
import { TestBed } from "@angular/core/testing";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { Difficulty } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { RacerService } from "../../services/racer.service";
import { islandClearings } from "../boss/mushroom-glade";
import { TunnelTerrain } from "../hub-tunnels";
import { ICE_GRIP, Island } from "../island";
import { ABILITIES } from "./abilities";
import { ClimbService } from "./climb.service";
import { FrostRun, runAt } from "./climber";
import {
  FROST_RUNS,
  FROST_TABLE,
  FROST_TREASURES,
  frostTreasureAt,
} from "./frost-runs";
import { FrostRunsView, runGeometry } from "./frost-runs-view";
import { KartClimb } from "./kart-climb";
import { KartStuds } from "./kart-studs";
import { runUnder } from "./studs";

const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as {
    readFileSync(path: string): Uint8Array;
    readFileSync(path: string, encoding: string): string;
  };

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
  try {
    const island = await Island.load("src/assets/hub/island1/");
    for (const { points } of FROST_RUNS) {
      await island.ensureAround(points[0][0], points[0][1], 900);
    }
    return island;
  } finally {
    globalThis.fetch = original;
  }
}

describe("les pneus à crampons", () => {
  let island: Island;
  let terrain: TunnelTerrain;
  let service: RacerService;
  let driver: Driver;
  let studs: KartStuds;

  beforeAll(async () => {
    island = await realIsland();
    const fs = await nodeFs();
    const data = JSON.parse(
      fs.readFileSync("src/assets/json/gamedata.json", "utf8")
    ) as { drivers: DriverJson[] };
    driver = Driver.fromJson(data.drivers[0]);
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: { playSound: () => undefined, stopSound: () => undefined },
        },
      ],
    });
    service = TestBed.inject(RacerService);
    studs = new KartStuds();
    terrain = new TunnelTerrain(island);
    const climb = new KartClimb();
    terrain.crags = climb.crags;
    terrain.frozen = studs.frozen;
    service.terrain = terrain;
    service.obstacle = (racer, x, y) => climb.into(racer, x, y);
  });

  afterEach(() => {
    service.terrain = null;
    service.obstacle = null;
  });

  /** Lancé du pied de la langue vers le haut ; rend ce qui s'est passé */
  function climbRun(run: FrostRun, may: boolean, cc: Difficulty, seconds = 24) {
    const foot = studs.foot(run.id)!;
    const kart: Racer = gridRacer(
      [],
      cc,
      driver,
      { x: foot.x, y: foot.y },
      foot.way,
      {}
    );
    service.resetHeight(kart);
    const top = run.points.at(-1)!;
    let events = "";
    let highest = 0;
    let target = 0;
    let arrived = false;
    for (let k = 0; k < 60 * seconds && !arrived; k++) {
      while (
        target < run.points.length - 1 &&
        Math.hypot(
          run.points[target][0] - kart.x,
          run.points[target][1] - kart.y
        ) < 24
      ) {
        target++;
      }
      const goal = run.points[target];
      const want =
        (Math.atan2(goal[0] - kart.x, goal[1] - kart.y) * 180) / Math.PI;
      const turn = ((((want - kart.rotation) % 360) + 540) % 360) - 180;
      const event = studs.tick(
        kart,
        may,
        (x, y) => terrain.icyAt(x, y),
        (dx, dy) => service.push(kart, dx, dy)
      );
      events += event ? event + " " : "";
      service.move(kart, MoveAction.go_forward);
      service.rotate(
        kart,
        turn > 4
          ? RotateDirection.left
          : turn < -4
            ? RotateDirection.right
            : RotateDirection.front
      );
      service.updateHeight(kart);
      const on = runAt(run, kart.x, kart.y);
      if (on) {
        highest = Math.max(
          highest,
          (on.z - run.points[0][2]) / (top[2] - run.points[0][2])
        );
      }
      arrived = Math.hypot(top[0] - kart.x, top[1] - kart.y) < 20;
    }
    return { arrived, events, highest, kart };
  }

  it("la capacité : celle du Colosse de givre, comme les autres", () => {
    expect(ABILITIES.find((one) => one.id === "crampons")?.from).toEqual({
      kind: "boss",
      region: "la toundra",
      boss: "colosse",
    });
  });

  for (const run of FROST_RUNS) {
    for (const cc of [Difficulty.cc50, Difficulty.cc100, Difficulty.cc200]) {
      it(`${run.name} : montée avec les crampons, jamais sans (${cc})`, () => {
        const shod = climbRun(run, true, cc);
        expect(shod.arrived).toBe(true);
        expect(shod.events).toContain("grip");
        const bare = climbRun(run, false, cc);
        expect(bare.arrived).toBe(false);
        expect(bare.events.match(/refused/g)?.length ?? 0).toBeGreaterThan(0);
        // (prévenu une fois par essai, pas à chaque pas)
        expect(bare.events.length).toBeLessThan(200);
      });
    }

    it(`${run.name} : sans gaz ni crampons, il est rendu en bas, jamais coincé`, () => {
      const [x, y] = run.points[run.points.length >> 1];
      const kart = gridRacer([], Difficulty.cc200, driver, { x, y }, 0, {});
      service.resetHeight(kart);
      let left = false;
      for (let k = 0; k < 60 * 20 && !left; k++) {
        studs.tick(
          kart,
          false,
          (px, py) => terrain.icyAt(px, py),
          (dx, dy) => service.push(kart, dx, dy)
        );
        service.move(kart, MoveAction.no_move);
        service.updateHeight(kart);
        left = runUnder(kart.x, kart.y) === null;
      }
      expect(left).toBe(true);
    });

    it(`${run.name} : ses bouts posés sur l'île, le reste jamais dessous, une vraie pente`, () => {
      const [first] = run.points;
      const last = run.points.at(-1)!;
      expect(
        Math.abs(first[2] - island.heightAt(first[0], first[1]))
      ).toBeLessThan(6);
      if (!run.id.startsWith("table-")) {
        expect(
          Math.abs(last[2] - island.heightAt(last[0], last[1]))
        ).toBeLessThan(6);
      }
      for (const [x, y, z] of run.points) {
        expect(z).toBeGreaterThan(island.heightAt(x, y) - 0.5);
        expect(island.isWater(x, y)).toBe(false);
      }
      const steep = Math.max(
        ...run.points
          .slice(1)
          .map(
            ([x, y, z], k) =>
              (z - run.points[k][2]) /
              Math.hypot(x - run.points[k][0], y - run.points[k][1])
          )
      );
      expect(steep).toBeGreaterThan(0.45);
      expect(steep).toBeLessThan(0.75);
    });
  }

  it("la glace ne fait plus rien au kart ferré ; elle glisse pour les autres", () => {
    const [x, y] = FROST_RUNS[0].points[3];
    const kart = gridRacer([], Difficulty.cc200, driver, { x, y }, 0, {});
    expect(terrain.gripAt(x, y)).toBe(ICE_GRIP);
    expect(service.getGrip(kart)).toBeLessThan(0.5);
    kart.studs = true;
    expect(service.getGrip(kart)).toBe(1);
  });

  it("en course : prêtés à tous, ou à personne", () => {
    const [x, y] = FROST_RUNS[0].points[3];
    const racers = [0, 1].map(() =>
      gridRacer([], Difficulty.cc200, driver, { x, y }, 0, {})
    );
    const icy = () => true;
    studs.race({ racers }, new Set(["crampons"]), icy);
    expect(racers.every((one) => one.studs)).toBe(true);
    studs.race({ racers }, new Set(), icy);
    expect(racers.some((one) => one.studs)).toBe(false);
  });

  it("le coffre : en haut de la table de givre seulement, une fois", () => {
    const [chest] = FROST_TREASURES;
    expect(
      Math.hypot(chest.x - FROST_TABLE.x, chest.y - FROST_TABLE.y)
    ).toBeLessThan(FROST_TABLE.r - 8);
    expect(frostTreasureAt(chest.x, chest.y, chest.z)).toBe(chest);
    expect(frostTreasureAt(chest.x, chest.y, chest.z - 60)).toBeNull();
    const finds = TestBed.inject(ClimbService);
    finds.reset();
    expect(finds.claim(chest.id)).toBe(true);
    expect(finds.claim(chest.id)).toBe(false);
    finds.reset();
  });

  it("rien ne pousse dessous ; dessinées sans excès, tout rendu à la fin", () => {
    const spots = islandClearings("island1");
    for (const { points } of FROST_RUNS) {
      for (const [x, y] of points) {
        expect(
          spots.some((one) => Math.hypot(one.x - x, one.y - y) < one.r - 20)
        ).toBe(true);
      }
    }
    for (const run of FROST_RUNS) {
      const near = runGeometry(run, [0, 0, 0]).attributes["position"].count / 3;
      const far =
        runGeometry(run, [0, 0, 0], true).attributes["position"].count / 3;
      expect(near).toBeLessThan(700);
      expect(far).toBeLessThan(near);
    }
    const [scene, away] = [new Scene(), new Scene()];
    const view = new FrostRunsView(scene, away, 2000, () => true);
    view.render(0.016, 17_900, 5480);
    const shown = scene.children.filter((one) => one.visible);
    expect(shown.length).toBeGreaterThan(0);
    expect((away.children[0] as Mesh).visible).toBe(false);
    view.dispose();
    expect(scene.children.length + away.children.length).toBe(0);
  });
});
