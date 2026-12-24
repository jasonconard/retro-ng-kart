import type { BossPrey } from "./boss-foe";
import {
  Carpe,
  CARPE_HP,
  CARPE_NOTCHES,
  CARPE_PHASES,
  CarpeEvents,
  CarpeState,
  DIVE_FALL,
  DIVE_R,
  PRESSES,
  SCALE_REACH,
  SkyStep,
  TRAP_TIME,
} from "./carpe";
import {
  CARPE_ARENA,
  CARPE_LONG,
  shoreSpot,
  SKY_FALL,
  SKY_FOOT,
  SKY_WIDTH,
  SOURCE_WIDE,
} from "./carpe-falls";
import { sequence } from "./carpe-sim";

const STEP = 1000 / 60;
const { x: X, y: Y } = CARPE_ARENA;
const FLOOR = CARPE_ARENA.floor!;
/** Un kart moyen en 200cc (px par ms), le temps de réagir (ms) */
const PACE = 0.125;
const REACT = 400;

class Bench {
  foe: Carpe;
  now = 1000;
  kart = { x: 0, y: 200, z: 0 };

  constructor(phase = 1, seed = 3) {
    this.foe = new Carpe(CARPE_ARENA, this.now, sequence(seed));
    if (phase > 1) {
      this.foe.hp = Math.round(CARPE_NOTCHES[phase - 2] * CARPE_HP);
      this.foe.restart(this.now);
    }
  }

  step(more: Partial<BossPrey> = {}): CarpeEvents {
    this.now += STEP;
    // (jamais sans fin)
    if (this.now > 400_000) {
      throw new Error(`${this.foe.state} ${this.foe.step}`);
    }
    const events = this.foe.tick(this.now, {
      x: X + this.kart.x,
      y: Y + this.kart.y,
      vx: 0,
      vy: 0,
      airborne: false,
      h: FLOOR + this.kart.z,
      ...more,
    });
    return events;
  }

  is(...states: CarpeState[]): boolean {
    return states.includes(this.foe.state);
  }

  /** Jusqu'à cet état (ou cette marche de la montée) ; `each` : à chaque pas */
  until(
    what: CarpeState | SkyStep | ((foe: Carpe) => boolean),
    each: () => void = () => undefined,
    limit = 60_000
  ) {
    const end = this.now + limit;
    const there = () =>
      typeof what === "function"
        ? what(this.foe)
        : this.foe.state === what ||
          (this.foe.state === "sky" && this.foe.step === what);
    while (!there()) {
      expect(this.now).toBeLessThan(end);
      each();
      this.step({ airborne: true });
    }
    return this;
  }
}

