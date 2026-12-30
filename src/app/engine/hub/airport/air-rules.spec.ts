import { TestBed } from "@angular/core/testing";
import { MoveAction, type Racer } from "../../models/racer";
import type { Actions } from "../../ai/ai-driver";
import { ROAM_CLASS } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { DriverService } from "../../services/driver.service";
import type { RacerService } from "../../services/racer.service";
import { CHALLENGES, medalOf } from "../challenges/challenge-catalog";
import type { ThemeRules, ThemeStep } from "../challenges/theme-rules";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { GLIDE_OPEN_TICKS, Glider } from "../progression/glider";
import { type Crag, cragAt } from "../progression/climber";
import { driving, readIsland } from "../tiny/island-bench";
import { AIR_CHALLENGES } from "./air-catalog";
import {
  BAGS,
  type AirPlay,
  DROPS,
  GATES,
  LINE,
  PLANE_TIME,
  airRules,
  landingPoints,
} from "./air-rules";
import { AirTraffic } from "./air-traffic";
import { ODETTE, TALKERS } from "./airport-folk";
import {
  HANGAR,
  LEVEL,
  MID,
  PLANES,
  TARGET,
  airportCrags,
  gearOf,
  landAt,
  spotOf,
} from "./airport-layout";
import { GrandTour } from "./grand-tour";

const DT = 1 / 60;
const [TAKEOFF, BAG_RUN, LANDING] = AIR_CHALLENGES;
type Spot = readonly [number, number];
const gap = (a: { x: number; y: number }, [x, y]: Spot) =>
  Math.hypot(a.x - x, a.y - y);

const hits = (crags: readonly Crag[], x: number, y: number) =>
  crags.some((one) => !Number.isNaN(cragAt(one, x, y)));

