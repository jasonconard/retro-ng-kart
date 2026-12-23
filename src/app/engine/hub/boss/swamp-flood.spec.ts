import {
  FLOOD_DEPTH,
  SwampFlood,
  WHIRL_REACH,
  WHIRL_TIME,
  WHIRL_WARN,
} from "./swamp-flood";

const TICK = 1000 / 60;
/** La vitesse du kart sur l'eau en 100cc (px par tick) */
const KART = 1.2;

function open(): { flood: SwampFlood; now: number } {
  const flood = new SwampFlood({ x: 0, y: 0, radius: 240 });
  flood.level = 1;
  flood.stir({ x: 0, y: 0 }, 0);
  let now = 0;
  while (now < WHIRL_WARN + 500) {
    // (annoncé : il ne tire pas encore)
    if (now < WHIRL_WARN) {
      expect(flood.pull({ x: 40, y: 0 }, TICK).push).toBeNull();
    }
    flood.tick((now += TICK), TICK);
  }
  return { flood, now };
}

describe("l'eau de l'arène", () => {
  it("monte, se balance doucement : jamais une pente qui lance le kart", () => {
    const flood = new SwampFlood({ x: 0, y: 0, radius: 240 });
    expect(flood.rise(10, 10)).toBe(0);
    flood.level = 1;
    let steepest = 0;
    for (let k = 0; k < 2000; k++) {
      const before = flood.rise(k * KART, k * 0.4);
      flood.tick(k * TICK, TICK);
      const now = flood.rise((k + 1) * KART, (k + 1) * 0.4);
      expect(Math.abs(now - FLOOD_DEPTH)).toBeLessThan(1);
      steepest = Math.max(steepest, Math.abs(now - before));
    }
    // (CREST_RISE, amphibious.ts : 0,2)
    expect(steepest).toBeLessThan(0.15);
  });

  it("creuse un tourbillon dont on sort toujours en roulant", () => {
    const { flood, now: start } = open();
    expect(flood.rise(0, 0)).toBeLessThan(flood.rise(60, 0) - 2);
    let now = start;
    // (tout près de l'œil, le kart file droit dehors)
    const kart = { x: 18, y: 0 };
    let steps = 0;
    while (Math.hypot(kart.x, kart.y) < WHIRL_REACH && steps < 400) {
      flood.tick((now += TICK), TICK);
      const { push, eye } = flood.pull(kart, TICK);
      expect(eye).toBe(false);
      kart.x += KART + (push?.x ?? 0);
      kart.y += push?.y ?? 0;
      steps++;
    }
    expect(steps).toBeLessThan(200);
  });

  it("avale un kart qui ne bouge pas, puis se referme", () => {
    const { flood, now: start } = open();
    const kart = { x: 50, y: 0 };
    let now = start;
    let eye = false;
    while (now < WHIRL_WARN + WHIRL_TIME && !eye) {
      flood.tick((now += TICK), TICK);
      const pulled = flood.pull(kart, TICK);
      eye = pulled.eye;
      kart.x += pulled.push?.x ?? 0;
      kart.y += pulled.push?.y ?? 0;
    }
    expect(eye).toBe(true);
    flood.tick(WHIRL_WARN + WHIRL_TIME + 1, TICK);
    expect(flood.whirl).toBeNull();
  });
});