describe("la Carpe céleste", () => {
  it("quatre phases, leurs crans sur sa jauge", () => {
    const foe = new Carpe(CARPE_ARENA, 0);
    expect(foe.phases).toBe(CARPE_PHASES.length);
    expect(foe.notches.map((notch) => Math.round(notch * CARPE_HP))).toEqual([
      12, 8, 4,
    ]);
    expect(foe.weak()).toBe(false);
    expect(foe.target()).toBeNull();
    expect(foe.struckBy()).toBe(false);
    expect(foe.hp).toBe(CARPE_HP);
  });

  it("son ombre suit le kart, se fige, elle plonge là : on a le temps d'en sortir", () => {
    const bench = new Bench();
    bench.kart = { x: 120, y: 120, z: 0 };
    bench.until("lock");
    const { foe } = bench;
    const mark = foe.mark!;
    expect(Math.hypot(mark.x - 120, mark.y - 120)).toBeLessThan(5);
    for (const { lock } of CARPE_PHASES) {
      expect((lock + DIVE_FALL - REACT) * PACE).toBeGreaterThan(DIVE_R + 20);
    }
    let hit = false;
    while (bench.is("lock", "plunge")) {
      const events = bench.step();
      if (events.rock) {
        expect(bench.now).toBeGreaterThan(mark.at - STEP);
        expect(events.knock).toBeTruthy();
        hit = true;
      }
    }
    expect(hit).toBe(true);
    // (à côté du cercle : rien)
    bench.until("lock");
    bench.kart = {
      x: foe.mark!.x + (foe.mark!.x > 0 ? -1 : 1) * (DIVE_R + 3),
      y: foe.mark!.y,
      z: 0,
    };
    while (bench.is("lock", "plunge")) {
      expect(bench.step().rock).toBe(false);
    }
  });

  it("un plongeon sur deux vise là où va le kart, virage compris", () => {
    const bench = new Bench();
    let a = 0;
    const turn = 2.1 / 125;
    let leads = 0;
    for (let k = 0; k < 2; k++) {
      const drive = () => {
        a += turn;
        bench.kart = { x: Math.cos(a) * 125, y: 85 + Math.sin(a) * 125, z: 0 };
      };
      const step = () => {
        const { x, y } = bench.kart;
        drive();
        return bench.step({ vx: bench.kart.x - x, vy: bench.kart.y - y });
      };
      while (!bench.is("lock")) {
        step();
      }
      while (!bench.is("under")) {
        if (step().rock) {
          leads += k + 1;
          break;
        }
      }
      while (!bench.is("under")) {
        step();
      }
    }
    // (le premier, là où il était : manqué ; le second le trouve)
    expect(leads).toBe(2);
  });

  it("elle boit : ses écailles d'or se prennent en la longeant, deux au plus", () => {
    const bench = new Bench();
    bench.kart = { x: 0, y: 200, z: 0 };
    bench.until("drink");
    const { foe } = bench;
    expect(foe.scales.length).toBe(3);
    // (elle vient de se poser : là où elle a annoncé)
    expect(foe.head.x).toBeCloseTo(shoreSpot(foe.spot, 0).x, 0);
    let taken = 0;
    let last = -Infinity;
    while (bench.is("drink") && foe.scales.length > 0) {
      const [scale] = foe.scales;
      bench.kart = { x: scale.x, y: scale.y + SCALE_REACH - 2, z: 0 };
      const events = bench.step();
      if (events.scored) {
        taken++;
        expect(bench.now - last).toBeGreaterThan(600);
        last = bench.now;
      }
    }
    expect(taken).toBe(2);
    expect(foe.hp).toBe(CARPE_HP - 2);
    // (la troisième au prochain passage : la phase suivante)
    bench.until("drink");
    expect(foe.scales.length).toBe(1);
    bench.kart = { x: foe.scales[0].x, y: foe.scales[0].y, z: 0 };
    expect(bench.step().scored).toBe(true);
    bench.until("rage");
    expect(foe.phaseShown).toBe(1);
  });

  it("un missile ou un rocher peut aussi arracher une écaille, seulement quand elle boit", () => {
    const bench = new Bench();
    bench.until("stalk");
    expect(bench.foe.struckBy()).toBe(false);
    bench.until("drink");
    const at = bench.foe.target({ x: X, y: Y })!;
    expect(at).not.toBeNull();
    expect(bench.foe.reached(at.x, at.y, 20)).toBe(true);
    expect(bench.foe.struckBy()).toBe(true);
    expect(bench.foe.hp).toBe(CARPE_HP - 1);
    expect(bench.step({ airborne: true }).scale).toBeTruthy();
    // (elle sursaute : pas deux coups d'affilée)
    expect(bench.foe.struckBy()).toBe(false);
  });

  it("son corps repousse doucement, il ne blesse pas", () => {
    const bench = new Bench();
    bench.until("drink");
    const at = shoreSpot(bench.foe.spot, CARPE_LONG / 2, 6);
    bench.kart = { x: at.x, y: at.y, z: 0 };
    const events = bench.step({ airborne: true });
    expect(events.rock).toBe(false);
    expect(events.push!.x * at.nx + events.push!.y * at.ny).toBeGreaterThan(1);
  });

  function trapped(): Bench {
    const bench = new Bench(2);
    bench.until((foe) => foe.bubbles.length > 0);
    for (let k = 0; k < 900 && !bench.foe.trap; k++) {
      const one = bench.foe.bubbles[0];
      if (one) {
        bench.kart = { x: one.x, y: one.y, z: 0 };
      }
      const events = bench.step();
      if (events.trapped) {
        // (elle ne prend personne avant d'être posée)
        expect(one.z).toBeLessThan(20);
      }
    }
    expect(bench.foe.holds).toBe(true);
    return bench;
  }

  it("une bulle prison : trois appuis en sortent, sinon elle crève seule", () => {
    let bench = trapped();
    for (let k = 0; k < PRESSES; k++) {
      expect(bench.foe.holds).toBe(true);
      bench.step({ pressed: true });
    }
    expect(bench.foe.holds).toBe(false);
    // (à l'abri un moment)
    for (let k = 0; k < 60; k++) {
      expect(bench.step().trapped).toBe(false);
    }
    bench = trapped();
    const from = bench.now;
    while (bench.foe.holds) {
      bench.step({ airborne: true });
    }
    expect(bench.now - from).toBeLessThanOrEqual(TRAP_TIME + 2 * STEP);
  });

  it("les bonds : annoncés par l'écume, la vague de la chute se saute", () => {
    const bench = new Bench(3);
    bench.kart = { x: 0, y: 120, z: 0 };
    bench.until("warn");
    expect(bench.foe.foam).toBeTruthy();
    bench.until("leap");
    const { foe } = bench;
    expect(foe.mark!.at - foe.clockNow).toBeGreaterThan(900);
    const run = (jumps: boolean) => {
      let hits = 0;
      let cued = false;
      bench.until((it) => it.wave !== null);
      const { x, y } = foe.wave!;
      const side = y > 0 ? -1 : 1;
      bench.kart = { x, y: y + side * 110, z: 0 };
      while (foe.wave) {
        const events = bench.step({ hopping: jumps && cued });
        cued ||= !!events.jump;
        hits += events.rock ? 1 : 0;
      }
      expect(cued).toBe(true);
      return hits;
    };
    expect(run(false)).toBe(1);
    expect(run(true)).toBe(0);
  });

  function climbing(): Bench {
    const bench = new Bench(4);
    expect(bench.foe.wall).toBeNull();
    bench.until("sky");
    expect(bench.foe.wall).toBeTruthy();
    expect(bench.foe.lendsClaws).toBe(true);
    bench.kart = { x: 0, y: SKY_FOOT + 5, z: 60 };
    return bench;
  }

  it("la cascade : une vague laisse toujours un trou, qu'on a le temps de gagner", () => {
    for (let seed = 1; seed < 12; seed++) {
      const bench = new Bench(4, seed * 17);
      bench.until("sky");
      bench.kart = { x: (seed % 5) * 24 - 48, y: SKY_FOOT + 5, z: 60 };
      while (bench.foe.step !== "crest") {
        bench.step();
      }
      const { gap } = bench.foe.crest!;
      expect(Math.abs(gap)).toBeLessThan(SKY_WIDTH / 2 - 15);
      let hits = 0;
      const from = bench.now;
      while (bench.foe.step === "crest") {
        if (bench.now - from > 500) {
          const by = gap - bench.kart.x;
          bench.kart.x += Math.max(-1, Math.min(1, by));
        }
        hits += bench.step().rock ? 1 : 0;
      }
      expect(hits).toBe(0);
    }
  });

  it("la cascade : sans bouger, une vague le prend ; elle dévale sa bande sombre", () => {
    const bench = climbing();
    bench.kart.x = -60;
    let hits = 0;
    bench.until("crest", () => (bench.kart.z = 60));
    while (bench.foe.step === "crest") {
      hits += bench.step().rock ? 1 : 0;
    }
    expect(hits).toBe(1);
    while (bench.foe.step !== "lane") {
      bench.kart.x = bench.foe.crest?.gap ?? 0;
      bench.step();
    }
    const lane = bench.foe.lane!.x;
    expect(lane).toBeCloseTo(bench.kart.x, 0);
    hits = 0;
    while (bench.foe.step === "lane") {
      bench.kart.x = lane;
      hits += bench.step().rock ? 1 : 0;
    }
    expect(hits).toBe(1);
  });

  it("la cascade : une halte, une écaille ; la dernière attend à la Source", () => {
    const bench = climbing();
    const { foe } = bench;
    const { hp } = foe;
    while (foe.step !== "station") {
      bench.kart.x = foe.crest?.gap ?? 0;
      bench.step();
    }
    while (foe.scales.length === 0) {
      bench.step();
    }
    const [scale] = foe.scales;
    expect(Math.abs(scale.x)).toBeLessThan(SKY_WIDTH / 2 - 15);
    expect(scale.z).toBeGreaterThan(bench.kart.z);
    bench.kart = { x: scale.x, y: SKY_FOOT + 5, z: scale.z - 6 };
    expect(bench.step().scored).toBe(true);
    expect(foe.hp).toBe(hp - 1);
    // La Source
    bench.kart = { x: 0, y: SKY_FOOT - 40, z: SKY_FALL };
    bench.step();
    expect(foe.atSource).toBe(true);
    bench.until("drink");
    // (les nuages ferment les côtés et le fond, pas l'arête)
    const side = { x: X + SOURCE_WIDE / 2 - 5, y: Y + SKY_FOOT - 60 };
    expect(foe.solid(side.x, side.y, { x: X, y: side.y })).toBe(true);
    expect(foe.solid(side.x - 3, side.y, side)).toBe(false);
    // (… et le bord d'où l'on vient, refermé : on ne retombe pas de si haut)
    expect(foe.solid(X, Y + SKY_FOOT + 4, { x: X, y: Y - 90 })).toBe(true);
    while (foe.hp > 0) {
      const [one] = foe.scales;
      bench.kart = one
        ? { x: one.x, y: one.y + 6, z: SKY_FALL }
        : { x: 0, y: SKY_FOOT - 40, z: SKY_FALL };
      bench.step({ airborne: !one });
      expect(bench.now).toBeLessThan(200_000);
    }
    expect(bench.step().died).toBe(true);
    expect(foe.state).toBe("dead");
    expect(foe.wall).toBeTruthy();
    expect(foe.holds).toBe(false);
    expect(foe.weak()).toBe(false);
  });

  it("rester au pied de la cascade ne protège pas", () => {
    const bench = new Bench(4);
    bench.until("sky");
    let hits = 0;
    for (let k = 0; k < 900; k++) {
      hits += bench.step().rock ? 1 : 0;
    }
    expect(hits).toBeGreaterThan(0);
  });

  it("la pause : tout reprend où il en était", () => {
    const a = new Bench();
    const b = new Bench();
    for (let k = 0; k < 400; k++) {
      a.step();
      b.step();
    }
    b.foe.shift(5000);
    b.now += 5000;
    const place = ({ foe }: Bench) => [foe.head.x, foe.head.y, foe.head.z];
    const first: number[][] = [];
    const second: number[][] = [];
    for (let k = 0; k < 300; k++) {
      a.step();
      b.step();
      first.push(place(a));
      second.push(place(b));
    }
    // (à un pas près : ses temps sont comptés au plus juste)
    for (let k = 1; k < 299; k++) {
      const gaps = [-1, 0, 1].map((i) =>
        Math.hypot(...second[k].map((v, n) => v - first[k + i][n]))
      );
      expect(Math.min(...gaps)).toBeLessThan(12);
    }
  });

  it("sa tête ne saute jamais d'un lieu à l'autre sans le dire (son corps la suit)", () => {
    for (const phase of [1, 2, 3, 4]) {
      const bench = new Bench(phase);
      const { foe } = bench;
      let last = { ...foe.head };
      let swims = foe.swims;
      for (let k = 0; k < 3600; k++) {
        bench.step({ airborne: true });
        const far = Math.hypot(
          foe.head.x - last.x,
          foe.head.y - last.y,
          foe.head.z - last.z
        );
        expect(Number.isFinite(far)).toBe(true);
        if (foe.swims === swims) {
          expect(far, `${foe.state} ${foe.step}`).toBeLessThan(50);
        }
        last = { ...foe.head };
        swims = foe.swims;
      }
    }
  });
});
