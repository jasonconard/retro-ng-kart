// @ts-expect-error: node (vitest), the types come without it
import { readFileSync } from "node:fs";
import type { Racer } from "../../models/racer";
import { SKY_ISLETS } from "../progression/glide-places";
import { AirTraffic } from "./air-traffic";
import { LEVEL, PLANES, PLANE_SIZES, gearOf, landAt } from "./airport-layout";
import { ROUNDS, type Route, TOUR_ROUTE, planePose } from "./flight-path";
import { BOARD, GrandTour } from "./grand-tour";

const DT = 1 / 60;
const NOBODY = { x: 1150, y: 13_496, h: LEVEL };
const racer = () =>
  ({ ...BOARD, h: LEVEL, rotation: 90, prevRotation: 90 }) as unknown as Racer;
const routes: [string, Route][] = [
  ["tour", TOUR_ROUTE],
  ...ROUNDS.flatMap(({ id, away, home }): [string, Route][] => [
    [`${id} part`, away],
    [`${id} revient`, home],
  ]),
];
/** Ce que dure un trajet que rien n'arrête (s) */
function lasts(route: Route): number {
  const pose = planePose();
  let [s, t] = [0, 0];
  while (s < route.length - 0.5 && t < 600) {
    s += Math.max(14, route.at(s, pose).limit) * DT;
    t += DT;
  }
  return t;
}

describe("les avions de l'aéroport", () => {
  it.each(routes)(
    "%s : pas d'à-coup, au sol il reste sur la terre",
    (_, route) => {
      const [a, b] = [planePose(), planePose()];
      for (let s = 0; s + 5 < route.length; s += 5) {
        route.at(s, a);
        route.at(s + 5, b);
        expect(Math.abs(b.turn - a.turn)).toBeLessThan(0.16);
        expect(Math.abs(a.pitch)).toBeLessThan(0.3);
        expect(a.z).toBeGreaterThanOrEqual(LEVEL - 0.01);
        if (a.z < LEVEL + 0.5) {
          expect(landAt(a.x, a.y), `${a.x} ${a.y}`).toBeGreaterThan(40);
        }
      }
    }
  );

  it("chaque trajet part de sa place, ou y revient, bien tourné", () => {
    const pose = planePose();
    const at = (id: string, route: Route, s: number) => {
      const plane = PLANES.find((one) => one.id === id)!;
      route.at(s, pose);
      expect(Math.hypot(pose.x - plane.x, pose.y - plane.y)).toBeLessThan(1);
      expect(Math.cos(pose.turn - plane.turn)).toBeCloseTo(1, 2);
    };
    at("tour", TOUR_ROUTE, 0);
    at("tour", TOUR_ROUTE, TOUR_ROUTE.length);
    for (const { id, away, home } of ROUNDS) {
      at(id, away, 0);
      at(id, home, home.length);
    }
  });

  it("le tour complet dure un peu plus de deux minutes", () => {
    const time = lasts(TOUR_ROUTE);
    expect(time).toBeGreaterThan(110);
    expect(time).toBeLessThan(155);
  });

  it("en vol, il passe loin des îles du ciel et des ponts", () => {
    const root = "src/assets/hub/island1/";
    const info = JSON.parse(readFileSync(`${root}island.json`, "utf8"));
    const pose = planePose();
    // (tout ce qui est trop près, dit d'un coup : des milliers de points)
    const close = new Set<string>();
    const near = (
      x: number,
      y: number,
      z: number,
      wide: number,
      high: number
    ) =>
      Math.hypot(pose.x - x, pose.y - y) < wide && Math.abs(pose.z - z) < high;
    for (let s = TOUR_ROUTE.clear; s < TOUR_ROUTE.approach; s += 60) {
      TOUR_ROUTE.at(s, pose);
      for (const { id, x, y, radius, top } of SKY_ISLETS) {
        if (near(x, y, top, radius + 250, 160)) {
          close.add(id);
        }
      }
      for (const { id, line } of info.decks) {
        for (const [x, y, z] of line) {
          if (near(x, y, z, 220, 120)) {
            close.add(id);
          }
        }
      }
    }
    expect([...close]).toEqual([]);
  });

  it("au pas, un avion s'arrête devant le joueur et attend", () => {
    const traffic = new AirTraffic();
    const [mover] = traffic.others;
    const player = { x: 600, y: 13_300, h: LEVEL };
    for (let k = 0; k < 60 * 60; k++) {
      traffic.tick(DT, player, false);
      expect(traffic.wheels(player)).toBeNull();
    }
    expect(mover.v).toBeLessThan(0.5);
    expect(mover.pose.y).toBeGreaterThan(player.y);
    for (let k = 0; k < 60 * 8; k++) {
      traffic.tick(DT, NOBODY, false);
    }
    expect(mover.v).toBeGreaterThan(20);
  });

  it("lancé sur la piste, il saute par-dessus le joueur", () => {
    for (const y of [13_100, 13_350, 13_560]) {
      const traffic = new AirTraffic();
      const player = { x: 430, y, h: LEVEL };
      const [mover] = traffic.others;
      let [over, passed] = [Infinity, false];
      for (let k = 0; k < 60 * 90; k++) {
        const fast = mover.v > 132;
        traffic.tick(DT, player, false);
        expect(traffic.wheels(player), `${y}`).toBeNull();
        const { pose } = mover;
        if (mover.route && fast && Math.abs(pose.y - y) < 45) {
          over = Math.min(over, pose.z + mover.hop - LEVEL);
          passed = true;
        }
      }
      if (passed) {
        expect(over, `${y}`).toBeGreaterThan(20);
      }
    }
  });

  it("dix minutes de vie : ils partent, ils reviennent, jamais l'un dans l'autre", () => {
    const traffic = new AirTraffic();
    const seen = new Set<string>();
    for (let k = 0; k < 60 * 600; k++) {
      if (k === 60 * 40 || k === 60 * 290) {
        traffic.tour.start(TOUR_ROUTE);
      }
      traffic.tick(DT, NOBODY, true);
      for (const [n, a] of traffic.all.entries()) {
        if (a.route) {
          seen.add(`${a.id}${a.gone ? " loin" : ""}`);
        }
        for (const b of traffic.all.slice(n + 1)) {
          if (a.gone || b.gone || !a.grounded || !b.grounded) {
            continue;
          }
          const gap = Math.hypot(a.pose.x - b.pose.x, a.pose.y - b.pose.y);
          expect(gap, `${a.id} ${b.id} ${k / 60}`).toBeGreaterThan(105);
        }
      }
    }
    expect([...seen].sort((a, b) => a.localeCompare(b))).toEqual([
      "jaune",
      "jaune loin",
      "tour",
      "vert",
      "vert loin",
    ]);
  });

  it("les roues écartent le kart, on passe entre elles", () => {
    const traffic = new AirTraffic();
    const { x, y } = traffic.tour.pose;
    const [[u]] = gearOf("tour");
    const push = traffic.wheels({ x: x + 2, y: y - u, h: LEVEL });
    expect(push?.dx).toBeGreaterThan(5);
    expect(traffic.wheels({ x, y: y - 30, h: LEVEL })).toBeNull();
    expect(PLANE_SIZES.tour.axis).toBeGreaterThan(25);
  });
});

