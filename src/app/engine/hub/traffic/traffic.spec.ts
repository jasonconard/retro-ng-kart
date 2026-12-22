import { describe, expect, it } from "vitest";
import { Lane, Link, ROAD, TrafficInfo, TrafficNet } from "./traffic-net";
import {
  Obstacle,
  STUCK_AFTER,
  TrafficKart,
  TrafficSim,
  TrafficView,
  Vehicle,
} from "./traffic-sim";
import { TRAFFIC_SHAPES, trafficModel } from "./traffic-models";
import { VEHICLES } from "./traffic-sim";

/** Une grille de `n` × `n` carrefours tous les 150 px, un feu au carrefour `lit` */
function grid(n = 5, lit = -1, kind = 1): TrafficInfo {
  const info: TrafficInfo = { nodes: [], roads: [] };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      info.nodes.push([i * 150, j * 150, k === lit ? kind : 0]);
      for (const [di, dj] of [
        [1, 0],
        [0, 1],
      ]) {
        if (i + di < n && j + dj < n) {
          info.roads.push({
            a: k,
            b: (j + dj) * n + i + di,
            h: 16,
            k: ROAD.street,
            o: 5,
            t: [28, 28],
            p: [i * 150, j * 150, (i + di) * 150, (j + dj) * 150],
          });
        }
      }
    }
  }
  return info;
}

const VIEW: TrafficView = { x: 300, y: 300, dx: 0, dy: -1 };
const run = (
  sim: TrafficSim,
  seconds: number,
  each?: (time: number) => void,
  things: Obstacle[] = [],
  view = VIEW,
  from = 0
) => {
  for (let t = 0; t < seconds; t += 1 / 30) {
    sim.step(1 / 30, from + t, view, things);
    each?.(from + t);
  }
};
const laneFrom = (net: TrafficNet, from: number, to: number) =>
  net.lanes.find((lane) => lane.from === from && lane.to === to) as Lane;

describe("TrafficNet", () => {
  const net = new TrafficNet(grid());

  it("une voie par sens, à droite de l'axe", () => {
    const east = laneFrom(net, 0, 1);
    const west = laneFrom(net, 1, 0);
    // (vers l'est, la droite est au sud : y plus grand)
    expect(east.track.at(10, { x: 0, y: 0 }).y).toBeCloseTo(5);
    expect(west.track.at(10, { x: 0, y: 0 }).y).toBeCloseTo(-5);
    expect(east.track.length).toBeCloseTo(94);
  });

  it("ses courbes joignent les voies, sans demi-tour à un carrefour", () => {
    for (const link of net.links) {
      const a = link.from.track.at(link.from.track.length, { x: 0, y: 0 });
      const b = link.track.at(0, { x: 0, y: 0 });
      const c = link.track.at(link.track.length, { x: 0, y: 0 });
      const d = link.to.track.at(0, { x: 0, y: 0 });
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.1);
      expect(Math.hypot(c.x - d.x, c.y - d.y)).toBeLessThan(0.1);
      expect(link.turn).not.toBe("uturn");
    }
  });

  it("un virage à droite reste sur la chaussée", () => {
    const lane = laneFrom(net, 11, 12);
    const right = lane.links.find((link) => link.turn === "right") as Link;
    // (de l'ouest vers le sud ; l'angle du trottoir : (-16, +16) arrondi à 7)
    for (let s = 0; s < right.track.length; s += 2) {
      const p = right.track.at(s, { x: 0, y: 0 });
      const x = p.x - 300;
      const y = p.y - 300;
      if (x < -23 || y > 23) {
        continue;
      }
      expect(Math.hypot(x + 23, y - 23)).toBeGreaterThan(7 + 3.2);
    }
  });

  it("deux sens opposés ne se gênent pas, deux rues qui se croisent si", () => {
    const pick = (from: number, to: number) =>
      laneFrom(net, from, 12).links.find((link) => link.to.to === to) as Link;
    const east = pick(11, 13);
    const west = pick(13, 11);
    const south = pick(7, 17);
    expect(net.clash(east, west)).toBe(false);
    expect(net.clash(east, south)).toBe(true);
  });
});

