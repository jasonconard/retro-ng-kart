import { TestBed } from "@angular/core/testing";
import {
  PerspectiveCamera,
  Color,
  MeshBasicMaterial,
  Object3D,
  Scene,
} from "three";
import type { Actions } from "../ai/ai-driver";
import type { Racer } from "../models/racer";
import { MoveAction, RacerStatus, RotateDirection } from "../models/racer";
import { Difficulty } from "../models/rules";
import { KART_FLAGS } from "../multi/multi-protocol";
import { AudioService } from "../services/audio.service";
import { ControlsKey } from "../enums/controls";
import { ControlsService } from "../services/controls.service";
import { DriverService } from "../services/driver.service";
import { RacerService } from "../services/racer.service";
import { AbilityService } from "./progression/ability.service";
import { fromNook, NOOKS } from "./progression/nooks";
import { OBSIDIAN_TIME } from "./progression/obsidian";
import { SHRINK_PACE, SHRINK_SCALE } from "./progression/shrink";
import type { HubAloft } from "./aloft/hub-aloft";
import { HubService } from "./hub.service";
import { fromTiny, TINY_PETALS, TINY_RACE } from "./tiny/tiny-course";
import { HubRemoteKarts } from "./hub-remote-karts";
import { GLIDE_DIVE, GLIDE_FALL, type Glider } from "./progression/glider";
import type { KartClimb } from "./progression/kart-climb";
import { CLIMB_WALLS } from "./progression/climb-places";
import { wallSpot } from "./progression/climber";

/** Ce que l'essai atteint du service : la voile et la paroi branchées */
interface Inside {
  player: Racer | null;
  terrain: object | null;
  running: boolean;
  race: object | null;
  debugGlider: boolean;
  debugClimb: boolean;
  roamActions: Actions;
  glider: Glider;
  aloft: HubAloft;
  kartClimb: KartClimb;
  shoreCarry: object | null;
  glide(player: Racer): void;
  updateHeight(player: Racer, now: number): void;
  climbs(player: Racer, actions: Actions): boolean;
  startShoreCarry(player: Racer, shore: object, now: number): void;
  clearRace(): void;
  letGo(player: Racer): void;
  shrinkTick(player: Racer): void;
  tinyRaceTick(race: object): void;
  obsidianTick(player: Racer, terrain: object): void;
}

const kart = (o: object = {}) =>
  ({
    x: 0,
    y: 0,
    h: 200,
    prevH: 200,
    curb: 0,
    vz: 0,
    speed: 0.9,
    angle: 0,
    heading: 0,
    rotation: 0,
    ground: 1,
    bonus: 1,
    accelerationLevel: 100,
    difficulty: Difficulty.cc100,
    driver: { stats: { speed: 3, width: 6 } },
    status: RacerStatus.normal,
    driftDirection: RotateDirection.front,
    driftingTime: -1,
    jumpStart: -1,
    spinUntil: -1,
    airborne: true,
    airTicks: 30,
    glideVz: null,
    wallHits: 0,
    fallStart: -1,
    falls: 0,
    ...o,
  }) as unknown as Racer;

