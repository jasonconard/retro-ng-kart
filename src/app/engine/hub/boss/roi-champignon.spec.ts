import type { BossPrey } from "./boss-foe";
import { CapRing, FLIGHT_FAR, flightTicks, launchTo } from "./cap-ring";
import { GrassForest, STEM_RADIUS } from "./grass-forest";
import { JUMP_DURATION } from "../../models/racer";
import {
  CROWN_HEIGHT,
  GIANT_RONDE,
  KING_HP,
  KING_NOTCHES,
  KING_PHASES,
  KingEvents,
  RoiChampignon,
  RONDE,
  RONDE_ROOM,
  TRIO_RONDE,
} from "./roi-champignon";
import { sequence, SIM_ARENA } from "./roi-champignon-sim";
import { SPORE_GRACE, SPORE_WARN, SporeClouds } from "./spore-clouds";

const STEP = 1000 / 60;
const FAR: BossPrey = {
  x: SIM_ARENA.x - 200,
  y: SIM_ARENA.y,
  vx: 0,
  vy: 0,
  airborne: false,
  z: 0,
};

class Bench {
  now = 0;
  readonly foe: RoiChampignon;
  constructor(seed = 3) {
    this.foe = new RoiChampignon(SIM_ARENA, 0, sequence(seed));
  }

  step(prey: BossPrey = FAR): KingEvents {
    this.now += STEP;
    return this.foe.tick(this.now, prey);
  }

  /** Jusqu'à ce que ce soit vrai (échoue au bout de `limit` ms) */
  until(done: () => boolean, prey: () => BossPrey = () => FAR, limit = 40_000) {
    for (const end = this.now + limit; !done();) {
      if (this.now > end) {
        throw new Error(`jamais : ${this.foe.state}`);
      }
      this.step(prey());
    }
  }

  phase(phase: number) {
    this.foe.hp = Math.round(
      (phase === 0 ? 1 : KING_NOTCHES[phase - 1]) * KING_HP
    );
    this.until(() => phase === 0 || this.foe.phaseInfo === KING_PHASES[phase]);
  }

  /** Lancé d'un chapeau vers ce roi, sans toucher au volant ; ce qui en sort */
  fly(at: { x: number; y: number }, speed = 1.4) {
    const { foe } = this;
    this.until(() => foe.state === "ronde" && foe.caps.ready(this.now));
    // (le chapeau le plus près du roi visé)
    let cap = foe.caps.cap(0);
    for (let k = 1; k < foe.caps.count; k++) {
      const one = foe.caps.cap(k);
      if (
        Math.hypot(one.x - at.x, one.y - at.y) <
        Math.hypot(cap.x - at.x, cap.y - at.y)
      ) {
        cap = one;
      }
    }
    let heading = Math.atan2(at.x - cap.x, at.y - cap.y);
    let { x, y } = cap;
    let z = 0;
    let vz = 0;
    let airborne = false;
    let launched = false;
    for (let k = 0; k < 400; k++) {
      const vx = Math.sin(heading) * speed;
      const vy = Math.cos(heading) * speed;
      x += vx;
      y += vy;
      if (airborne) {
        vz -= 0.022;
        z = Math.max(0, z + vz);
        airborne = z > 0;
      }
      const events = this.step({ x, y, vx, vy, airborne, z, heading });
      if (events.launch) {
        vz = events.launch;
        airborne = true;
        launched = true;
      }
      heading += events.turn ?? 0;
      x += events.push?.x ?? 0;
      y += events.push?.y ?? 0;
      if (events.crowned || events.popped || (launched && !airborne)) {
        return { events, launched, x, y };
      }
    }
    throw new Error("jamais retombé");
  }
}

