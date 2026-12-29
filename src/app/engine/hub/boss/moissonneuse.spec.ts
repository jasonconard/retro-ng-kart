import type { BossPrey } from "./boss-foe";
import {
  BLADES,
  CHARGE_HALF,
  CHARGE_LOCK,
  ENGINE_SHUT,
  FIRE_RADIUS,
  FIRES_MOST,
  FieldRock,
  harvestRun,
  HITS_A_STALL,
  LOB_FLIGHT,
  LOB_RADIUS,
  Moissonneuse,
  MOISSONNEUSE_BUBBLES,
  MOISSONNEUSE_HP,
  MOISSONNEUSE_NOTCHES,
  MOISSONNEUSE_PHASES,
  MoissonneuseEvents,
  NOSE,
  ROCK_RADIUS,
  ROCKS,
  ROCKS_LEFT,
  ROLL_HALF,
  ROLL_WARN,
  stopsHer,
} from "./moissonneuse";
import { sequence, SIM_ARENA } from "./moissonneuse-sim";

const STEP = 1000 / 60;
/** Un kart en 200cc (px par pas) */
const KART = 2.2;
const at = (x: number, y: number, more: Partial<BossPrey> = {}): BossPrey => ({
  x,
  y,
  vx: 0,
  vy: 0,
  airborne: false,
  ...more,
});
type Spot = { x: number; y: number };
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
const rockAt = (x: number, y: number, cracked = false): FieldRock => ({
  x,
  y,
  cracked,
  back: 0,
  up: 0,
});

function fight(seed = 5, phase = 0) {
  const foe = new Moissonneuse(SIM_ARENA, 0, sequence(seed));
  if (phase > 0) {
    foe.hp = Math.round(MOISSONNEUSE_NOTCHES[phase - 1] * MOISSONNEUSE_HP);
  }
  let now = 0;
  const step = (prey: BossPrey): MoissonneuseEvents => {
    now += STEP;
    return foe.tick(now, prey);
  };
  /** Jusqu'à ce que ce soit vrai (son nombre de pas borné) */
  const until = (
    prey: () => BossPrey,
    done: (events: MoissonneuseEvents) => boolean,
    most = 60 * 120
  ): MoissonneuseEvents => {
    for (let k = 0; k < most; k++) {
      const events = step(prey());
      if (done(events)) {
        return events;
      }
    }
    throw new Error(`jamais : ${foe.state}`);
  };
  /** Derrière un roc qui l'arrête, vu d'elle */
  const hidden = () => {
    const rock = foe.rocks
      .filter((one) => stopsHer(one, foe.strong))
      .sort((a, b) => apart(a, foe) - apart(b, foe))[0];
    if (!rock) {
      return far();
    }
    const d = apart(rock, foe) || 1;
    return at(
      rock.x + ((rock.x - foe.x) / d) * 50,
      rock.y + ((rock.y - foe.y) / d) * 50
    );
  };
  /** Dans son moteur, juste derrière elle */
  const behind = () => {
    const spot = foe.spot(-62, 0);
    return at(spot.x, spot.y);
  };
  /** Au loin, entre deux rocs */
  const far = () => at(SIM_ARENA.x, SIM_ARENA.y - 270);
  return { foe, step, until, hidden, behind, far, now: () => now };
}