describe("TrafficSim", () => {
  it("roule sur ses voies, sans jamais se rentrer dedans", () => {
    const sim = new TrafficSim(new TrafficNet(grid(7)), 20, 700, 6);
    let least = Infinity;
    let moved = 0;
    let steps = 0;
    run(
      sim,
      120,
      () => {
        const list = sim.vehicles;
        steps++;
        moved += list.filter((v) => v.speed > 10).length / (list.length || 1);
        for (let i = 0; i < list.length; i++) {
          for (let j = i + 1; j < list.length; j++) {
            least = Math.min(least, overlap(list[i], list[j]));
          }
        }
      },
      [],
      { x: 450, y: 450, dx: 0, dy: -1 }
    );
    expect(sim.vehicles.length).toBeGreaterThan(10);
    // (l'écart entre deux carrosseries : jamais l'une dans l'autre)
    expect(least).toBeGreaterThan(-0.6);
    // (de la circulation, pas un bouchon)
    expect(moved / steps).toBeGreaterThan(0.6);
  });

  it("s'arrête au feu rouge que le shader montre, repart au vert", () => {
    for (const kind of [1, 2]) {
      const net = new TrafficNet(grid(5, 12, kind));
      // (la tête +y règle le nord-sud d'un feu 1 : rouge les 6 premières secondes)
      const north = laneFrom(net, 7, 12);
      const west = laneFrom(net, 11, 12);
      expect(net.green(north, 2, 6) > 0).toBe(kind === 2);
      expect(net.green(west, 2, 6) > 0).toBe(kind === 1);
      expect(net.green(north, 8, 6) > 0).toBe(kind === 1);
      expect(net.green(west, 8, 6) > 0).toBe(kind === 2);
      const red = kind === 1 ? north : west;
      const sim = new TrafficSim(net, 0, 700, 6);
      const v = sim.add("hatch", red, 30, true);
      run(sim, 5.5);
      expect(v.why).toBe("feu");
      expect(v.speed).toBeLessThan(1);
      expect(v.s + v.spec.half).toBeLessThanOrEqual(red.track.length + 0.5);
      run(sim, 4, undefined, [], VIEW, 6.1);
      expect(v.now).not.toBe(red);
    }
  });

  it("attendre au feu, même en file, n'est pas être bloqué", () => {
    const net = new TrafficNet(grid(5, 12, 1));
    const sim = new TrafficSim(net, 0, 700, 1000);
    const lane = laneFrom(net, 7, 12);
    const first = sim.add("hatch", lane, 60, true);
    const second = sim.add("taxi", lane, 20, true);
    run(sim, STUCK_AFTER + 5);
    expect([first.why, second.why]).toEqual(["feu", "obstacle"]);
    expect(first.stuck + second.stuck).toBe(0);
    expect(sim.vehicles.length).toBe(2);
  });

  it("freine derrière le kart, puis repart quand il s'en va", () => {
    const net = new TrafficNet(grid());
    const sim = new TrafficSim(net, 0, 700, 6);
    const lane = laneFrom(net, 11, 12);
    const v = sim.add("van", lane, 12, true);
    const kart = lane.track.at(70, { x: 0, y: 0 });
    run(sim, 4, undefined, [{ x: kart.x, y: kart.y, r: 4 }]);
    expect(v.speed).toBeLessThan(1);
    expect(v.why).toBe("obstacle");
    expect(kart.x - v.x - v.spec.half - 4).toBeGreaterThan(0.5);
    run(sim, 3);
    expect(v.speed).toBeGreaterThan(15);
  });

  it("bloqué longtemps, il part quand on ne le voit pas", () => {
    const net = new TrafficNet(grid());
    const sim = new TrafficSim(net, 0, 700, 6);
    const lane = laneFrom(net, 21, 22);
    sim.add("hatch", lane, 20, true);
    const wall = lane.track.at(60, { x: 0, y: 0 });
    const things = [{ x: wall.x, y: wall.y, r: 6 }];
    // (en vue, tout près : il reste ; dans le dos de la caméra : il s'en va)
    const near = { x: wall.x, y: wall.y + 20, dx: 0, dy: -1 };
    run(sim, STUCK_AFTER + 6, undefined, things, near);
    expect(sim.vehicles.length).toBe(1);
    const back = { x: wall.x, y: wall.y - 250, dx: 0, dy: -1 };
    run(sim, 1, undefined, things, back);
    expect(sim.vehicles.length).toBe(0);
  });

  it("naît loin ou dans le dos, jamais devant la caméra", () => {
    const sim = new TrafficSim(new TrafficNet(grid(12)), 20, 700, 6);
    const view = { x: 800, y: 800, dx: 0, dy: -1 };
    run(sim, 0.1, undefined, [], view);
    const known = new Set(sim.vehicles.map((v) => v.id));
    const born: Vehicle[] = [];
    run(
      sim,
      90,
      () => {
        for (const v of sim.vehicles) {
          if (!known.has(v.id)) {
            known.add(v.id);
            born.push({ ...v });
          }
        }
      },
      [],
      view
    );
    expect(born.length).toBeGreaterThan(3);
    for (const v of born) {
      const d = Math.hypot(v.x - view.x, v.y - view.y);
      expect(d > 700 * 0.7 || (d > 200 && v.y > view.y)).toBe(true);
    }
  });

  it("se vide pendant une course ou un défi", () => {
    const sim = new TrafficSim(new TrafficNet(grid(7)), 20, 700, 6);
    run(sim, 1);
    expect(sim.vehicles.length).toBeGreaterThan(5);
    for (let k = 0; k < 30; k++) {
      sim.step(1 / 30, 1, VIEW, [], false);
    }
    expect(sim.vehicles.length).toBe(0);
  });
});