describe("le Roi champignon", () => {
  it("12 PV, 4 phases ; aucun objet ne le blesse ni ne le vise", () => {
    const { foe } = new Bench();
    expect(foe.hp).toBe(12);
    expect(foe.phases).toBe(4);
    expect(foe.target()).toBeNull();
    expect(foe.struckBy()).toBe(false);
    expect(foe.struck()).toBe(false);
    expect(foe.reached()).toBe(false);
    for (const [hp, phase] of [
      [12, 0],
      [10, 0],
      [9, 1],
      [6, 2],
      [3, 3],
    ]) {
      foe.hp = hp;
      expect(foe.phase).toBe(phase);
    }
  });

  it("la ronde laisse de la place : on passe entre les chapeaux, et eux et lui", () => {
    expect(RONDE_ROOM).toBeGreaterThan(40);
    for (const { count, r } of [RONDE, TRIO_RONDE, GIANT_RONDE]) {
      const between = 2 * r * Math.sin(Math.PI / count) - 26;
      expect(between).toBeGreaterThan(40);
      expect(r + 13).toBeLessThan(SIM_ARENA.radius);
      // (un vol atteint toujours le roi depuis un chapeau)
      expect(r).toBeLessThan(FLIGHT_FAR);
    }
  });

  it("l'élan d'un chapeau mène à la hauteur dite, dans le temps dit", () => {
    for (const [apex, to] of [
      [52, 32],
      [87, 67],
      [34, 0],
    ]) {
      let vz = launchTo(apex);
      const ticks = flightTicks(vz, to);
      let z = 0;
      let highest = 0;
      for (let k = 0; k < ticks; k++) {
        vz -= 0.022;
        z += vz;
        highest = Math.max(highest, z);
      }
      expect(highest).toBeCloseTo(apex, 0);
      expect(Math.abs(z - to)).toBeLessThan(1.6);
    }
  });

  it("un chapeau, un vol, sa couronne : un point, à toutes les vitesses", () => {
    for (const speed of [0.4, 1.17, 1.4, 1.62, 2.6]) {
      const bench = new Bench();
      const { foe } = bench;
      bench.until(() => foe.state === "ronde");
      const { events } = bench.fly(foe.real, speed);
      expect(events.crowned).not.toBeNull();
      expect(events.scored).toBe(true);
      expect(events.launch).toBeGreaterThan(0);
      expect(foe.hp).toBe(11);
      expect(foe.state).toBe("stunned");
    }
  });

  it("lancé dans l'autre sens, le vol n'est pas guidé : rien", () => {
    const bench = new Bench();
    const { foe } = bench;
    bench.until(() => foe.state === "ronde" && foe.caps.ready(bench.now));
    const cap = foe.caps.cap(0);
    const heading = Math.atan2(cap.x - foe.real.x, cap.y - foe.real.y);
    const events = bench.step({ ...FAR, ...cap, heading });
    expect(events.launch).toBeGreaterThan(0);
    expect(foe.caps.flight?.to).toBeNull();
  });

  it("son bond : annoncé, un coup dessous, rien à côté ni en l'air", () => {
    const first = new Bench();
    first.until(() => first.foe.real.pose === "crouch");
    const { to } = first.foe.real;
    const land = (prey: BossPrey) => {
      const bench = new Bench();
      bench.until(() => bench.foe.real.pose === "crouch");
      const from = bench.now;
      let events = bench.step(prey);
      while (!events.landed) {
        events = bench.step(prey);
      }
      expect(bench.now - from).toBeGreaterThan(1600);
      return events;
    };
    expect(land({ ...FAR, ...to }).heavy).toBe(true);
    const edge = land({ ...FAR, x: to.x + 14, y: to.y });
    expect([edge.heavy, edge.rock]).toEqual([false, true]);
    const aside = land({ ...FAR, x: to.x + 40, y: to.y });
    expect([aside.heavy, aside.rock]).toEqual([false, false]);
    const over = land({ ...FAR, ...to, airborne: true, z: 60 });
    expect([over.heavy, over.rock]).toEqual([false, false]);
  });

  it("ses nuages : annoncés, un passage rapide ne coûte rien, jamais toute l'arène", () => {
    const clouds = new SporeClouds();
    clouds.add({ x: 0, y: 0 }, 0);
    const at = { ...FAR, x: 0, y: 0 };
    let now = 0;
    let hit = false;
    while (now < SPORE_WARN - STEP) {
      now += STEP;
      hit ||= clouds.tick(now, STEP, at);
    }
    expect(hit).toBe(false);
    // (en l'air, au-dessus)
    now += 100;
    for (let k = 0; k < 40; k++) {
      expect(clouds.tick(now, STEP, { ...at, airborne: true, z: 40 })).toBe(
        false
      );
    }
    let within = 0;
    while (!clouds.tick(now, STEP, at)) {
      now += STEP;
      within += STEP;
    }
    expect(within).toBeGreaterThan(SPORE_GRACE - 2 * STEP);

    // (tout un combat : la part du sol couverte, un chemin entre deux nuages)
    const bench = new Bench(5);
    for (const phase of [0, 1]) {
      bench.phase(phase);
      for (let k = 0; k < 60 * 60; k++) {
        const a = k / 130;
        bench.step({
          ...FAR,
          x: SIM_ARENA.x + Math.cos(a) * 160,
          y: SIM_ARENA.y + Math.sin(a) * 160,
          vx: -Math.sin(a) * 1.4,
          vy: Math.cos(a) * 1.4,
        });
        const { list } = bench.foe.clouds;
        const covered = list.reduce((sum, one) => sum + one.r ** 2, 0);
        expect(covered / SIM_ARENA.radius ** 2).toBeLessThan(0.12);
        for (const [i, one] of list.entries()) {
          for (const other of list.slice(i + 1)) {
            const gap = Math.hypot(one.x - other.x, one.y - other.y);
            expect(gap - one.r - other.r).toBeGreaterThan(12);
          }
        }
      }
    }
  });

  it("trois rois identiques, une seule ombre ; un faux éclate en spores", () => {
    const seen = new Set<number>();
    for (let seed = 1; seed < 12; seed++) {
      const bench = new Bench(seed);
      const { foe } = bench;
      bench.phase(1);
      bench.until(() => foe.state === "ronde");
      expect(foe.kings).toHaveLength(3);
      expect(foe.kings.filter((one) => foe.shaded(one))).toEqual([foe.real]);
      seen.add(foe.kings.indexOf(foe.real));
      // (le jeu n'en dit rien d'autre : trois cibles, trois marques)
      expect(foe.weakTargets(bench.now)).toHaveLength(
        foe.caps.ready(bench.now) ? 3 : 0
      );
      const marks = foe.radarMarks();
      expect([marks.body, ...(marks.others ?? [])]).toHaveLength(3);
    }
    expect(seen.size).toBe(3);

    const bench = new Bench(2);
    const { foe } = bench;
    bench.phase(1);
    bench.until(() => foe.state === "ronde");
    const fake = foe.kings.find((one) => !one.real)!;
    const { events } = bench.fly(fake);
    expect(events.popped).not.toBeNull();
    expect(events.scored).toBe(false);
    expect(foe.hp).toBe(9);
    expect(fake.pose).toBe("gone");
    expect(foe.clouds.covers(fake.x, fake.y)).toBe(true);
    // (puis le vrai)
    expect(bench.fly(foe.real).events.crowned).not.toBeNull();
    expect(foe.hp).toBe(8);
  });

  it("géant : ses ondes, prévenues même de dos, passées d'un simple saut", () => {
    for (const late of [0, 200, 400]) {
      const bench = new Bench();
      const { foe } = bench;
      bench.phase(2);
      let hopAt = -Infinity;
      let cued = 0;
      let last = false;
      let hits = 0;
      // (immobile, tourné n'importe où : il ne regarde que « SAUTE ! »)
      for (let k = 0; k < 60 * 25; k++) {
        const events = bench.step({
          ...FAR,
          heading: -1.5,
          hopping: bench.now >= hopAt && bench.now < hopAt + JUMP_DURATION,
        });
        if (events.jump && !last) {
          hopAt = bench.now + late;
          cued++;
        }
        last = !!events.jump;
        hits += events.rock || events.heavy ? 1 : 0;
      }
      expect(cued).toBeGreaterThan(4);
      expect(hits).toBe(0);
      expect(foe.hp).toBe(6);
    }
  });

  it("géant : deux ondes jamais trop serrées pour deux sauts", () => {
    const bench = new Bench();
    bench.phase(2);
    let last = -Infinity;
    for (let k = 0; k < 60 * 40; k++) {
      if (bench.step().stomped) {
        expect(bench.now - last).toBeGreaterThan(1200);
        last = bench.now;
      }
    }
  });

  it("géant : ses chapeaux lancent plus haut, jusqu'à sa couronne", () => {
    const bench = new Bench();
    const { foe } = bench;
    bench.phase(2);
    bench.until(() => foe.state === "ronde");
    expect(foe.crownHeight(bench.now)).toBeGreaterThan(CROWN_HEIGHT * 2);
    expect(bench.fly(foe.real).events.crowned).not.toBeNull();
    expect(foe.hp).toBe(5);
  });

  it("minuscule : le kart rapetissé, l'herbe pousse, trois rattrapages, il s'enfuit", () => {
    const bench = new Bench();
    const { foe } = bench;
    expect(foe.lendsShrink).toBe(false);
    bench.phase(3);
    expect(foe.lendsShrink).toBe(true);
    expect(foe.kings).toHaveLength(1);
    expect(foe.caps.ready(bench.now)).toBe(false);
    bench.until(() => foe.state === "flee");
    expect(foe.grown(bench.now)).toBe(1);
    expect(foe.scale(bench.now)).toBe(foe.small);
    for (let hp = 2; hp >= 0; hp--) {
      bench.until(() => foe.state === "trip");
      const { x, y } = foe.real;
      const events = bench.step({ ...FAR, x: x + 6, y });
      expect(events.scored).toBe(true);
      expect(foe.hp).toBe(hp);
    }
    expect(bench.step().died).toBe(true);
    expect(foe.state).toBe("dead");
    expect(foe.lendsShrink).toBe(false);
    const { x, y } = foe.real;
    bench.until(() => Math.hypot(foe.real.x - x, foe.real.y - y) > 40);
  });

  it("un kart arrêté ou loin : il ne sort jamais de l'arène, dans aucune phase", () => {
    const bench = new Bench(9);
    for (const phase of [0, 1, 2, 3]) {
      bench.phase(phase);
      for (let k = 0; k < 60 * 30; k++) {
        bench.step();
        for (const king of bench.foe.kings) {
          const far = Math.hypot(king.x - SIM_ARENA.x, king.y - SIM_ARENA.y);
          expect(far).toBeLessThan(SIM_ARENA.radius);
          expect(Number.isFinite(king.facing)).toBe(true);
        }
      }
    }
  });

  it("une pause ne change rien : le même combat, décalé", () => {
    const one = new Bench(4);
    const other = new Bench(4);
    for (const phase of [0, 1, 2, 3]) {
      one.phase(phase);
      other.phase(phase);
      const before = other.now;
      other.now += 5000;
      other.foe.shift(5000);
      for (let k = 0; k < 600; k++) {
        one.step();
        other.step();
      }
      expect(other.foe.state).toBe(one.foe.state);
      // (à un pas près : les arrondis)
      expect(Math.abs(other.foe.real.x - one.foe.real.x)).toBeLessThan(2);
      expect(other.foe.clouds.list).toHaveLength(one.foe.clouds.list.length);
      expect(other.now - before).toBeCloseTo(5000 + 600 * STEP, 0);
    }
  });
});