describe("la Moissonneuse", () => {
  it("sa charge : au bord, ou contre le premier roc qui l'arrête", () => {
    const arena = { x: 0, y: 0, radius: 300 };
    const near = rockAt(0, 150);
    const next = rockAt(8, 210);
    const run = (rocks: FieldRock[], strong = false, way = 0) =>
      harvestRun({ x: 0, y: 0 }, way, rocks, arena, strong);
    expect(run([near], false, Math.PI / 2).rock).toBeNull();
    // (son nez reste dans l'arène)
    expect(run([near], false, Math.PI / 2).long + NOSE).toBeLessThan(300);
    for (const rocks of [
      [near, next],
      [next, near],
    ]) {
      expect(run(rocks).rock).toBe(near);
      expect(run(rocks).long).toBeCloseTo(150 - ROCK_RADIUS - NOSE + 6, 5);
    }
    // (fendu, il ne l'arrête plus une fois emballée ; en miettes, jamais)
    near.cracked = true;
    expect(run([near, next]).rock).toBe(near);
    expect(run([near, next], true).rock).toBe(next);
    near.back = 5000;
    expect(run([near]).rock).toBeNull();
  });

  it("les lames : deux rocs, le roc fendu puis en miettes ; rien d'autre ne l'entame", () => {
    const { foe, step, until, hidden, now } = fight();
    step(at(foe.x + 60, foe.y));
    expect(foe.target()).toBeNull();
    expect(foe.struckBy("missile", now())).toBe(false);
    for (let blade = 0; blade < BLADES; blade++) {
      const cracked = new Set(foe.rocks.filter((one) => one.cracked));
      const events = until(hidden, (one) => one.crashed !== null);
      expect(events.blade).toBe(blade);
      expect(events.stalled).toBe(false);
      expect(foe.state).toBe("jammed");
      expect(foe.bladesLost).toBe(blade + 1);
      const hit = foe.rocks.find(
        (one) => one.x === events.crashed!.x && one.y === events.crashed!.y
      )!;
      expect(hit.back > 0).toBe(cracked.has(hit));
      expect(hit.cracked).toBe(!cracked.has(hit));
      expect(foe.struckBy("missile", now())).toBe(false);
    }
    until(hidden, (events) => events.phaseUp);
    expect(foe.phaseShown).toBe(1);
  });

  it("le moteur : elle cale, on fonce dedans par l'arrière, deux coups au plus, puis elle recule", () => {
    const { foe, step, until, hidden, behind, now } = fight(5, 1);
    until(hidden, (events) => events.stalled);
    expect(foe.open(now())).toBe(false);
    // (devant, contre sa barre : rien)
    const nose = foe.spot(NOSE + 10, 0);
    for (let k = 0; k < 60; k++) {
      step(at(nose.x, nose.y));
    }
    expect(foe.open(now())).toBe(true);
    expect(foe.hp).toBe(MOISSONNEUSE_HP - BLADES);
    const hits: number[] = [];
    until(behind, (events) => {
      if (events.scored) {
        hits.push(now());
        expect(events.hurt).not.toBeNull();
      }
      return events.restarted;
    });
    expect(hits).toHaveLength(HITS_A_STALL);
    expect(hits[1] - hits[0]).toBeGreaterThanOrEqual(ENGINE_SHUT);
    expect(foe.hp).toBe(MOISSONNEUSE_HP - BLADES - HITS_A_STALL);
    const from = { x: foe.x, y: foe.y };
    until(hidden, () => foe.state === "wait");
    expect(apart(from, foe)).toBeGreaterThan(30);
    expect(foe.hood(now())).toBe(0);
  });

  it("un missile touche son moteur à nu, et rien que lui", () => {
    const { foe, step, until, hidden, now } = fight(8, 1);
    until(hidden, (events) => events.stalled);
    until(hidden, () => foe.open(now()));
    const aim = foe.target()!;
    expect(apart(aim, foe.engine())).toBe(0);
    expect(foe.struck(aim.x, aim.y, aim.z, 8)).toBe(true);
    expect(foe.struckBy("missile", now() + STEP)).toBe(true);
    expect(step(hidden()).hurt).not.toBeNull();
    expect(foe.hp).toBe(MOISSONNEUSE_HP - BLADES - 1);
    expect(foe.struckBy("missile", now())).toBe(false);
  });

  it("si personne ne vient, elle redémarre seule", () => {
    const { foe, until, hidden, far, now } = fight(5, 1);
    until(hidden, (events) => events.stalled);
    const from = now();
    until(far, (events) => events.restarted);
    expect(now() - from).toBeLessThan(MOISSONNEUSE_PHASES[1].stalled + 100);
    expect(foe.hp).toBe(MOISSONNEUSE_HP - BLADES);
  });

  it("le cap figé avant de partir : lancé ou à l'arrêt, on a le temps de sortir du couloir", () => {
    for (const phase of [0, 1, 2, 3]) {
      const { foe, until, far, now } = fight(9 + phase, phase);
      until(far, () => foe.state === "aim" && foe.run !== null);
      const { way } = foe.run!;
      expect(foe.until - now()).toBeGreaterThan(CHARGE_LOCK - 2 * STEP);
      // (même au milieu du couloir, au pas de 200cc, sans compter sa course à elle)
      expect((CHARGE_LOCK / STEP) * KART).toBeGreaterThan(CHARGE_HALF + 3);
      until(
        () => at(SIM_ARENA.x + 200, SIM_ARENA.y + 60),
        () => foe.state === "charge"
      );
      expect(foe.run!.way).toBe(way);
      expect(MOISSONNEUSE_PHASES[phase].aim * 0.84).toBeGreaterThan(1100);
    }
  });

  it("sa charge jette le kart de côté, une fois ; en l'air, rien", () => {
    for (const airborne of [false, true]) {
      const { foe, until, step } = fight(3);
      const prey = at(SIM_ARENA.x, SIM_ARENA.y - 200, { airborne });
      let heavy = 0;
      until(
        () => prey,
        () => foe.state === "charge"
      );
      for (let k = 0; foe.state === "charge" && k < 200; k++) {
        const events = step(prey);
        heavy += events.heavy ? 1 : 0;
        if (events.heavy) {
          expect(Math.abs(events.knock!.x)).toBeGreaterThan(30);
        }
      }
      expect(heavy).toBe(airborne ? 0 : 1);
    }
  });

  it("ses bottes roulées : dans son dos, annoncées, jamais sur toute la largeur", () => {
    for (const phase of [0, 1, 2, 3]) {
      const { foe, until, now } = fight(4 + phase, phase);
      const prey = at(SIM_ARENA.x + 190, SIM_ARENA.y);
      const from = until(
        () => prey,
        (events) => events.turned
      );
      expect(from.rock).toBe(false);
      const start = now();
      until(
        () => prey,
        (events) => events.rolled
      );
      expect(now() - start).toBeGreaterThan(ROLL_WARN - STEP);
      // (ses deux chocs reçus avant : déjà dans la phase d'après)
      expect(foe.rolls).toHaveLength(MOISSONNEUSE_PHASES[foe.phaseShown].rolls);
      expect(foe.rolls.every((one) => one.burning === (phase === 3))).toBe(
        true
      );
      // (elle lui tourne bien le dos)
      const to = Math.atan2(prey.x - foe.x, prey.y - foe.y);
      expect(Math.cos(foe.facing - to)).toBeLessThan(-0.9);
      const ways = foe.rolls.map((one) => one.way).sort((a, b) => a - b);
      for (let k = 1; k < ways.length; k++) {
        const between = 2 * 130 * Math.sin((ways[k] - ways[k - 1]) / 2);
        // (à 130 px d'elle, un kart passe entre deux)
        expect(between - 2 * ROLL_HALF).toBeGreaterThan(20);
      }
    }
  });

  it("ses bottes lancées : des cercles écartés, dans l'arène, qui ne touchent que dedans", () => {
    for (const phase of [0, 2, 3]) {
      const { foe, until, step, now } = fight(12, phase);
      const prey = at(SIM_ARENA.x, SIM_ARENA.y + 262);
      until(
        () => prey,
        (events) => events.lobbed
      );
      const { lobs } = foe;
      expect(lobs.length).toBeGreaterThan(1);
      expect(lobs[0].lands - now()).toBeGreaterThan(LOB_FLIGHT - 2 * STEP);
      for (const [k, one] of lobs.entries()) {
        expect(apart(one.to, SIM_ARENA)).toBeLessThan(SIM_ARENA.radius);
        for (const other of lobs.slice(k + 1)) {
          expect(apart(one.to, other.to)).toBeGreaterThan(2 * LOB_RADIUS + 20);
        }
      }
      // (à l'arrêt, il est touché ; un pas de côté, non)
      const aside = at(prey.x + LOB_RADIUS + 2, prey.y);
      let struck = false;
      while (foe.lobs.length === lobs.length && !struck) {
        struck = step(foe.lobs[0].lands - now() < 100 ? prey : aside).rock;
      }
      expect(struck).toBe(true);
    }
  });

  it("les flammes : à la fin seulement, écartées, peu, et elles s'éteignent", () => {
    for (const phase of [0, 1, 2, 3]) {
      const { foe, step, far, now } = fight(6, phase);
      let most = 0;
      let burnt = -Infinity;
      for (let k = 0; k < 60 * 60; k++) {
        const [fire] = foe.fires;
        const events = step(k % 400 < 200 && fire ? at(fire.x, fire.y) : far());
        if (events.rock && fire && foe.lobs.length + foe.rolls.length === 0) {
          expect(now() - burnt).toBeGreaterThan(1400);
          burnt = now();
        }
        most = Math.max(most, foe.fires.length);
        for (const [i, one] of foe.fires.entries()) {
          expect(one.until).toBeGreaterThan(now());
          for (const other of foe.fires.slice(i + 1)) {
            expect(apart(one, other)).toBeGreaterThan(2 * FIRE_RADIUS + 8);
          }
        }
        // (rien ne la blesse : elle rejoue sa phase)
        foe.hp = Math.max(1, foe.hp);
      }
      expect(most > 0).toBe(phase === 3);
      expect(most).toBeLessThanOrEqual(FIRES_MOST);
    }
  });

  it("tous ses rocs en miettes : d'autres sortent de terre, jamais sous le kart", () => {
    for (const phase of [0, 2]) {
      const { foe, step, far, now } = fight(7, phase);
      step(far());
      for (const rock of foe.rocks) {
        rock.back = now() + 11_000;
      }
      const [under] = foe.rocks;
      for (let k = 0; k < 60 * 14; k++) {
        const { regrown } = step(at(under.x, under.y));
        expect(regrown?.x === under.x && regrown.y === under.y).toBe(false);
      }
      expect(
        foe.rocks.filter((one) => stopsHer(one, foe.strong)).length
      ).toBeGreaterThanOrEqual(ROCKS_LEFT);
      expect(foe.rocks).toHaveLength(ROCKS);
      expect(under.back).toBeGreaterThan(0);
    }
  });

  it("emballée, que des rocs fendus : ils s'effondrent, des entiers sortent", () => {
    const { foe, step, far } = fight(7, 2);
    for (const rock of foe.rocks) {
      rock.cracked = true;
    }
    for (let k = 0; k < 60 * 12; k++) {
      step(far());
    }
    expect(
      foe.rocks.filter((one) => stopsHer(one, true)).length
    ).toBeGreaterThanOrEqual(ROCKS_LEFT - 1);
  });

  it("jamais bloquée, jamais hors de l'arène, où que soit le kart, même absent", () => {
    for (const phase of [0, 1, 2, 3]) {
      const { foe, step, now } = fight(20 + phase, phase);
      const luck = sequence(phase + 40);
      let prey = at(SIM_ARENA.x, SIM_ARENA.y);
      for (let k = 0; k < 60 * 180; k++) {
        if (k % 90 === 0) {
          // (collé à elle, dans un coin, ramené par l'aimant, très loin)
          const kind = luck();
          const a = luck() * Math.PI * 2;
          const r = 300 * luck();
          prey =
            kind < 0.2
              ? at(foe.x + 2, foe.y)
              : kind < 0.3
                ? at(9000, 9000)
                : at(
                    SIM_ARENA.x + Math.sin(a) * r,
                    SIM_ARENA.y + Math.cos(a) * r,
                    { airborne: kind > 0.8 }
                  );
        }
        const events = step(prey);
        expect(now() - foe.since).toBeLessThan(9000);
        expect(apart(foe, SIM_ARENA)).toBeLessThan(SIM_ARENA.radius - 40);
        expect(Number.isFinite(foe.x + foe.y + foe.facing)).toBe(true);
        if (events.push) {
          expect(Math.hypot(events.push.x, events.push.y)).toBeLessThan(12);
        }
        foe.hp = Math.max(1, foe.hp);
      }
    }
  });

  it("une pause ne change rien au combat", () => {
    const a = fight(11, 3);
    const b = fight(11, 3);
    const prey = at(SIM_ARENA.x + 120, SIM_ARENA.y - 200);
    let late = 0;
    let now = 0;
    for (let k = 0; k < 60 * 50; k++) {
      now += STEP;
      a.foe.tick(now, prey);
      if (k === 700 || k === 1500) {
        b.foe.shift(5000);
        late += 5000;
      }
      b.foe.tick(now + late, prey);
      expect(b.foe.state).toBe(a.foe.state);
      expect(b.foe.x).toBeCloseTo(a.foe.x, 1);
      expect(b.foe.fires).toHaveLength(a.foe.fires.length);
    }
  });

  it("battue : plus rien en l'air, plus une flamme, plus un coup", () => {
    const { foe, step, until, far } = fight(6, 3);
    until(far, () => foe.fires.length > 0);
    foe.hp = 0;
    expect(step(far()).died).toBe(true);
    expect(foe.state).toBe("dead");
    expect(foe.fires.length + foe.lobs.length + foe.rolls.length).toBe(0);
    for (let k = 0; k < 200; k++) {
      const events = step(at(foe.x, foe.y));
      expect(events.heavy || events.rock || events.died).toBe(false);
    }
  });

  it("chaque aide ne se dit qu'une fois", () => {
    const { foe, step, hidden, now } = fight(2);
    const said: string[] = [];
    for (let k = 0; k < 60 * 100; k++) {
      step(hidden());
      const text = foe.bubble(now());
      if (text && text !== said.at(-1)) {
        said.push(text);
      }
    }
    expect(new Set(said).size).toBe(said.length);
    expect(said[0]).toBe(MOISSONNEUSE_BUBBLES.charge);
    expect(said).toContain(MOISSONNEUSE_BUBBLES.engine);
  });
});
