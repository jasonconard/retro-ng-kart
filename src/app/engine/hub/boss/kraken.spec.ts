import type { BossPrey } from "./boss-foe";
import {
  AIR_BURN,
  AIR_TIME,
  ARMS,
  BARREL_RADIUS,
  DASH_HALF,
  DASH_TOP,
  EYE_RISE,
  JET_APART,
  JET_HALF,
  KRAKEN_HP,
  KRAKEN_PHASES,
  Kraken,
  KrakenEvents,
  KrakenState,
  PLUNGE_TIME,
  SLAM_HALF,
  STOMP_DAMAGE,
  SWEEP_SPEED,
  SWEEP_TO,
  THROW_APART,
  THROW_FLIGHT,
} from "./kraken";
import { SURGE_GAP } from "./kraken-sea";

const STEP = 1000 / 60;
const ARENA = { x: 1000, y: 1000, radius: 300 };
/** Sur l'eau, un kart moyen (px par pas) ; au fond (dive.ts) */
const SPEED = 2;

const still = (x = 1000, y = 1200): BossPrey => ({
  x,
  y,
  vx: 0,
  vy: 0,
  airborne: false,
});

function luck(seed: number) {
  let s = seed;
  return () => (s = (s * 16_807) % 2_147_483_647) / 2_147_483_647;
}

class Fight {
  now = 0;
  readonly foe: Kraken;
  constructor(seed = 5) {
    this.foe = new Kraken(ARENA, 0, luck(seed));
  }

  step(prey: BossPrey = still()): KrakenEvents {
    this.now += STEP;
    return this.foe.tick(this.now, prey);
  }

  /** Jusqu'à cet état ; les évènements vus */
  until(state: KrakenState, prey: BossPrey = still(), limit = 60_000) {
    const end = this.now + limit;
    while (this.foe.state !== state) {
      if (this.now > end) {
        throw new Error(`${state} jamais vu (${this.foe.state})`);
      }
      this.step(prey);
    }
  }

  wait(ms: number, prey: BossPrey = still()): KrakenEvents[] {
    const seen: KrakenEvents[] = [];
    for (const end = this.now + ms; this.now < end;) {
      seen.push(this.step(prey));
    }
    return seen;
  }

  /** Droit dans cette phase (comme hubDebug.bossPhase) */
  phase(phase: number) {
    this.foe.hp = Math.round(this.foe.notches[phase - 1] * KRAKEN_HP);
  }
}