describe("la ronde et l'herbe géante", () => {
  it("rentrée, la ronde ne lance plus", () => {
    const ring = new CapRing();
    ring.open({ x: 0, y: 0 }, 90, 7, 0, 0);
    const cap = ring.cap(0);
    const prey = { ...FAR, ...cap, heading: 0 };
    expect(ring.tick(100, prey, [], 32)).toBe(0);
    expect(
      ring.tick(1000, { ...prey, ...ring.cap(0) }, [], 32)
    ).toBeGreaterThan(0);
    ring.flight = null;
    ring.close(1100);
    expect(ring.tick(1200, { ...prey, ...ring.cap(0) }, [], 32)).toBe(0);
    ring.tick(2000, prey, [], 32);
    expect(ring.count).toBe(0);
  });

  it("un petit kart passe partout, et ne reste jamais planté contre une tige", () => {
    const forest = new GrassForest({ x: 0, y: 0 });
    expect(forest.stems.length).toBeGreaterThan(90);
    expect(forest.stems.length).toBeLessThan(220);
    for (const [k, one] of forest.stems.entries()) {
      for (const other of forest.stems.slice(k + 1)) {
        const gap = Math.hypot(one.x - other.x, one.y - other.y);
        expect(gap - 2 * STEM_RADIUS).toBeGreaterThan(6);
      }
    }
    // (tout droit, à travers toute la forêt, le volant jamais touché)
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      const vx = -Math.cos(a);
      const vy = -Math.sin(a);
      let x = Math.cos(a) * 170;
      let y = Math.sin(a) * 170;
      let steps = 0;
      for (
        ;
        steps < 900 && Math.hypot(x - vx * 170, y - vy * 170) > 60;
        steps++
      ) {
        x += vx;
        y += vy;
        const out = forest.around({ x, y, vx, vy }, 2);
        x += out?.x ?? 0;
        y += out?.y ?? 0;
      }
      expect(steps).toBeLessThan(600);
    }
  });
});