describe("HubService : la voile et la paroi lâchées partout où il le faut", () => {
  let inside: Inside;
  let terrain: { gliding: boolean };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: {
            setSound: () => undefined,
            setVolumes: () => undefined,
            setEngineDuck: () => undefined,
            updateLoops: () => undefined,
            playSound: () => undefined,
            stopSound: () => undefined,
            fadeSound: () => undefined,
            synth: () => undefined,
            playFile: () => undefined,
          },
        },
      ],
    });
    inside = TestBed.inject(HubService) as unknown as Inside;
    terrain = {
      gliding: false,
      ground: () => 1,
      isWater: () => false,
      isSea: () => false,
      heightAt: () => 0,
      rideAt: () => 0,
      attend: () => undefined,
    } as { gliding: boolean };
    inside.terrain = terrain;
    TestBed.inject(RacerService).terrain = terrain as never;
    inside.debugGlider = true;
  });

  afterEach(() => {
    TestBed.inject(RacerService).terrain = null;
    inside.terrain = null;
    inside.player = null;
  });

  function gliding(o: object = {}, actions: Actions = {}): Racer {
    const player = kart(o);
    inside.player = player;
    inside.roamActions = { [MoveAction.jump]: true, ...actions };
    inside.glide(player);
    expect(player.glideVz).not.toBeNull();
    inside.glider.show(player, 1000);
    return player;
  }

  it("le frein pique, même le gaz tenu (écran tactile : toujours, la touche de saut gardée)", () => {
    for (const [brake, fall] of [
      [{}, GLIDE_FALL],
      [{ [MoveAction.go_backward]: true }, GLIDE_DIVE],
      [{ [MoveAction.brake_turn]: true }, GLIDE_DIVE],
    ] as const) {
      const player = gliding({}, brake);
      for (let k = 0; k < 120; k++) {
        inside.updateHeight(player, 0);
      }
      expect(-player.vz).toBeCloseTo(fall, 2);
    }
  });

  it("sauter en tournant ne met pas la voile en dérapage", () => {
    const player = gliding(
      { status: RacerStatus.drifting, driftDirection: RotateDirection.left },
      { [MoveAction.turn_left]: true }
    );
    expect(player.status).toBe(RacerStatus.normal);
    expect(player.driftDirection).toBe(RotateDirection.front);
  });

  it("repêché, une course quittée, l'île quittée : plus de voile, ni de Descente", () => {
    const shore = { x: 5, y: 5, rotation: 0, h: 0 };
    const ways: [string, (player: Racer) => void][] = [
      ["repêché", (player) => inside.startShoreCarry(player, shore, 0)],
      [
        "course",
        () => {
          inside.race = { racers: [], release: () => undefined };
          inside.clearRace();
        },
      ],
      ["île", () => (inside as unknown as HubService).stop()],
    ];
    for (const [name, leave] of ways) {
      inside.terrain = terrain;
      const player = gliding();
      inside.aloft.race.running = true;
      inside.aloft.round.set({ time: 1, passed: 0, missed: 0 });
      expect(terrain.gliding).toBe(true);
      leave(player);
      expect(player.glideVz, name).toBeNull();
      expect(inside.glider.shown, name).toBe(0);
      expect(terrain.gliding, name).toBe(false);
      expect(inside.aloft.race.running, name).toBe(false);
      expect(inside.aloft.round(), name).toBeNull();
      inside.shoreCarry = null;
    }
  });

  it("une paroi prise en planant referme la voile ; en sauter ne la rouvre pas", () => {
    inside.debugClimb = true;
    const [wall] = CLIMB_WALLS;
    const at = wallSpot(wall, 0, -8);
    const player = gliding({ ...at, h: wall.base + 40, rotation: wall.way });
    const gas = { [MoveAction.go_forward]: true };
    expect(inside.climbs(player, { ...gas })).toBe(true);
    expect(inside.kartClimb.on).toBe(true);
    expect(player.glideVz).toBeNull();
    expect(inside.glider.shown).toBe(0);
    expect(terrain.gliding).toBe(false);
    // (un dérapage commencé juste avant, 0,3 s plus tard : pas sur la paroi)
    player.status = RacerStatus.drifting;
    inside.climbs(player, { ...gas });
    expect(player.status).toBe(RacerStatus.normal);
    const hop = { ...gas, [MoveAction.jump]: true };
    inside.climbs(player, hop);
    expect(inside.kartClimb.on).toBe(false);
    inside.roamActions = hop;
    for (let k = 0; k < 30 && player.airborne; k++) {
      inside.updateHeight(player, 0);
      expect(player.glideVz).toBeNull();
    }
  });
});

