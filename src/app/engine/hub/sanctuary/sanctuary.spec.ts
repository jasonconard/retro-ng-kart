import { TestBed } from "@angular/core/testing";
import { type BufferGeometry, Scene } from "three";
import { Driver } from "../../models/driver";
import type { Racer } from "../../models/racer";
import { DriverService } from "../../services/driver.service";
import { RacerService } from "../../services/racer.service";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { SHRINK_SCALE } from "../progression/shrink";
import {
  clashes,
  driving,
  propsAround,
  readIsland,
} from "../tiny/island-bench";
import { type Keys, RoamBench } from "../tiny/testing/roam-bench";
import {
  ALTAR,
  HEART_HOLLOW,
  HEART_PAD,
  MASSES,
  OUTSIDE,
  PADS,
  SANCTUARY as S,
  DOOR,
  SEALS,
  SANCTUARY_CLEARINGS,
  SANCTUARY_DRAFT,
  SANCTUARY_WALLS,
  SHRINE,
  STAGES,
  Sanctuary,
  type SanctuarySpot,
  Z,
  fromSanctuary,
  fromShrine,
  inSanctuary,
  inShrine,
  massDepth,
  onIsland,
} from "./sanctuary";
import {
  type RunEvent,
  SANCTUARY_COINS,
  SANCTUARY_MEDALS,
  SanctuaryRun,
  sanctuaryCoins,
  sanctuaryMedal,
} from "./sanctuary-run";
import { HEART_COINS, HubSanctuary, type SanctuaryHost } from "./hub-sanctuary";
import { lookAround } from "../testing/hollow-rays";
import { heartInside, sanctuaryFar, sanctuaryShell } from "./sanctuary-models";
import { SanctuaryService } from "./sanctuary.service";

