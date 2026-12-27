import { BufferGeometry, InstancedMesh, Mesh, Scene } from "three";
import { LAVA_PASSAGES, LAVA_POSTS } from "../progression/obsidian-places";
import { cityBlocks, STREET_LANTERNS } from "./city-layout";
import { STREETS } from "./city.data";
import { foundryBlocks } from "./foundry-layout";
import { hammerLift, kick, SHAKE, struck } from "./machines";
import { HALT, PACE, Train, type TrainNews } from "./train";
import {
  CARS,
  carPose,
  FLAT,
  FLOOR,
  LOOP,
  nearestRail,
  pose,
  RAIL_WORKERS,
  railBlocks,
  railStrips,
  STATION,
  stationStrips,
  stationToMap,
  STOP,
} from "./train-layout";
import { TrainView } from "./train-view";
import { RAIL_STEP, RAILS } from "./train.data";

const kartOn = (train: Train, k: number, u = 0, v = 0) => {
  const { x, y, z, way } = train.car(k);
  return {
    x: x + u * Math.cos(way) - v * Math.sin(way),
    y: y + u * Math.sin(way) + v * Math.cos(way),
    h: z + FLOOR,
    airborne: false,
  };
};

describe("le petit train des forges", () => {
  it("tient sur ses rails : pente douce, virages larges", () => {
    for (let k = 0; k < RAILS.length; k++) {
      const [a, b] = [RAILS[k], RAILS[(k + 1) % RAILS.length]];
      expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeCloseTo(RAIL_STEP, 0);
      expect(Math.abs(b[2] - a[2]) / RAIL_STEP).toBeLessThan(0.13);
      expect(a[2]).toBeGreaterThan(a[3]);
    }
  });

  it("fait le tour et s'arrête à la gare", () => {
    const train = new Train();
    const news: TrainNews[] = [];
    let ticks = 0;
    while (ticks++ < 9000 && !news.includes("arrive")) {
      news.push(...train.tick(null).news);
      expect(train.speed).toBeLessThanOrEqual(PACE);
    }
    expect(news).toEqual(["call", "leave", "arrive"]);
    expect(train.s).toBeCloseTo(STOP);
    // (moins d'une minute de voyage)
    expect(ticks - HALT).toBeLessThan(3600);
  });

  it("met ses wagons plats le long du quai, au même niveau", () => {
    const train = new Train();
    for (const k of [2, 3]) {
      const { x, y, z, way } = train.car(k);
      const [dx, dy] = [x - STATION.x, y - STATION.y];
      const c = Math.cos(STATION.way);
      const s = Math.sin(STATION.way);
      expect(Math.abs(dx * c + dy * s)).toBeLessThan(STATION.long - FLAT.long);
      expect(Math.abs(dy * c - dx * s)).toBeLessThan(1.2);
      expect(Math.cos(way - STATION.way)).toBeGreaterThan(0.999);
      expect(z + FLOOR).toBeCloseTo(STATION.top, 0);
    }
    // (la ville est à droite de la voie)
    expect(stationToMap(0, 30)[1]).toBeLessThan(STATION.y);
  });

  it("emporte un kart posé sur un wagon plat, tout le tour, sans rien heurter", () => {
    const train = new Train();
    const kart = kartOn(train, 2, 5, 4);
    let turned = 0;
    let said = 0;
    for (let k = 0; k < 4000; k++) {
      const { news, ride } = train.tick(kart);
      said += news.filter((one) => one === "aboard").length;
      if (ride) {
        const to = { x: kart.x + ride.dx, y: kart.y + ride.dy };
        for (const blocks of [railBlocks, cityBlocks, foundryBlocks]) {
          expect(blocks(kart, to.x, to.y)).toBe(false);
        }
        expect(train.blocks(kart, to.x, to.y)).toBe(false);
        Object.assign(kart, to);
        turned += ride.turn;
      }
      const floor = train.at(kart.x, kart.y, kart.h);
      expect(floor).not.toBeNaN();
      kart.h = floor;
    }
    expect(said).toBe(1);
    expect(Math.abs(turned)).toBeGreaterThan(300);
  });

  it("n'a pas de plancher pour un kart resté en bas, et l'arrête", () => {
    const train = new Train();
    const { x, y, z, way } = train.car(2);
    const side = (v: number) =>
      [x - Math.sin(way) * v, y + Math.cos(way) * v] as const;
    expect(train.at(x, y, z)).toBeNaN();
    const [fx, fy] = side(-24);
    expect(train.blocks({ x: fx, y: fy, h: z }, ...side(-14))).toBe(true);
    expect(train.blocks({ x: fx, y: fy, h: z + FLOOR }, ...side(-14))).toBe(
      false
    );
    // (la locomotive, elle, arrête aussi celui du quai)
    const nose = train.car(0);
    expect(
      train.blocks(
        { x: nose.x, y: nose.y - 30, h: nose.z + FLOOR },
        nose.x,
        nose.y - 9
      )
    ).toBe(true);
  });

  it("freine devant un kart arrêté sur la voie, puis le chasse sans l'écraser", () => {
    const train = new Train();
    const { x, y, z } = carPose(STOP + 260, 4, pose());
    const kart = { x, y, h: z, airborne: false };
    let [stopped, pushed] = [false, false];
    for (let k = 0; k < 3000; k++) {
      const { ride } = train.tick(kart);
      stopped ||= train.waiting > 60 && train.speed === 0;
      if (ride) {
        pushed = true;
        kart.x += ride.dx;
        kart.y += ride.dy;
      }
    }
    expect(stopped).toBe(true);
    expect(pushed).toBe(true);
    expect(Math.hypot(kart.x - x, kart.y - y)).toBeGreaterThan(9);
  });

  it("laisse passer sous ses viaducs et le long de ses rues", () => {
    for (const { id, path } of LAVA_PASSAGES) {
      for (let k = 1; k < path.length; k++) {
        const [a, b] = [path[k - 1], path[k]];
        const parts = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3);
        let from = { x: a[0], y: a[1], h: 67 };
        for (let n = 1; n <= parts; n++) {
          const t = n / parts;
          const to = {
            x: a[0] + (b[0] - a[0]) * t,
            y: a[1] + (b[1] - a[1]) * t,
            h: 67,
          };
          expect(railBlocks(from, to.x, to.y), `${id} ${to.x} ${to.y}`).toBe(
            false
          );
          from = to;
        }
      }
    }
    for (const { line } of STREETS) {
      for (const [x, y, z] of line) {
        expect(railBlocks({ x: x + 9, y, h: z }, x, y)).toBe(false);
      }
    }
    // (le tablier passe assez haut au-dessus de la lave)
    const over = railStrips().filter(({ a }) => a[2] > 86);
    expect(over.length).toBeGreaterThan(15);
  });

  it("garde lanternes et bornes de lave loin de ses wagons", () => {
    for (const [x, y] of [
      ...STREET_LANTERNS,
      ...LAVA_POSTS.map((one) => [one.x, one.y] as const),
    ]) {
      expect(nearestRail(x, y).off, `${x} ${y}`).toBeGreaterThan(18);
    }
  });

  it("monte sur le quai par ses deux rampes", () => {
    const [deck, west, east] = stationStrips();
    expect(deck.a[2]).toBe(STATION.top);
    for (const ramp of [west, east]) {
      const long = Math.hypot(ramp.b[0] - ramp.a[0], ramp.b[1] - ramp.a[1]);
      expect(Math.abs(ramp.b[2] - ramp.a[2]) / long).toBeLessThan(0.2);
    }
    for (const { u, v, z = 0 } of RAIL_WORKERS) {
      expect(railBlocks({ x: u + 9, y: v, h: z }, u, v)).toBe(true);
    }
  });

  it("frappe toutes les cinq secondes et secoue le kart selon sa distance", () => {
    expect(struck(4.99, 5.01)).toBe(true);
    expect(struck(5.01, 5.03)).toBe(false);
    expect(hammerLift(5)).toBe(0);
    expect(hammerLift(4.6)).toBeCloseTo(25);
    expect(kick(30)).toBeGreaterThan(kick(120));
    expect(kick(SHAKE + 1)).toBe(0);
  });

  it("reste léger, et se range", () => {
    const [scene, far] = [new Scene(), new Scene()];
    const view = new TrainView(scene, far, 2400);
    const train = new Train();
    for (let k = 0; k < 700; k++) {
      train.tick(null);
      view.render(0.016, 0.5, train, k / 60, 25_100, 7400, null);
    }
    const count = (root: Scene) => {
      let sum = 0;
      root.traverse((one) => {
        if (one instanceof Mesh) {
          const at = (one.geometry as BufferGeometry).getAttribute("position");
          expect(at.array.some(Number.isNaN), one.name).toBe(false);
          sum +=
            (at.count / 3) * (one instanceof InstancedMesh ? one.count : 1);
        }
      });
      return sum;
    };
    console.info("train :", count(scene), "de loin :", count(far));
    expect(count(scene)).toBeLessThan(60_000);
    expect(count(far)).toBeLessThan(3200);
    expect(LOOP).toBeGreaterThan(CARS.length * 100);
    view.dispose();
    expect(scene.children.length + far.children.length).toBe(0);
  });
});