describe("le Grand Tour", () => {
  function ride(jumpAt = Infinity) {
    const traffic = new AirTraffic();
    const tour = new GrandTour(traffic.tour);
    const player = racer();
    tour.board(player);
    let t = 0;
    let [step, open] = [0, 0];
    for (; t < 240; t += DT) {
      traffic.tick(DT, player, tour.aboard);
      tour.rampTick(DT);
      const event = tour.tick(player, 0, t > jumpAt, DT);
      if (t > 0.05) {
        step = Math.max(
          step,
          Math.hypot(player.x - player.prevX, player.y - player.prevY)
        );
      }
      open ||= tour.ready ? t : 0;
      if (event) {
        return { event, t, step, open, player, tour, traffic };
      }
    }
    throw new Error("il n'est jamais redescendu");
  }

  it("on monte derrière lui, seulement quand il est garé", () => {
    const traffic = new AirTraffic();
    const tour = new GrandTour(traffic.tour);
    expect(tour.near(BOARD.x + 20, BOARD.y, LEVEL)).toBe(true);
    expect(tour.near(BOARD.x, BOARD.y, LEVEL + 60)).toBe(false);
    traffic.tour.start(TOUR_ROUTE);
    expect(tour.near(BOARD.x, BOARD.y, LEVEL)).toBe(false);
  });

  it("qui reste à bord redescend au parking, sans saut brusque", () => {
    const { event, step, player, tour, traffic, t, open } = ride();
    expect(event).toBe("done");
    expect(step).toBeLessThan(12.5);
    expect(Math.hypot(player.x - BOARD.x, player.y - BOARD.y)).toBeLessThan(1);
    expect(player.h).toBeCloseTo(LEVEL);
    expect(tour.aboard || traffic.tour.route).toBeFalsy();
    expect(t).toBeLessThan(170);
    expect(open).toBeLessThan(45);
  });

  it("on saute rampe ouverte : la voile est prêtée, l'avion continue sans nous", () => {
    const { event, player, tour, traffic } = ride(60);
    expect(event).toBe("jump");
    expect(tour.sailing).toBe(true);
    expect(player.h).toBeGreaterThan(300);
    expect(tour.aboard).toBe(false);
    for (let k = 0; k < 60 * 150 && traffic.tour.route; k++) {
      traffic.tick(DT, player, false);
      tour.rampTick(DT);
    }
    expect(traffic.tour.route).toBeNull();
    for (let k = 0; k < 120; k++) {
      tour.rampTick(DT);
    }
    expect(tour.near(BOARD.x, BOARD.y, LEVEL)).toBe(true);
  });
});