describe("les trois défis de l'aéroport", () => {
  let island: Island;
  let service: RacerService;
  let terrain: TunnelTerrain;
  let kart: Racer;
  let read: (name: string) => unknown;
  let traffic: AirTraffic;
  beforeAll(async () => {
    ({ island, read } = await readIsland([{ ...MID, r: 1500 }]));
  });

  beforeEach(() => {
    const bench = driving(read);
    ({ service } = bench);
    terrain = new TunnelTerrain(island);
    service.terrain = terrain;
    kart = gridRacer([], ROAM_CLASS, bench.drivers[0], { x: 0, y: 0 }, 0, {});
    traffic = new AirTraffic();
    traffic.clear();
  });

  const put = (x: number, y: number, way: number) => {
    kart.x = kart.prevX = x;
    kart.y = kart.prevY = y;
    kart.rotation = kart.heading = way;
    kart.angle = (way * Math.PI) / 180;
    kart.speed = kart.accelerationLevel = 0;
    kart.airborne = false;
    terrain.attend(LEVEL);
    terrain.place(x, y);
    service.resetHeight(kart);
  };
  const drive = (gas: boolean, back: boolean, steer: number) => {
    terrain.attend(kart.h);
    service.move(
      kart,
      back
        ? MoveAction.go_backward
        : gas
          ? MoveAction.go_forward
          : MoveAction.no_move
    );
    service.steer(kart, {
      [MoveAction.turn_left]: steer < 0,
      [MoveAction.turn_right]: steer > 0,
      [MoveAction.no_turn]: steer === 0,
    } as Actions);
    terrain.follow(kart.x, kart.y, kart.h, kart.airborne);
    terrain.attend(kart.h);
    const push = traffic.wheels(kart);
    if (push) {
      kart.x += push.dx;
      kart.y += push.dy;
    }
  };
  const off = ([x, y]: Spot) => {
    const aim = (Math.atan2(x - kart.x, y - kart.y) * 180) / Math.PI;
    return ((((aim - kart.rotation + 180) % 360) + 360) % 360) - 180;
  };
  const sample = () => ({
    x: kart.x,
    y: kart.y,
    h: kart.h,
    speed: kart.speed,
    airborne: kart.airborne,
    vz: kart.vz,
    wallHits: kart.wallHits,
  });

  /** Un pilote propre, sans dérapage ni turbo, par ces points ; sa fin */
  const trail: string[] = [];
  const run = (rules: ThemeRules, next: () => Spot, limit = 150) => {
    let done: ThemeStep["done"];
    let t = 0;
    for (; t < limit && !done; t += DT) {
      const to = next();
      if (Math.round(t * 60) % 90 === 0) {
        trail.push(
          `${kart.x.toFixed(0)},${kart.y.toFixed(0)},${kart.wallHits}`
        );
      }
      const left = off(to);
      const wide = Math.abs(left);
      const near = gap(kart, to);
      const slow = wide > 18 && near < wide * 6 && kart.speed > 1.3;
      drive(!slow, slow && kart.speed > 2, wide < 4 ? 0 : left > 0 ? -1 : 1);
      service.updateHeight(kart);
      traffic.led = rules.state.air?.plane ?? null;
      traffic.tick(DT, kart, false);
      ({ done } = rules.step(sample(), t, DT));
    }
    return { done, t };
  };

  it("sont en ville, chacun à côté de son hôte", () => {
    for (const one of AIR_CHALLENGES) {
      expect(CHALLENGES).toContain(one);
      const start = one.start!;
      const host = TALKERS.find(({ name }) => name.startsWith(start.name));
      expect(host, one.id).toBeDefined();
      expect(gap(start, [host!.x, host!.y]), one.id).toBeLessThan(95);
      expect(landAt(start.x, start.y)).toBeGreaterThan(30);
    }
  });

  it("portes et ronds : sur le béton, loin de tout ce qui arrête", () => {
    const crags = airportCrags();
    for (const { x, y, half } of [...GATES, LINE]) {
      expect(landAt(x, y)).toBeGreaterThan(half);
      expect(hits(crags, x, y)).toBe(false);
    }
    for (const { x, y } of DROPS) {
      expect(hits(crags, x, y)).toBe(false);
    }
  });

  it("le décollage : une conduite propre bat l'avion de peu, l'or demande mieux", () => {
    const rules = airRules(TAKEOFF);
    const { x, y } = TAKEOFF.start!;
    put(x, y, TAKEOFF.rotation);
    const { done, t } = run(rules, () => {
      const one = [...GATES, LINE][rules.state.air!.gate!];
      return [one.x, one.y + (one === LINE ? 60 : 0)];
    });
    const said = `${t.toFixed(1)} s, avion ${PLANE_TIME.toFixed(1)} s, ${done?.value} ${trail.join(" ")}`;
    expect(medalOf(TAKEOFF, done?.value ?? null), said).toBe(2);
    expect(kart.wallHits, said).toBe(0);
    // (l'avion du jeu suit celui du défi, puis finit son vol tout seul)
    traffic.led = null;
    const [jaune] = traffic.others;
    expect(jaune.route).not.toBeNull();
    for (let n = 0; n < 60 * 60 && !jaune.gone; n++) {
      traffic.tick(DT, kart, false);
    }
    expect(jaune.gone).toBe(true);
  });

  it("le décollage : resté sur place, l'avion s'en va et c'est fini", () => {
    const rules = airRules(TAKEOFF);
    let done: ThemeStep["done"];
    put(TAKEOFF.start!.x, TAKEOFF.start!.y, 180);
    for (let t = 0; t < 90 && !done; t += DT) {
      ({ done } = rules.step(sample(), t, DT));
    }
    expect(done).toEqual({ value: null, detail: [{ key: "th.takeoff.gone" }] });
  });

  it("les bagages : une conduite propre a l'argent, l'or demande mieux", () => {
    const rules = airRules(BAG_RUN);
    const { x, y } = BAG_RUN.start!;
    put(x, y, BAG_RUN.rotation);
    const play: AirPlay = rules.state.air!;
    // Le retour au hangar : par la porte ouest
    const { done, t } = run(rules, () => {
      const [bag] = play.bags!;
      if (bag === undefined) {
        const lined = Math.abs(kart.y - HANGAR.y) < 30;
        return lined || kart.x > 960 || kart.x < 640
          ? [820, HANGAR.y]
          : [636, 14_150];
      }
      if (kart.y > 14_080) {
        return kart.x > 690 ? [660, HANGAR.y] : [640, 14_000];
      }
      const to = DROPS[bag];
      // (le camion-citerne est au milieu : on le contourne)
      const across = Math.abs(kart.y - to.y) > 60;
      return [across ? 632 : to.x - 16, to.y];
    });
    const said = `${t.toFixed(1)} s ${trail.join(" ")}`;
    expect(play.given, said).toBe(BAGS);
    expect(medalOf(BAG_RUN, done?.value ?? null), said).toBe(2);
  });

  it("les bagages : la mauvaise couleur ne compte pas", () => {
    const rules = airRules(BAG_RUN);
    const at = (x: number, y: number) =>
      rules.step({ ...sample(), x, y, h: LEVEL }, 1, DT);
    at(DROPS[0].x, DROPS[0].y);
    expect(rules.state.count).toEqual([0, BAGS]);
    expect(at(820, HANGAR.y).gain?.key).toBe("th.bags.loaded");
    expect(at(DROPS[1].x, DROPS[1].y)).toEqual({});
    expect(at(DROPS[0].x, DROPS[0].y).gain?.key).toBe("th.bags.given");
    expect(rules.state.aim).toBe(DROPS[2]);
  });

  /** Sauter à cette distance de la cible, voile ouverte ; plonger s'il le faut */
  const falls: string[] = [];
  const fall = (leap: number, skilled: boolean) => {
    const rules = airRules(LANDING);
    const tour = new GrandTour(traffic.tour);
    const glider = new Glider([]);
    let flight = 0;
    let t = 0;
    let done: ThemeStep["done"];
    put(LANDING.start!.x, LANDING.start!.y, 0);
    const centre: Spot = [TARGET.x, TARGET.y];
    for (; t < 200 && !done; t += DT) {
      ({ done } = rules.step(sample(), t, DT));
      const play = rules.state.air!;
      if (play.flight! > flight) {
        flight = play.flight!;
        tour.drop(kart);
      }
      traffic.tick(DT, kart, tour.aboard);
      tour.rampTick(DT);
      if (tour.aboard) {
        const event = tour.tick(kart, 0, gap(kart, centre) < leap, DT);
        terrain.attend(kart.h);
        if (event === "jump") {
          terrain.place(kart.x, kart.y);
          kart.airborne = true;
          kart.airTicks = GLIDE_OPEN_TICKS;
          kart.vz = -0.3;
          kart.accelerationLevel =
            TestBed.inject(DriverService).getCarMaxSpeed(kart);
        }
        continue;
      }
      if (!kart.airborne) {
        if (tour.sailing) {
          falls.push(
            `${kart.x.toFixed(0)},${kart.y.toFixed(0)},${kart.h.toFixed(0)} ${t.toFixed(1)}`
          );
        }
        tour.sailing = false;
        drive(false, true, 0);
        service.updateHeight(kart);
        continue;
      }
      const left = off(centre);
      const near = gap(kart, centre);
      // (freiner dès que la pente vers la cible passe sous celle de la voile)
      const dive = skilled && kart.h - LEVEL > near * 0.2;
      const steady = !skilled || Math.abs(left) < 3;
      drive(false, false, steady ? 0 : left > 0 ? -1 : 1);
      glider.tick(kart, {
        held: tour.sailing,
        dive,
        may: tour.sailing,
        ground: LEVEL,
        gas: false,
      });
      if (kart.glideVz !== null) {
        kart.accelerationLevel = glider.level(
          kart.accelerationLevel,
          TestBed.inject(DriverService).getCarMaxSpeed(kart),
          kart.difficulty
        );
      }
      service.updateHeight(kart);
    }
    return { done, t, tour };
  };

  it("le saut : bien visé, l'or ; lâché n'importe quand, pas de médaille", () => {
    const { done, t } = fall(1000, true);
    const said = `${done?.value} points, ${t.toFixed(1)} s, ${JSON.stringify(done?.detail)} ${falls.join(" | ")}`;
    expect(done?.value, said).toBeGreaterThan(188);
    expect(medalOf(LANDING, done?.value ?? null), said).toBe(3);
    expect(t, said).toBeLessThan(75);
    expect(fall(420, false).done?.value).toBeLessThan(60);
  });

  it("le saut : sans jamais sauter, la rampe le fait glisser", () => {
    const { done } = fall(-1, true);
    expect(done).toBeDefined();
  });

  it("les points : cent au centre, rien hors de la cible", () => {
    expect(landingPoints(0)).toBe(100);
    expect(landingPoints(8)).toBe(100);
    expect(landingPoints(52)).toBe(50);
    expect(landingPoints(TARGET.r)).toBe(0);
    expect(landingPoints(900)).toBe(0);
  });

  it("personne n'est sous une roue garée", () => {
    for (const { x, y, id } of [...TALKERS, { ...ODETTE, id: "odette" }]) {
      for (const plane of PLANES) {
        for (const [u, v, r] of gearOf(plane.kind)) {
          expect(gap({ x, y }, spotOf(plane, u, v)), id).toBeGreaterThan(r + 6);
        }
      }
    }
  });
});