describe("Le sanctuaire des Quatre Sceaux sur la vraie île", () => {
  let island: Island;
  let terrain: TunnelTerrain;
  let read: (name: string) => unknown;
  let service: RacerService;
  let drivers: Driver[];
  let place: Sanctuary;

  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    ({ island, read } = await readIsland([{ x: S.x, y: S.y, r: 700 }]));
  }, 60_000);

  beforeEach(() => {
    ({ service, drivers } = driving(read));
    place = new Sanctuary();
    terrain = new TunnelTerrain(island);
    terrain.nooks = place;
    service.terrain = terrain;
    service.obstacle = (one, x, y) => place.blocks(one, x, y);
  });

  /** Un kart et sa visite, comme HubService les tient */
  class Visit {
    readonly run = new SanctuaryRun();
    readonly kart: RoamBench;
    readonly told: RunEvent[] = [];
    open = true;

    constructor(who = 0) {
      this.kart = new RoamBench(
        service,
        TestBed.inject(DriverService),
        terrain,
        place,
        drivers[who],
        [SANCTUARY_DRAFT]
      );
    }

    get at() {
      const { x, y, h } = this.kart.racer;
      return { ...inSanctuary(x, y), z: h - S.base };
    }

    put(spot: SanctuarySpot) {
      const { x, y, h, way } = onIsland(spot);
      place.leaveWater();
      this.kart.put(x, y, way, h);
      this.run.moved();
    }

    /** Un pas vers un point du sanctuaire */
    toward(u: number, v: number, more: Keys = {}) {
      const { x, y } = fromSanctuary(u, v);
      place.door = this.open || this.at.v > -140 ? 1 : 0;
      place.gate = this.run.seals === 3;
      this.kart.toward(x, y, more);
      const event = this.run.step(this.kart.racer, place.swimming);
      if (event) {
        this.told.push(event);
      }
      if (event?.kind === "recall") {
        this.put(STAGES[this.run.seals]);
      } else if (event?.kind === "out") {
        this.put(OUTSIDE);
      }
    }

    go(
      spots: readonly (readonly [number, number])[],
      near = 7,
      more: (at: { u: number; v: number; z: number }) => Keys = () => ({})
    ) {
      this.kart.still = 0;
      for (const [u, v] of spots) {
        const until = this.kart.ticks + 60 * 25;
        for (;;) {
          const { at } = this;
          if (Math.hypot(at.u - u, at.v - v) < near) {
            break;
          }
          const where = `vers ${u} ${v}, à ${at.u.toFixed(1)} ${at.v.toFixed(1)} ${at.z.toFixed(1)}`;
          expect(this.kart.ticks, where).toBeLessThan(until);
          expect(this.kart.still, `coincé ${where}`).toBeLessThan(90);
          this.toward(u, v, more(at));
        }
      }
    }

    /** La nef : au ras du fond, par-dessus, au ras du fond */
    dive() {
      this.go(
        [
          [-60, -34],
          [-60, 12],
          [-60, 58],
          [-60, 128],
        ],
        6,
        ({ v, z }) => {
          const over = v > -20 && v < 14;
          const want = over ? 21 : v < 46 ? 4 : 40;
          // (trop haut ou trop bas devant une cloison : il attend)
          const wall = v < -20 ? -32 : v < 14 ? 2 : v < 46 ? 36 : 999;
          const wait = v > wall - 9 && v < wall && Math.abs(z - want) > 4;
          return {
            jump: place.swimming && z < want,
            ...(wait ? { gas: false, back: false } : {}),
          };
        }
      );
    }

    climb() {
      for (const [wall, z] of [
        [0, Z.first],
        [1, Z.second],
      ] as const) {
        const { x, y } = SANCTUARY_WALLS[wall];
        const { u, v } = inSanctuary(x, y);
        this.kart.events.length = 0;
        const until = this.kart.ticks + 60 * 20;
        while (!this.kart.events.includes("top") && this.kart.ticks < until) {
          this.toward(u, v, this.kart.climb.on ? { steer: 0 } : {});
        }
        expect(this.at.z).toBeCloseTo(z, 0);
        if (wall === 0) {
          this.go([[-60, 226]], 9);
        }
      }
    }

    /** De la terrasse à la tour, la voile ouverte */
    glide() {
      this.go([[20, 214]], 9);
      let over = false;
      const until = this.kart.ticks + 60 * 25;
      while (
        (this.kart.racer.airborne || this.at.v > 0) &&
        this.kart.ticks < until
      ) {
        this.toward(80, -30, {
          // (au-dessus de la tour, il lâche : il s'y pose)
          jump: this.at.v < 194 && !(over ||= this.at.v < 6),
          back: false,
          gas: true,
        });
      }
      expect(this.at.z).toBeCloseTo(Z.tower, 0);
    }

    heart() {
      this.go([[80, -44]], 9);
      this.kart.step({ shrink: true });
      const way = [
        [0, -140],
        [0, -92],
        [34, -84],
        [72, -54],
        [86, -6],
        [70, 44],
        [34, 72],
        [4, 50],
        [ALTAR.u + 10, ALTAR.v + 8],
      ].map(([s, t]) => {
        const { u, v } = fromShrine(s, t);
        return [u, v] as const;
      });
      this.go(way, 2.4);
      const altar = fromShrine(ALTAR.u, ALTAR.v);
      for (let k = 0; k < 300 && this.told.at(-1)?.kind !== "heart"; k++) {
        this.toward(altar.u, altar.v);
      }
    }
  }

  it("en 200cc, la visite entière : l'eau, les griffes, la voile, le petit temple, et l'on ressort", () => {
    const times: number[] = [];
    for (const who of [0, 3, 8, 11]) {
      const visit = new Visit(who);
      visit.put({ u: -60, v: -318, z: 0, turn: 0 });
      visit.go([
        [-60, -200],
        [-60, -150],
        [PADS.sablier.u, PADS.sablier.v],
      ]);
      expect(visit.told).toEqual([{ kind: "start" }]);
      visit.dive();
      expect(visit.run.seals).toBe(1);
      visit.climb();
      expect(visit.run.seals).toBe(2);
      visit.glide();
      visit.toward(80, -40);
      expect(visit.run.seals).toBe(3);
      visit.heart();
      const end = visit.told.at(-1);
      expect(end?.kind).toBe("heart");
      times.push(end?.kind === "heart" ? end.time! : Infinity);
      // (et la rune du cœur ramène au parvis, à sa taille)
      const pad = fromShrine(HEART_PAD.s, HEART_PAD.t);
      for (let k = 0; k < 900 && visit.told.at(-1)?.kind !== "out"; k++) {
        visit.toward(pad.u, pad.v);
      }
      expect(visit.told.at(-1)?.kind).toBe("out");
      for (let k = 0; k < 40; k++) {
        visit.kart.step({});
      }
      expect(visit.kart.racer.size).toBe(1);
      expect(visit.at.z).toBeCloseTo(Z.deck, 0);
    }
    // (un joueur moyen a le bronze, un bon l'or)
    expect(Math.max(...times)).toBeLessThan(SANCTUARY_MEDALS.or);
    expect(Math.min(...times)).toBeGreaterThan(20);
  });

  it("sur un sol plat de jungle, hors des routes et de l'eau, rien d'autre dessous ni autour", () => {
    let [low, high] = [Infinity, -Infinity];
    for (let u = -130; u <= 170; u += 10) {
      for (let v = -330; v <= 270; v += 10) {
        const { x, y } = fromSanctuary(u, v);
        expect(island.isRoad(x, y)).toBe(false);
        expect(island.isWater(x, y)).toBe(false);
        expect(island.biomeAt(x, y).id).toBe(S.biome);
        const h = island.heightAt(x, y) - S.base;
        low = Math.min(low, h);
        // (le fond de la nef et celui du gouffre ne sont jamais percés par l'herbe)
        if (MASSES.some((one) => massDepth(one, u, v) > 0)) {
          high = Math.max(high, h);
        }
      }
    }
    expect(high).toBeLessThan(Z.deep);
    expect(low).toBeGreaterThan(-6);
    expect(
      clashes(island, read, { x: S.x, y: S.y, r: S.reach, own: [S.id] })
    ).toEqual([]);
    const left = propsAround(island, S.x, S.y, S.reach).filter((one) => {
      const { u, v } = inSanctuary(one.x, one.y);
      return MASSES.some((mass) => massDepth(mass, u, v) > -14);
    });
    expect(left).toEqual([]);
    for (const { x, y, r } of SANCTUARY_CLEARINGS) {
      expect(propsAround(island, x, y, r)).toEqual([]);
    }
  });

  it("sans les quatre pouvoirs, la grande porte ne laisse jamais passer", () => {
    for (const [u, slant] of [
      [-60, 0],
      [-70, 8],
      [-50, -8],
      [-96, 0],
      [-24, 0],
    ]) {
      const visit = new Visit(3);
      visit.open = false;
      visit.put({ u, v: -200, z: Z.deck - 3, turn: slant });
      for (let k = 0; k < 600; k++) {
        visit.toward(u, 300, { jump: k % 50 === 0 });
        expect(visit.at.v).toBeLessThan(DOOR.v);
      }
      expect(visit.told).toEqual([]);
    }
  });

  it("de l'intérieur on ressort toujours : la cour, la nef, la porte, sans aucun pouvoir", () => {
    const visit = new Visit();
    visit.open = false;
    visit.kart.powers.climb = false;
    visit.kart.powers.glide = false;
    visit.kart.powers.shrink = false;
    visit.put({ u: -60, v: 150, z: Z.deck, turn: 180 });
    visit.go(
      [
        [-60, 66],
        [-60, 26],
        [-60, -10],
        [-60, -50],
        [-60, -150],
        [-60, -260],
        [-60, -335],
      ],
      8,
      ({ v, z }) => {
        const want = v > 24 ? 4 : v > -10 ? 21 : v > -48 ? 4 : 40;
        const wall = v > 48 ? 48 : v > 14 ? 14 : v > -20 ? -20 : -999;
        const wait = v < wall + 9 && v > wall && Math.abs(z - want) > 4;
        return {
          jump: place.swimming && z < want,
          ...(wait ? { gas: false, back: false } : {}),
        };
      }
    );
    expect(visit.at.z).toBeLessThan(3);
  });

  it("un vol manqué : la rune du gouffre ramène à la terrasse, le courant remonte à la tour", () => {
    const visit = new Visit(8);
    visit.run.seals = 2;
    visit.put({ u: 20, v: 150, z: Z.chasm, turn: 90 });
    visit.go([[90, 172]], 9);
    for (let k = 0; k < 300 && visit.told.length === 0; k++) {
      visit.toward(PADS.gouffre.u, PADS.gouffre.v);
    }
    expect(visit.told.at(-1)).toEqual({ kind: "recall" });
    visit.toward(20, 236);
    expect(visit.at.z).toBeCloseTo(Z.second, 0);
    // (et du fond, d'un saut dans la colonne, la voile gardée ouverte)
    visit.put({ u: 68, v: 140, z: Z.chasm, turn: 180 });
    let over = false;
    for (let k = 0; k < 1800 && !(over && !visit.kart.racer.airborne); k++) {
      const high = visit.at.z > Z.tower + 50;
      over ||= visit.at.v < 6 && visit.at.z > Z.tower;
      const { v } = visit.at;
      // (il tourne dans la colonne jusqu'en haut)
      const to: [number, number] =
        high || over ? [80, -30] : [68, v > 88 ? 40 : 130];
      visit.toward(...to, {
        jump: !over && k % 40 > 2,
        back: false,
        gas: true,
      });
    }
    expect(visit.at.z).toBeCloseTo(Z.tower, 0);
    expect(visit.run.seals).toBe(3);
  });

  it("venu du ciel droit sur la tour : la petite porte reste close, les sceaux éteints", () => {
    const visit = new Visit();
    visit.put({ ...STAGES[3], z: Z.tower });
    const mouth = fromShrine(0, -100);
    visit.kart.step({ shrink: true });
    for (let k = 0; k < 600; k++) {
      visit.toward(mouth.u, mouth.v);
      const { s, t } = inShrine(visit.at.u, visit.at.v);
      expect(Math.hypot(s, t)).toBeGreaterThan(SHRINE.r / 0.25 - 1);
    }
    expect(visit.run.seals).toBe(0);
  });

  it("trop grand : le petit temple refuse, même ouvert", () => {
    const visit = new Visit();
    visit.run.seals = 3;
    visit.kart.powers.shrink = false;
    visit.put(STAGES[3]);
    let told = false;
    for (let k = 0; k < 300; k++) {
      visit.toward(SHRINE.u, SHRINE.v);
      told ||= place.refused(visit.kart.racer);
      expect(
        Math.hypot(visit.at.u - SHRINE.u, visit.at.v - SHRINE.v)
      ).toBeGreaterThan(SHRINE.r);
    }
    expect(told).toBe(true);
  });

  it("la fin du rapetissement dans le petit temple : il attend dehors pour grandir, porte refermée ou non", () => {
    const visit = new Visit(5);
    visit.run.seals = 3;
    visit.put(STAGES[3]);
    visit.heart();
    expect(visit.told.at(-1)?.kind).toBe("heart");
    for (let k = 0; k < 600; k++) {
      visit.kart.step({});
    }
    expect(visit.kart.events).toContain("waits");
    expect(visit.kart.events).not.toContain("grow");
    // (le cœur touché, les sceaux s'éteignent : la petite porte laisse sortir)
    expect(place.gate && visit.run.seals === 3).toBe(false);
    const back = [
      [34, 72],
      [70, 44],
      [86, -6],
      [72, -54],
      [34, -84],
      [0, -100],
      [0, -190],
    ].map(([s, t]) => {
      const { u, v } = fromShrine(s, t);
      return [u, v] as const;
    });
    visit.go(
      [[ALTAR.u + 30, ALTAR.v + 34] as const].map(([s, t]) => {
        const { u, v } = fromShrine(s, t);
        return [u, v] as const;
      }),
      3
    );
    visit.go(back, 2.6);
    for (let k = 0; k < 120; k++) {
      visit.toward(80, -20);
    }
    expect(visit.kart.racer.size).toBe(1);
  });

  it("au hasard dans chaque salle : jamais dans la pierre, jamais bloqué", () => {
    let seed = 11;
    const random = () =>
      (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
    const rooms: readonly (SanctuarySpot & { tiny?: boolean })[] = [
      ...STAGES,
      { u: -60, v: -112, z: Z.deck, turn: 0 },
      { u: -60, v: 30, z: 20, turn: 0 },
      { u: -60, v: 226, z: Z.first, turn: 90 },
      { u: 60, v: 80, z: Z.chasm, turn: 0 },
      { u: 5, v: -120, z: Z.chasm, turn: 90 },
      { ...fromShrine(70, 40), z: Z.tower, turn: 0, tiny: true },
      { ...fromShrine(-30, 40), z: Z.tower, turn: 0, tiny: true },
    ];
    for (const [n, room] of rooms.entries()) {
      const visit = new Visit(n);
      visit.put(room);
      if (room.tiny) {
        visit.kart.racer.size = SHRINK_SCALE;
      }
      let far = 0;
      for (let k = 0; k < 50; k++) {
        const gas = random() < 0.75;
        const keys: Keys = {
          gas,
          back: !gas,
          steer: Math.round(random() * 2 - 1),
          jump: random() < 0.35,
        };
        const from = { ...visit.kart.racer };
        for (let i = 0; i < 45; i++) {
          place.door = 1;
          visit.kart.step(keys);
          const { u, v, z } = visit.at;
          const size = visit.kart.racer.size ?? 1;
          const deep = MASSES.filter(
            (mass) =>
              massDepth(mass, u, v) > 1.5 &&
              typeof mass.top === "number" &&
              mass.top > z + 4 &&
              (mass.z0 ?? -99) < z + 5 * size
          );
          expect(deep, `${n} : ${u} ${v} ${z}`).toEqual([]);
          if (
            place.inside(
              visit.kart.racer.x,
              visit.kart.racer.y,
              visit.kart.racer.h
            )
          ) {
            const { s, t } = inShrine(u, v);
            expect(HEART_HOLLOW.clear(s, t, 3)).toBeGreaterThan(0);
          }
        }
        far = Math.max(
          far,
          Math.hypot(visit.kart.racer.x - from.x, visit.kart.racer.y - from.y)
        );
      }
      expect(far, `salle ${n}`).toBeGreaterThan(room.tiny ? 2 : 20);
      // (et de là où il a fini, il repart encore)
      const { x, y } = visit.kart.racer;
      let gone = 0;
      for (const steer of [0, 1, -1]) {
        for (const gas of [true, false]) {
          for (let i = 0; i < 90; i++) {
            visit.kart.step({ gas, back: !gas, steer });
            gone = Math.max(
              gone,
              Math.hypot(visit.kart.racer.x - x, visit.kart.racer.y - y)
            );
          }
        }
      }
      expect(gone, `salle ${n}`).toBeGreaterThan(room.tiny ? 1 : 8);
    }
  });

  it("la caméra ne passe jamais dans la pierre", () => {
    for (const spot of [
      ...STAGES,
      { u: -60, v: -112, z: Z.deck, turn: 0 },
      { u: -60, v: 25, z: 12, turn: 0 },
      { u: -90, v: 150, z: Z.deck, turn: 90 },
    ]) {
      const { x, y, h, way } = onIsland(spot);
      for (let a = 0; a < 360; a += 30) {
        const turn = ((way + a) * Math.PI) / 180;
        const eye = {
          x: x - Math.sin(turn) * 60,
          y: -(y - Math.cos(turn) * 60),
          z: h + 26,
        };
        place.keepCamera({ x, y, h }, eye);
        const { u, v } = inSanctuary(eye.x, -eye.y);
        const z = eye.z - S.base;
        expect(
          MASSES.some(
            (mass) =>
              massDepth(mass, u, v) > 0 &&
              typeof mass.top === "number" &&
              mass.top > z &&
              (mass.z0 ?? -99) < z
          )
        ).toBe(false);
      }
    }
  });
});

