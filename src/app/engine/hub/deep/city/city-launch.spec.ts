import { TestBed } from "@angular/core/testing";
import { Color, Fog, Object3D, PerspectiveCamera, Scene } from "three";
import { type Racer, RacerStatus } from "../../../models/racer";
import { Difficulty, RACE_RULES } from "../../../models/rules";
import { Driver } from "../../../models/driver";
import { gridRacer } from "../../../race/starting-grid";
import { AudioService } from "../../../services/audio.service";
import { RacerService } from "../../../services/racer.service";
import { HubService } from "../../hub.service";
import type { HubRace } from "../../race/hub-race";
import { DEEP_ORIGIN } from "../deep-layout";
import { DeepService } from "../deep.service";
import { HubDeep } from "../hub-deep";
import { cityDrivers } from "./city-bench";
import { CITY_RACE, CITY_SHORE, cityCourse, citySite } from "./city-course";
import { CityRace } from "./city-race";

/* La course lancée, courue, quittée par le vrai service de l'île (sans rien dessiner) */

interface Inside {
  player: Racer | null;
  running: boolean;
  scene: Scene | null;
  camera: PerspectiveCamera | null;
  island: object | null;
  terrain: object | null;
  chunks: object | null;
  props: object | null;
  races: object[];
  deep: HubDeep | null;
  race: HubRace | null;
  safe: { x: number; y: number };
  tick(now: number): void;
  renderRace(alpha: number, now: number): void;
}

const silent = new Proxy(
  {},
  { get: (_all, key) => (key === "then" ? undefined : () => undefined) }
);

describe("La Cité engloutie, lancée par l'île", () => {
  let hub: HubService;
  let inside: Inside;
  let driver: Driver;
  let deep: HubDeep;

  beforeAll(async () => {
    [driver] = await cityDrivers();
  });

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: silent }],
    });
    hub = TestBed.inject(HubService);
    inside = hub as unknown as Inside;
    const scene = new Scene();
    scene.fog = new Fog(new Color("#abcdef"), 100, 900);
    const island = new Object3D();
    scene.add(island);
    const terrain = {
      inside: -1,
      ground: () => 1,
      isWater: () => false,
      isSea: () => false,
      waterDepth: () => 0,
      heightAt: () => CITY_SHORE.h,
      rideAt: () => CITY_SHORE.h,
      attend: () => undefined,
      place: () => undefined,
    };
    inside.scene = scene;
    inside.camera = new PerspectiveCamera();
    inside.running = true;
    inside.terrain = terrain;
    TestBed.inject(RacerService).terrain = terrain as never;
    inside.island = {
      info: { id: "island1", sites: [citySite(CITY_SHORE.h)] },
      heightAt: () => CITY_SHORE.h,
      ensureAround: () => Promise.reject(new Error("rien à charger au fond")),
    };
    inside.chunks = { ready: () => true, update: () => undefined };
    inside.props = { update: () => undefined };
    inside.races = [cityCourse()];
    const player = gridRacer(
      cityCourse().checkpoints,
      Difficulty.cc200,
      driver,
      { x: CITY_SHORE.x, y: CITY_SHORE.y },
      0,
      { name: "moi", ai: null }
    );
    player.h = player.prevH = CITY_SHORE.h;
    player.design = {
      obj: new Object3D(),
      plane: new Object3D(),
      material: { color: new Color() },
    } as never;
    scene.add(player.design!.obj);
    inside.player = player;
    deep = new HubDeep(scene, TestBed.inject(DeepService), () => undefined);
    inside.deep = deep;
  });

  afterEach(() => {
    inside.running = false;
    TestBed.inject(RacerService).terrain = null;
  });

  const rules = {
    ...RACE_RULES,
    difficulty: Difficulty.cc200,
    opponents: 0,
    items: true,
  };

  it("de la plage : au fond le temps de la course, puis de retour sur la plage", async () => {
    expect(await hub.startRace(CITY_RACE, rules as never)).toBe(true);
    const player = inside.player!;
    expect(inside.race).toBeInstanceOf(CityRace);
    expect(deep.active).toBe(true);
    expect(hub.inDeep()).toBe(true);
    expect(player.x).toBeGreaterThan(DEEP_ORIGIN.x);
    expect(player.h).toBeCloseTo(cityCourse().heights!.at(-1)!);
    // Le départ, puis quelques secondes conduites toutes seules
    const race = inside.race!;
    race.selfDriven = true;
    const from = race.startTime;
    const start = { x: player.x, y: player.y };
    for (let t = 0; t < 60 * 6; t++) {
      inside.tick(from + (t * 1000) / 60);
      if (t % 30 === 0) {
        inside.renderRace(0.5, from + (t * 1000) / 60);
        deep.render(player, inside.camera!.position, 1 / 60, 1);
      }
    }
    expect(Math.hypot(player.x - start.x, player.y - start.y)).toBeGreaterThan(
      250
    );
    expect(player.fallStart).toBe(-1);
    expect(player.status).toBe(RacerStatus.normal);
    // (les objets, là, à la hauteur de la route)
    expect(race.items).toBeTruthy();
    player.power = "rock";
    player.powerUses = 1;
    race.items!.use(player, race.startTime + 6100);
    for (let t = 0; t < 60; t++) {
      inside.tick(from + 6100 + (t * 1000) / 60);
    }
    // (la jauge vise la route devant)
    expect(hub.diveHud()?.aim).not.toBeNull();
    hub.endRace();
    expect(inside.race).toBeNull();
    expect(deep.active).toBe(false);
    expect(deep.race).toBeNull();
    expect(hub.inDeep()).toBe(false);
    expect([player.x, player.y]).toEqual([CITY_SHORE.x, CITY_SHORE.y]);
    expect(player.h).toBeCloseTo(CITY_SHORE.h);
  });

  it("du fond, devant l'arche : on y revient, même rejouée", async () => {
    const player = inside.player!;
    deep.put(player, 2200, 1131, 270, 40);
    const { x, y, h } = player;
    expect(await hub.startRace(CITY_RACE, rules as never)).toBe(true);
    expect(await hub.retryRace()).toBe(true);
    hub.endRace();
    expect(deep.active).toBe(true);
    expect(player.x).toBeCloseTo(x);
    expect(player.y).toBeCloseTo(y);
    expect(player.h).toBeCloseTo(h);
  });
});