describe("HubService : rapetisser", () => {
  let inside: Inside;
  let hub: HubService;
  let held: boolean;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: {
            setSound: () => undefined,
            setVolumes: () => undefined,
            playFile: () => undefined,
          },
        },
      ],
    });
    hub = TestBed.inject(HubService);
    inside = hub as unknown as Inside;
    held = false;
    vi.spyOn(TestBed.inject(ControlsService), "isDown").mockImplementation(
      (key) => held && key === ControlsKey.shrink
    );
  });
  afterEach(() => {
    inside.player = null;
    inside.race = null;
    hub.shrinking.reset(null);
  });

  const ticks = (player: Racer, count: number) => {
    for (let k = 0; k < count; k++) {
      inside.shrinkTick(player);
    }
  };
  const press = (player: Racer) => {
    held = true;
    ticks(player, 1);
    held = false;
    ticks(player, 30);
  };

  it("la touche, une fois la capacité gagnée ; sa pointe et ses bonds suivent sa taille", () => {
    const player = (inside.player = kart({ airborne: false }));
    press(player);
    expect(player.size).toBe(1);
    expect(hub.shrinkHud()).toBeNull();
    const drivers = TestBed.inject(DriverService);
    const top = drivers.getCarMaxSpeed(player);
    TestBed.inject(AbilityService).grant("rapetisser");
    ticks(player, 6);
    expect(hub.shrinkHud()).toEqual({ small: false, gauge: 1, waiting: false });
    press(player);
    expect(player.size).toBeCloseTo(SHRINK_SCALE);
    expect(hub.shrinkHud()?.small).toBe(true);
    expect(drivers.getCarMaxSpeed(player)).toBeCloseTo(top * SHRINK_PACE);
  });

  it("emmené ailleurs : à sa taille d'un coup, la caméra (player.z) jamais touchée", () => {
    TestBed.inject(AbilityService).grant("rapetisser");
    const player = (inside.player = kart({ airborne: false, z: 8 }));
    press(player);
    expect(player.z).toBe(8);
    inside.letGo(player);
    expect(player.size).toBe(1);
    ticks(player, 5);
    expect(player.size).toBe(1);
    expect(player.z).toBe(8);
  });

  it("sous sa voile, il regrandit ; en course, seulement si on le lui prête", () => {
    TestBed.inject(AbilityService).grant("rapetisser");
    const player = (inside.player = kart({ airborne: false }));
    press(player);
    player.glideVz = -0.2;
    ticks(player, 40);
    expect(player.size).toBe(1);
    player.glideVz = null;
    hub.shrinking.reset(player);
    inside.race = { racers: [], course: { id: "tina" } };
    press(player);
    expect(player.size).toBe(1);
    // (un combat : sans touche, tant que ça dure)
    hub.shrinking.shrink.lend(true);
    ticks(player, 2000);
    expect(player.size).toBeCloseTo(SHRINK_SCALE);
    hub.shrinking.shrink.lend(false);
    ticks(player, 40);
    expect(player.size).toBe(1);
  });

  it("le circuit miniature : tous rapetissés sans la capacité, un pétale lance une fois, puis chacun sa taille", () => {
    const player = (inside.player = kart({ airborne: false }));
    const [petal] = TINY_PETALS;
    const others = [1, 2].map((k) =>
      kart({ airborne: false, ...fromTiny(petal.x + k, petal.y) })
    );
    const [other, remote] = others;
    const race = {
      racers: [player, ...others],
      course: { id: TINY_RACE },
      remotes: new Map([[remote, {}]]),
    };
    inside.race = race;
    const boosts = vi.spyOn(TestBed.inject(RacerService), "setBonus");
    for (let k = 0; k < 60; k++) {
      ticks(player, 1);
      inside.tinyRaceTick(race);
    }
    for (const racer of race.racers) {
      expect(racer.size).toBeCloseTo(SHRINK_SCALE);
    }
    expect(boosts.mock.calls.map(([racer]) => racer)).toEqual([other]);
    // (rien à toucher : pas de bouton)
    expect(hub.shrinkHud()).toBeNull();
    // (un autre circuit : rien)
    other.size = 1;
    inside.tinyRaceTick({ ...race, course: { id: "tina" } });
    expect(other.size).toBe(1);
    inside.letGo(player);
    expect(player.size).toBe(1);
    expect(hub.shrinking.shrink.isLent).toBe(false);
  });
});

describe("le kart d'un autre joueur sous sa voile", () => {
  it("au-dessus de la mer : la voile, pas les bouées", () => {
    const states: {
      float?: number;
      sail?: number;
      pitch?: number;
      size?: number;
    }[] = [];
    let flags = 0;
    const remotes = new HubRemoteKarts(
      new Scene(),
      { updateRacerPic: () => undefined } as unknown as RacerService,
      () => null!,
      () =>
        ({
          sample: (_: number, at: object) =>
            Object.assign(at, {
              x: 0,
              y: 0,
              z: 0,
              rotation: 0,
              turn: 0,
              speed: 1,
              flags,
            }),
        }) as never,
      () => "#fff",
      () => null,
      undefined,
      undefined,
      () => true,
      undefined,
      // (une montée sous lui, sauf sous sa voile)
      (_x, _y, _z, _rotation, now) =>
        now & KART_FLAGS.glide ? null : { pitch: 0.4, roll: 0 }
    );
    const plane = new Object3D();
    (remotes as unknown as { karts: Map<string, object> }).karts.set("a", {
      player: { id: "a", presence: "island" },
      racer: {
        zBeforeJump: 0,
        driver: {},
        design: {
          obj: new Object3D(),
          material: new MeshBasicMaterial(),
          plane,
        },
      },
      loaded: true,
      label: new Object3D(),
      bubble: new Object3D(),
      driftSince: -1,
      tilt: { pitch: 0, roll: 0 },
      size: 1,
      at: {},
      kart3d: { update: (...all: unknown[]) => states.push(all[6] as object) },
    });
    const camera = new PerspectiveCamera();
    camera.position.set(9000, 0, 0);
    let now = 0;
    for (flags of [0, KART_FLAGS.glide, KART_FLAGS.small]) {
      now += 16;
      remotes.render(now, 0, camera, new Color(), 0, false);
    }
    expect(states).toMatchObject([
      { float: 1, sail: 0 },
      { float: 0, sail: 1, size: 1 },
      { sail: 0 },
    ]);
    // (rapetissé : sa taille rattrapée en douceur)
    expect(states[2].size).toBeLessThan(1);
    expect(states[2].size).toBeGreaterThan(SHRINK_SCALE);
    // (le nez levé dans la montée, puis il revient à plat)
    expect(states[0].pitch).toBeGreaterThan(0);
    expect(states[1].pitch).toBeLessThanOrEqual(states[0].pitch!);
  });
});