describe("Le sanctuaire : ses médailles, son hôte, son dessin", () => {
  it("paie chaque médaille du sablier une seule fois", () => {
    expect(sanctuaryMedal(null)).toBeNull();
    expect(sanctuaryMedal(SANCTUARY_MEDALS.or)).toBe("or");
    expect(sanctuaryMedal(SANCTUARY_MEDALS.argent)).toBe("argent");
    expect(sanctuaryMedal(SANCTUARY_MEDALS.bronze + 1)).toBeNull();
    const { or, argent, bronze } = SANCTUARY_COINS;
    expect(sanctuaryCoins(10, null)).toBe(or + argent + bronze);
    expect(sanctuaryCoins(10, SANCTUARY_MEDALS.argent)).toBe(or);
    expect(sanctuaryCoins(10, 11)).toBe(0);
    expect(sanctuaryCoins(500, null)).toBe(0);
  });

  const hosted = () => {
    localStorage.clear();
    const owned = new Set<string>();
    const log: string[] = [];
    const save = new SanctuaryService();
    const host: SanctuaryHost = {
      save,
      owns: (id) => owned.has(id),
      award: (medal, coins) => log.push(`${medal} ${coins}`),
      won: (coins) => log.push(`won ${coins}`),
      say: (key, values) => log.push(key + (values?.["n"] ?? "")),
      refuse: () => log.push("refuse"),
      sound: () => {},
      carry: (spot) => log.push(`carry ${Math.round(spot.x)}`),
    };
    const [near, far] = [new Scene(), new Scene()];
    const hub = new HubSanctuary(host);
    hub.show(near, far, 1200);
    const kart = {
      x: 0,
      y: 0,
      h: 0,
      size: 1,
      airborne: false,
      speed: 1,
      rotation: 180,
    } as Racer;
    const put = (spot: SanctuarySpot) => Object.assign(kart, onIsland(spot));
    return { owned, log, save, hub, kart, put, near, far };
  };

  it("la porte compte les pouvoirs, et ne s'ouvre qu'aux quatre", () => {
    const { owned, log, hub, kart, put } = hosted();
    put({ u: -60, v: -160, z: Z.deck, turn: 0 });
    for (const [k, id] of SEALS.entries()) {
      for (let i = 0; i < 60; i++) {
        hub.tick(kart);
      }
      expect(hub.place.door).toBe(0);
      expect(log.splice(0)).toEqual([`hud.seals.locked${k}`]);
      put({ u: -60, v: -320, z: 0, turn: 0 });
      hub.tick(kart);
      put({ u: -60, v: -160, z: Z.deck, turn: 0 });
      owned.add(id);
    }
    for (let i = 0; i < 60; i++) {
      hub.tick(kart);
    }
    expect(hub.place.door).toBe(1);
    expect(log).toEqual([]);
    expect(hub.talker).not.toBeNull();
    expect(hub.zoneName(false)).toBe(S.name);
  });

  it("les étapes se gardent, le cœur donne ses roues une fois, le sablier se rejoue", () => {
    const { log, save, hub, kart, put } = hosted();
    save.reach(2);
    put(STAGES[3]);
    hub.tick(kart);
    expect(save.state().seals).toBe(3);
    expect(hub.place.gate).toBe(true);
    const altar = fromShrine(ALTAR.u + ALTAR.r + 2, ALTAR.v);
    kart.size = SHRINK_SCALE;
    put({ ...altar, z: Z.tower, turn: 0 });
    hub.tick(kart);
    expect(log).toContain(`won ${HEART_COINS}`);
    expect(save.state()).toEqual({ seals: 0, done: true, best: null });
    log.length = 0;
    // Contre la montre : repart de zéro, le chrono affiché, perdu trop loin
    kart.size = 1;
    put({ ...PADS.sablier, turn: 0 });
    hub.tick(kart);
    expect(hub.round()?.seals).toBe(0);
    for (let k = 0; k < 120; k++) {
      hub.tick(kart);
    }
    expect(hub.round()?.time).toBeCloseTo(2, 0);
    put({ u: -60, v: -480, z: 0, turn: 0 });
    hub.tick(kart);
    expect(hub.round()).toBeNull();
    expect(log).toEqual(["hud.seals.start", "hud.seals.lost"]);
  });

  it("le petit temple n'a pas de trou : ni son couloir, ni l'entour de sa porte", () => {
    const inside = heartInside();
    const look = (
      eyes: [number, number, number][],
      within: (u: number, v: number, z: number) => boolean,
      deep = 2.5
    ) =>
      lookAround([inside], HEART_HOLLOW, eyes, {
        place: (u, v, z) => [u, -v, z],
        far: 70,
        rays: 900,
        within,
        deep,
      }).holes.length;
    // (à la jonction des deux grilles, un rayon sur dix mille passe entre deux facettes)
    expect(
      look(
        [
          [0, -116, 4],
          [0, -110, 4],
          [0, -104, 4],
          [0, -98, 4],
          [5, -92, 4],
          [25, -84, 4],
          [50, -70, 6],
          [80, -25, 6],
          [75, 30, 6],
          [36, 70, 6],
          [-20, 40, 8],
        ],
        (_u, v) => v > -118.3
      )
    ).toBeLessThan(3);
    // (du dehors, par la porte carrée : le pan de pierre autour de la voûte)
    expect(
      look(
        [
          [0, -124, 4],
          [-3, -127, 7],
          [3, -127, 2],
        ],
        (u, v, z) =>
          v > -118.2 && v < -117 && Math.abs(u) < 6.6 && z > 0.2 && z < 9.9,
        0.6
      )
    ).toBe(0);
  });

  it("de près, de loin, dedans : ses triangles comptés, tout rendu en partant", () => {
    const triangles = (g: BufferGeometry) => {
      const count = g.getAttribute("position").count / 3;
      g.dispose();
      return count;
    };
    expect(triangles(sanctuaryShell())).toBeLessThan(13_000);
    expect(triangles(heartInside())).toBeLessThan(7000);
    expect(triangles(sanctuaryFar())).toBeLessThan(900);
    const { hub, near, far } = hosted();
    hub.render(0.02, S.x, S.y, 0);
    hub.render(0.02, S.x + 4000, S.y, 1);
    expect(near.children.length).toBeGreaterThan(0);
    hub.hide();
    expect(near.children.length + far.children.length).toBe(0);
  });

  it("les départs d'essai sont posés sur leurs dalles", () => {
    const rules = new Sanctuary();
    for (const [name, spot] of Object.entries(HubSanctuary.spots())) {
      const h = rules.at(spot.x, spot.y, spot.h);
      expect(name === "dehors" || Math.abs(h - spot.h) < 2, name).toBe(true);
    }
  });
});