describe("le Kraken", () => {
  it("a cinq phases ; un coup n'en fait jamais sauter une", () => {
    const fight = new Fight();
    expect(fight.foe.phases).toBe(5);
    fight.until("eye");
    fight.wait(EYE_RISE + 100);
    fight.foe.hp = 13;
    expect(fight.foe.struckBy("rock", fight.now)).toBe(true);
    expect(fight.foe.hp).toBe(12);
    expect(fight.foe.phase).toBe(1);
  });

  it("ne se blesse qu'à l'œil ouvert", () => {
    const fight = new Fight();
    fight.wait(300);
    expect(fight.foe.struckBy("missile", fight.now)).toBe(false);
    expect(fight.step().parried).toBe(true);
    fight.until("eye");
    expect(fight.foe.weak(fight.now)).toBe(false);
    fight.wait(EYE_RISE + 100);
    expect(fight.foe.weak(fight.now)).toBe(true);
    expect(fight.foe.struckBy("missile", fight.now)).toBe(true);
    expect(fight.foe.hp).toBe(KRAKEN_HP - 1);
  });

  it("annonce ses tentacules, qui deviennent des rampes vers l'œil ouvert", () => {
    const fight = new Fight();
    fight.until("slam");
    expect(fight.foe.arms.length).toBe(2);
    const { angle } = fight.foe.arms[0];
    expect(Math.abs(angle)).toBeLessThan(0.01);
    fight.until("eye", still(1000, 780));
    expect(fight.foe.sea.ramps.length).toBe(2);
    expect(fight.foe.sea.rise(1000, 1070)).toBeGreaterThan(20);
    // Un saut qui passe sur l'œil : le double, une fois par saut
    fight.wait(EYE_RISE + 100, still(1000, 780));
    const over = { ...still(1000, 1030), airborne: true };
    const seen = fight.wait(1000, over);
    expect(seen.filter((one) => one.stomped).length).toBe(1);
    expect(fight.foe.hp).toBe(KRAKEN_HP - STOMP_DAMAGE);
  });

  it("frappe le kart resté sous le tentacule, pas celui qui s'écarte", () => {
    const hit = (prey: BossPrey) => {
      const fight = new Fight();
      fight.until("slam");
      return fight.wait(2000, prey).some((one) => one.rock);
    };
    expect(hit(still())).toBe(true);
    expect(hit(still(1000 + SLAM_HALF + 2))).toBe(false);
  });

  it("aveugle dans la bande annoncée, jamais sur toute la largeur", () => {
    const fight = new Fight();
    fight.phase(1);
    fight.until("ink");
    expect(fight.foe.jets.length).toBe(3);
    // (entre deux jets, à mi-arène : la place de deux karts au moins)
    expect(150 * JET_APART - 2 * JET_HALF).toBeGreaterThan(2 * 16);
    const seen = fight.wait(2200);
    expect(seen.filter((one) => one.blinded).length).toBe(1);
    expect(seen.some((one) => one.rock || one.heavy)).toBe(false);
    expect(fight.foe.pools.length).toBeGreaterThan(3);
    const pool = fight.foe.pools[0];
    expect(fight.step(still(pool.x, pool.y)).slip).toBe(true);
  });

  it("lance des tonneaux annoncés, avec un passage entre eux", () => {
    for (let seed = 1; seed < 30; seed++) {
      const fight = new Fight(seed);
      fight.phase(2);
      fight.until("throw", { ...still(), airborne: true });
      const { throws } = fight.foe;
      expect(throws.length).toBeGreaterThanOrEqual(3);
      for (const [i, a] of throws.entries()) {
        expect(a.at - fight.now).toBeGreaterThan(THROW_FLIGHT - 50);
        for (const b of throws.slice(i + 1)) {
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(
            a.r + BARREL_RADIUS + THROW_APART - 0.01
          );
        }
      }
    }
  });

  it("lève deux vagues : on les saute, ou on passe par l'ouverture", () => {
    const run = (prey: (foe: Kraken, cue: boolean) => BossPrey) => {
      const fight = new Fight();
      fight.phase(2);
      fight.until("surge");
      let cue = false;
      let hits = 0;
      while (fight.foe.state === "surge") {
        const events = fight.step(prey(fight.foe, cue));
        cue = events.jump === true;
        hits += events.rock ? 1 : 0;
      }
      return hits;
    };
    // (l'ouverture de la première est en 0 : rester en face)
    expect(run(() => still(1000, 850))).toBeGreaterThan(0);
    expect(run((_, cue) => ({ ...still(1000, 850), hopping: cue }))).toBe(0);
    expect(SURGE_GAP).toBeGreaterThan(0.4);
  });

  it("ouvre le tourbillon : il aspire, et ses bras se sautent", () => {
    const fight = new Fight();
    fight.phase(3);
    fight.until("whirl");
    const x = 1000;
    const y = 1200;
    let hits = 0;
    let cue = false;
    let weak = false;
    while (fight.foe.state === "whirl") {
      const events = fight.step({ ...still(x, y), hopping: cue });
      cue = events.jump === true;
      hits += events.rock ? 1 : 0;
      weak ||= fight.foe.weak(fight.now);
    }
    expect(weak).toBe(true);
    expect(hits).toBe(0);
    // (sans sauter : pris)
    const other = new Fight();
    other.phase(3);
    other.until("whirl");
    const seen = other.wait(9000, still(1000, 1120));
    expect(seen.some((one) => one.rock)).toBe(true);
    expect(seen.some((one) => one.push && one.push.y < 0)).toBe(true);
    // (au bord, le bras avance moins vite que le kart)
    expect(SWEEP_SPEED * STEP * SWEEP_TO).toBeLessThan(SPEED);
  });

  describe("sous la mer", () => {
    const dived = () => {
      const fight = new Fight();
      fight.phase(4);
      fight.until("plunge");
      expect(fight.foe.deep).toBeNull();
      const seen = fight.wait(PLUNGE_TIME);
      expect(seen.filter((one) => one.dived).length).toBe(1);
      expect(fight.foe.deep).not.toBeNull();
      return fight;
    };

    it("charge, s'assomme contre le bord, l'œil ouvert", () => {
      const fight = dived();
      fight.until("aim");
      fight.until("dash", still(1150, 1000));
      fight.until("stunned", still(850, 1000));
      expect(fight.foe.weak(fight.now)).toBe(true);
      expect(
        Math.hypot(fight.foe.x - 1000, fight.foe.y - 1000)
      ).toBeGreaterThan(200);
      fight.until("back", still(850, 1000));
      fight.until("wait", still(850, 1000));
      expect(Math.hypot(fight.foe.x - 1000, fight.foe.y - 1000)).toBeLessThan(
        5
      );
    });

    it("se laisse esquiver par le côté, ou par-dessus", () => {
      const run = (prey: BossPrey) => {
        const fight = dived();
        fight.until("aim");
        return fight.wait(4000, prey).some((one) => one.heavy);
      };
      expect(run(still())).toBe(true);
      expect(run({ ...still(), z: DASH_TOP + 2 })).toBe(false);
      expect(run(still(1000 + DASH_HALF + 6))).toBe(false);
    });

    it("laisse l'air s'épuiser, puis un cœur de temps en temps ; les bulles le rendent", () => {
      const fight = dived();
      const far = { ...still(1000, 1100), z: DASH_TOP + 5 };
      const before = fight.wait(AIR_TIME - 5000, far);
      expect(before.some((one) => one.burn)).toBe(false);
      const after = fight.wait(5000 + AIR_BURN * 3, far);
      const burns = after.filter((one) => one.burn).length;
      expect(burns).toBeGreaterThanOrEqual(2);
      expect(burns).toBeLessThanOrEqual(4);
      const vent = fight.foe.sea.vents[1];
      fight.wait(1500, { ...still(vent.x, vent.y), z: 60 });
      expect(fight.foe.air).toBe(1);
    });
  });

  it("n'est jamais bloqué, dans aucune phase, le kart sans bouger", () => {
    for (let phase = 0; phase < 5; phase++) {
      const fight = new Fight(phase + 2);
      if (phase > 0) {
        fight.phase(phase);
      }
      let windows = 0;
      let open = false;
      for (let t = 0; t < 90_000; t += STEP) {
        fight.step();
        const weak = fight.foe.weak(fight.now);
        windows += weak && !open ? 1 : 0;
        open = weak;
        expect(fight.foe.arms.length).toBeLessThanOrEqual(ARMS);
        expect(fight.foe.phase).toBe(phase);
      }
      expect(windows).toBeGreaterThanOrEqual(4);
    }
    expect(KRAKEN_PHASES.every((one) => one.warn >= 1200)).toBe(true);
  });

  it("reprend après une pause comme si de rien n'était", () => {
    const a = new Fight(3);
    const b = new Fight(3);
    a.phase(3);
    b.phase(3);
    a.wait(9000);
    b.wait(9000);
    b.foe.shift(5000);
    b.now += 5000;
    a.wait(4000);
    b.wait(4000);
    expect(b.foe.state).toBe(a.foe.state);
    expect(b.foe.sea.whirl).toBeCloseTo(a.foe.sea.whirl);
    expect(b.foe.arms.length).toBe(a.foe.arms.length);
  });
});
