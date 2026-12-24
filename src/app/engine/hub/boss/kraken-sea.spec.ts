import { KRAKEN_ARENA, krakenPier, KRAKEN_DOOR } from "./kraken-cove";
import {
  KrakenSea,
  MAELSTROM_DEPTH,
  MAELSTROM_PULL,
  MAELSTROM_SPIN,
  RAMP_ROOT,
  RAMP_TIP,
  RAMP_TOP,
  SEABED,
  SURGE_TOP,
  VENT_RADIUS,
  surgeRadius,
  surgeShare,
} from "./kraken-sea";

const ARENA = { x: 1000, y: 1000, radius: 300 };

describe("la mer du Kraken", () => {
  it("suit les vagues de l'île quand il ne fait rien", () => {
    const sea = new KrakenSea(ARENA);
    sea.base = (x) => x / 1000;
    expect(sea.rise(1200, 900)).toBeCloseTo(1.2);
  });

  it("fait d'un tentacule couché une rampe, du bout à la racine", () => {
    const sea = new KrakenSea(ARENA);
    sea.ramps.push({ angle: 0, lift: 1 });
    const at = (away: number) => sea.rise(1000, 1000 + away);
    expect(at(RAMP_TIP - 1)).toBeLessThan(0.5);
    expect(at(RAMP_ROOT + 1)).toBeGreaterThan(RAMP_TOP - 2);
    // (jamais une marche : on roule dessus sans buter)
    for (let d = RAMP_TIP; d > RAMP_ROOT + 2; d -= 2) {
      expect(at(d - 2) - at(d)).toBeLessThan(0.8);
      expect(at(d - 2)).toBeGreaterThanOrEqual(at(d) - 0.01);
    }
    // (au bout : le vide, d'où l'on décolle ; à côté : la mer)
    expect(at(RAMP_ROOT - 2)).toBe(-1);
    expect(sea.rise(1020, 1120)).toBe(-1);
    sea.ramps[0].lift = 0;
    expect(at(RAMP_ROOT + 1)).toBe(-1);
  });

  it("élargit sa vague géante, avec une ouverture", () => {
    const sea = new KrakenSea(ARENA);
    const surge = { at: 0, gap: 0 };
    sea.surges.push(surge);
    sea.tick(1000);
    const r = surgeRadius(surge, 1000);
    expect(sea.rise(1000, 1000 - r)).toBeCloseTo(SURGE_TOP - 1, 1);
    expect(sea.rise(1000, 1000 + r)).toBeCloseTo(-1, 1);
    expect(surgeShare(surge, 0)).toBe(0);
    expect(surgeShare(surge, 2)).toBe(1);
    sea.tick(10_000);
    expect(sea.surges.length).toBe(0);
  });

  it("creuse le tourbillon, qui tire moins fort que le moteur", () => {
    const sea = new KrakenSea(ARENA);
    expect(sea.pull(1050, 1000)).toBeNull();
    sea.whirl = 1;
    expect(sea.rise(1000, 1000)).toBeCloseTo(-1 - MAELSTROM_DEPTH, 1);
    const pull = sea.pull(1040, 1000);
    expect(pull!.x).toBeLessThan(0);
    // (sur l'eau, un kart fait plus de 2 px par pas)
    expect(MAELSTROM_PULL[1] * Math.hypot(1, MAELSTROM_SPIN)).toBeLessThan(1);
    expect(sea.pull(1290, 1000)).toBeNull();
  });

  it("au fond : un sol plat, un bord, des bulles qui montent", () => {
    const sea = new KrakenSea(ARENA);
    sea.deep = true;
    expect(sea.rise(1100, 1000)).toBe(SEABED);
    expect(sea.water.solid!(1000, 1295, -100)).toBe(true);
    expect(sea.water.solid!(1000, 1200, -100)).toBe(false);
    const flow = { x: 0, y: 0, h: 0 };
    const vent = sea.vents[0];
    sea.water.current!(vent.x, vent.y, SEABED, flow);
    expect(flow.h).toBeGreaterThan(0);
    expect(sea.inVent(vent.x + VENT_RADIUS + 1, vent.y)).toBe(false);
  });
});

describe("l'anse du Kraken", () => {
  it("tient dans la carte, et son ponton mène à l'anneau", () => {
    expect(KRAKEN_ARENA.x + KRAKEN_ARENA.radius + 60).toBeLessThan(28_672);
    const { line, half, rails } = krakenPier();
    const end = line.at(-1)!;
    expect(KRAKEN_DOOR.x + KRAKEN_DOOR.r).toBeLessThan(end[0]);
    expect(KRAKEN_DOOR.r).toBeLessThan(half);
    expect(rails[0][1]).toBeLessThan(line.length);
    for (let k = 1; k < line.length; k++) {
      const rise = Math.abs(line[k][2] - line[k - 1][2]);
      expect(rise / (line[k][0] - line[k - 1][0])).toBeLessThan(0.1);
    }
  });
});
