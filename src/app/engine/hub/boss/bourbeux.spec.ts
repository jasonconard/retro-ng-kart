import {
  BODY_RADIUS,
  Bourbeux,
  BOURBEUX_HP,
  BOURBEUX_PHASES,
  BourbeuxState,
  DROP_APART,
  EXIT_AWAY,
  GULP_OPEN,
  SLIME_BUBBLES,
} from "./bourbeux";
import { BossPrey } from "./boss-foe";

const ARENA = { x: 1000, y: 1000, radius: 260 };
const TICK = 1000 / 60;

/** Des nombres au hasard, toujours les mêmes */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16_807) % 2_147_483_647;
    return s / 2_147_483_647;
  };
}

function prey(x: number, y: number, more: Partial<BossPrey> = {}): BossPrey {
  return { x, y, vx: 0, vy: 0, airborne: false, ...more };
}

/** Avance jusqu'à cet état (le kart immobile à `at`) ; l'heure */
function until(
  foe: Bourbeux,
  state: BourbeuxState,
  now: number,
  at = prey(1000, 1180)
): number {
  for (let k = 0; k < 6000; k++) {
    now += TICK;
    foe.tick(now, at);
    if (foe.state === state) {
      return now;
    }
  }
  throw new Error(`jamais ${state}`);
}

/** Un slime déjà dans cette phase (0 : la première) */
function inPhase(phase: number, seed = 5): Bourbeux {
  const foe = new Bourbeux(ARENA, 0, seeded(seed));
  foe.hp =
    phase === 0
      ? BOURBEUX_HP
      : Math.round(foe.notches[phase - 1] * BOURBEUX_HP);
  return foe;
}