describe("HubService : les passages du kart rapetissé", () => {
  it("trop grand : on le lui dit une fois ; petit : le trésor, une seule fois, et il y reste petit", () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: {
            setSound: () => undefined,
            setVolumes: () => undefined,
            playFile: () => undefined,
            synth: () => undefined,
          },
        },
      ],
    });
    const hub = TestBed.inject(HubService);
    const inside = hub as unknown as Inside & {
      nookView: unknown;
      nookTick(player: Racer): void;
      notices: { push(notice: { name: string }): void };
    };
    const told: string[] = [];
    vi.spyOn(inside.notices, "push").mockImplementation((notice) => {
      told.push(notice.name);
    });
    const coins: number[] = [];
    hub.onClimbTreasure = (_, count) => coins.push(count);
    inside.nookView = {};
    const nook = NOOKS[0];
    const player = (inside.player = kart({
      airborne: false,
      ...fromNook(nook, 0, -4),
      h: nook.base,
      rotation: nook.way + 180,
    }));
    for (let k = 0; k < 5; k++) {
      inside.nookTick(player);
    }
    expect(told.length).toBe(1);
    // (au fond, à sa taille : la place l'a rapetissé, sans la capacité ni la touche)
    const { u, v, coins: worth } = nook.treasure!;
    Object.assign(player, fromNook(nook, u, v));
    for (let k = 0; k < 30; k++) {
      inside.shrinkTick(player);
      inside.nookTick(player);
    }
    expect(player.size).toBeCloseTo(SHRINK_SCALE);
    expect(coins).toEqual([worth]);
    // (dehors, il regrandit)
    Object.assign(player, fromNook(nook, 0, -30));
    for (let k = 0; k < 1200; k++) {
      inside.shrinkTick(player);
    }
    expect(player.size).toBe(1);
    inside.player = null;
    inside.nookView = null;
  });
});

describe("HubService : les roues d'obsidienne", () => {
  let hub: HubService;
  let inside: Inside;
  let terrain: { crust: boolean; onLava: () => boolean };
  const player = () =>
    // (la vallée des forges, hors des domaines de course)
    (inside.player = kart({ x: 25_365, y: 7155, airborne: false }));
  const ticks = (one: Racer, n: number) => {
    for (let k = 0; k < n; k++) {
      inside.obsidianTick(one, terrain);
      (hub as unknown as { ticks: number }).ticks++;
    }
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: {
            setSound: () => undefined,
            playFile: () => undefined,
            synth: () => undefined,
          },
        },
      ],
    });
    hub = TestBed.inject(HubService);
    inside = hub as unknown as Inside;
    terrain = { crust: false, onLava: () => true };
  });

  it("la lave ne porte qu'avec la capacité, le temps de la jauge", () => {
    const one = player();
    ticks(one, 10);
    expect([terrain.crust, hub.obsidianHud()]).toEqual([false, null]);
    TestBed.inject(AbilityService).grant("obsidienne");
    ticks(one, 12);
    expect(terrain.crust).toBe(true);
    expect(hub.obsidianHud()?.on).toBe(true);
    ticks(one, OBSIDIAN_TIME);
    expect(terrain.crust).toBe(false);
    expect(hub.obsidianHud()).toMatchObject({ gauge: 0, on: false });
  });

  it("jamais en course, ni dans le domaine de Lava Works ; emmené ailleurs, plus rien", () => {
    TestBed.inject(AbilityService).grant("obsidienne");
    const one = player();
    inside.race = { racers: [], course: { id: "lava-works" } };
    ticks(one, 3);
    expect(terrain.crust).toBe(false);
    inside.race = null;
    one.x = 23_600;
    one.y = 5600;
    ticks(one, 3);
    expect(terrain.crust).toBe(false);
  });
});