describe("le contact avec le kart", () => {
  const start = (walled: boolean) => {
    const net = new TrafficNet(grid());
    const sim = new TrafficSim(net, 0, 700, 6);
    const v = sim.add("hatch", laneFrom(net, 11, 12), 50, true);
    v.speed = 0;
    const state = { speed: 4, slowed: 0 };
    const kart: TrafficKart = {
      x: v.x,
      y: v.y + 5.5,
      above: 0,
      dx: 0,
      dy: -1,
      move: (dx, dy) => {
        if (walled) {
          return false;
        }
        kart.x += dx;
        kart.y += dy;
        return true;
      },
      slow: (keep) => {
        state.speed *= keep;
        state.slowed++;
      },
    };
    return { sim, v, kart, state };
  };

  it("le repousse et le ralentit, sans l'arrêter net", () => {
    const { sim, v, kart, state } = start(false);
    expect(sim.contact(1 / 60, kart)).toBe(v);
    expect(state.speed).toBeGreaterThan(1.5);
    expect(state.speed).toBeLessThan(4);
    for (let k = 0; k < 20; k++) {
      expect(sim.contact(1 / 60, kart)).toBeNull();
    }
    expect(Math.abs(kart.y - v.y)).toBeGreaterThanOrEqual(6.3);
  });

  it("appuyé derrière elle, il la contourne sans la traverser", () => {
    const { sim, v, kart, state } = start(false);
    // (juste derrière, à fond dans son sens)
    Object.assign(kart, { x: v.x - 20, y: v.y, dx: 1, dy: 0 });
    let inside = 0;
    for (let k = 0; k < 240 && kart.x < v.x + 20; k++) {
      kart.x += Math.min(1, 0.2 + state.speed);
      sim.contact(1 / 60, kart);
      state.speed = Math.min(1, state.speed + 0.02);
      const deep = Math.min(
        v.spec.half - Math.abs(kart.x - v.x),
        v.spec.wide - Math.abs(kart.y - v.y)
      );
      inside = Math.max(inside, deep);
    }
    expect(kart.x).toBeGreaterThan(v.x + 19);
    expect(inside).toBeLessThan(0.5);
  });

  it("contre un mur, la voiture ne le retient plus", () => {
    const { sim, v, kart, state } = start(true);
    sim.contact(1 / 60, kart);
    expect(v.ghost).toBe(true);
    const { slowed } = state;
    sim.contact(1 / 60, kart);
    expect(state.slowed).toBe(slowed);
    // (quittée : solide de nouveau)
    kart.y += 40;
    sim.contact(1 / 60, kart);
    expect(v.ghost).toBe(false);
  });

  it("un kart qui saute par-dessus ne la touche pas", () => {
    const { sim, kart } = start(false);
    kart.above = 8;
    expect(sim.contact(1 / 60, kart)).toBeNull();
  });
});

describe("les modèles", () => {
  it.each(TRAFFIC_SHAPES)(
    "%s : léger, à sa taille, l'avant vers +x",
    (shape) => {
      const model = trafficModel(shape)!;
      expect(model).toBeTruthy();
      model.computeBoundingBox();
      const { min, max } = model.boundingBox!;
      const spec = VEHICLES[shape];
      expect(max.x).toBeLessThan(spec.half + 0.8);
      expect(max.x).toBeGreaterThan(spec.half - 1.2);
      expect(-min.x).toBeLessThan(spec.half + 0.8);
      expect(max.y).toBeLessThan(spec.wide + 1);
      expect(max.z).toBeLessThan(spec.high + 1);
      expect(model.getAttribute("position").count / 3).toBeLessThan(700);
      // (des phares devant, des feux derrière)
      const color = model.getAttribute("color");
      const position = model.getAttribute("position");
      const marks = new Map<number, number>();
      for (let i = 0; i < color.count; i++) {
        const mark = Math.floor((color.getY(i) + 0.01) / 4);
        marks.set(mark, (marks.get(mark) ?? 0) + Math.sign(position.getX(i)));
      }
      expect(marks.get(1)).toBeGreaterThan(5);
      expect(marks.get(2)).toBeLessThan(-5);
      model.dispose();
    }
  );
});

/** L'écart entre deux carrosseries (px ; négatif : l'une dans l'autre) */
function overlap(a: Vehicle, b: Vehicle): number {
  let best = Infinity;
  for (const v of [a, b]) {
    const o = v === a ? b : a;
    let gapU = -Infinity;
    let gapW = -Infinity;
    const long = o.spec.half;
    const wide = o.spec.wide;
    const dot = Math.abs(v.ux * o.ux + v.uy * o.uy);
    const cross = Math.abs(v.ux * o.uy - v.uy * o.ux);
    const dx = o.x - v.x;
    const dy = o.y - v.y;
    gapU =
      Math.abs(dx * v.ux + dy * v.uy) -
      v.spec.half -
      (long * dot + wide * cross);
    gapW =
      Math.abs(dy * v.ux - dx * v.uy) -
      v.spec.wide -
      (long * cross + wide * dot);
    best = Math.min(best, -Math.max(gapU, gapW));
  }
  return -best;
}