describe("Bourbeux", () => {
  it("absorbe tout, sauf la bouche ouverte ou gonflé", () => {
    const foe = new Bourbeux(ARENA, 0, seeded(3));
    expect(foe.struckBy("missile", 10)).toBe(false);
    expect(foe.hp).toBe(BOURBEUX_HP);
    expect(foe.bubble(20)).toBe(SLIME_BUBBLES.absorb);

    let now = until(foe, "gulp", 0);
    // (la bouche s'ouvre à peine)
    expect(foe.struckBy("missile", now + GULP_OPEN - 50)).toBe(false);
    expect(foe.struckBy("missile", now + GULP_OPEN + 1)).toBe(true);
    expect(foe.hp).toBe(BOURBEUX_HP - 1);
    expect(foe.state).toBe("choke");

    now = until(foe, "swell", now + GULP_OPEN + 1);
    expect(foe.struckBy("missile", now + 100)).toBe(true);
    expect(foe.state).toBe("fizz");
  });

  it("prend le double d'un rocher avalé, sans franchir plus d'un cran", () => {
    const foe = new Bourbeux(ARENA, 0, seeded(3));
    foe.hp = 10;
    const now = until(foe, "gulp", 0);
    expect(foe.struckBy("rock", now + GULP_OPEN + 1)).toBe(true);
    expect(foe.hp).toBe(9);
    expect(foe.phase).toBe(1);
  });

  it("lance une onde qui touche au sol, pas un kart qui saute", () => {
    for (const hopping of [false, true]) {
      const foe = new Bourbeux(ARENA, 0, seeded(3));
      const at = prey(1000, 1225, { hopping });
      let now = until(foe, "hop", 0, at);
      let hit = false;
      for (let k = 0; k < 200; k++) {
        now += TICK;
        hit = foe.tick(now, at).rock || hit;
        if (foe.state === "gulp") {
          break;
        }
      }
      // (l'onde passe : un seul coup possible)
      expect(hit).toBe(!hopping);
    }
  });

  it("éclate en gouttes espacées, annoncées, dans l'arène", () => {
    for (let phase = 0; phase < BOURBEUX_PHASES.length; phase++) {
      for (let seed = 1; seed < 12; seed++) {
        const foe = inPhase(phase, seed);
        until(foe, "recover", 0);
        expect(foe.drops.length).toBeGreaterThanOrEqual(4);
        for (const [i, one] of foe.drops.entries()) {
          expect(Math.hypot(one.x - ARENA.x, one.y - ARENA.y)).toBeLessThan(
            ARENA.radius
          );
          for (const other of foe.drops.slice(i + 1)) {
            expect(
              Math.hypot(one.x - other.x, one.y - other.y)
            ).toBeGreaterThanOrEqual(DROP_APART - 0.001);
          }
        }
      }
    }
  });

  it("sort de la flaque aux grosses bulles, jamais contre le kart", () => {
    for (let seed = 1; seed < 20; seed++) {
      const foe = inPhase(1, seed);
      const at = prey(foe.puddles[seed % 6].x, foe.puddles[seed % 6].y);
      let now = until(foe, "bubble", 0, at);
      expect(foe.target()).toBeNull();
      expect(foe.bubbles.length).toBe(2);
      const real = foe.bubbles.find((one) => one.real);
      expect(foe.bubbles.filter((one) => one.real).length).toBe(1);
      now = until(foe, "rise", now, at);
      expect(foe.x).toBe(real?.x);
      expect(foe.y).toBe(real?.y);
      expect(Math.hypot(foe.x - at.x, foe.y - at.y)).toBeGreaterThanOrEqual(
        EXIT_AWAY
      );
      expect(foe.weak(now)).toBe(false);
    }
  });

  it("laisse un passage dans sa bave", () => {
    const foe = inPhase(1);
    const now = until(foe, "crawl", 0);
    const end = until(foe, "wait", now);
    expect(end).toBeGreaterThan(now);
    expect(foe.drools.length).toBeGreaterThan(2);
    const steps = foe.drools
      .slice(1)
      .map((spot, k) =>
        Math.hypot(spot.x - foe.drools[k].x, spot.y - foe.drools[k].y)
      );
    // (la tache omise : un trou plus large)
    expect(Math.max(...steps)).toBeGreaterThan(Math.min(...steps) * 1.5);
    foe.tick(end + 9000, prey(1000, 1180));
    expect(foe.drools.length).toBe(0);
  });

  it("aspire le kart devant lui, le recrache s'il l'atteint", () => {
    const foe = new Bourbeux(ARENA, 0, seeded(3));
    let now = until(foe, "gulp", 0);
    now += GULP_OPEN + TICK;
    const front = (d: number) =>
      prey(foe.x + Math.sin(foe.facing) * d, foe.y + Math.cos(foe.facing) * d);
    const pulled = foe.tick(now, front(70));
    expect(pulled.push).toBeTruthy();
    expect(pulled.rock).toBe(false);
    const eaten = foe.tick(now + TICK, front(BODY_RADIUS));
    expect(eaten.rock).toBe(true);
    expect(eaten.knock).toBeTruthy();
    expect(foe.state).toBe("wait");
  });

  it("reste dans l'arène et meurt une seule fois", () => {
    const foe = new Bourbeux(ARENA, 0, seeded(9));
    let deaths = 0;
    for (let now = 0; now < 240_000; now += TICK) {
      const a = now / 2600;
      const at = prey(1000 + Math.cos(a) * 170, 1000 + Math.sin(a) * 170);
      deaths += foe.tick(now, at).died ? 1 : 0;
      expect(Math.hypot(foe.x - ARENA.x, foe.y - ARENA.y)).toBeLessThan(
        ARENA.radius
      );
      if (foe.weak(now)) {
        foe.struckBy("missile", now);
      }
    }
    expect(foe.hp).toBe(0);
    expect(deaths).toBe(1);
  });

  it("garde ses délais après une pause", () => {
    const foe = new Bourbeux(ARENA, 0, seeded(3));
    const now = until(foe, "swell", 0);
    const before = foe.progress(now + 500);
    foe.shift(10_000);
    expect(foe.progress(now + 10_500)).toBeCloseTo(before, 6);
  });
});
