import { Scene } from "three";
import { Racer } from "../models/racer";
import {
  CrusherTrap,
  SpikesTrap,
  turnedBack,
  turnedInto,
  wayInto,
} from "./trap";
import { TrapHost, Traps } from "./traps";

/** Un piège posé en travers d'une route à 45°, sur un tablier à 100 px */
const PATCH = { x: 200, y: 300, width: 42, depth: 40, angle: -45, level: 100 };
const SPIKES: SpikesTrap = { type: "spikes", ...PATCH, period: 2600, on: 1000 };
const PRESS: CrusherTrap = {
  type: "crusher",
  ...PATCH,
  period: 3400,
  rail: 1,
};

const kart = (x: number, y: number, h = 100) =>
  ({
    x,
    y,
    h,
    outAt: -1,
    fallStart: -1,
    speed: 0,
  }) as unknown as Racer;

function world(hop = 0) {
  const hits: Racer[] = [];
  const host: TrapHost = {
    heightAt: () => 0,
    isWall: () => false,
    hit: (racer) => hits.push(racer) > 0,
    hopHeight: () => hop,
    active: () => true,
    sound: () => undefined,
  };
  return { hits, host };
}

describe("un piège tourné sur la carte", () => {
  it("se lit dans ses propres axes, et retour", () => {
    // (à 20 px à gauche de la route, qui va au sud-est)
    const side: [number, number] = [
      PATCH.x + 20 * Math.SQRT1_2,
      PATCH.y - 20 * Math.SQRT1_2,
    ];
    const at = turnedInto(side, PATCH);
    expect(at[0]).toBeCloseTo(PATCH.x + 20, 6);
    expect(at[1]).toBeCloseTo(PATCH.y, 6);
    const back = turnedBack(at, PATCH);
    expect(back[0]).toBeCloseTo(side[0], 6);
    expect(back[1]).toBeCloseTo(side[1], 6);
    const way = wayInto([Math.SQRT1_2, Math.SQRT1_2], PATCH);
    expect(way[0]).toBeCloseTo(0, 6);
    expect(way[1]).toBeCloseTo(1, 6);
  });
});

describe("les piques", () => {
  const run = (racer: Racer, t: number, hop = 0) => {
    const { hits, host } = world(hop);
    const traps = new Traps(new Scene(), [SPIKES], host);
    traps.tick(0, t, [racer], racer);
    traps.render(0, t, [racer]);
    traps.dispose();
    return hits.length;
  };

  it("renversent un kart dessus quand ils sont dehors, pas rentrés", () => {
    expect(run(kart(200, 300), 500)).toBe(1);
    expect(run(kart(200, 300), 1500)).toBe(0);
  });

  it("laissent l'autre moitié de la piste, un autre étage, un saut", () => {
    const free = turnedBack([200 - 45, 300], PATCH);
    expect(run(kart(...(free as [number, number])), 500)).toBe(0);
    expect(run(kart(200, 300, 52), 500)).toBe(0);
    expect(run(kart(200, 300), 500, 8)).toBe(0);
  });
});

describe("une presse sur un tablier", () => {
  it("écrase à son étage seulement, et rend le kart du côté de la piste", () => {
    const { hits, host } = world();
    const traps = new Traps(new Scene(), [PRESS], host);
    const start = turnedBack([215, 300], PATCH);
    const under = kart(start[0], start[1], 52);
    const on = kart(start[0], start[1]);
    traps.tick(0, 100, [under, on], on);
    expect(hits).toEqual([on]);
    // (jamais par-dessus le bord : le long de la piste, ou vers son milieu)
    const [x] = turnedInto([on.x, on.y], PATCH);
    expect(x).toBeLessThan(200 + PATCH.width / 2);
    const inside: [number, number] = [PATCH.x, PATCH.y];
    const out = turnedBack([200, 260], PATCH);
    expect(traps.blocks(kart(out[0], out[1]), ...inside)).toBe(true);
    expect(traps.blocks(kart(out[0], out[1], 52), ...inside)).toBe(false);
    traps.dispose();
  });
});
