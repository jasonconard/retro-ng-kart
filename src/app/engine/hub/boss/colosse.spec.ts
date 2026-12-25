import type { BossPrey } from "./boss-foe";
import {
  BLOCK_RADIUS,
  CHARGE_LOCK,
  chargeRun,
  Colosse,
  COLOSSE_HP,
  COLOSSE_NOTCHES,
  COLOSSE_PHASES,
  ColosseEvents,
  FIRES_NEEDED,
  HITS_A_FALL,
  ROCK_RADIUS,
  ROCKS,
} from "./colosse";
import { sequence, SIM_ARENA } from "./colosse-sim";
import { FROST_GAP, FROST_SHARE, FrostFloor } from "./frost-floor";

const STEP = 1000 / 60;
const at = (x: number, y: number, more: Partial<BossPrey> = {}): BossPrey => ({
  x,
  y,
  vx: 0,
  vy: 0,
  airborne: false,
  ...more,
});
const apart = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

function fight(seed = 5, phase = 0) {
  const foe = new Colosse(SIM_ARENA, 0, sequence(seed));
  if (phase > 0) {
    foe.hp = Math.round(COLOSSE_NOTCHES[phase - 1] * COLOSSE_HP);
  }
  let now = 0;
  const step = (prey: BossPrey): ColosseEvents => {
    now += STEP;
    return foe.tick(now, prey);
  };
  /** Jusqu'à ce que ce soit vrai (son nombre de pas borné) */
  const until = (
    prey: () => BossPrey,
    done: (events: ColosseEvents) => boolean,
    most = 60 * 90
  ): ColosseEvents => {
    for (let k = 0; k < most; k++) {
      const events = step(prey());
      if (done(events)) {
        return events;
      }
    }
    throw new Error(`jamais : ${foe.state}`);
  };
  /** Derrière un rocher, vu de lui */
  const hidden = () => {
    const rock = foe.rocks
      .filter((one) => one.back === 0)
      .sort((a, b) => apart(a, foe) - apart(b, foe))[0];
    const d = apart(rock, foe) || 1;
    return at(
      rock.x + ((rock.x - foe.x) / d) * 50,
      rock.y + ((rock.y - foe.y) / d) * 50
    );
  };
  return { foe, step, until, hidden, now: () => now };
}

describe("le Colosse de givre", () => {
  it("sa charge : au bord, ou contre le premier rocher de son chemin", () => {
    const arena = { x: 0, y: 0, radius: 300 };
    const rock = { x: 0, y: 150, back: 0, up: 0 };
    const free = chargeRun({ x: 0, y: 0 }, Math.PI / 2, [rock], arena);
    expect(free.rock).toBeNull();
    expect(free.long).toBeCloseTo(260, 0);
    const hit = chargeRun({ x: 0, y: 0 }, 0, [rock], arena);
    expect(hit.rock).toBe(rock);
    expect(hit.long).toBeCloseTo(150 - ROCK_RADIUS - 10, 5);
    // (brisé, il ne l'arrête plus)
    rock.back = 5000;
    expect(chargeRun({ x: 0, y: 0 }, 0, [rock], arena).rock).toBeNull();
  });

  it("caché derrière un rocher : il s'y brise, son cœur prend deux coups au plus", () => {
    const { foe, until, hidden } = fight();
    until(hidden, (events) => events.crashed !== null);
    expect(foe.state).toBe("fallen");
    expect(foe.rocks.filter((one) => one.back > 0)).toHaveLength(1);
    let hits = 0;
    until(
      () => at(foe.heart.x + 5, foe.heart.y),
      (events) => {
        hits += events.scored ? 1 : 0;
        return events.rebuilt;
      }
    );
    expect(hits).toBe(HITS_A_FALL);
    expect(foe.hp).toBe(COLOSSE_HP - HITS_A_FALL);
  });

  it("debout, rien ne le blesse : ni un choc, ni un missile", () => {
    const { foe, step } = fight();
    step(at(foe.x + 10, foe.y));
    expect(foe.target()).toBeNull();
    expect(foe.struckBy("missile", 100)).toBe(false);
    expect(foe.hp).toBe(COLOSSE_HP);
  });

  it("son cap est figé un bon moment avant de partir : on a le temps de sortir du couloir", () => {
    const { foe, until, step } = fight(9);
    const prey = at(SIM_ARENA.x, SIM_ARENA.y + 250);
    until(
      () => prey,
      () => foe.run !== null && foe.state === "aim"
    );
    const { way } = foe.run!;
    let left = 0;
    while (foe.state === "aim") {
      step(at(SIM_ARENA.x + 200, SIM_ARENA.y));
      left += STEP;
    }
    expect(foe.run!.way).toBe(way);
    expect(left).toBeGreaterThan(CHARGE_LOCK - 40);
  });

  it("entre deux blocs lancés, on passe toujours", () => {
    for (let seed = 1; seed < 40; seed++) {
      const { foe, until } = fight(seed);
      until(
        () => at(SIM_ARENA.x + 90, SIM_ARENA.y + 160, { vx: 1.5, vy: -1.4 }),
        (events) => events.threw
      );
      const spots = foe.blocks.map((one) => one.to);
      expect(spots.length).toBeGreaterThan(1);
      for (const [k, one] of spots.entries()) {
        for (const other of spots.slice(k + 1)) {
          expect(apart(one, other)).toBeGreaterThan(2 * BLOCK_RADIUS + 25);
        }
      }
    }
  });

  it("le verglas : jamais plus d'un gros tiers du sol, un passage sec entre deux plaques", () => {
    const floor = new FrostFloor({ x: 0, y: 0, radius: 300 });
    const luck = sequence(4);
    for (let k = 0; k < 4000; k++) {
      const spot = { x: (luck() - 0.5) * 600, y: (luck() - 0.5) * 600 };
      floor.add(spot, 20 + luck() * 45, 0, 100, 1000);
    }
    expect(floor.list.length).toBeGreaterThan(8);
    expect(floor.share).toBeLessThanOrEqual(FROST_SHARE);
    for (const [k, one] of floor.list.entries()) {
      for (const other of floor.list.slice(k + 1)) {
        expect(apart(one, other) - one.r - other.r).toBeGreaterThanOrEqual(
          FROST_GAP - 1e-6
        );
      }
    }
    // (annoncé d'abord, puis pris, puis fondu)
    const [first] = floor.list;
    expect(floor.icy(first.x, first.y, 50)).toBe(false);
    expect(floor.icy(first.x, first.y, 200)).toBe(true);
    floor.tick(1200);
    expect(floor.list).toHaveLength(0);
  });

  it("le blizzard : on ne voit que de près, trois feux rallumés et le ciel se dégage", () => {
    const { foe, until } = fight(3, 2);
    const far = at(SIM_ARENA.x, SIM_ARENA.y);
    until(
      () => far,
      (events) => events.howled
    );
    until(
      () => far,
      () => foe.storm >= 1
    );
    expect(foe.sight()).toBeLessThan(150);
    expect(foe.radarMarks().others).toHaveLength(4);
    let lit = 0;
    until(
      () => {
        const fire = foe.fires.find((one) => !one.lit)!;
        return at(fire.x, fire.y, { airborne: true });
      },
      (events) => {
        lit += events.lit ? 1 : 0;
        return events.cleared;
      }
    );
    expect(lit).toBe(FIRES_NEEDED);
    until(
      () => far,
      () => foe.storm === 0
    );
    expect(foe.sight()).toBe(Infinity);
  });

  it("la fin : des crampons prêtés, son cœur s'enfuit sans jamais quitter l'arène ni entrer dans un rocher", () => {
    const { foe, until, hidden } = fight(8, 3);
    until(hidden, (events) => events.fled);
    expect(foe.lendsStuds).toBe(true);
    for (let k = 0; k < 60 * 8 && foe.state === "flee"; k++) {
      const d = apart(foe.heart, SIM_ARENA);
      expect(d).toBeLessThanOrEqual(SIM_ARENA.radius - 25);
      for (const rock of foe.rocks) {
        if (rock.back === 0) {
          expect(apart(rock, foe.heart)).toBeGreaterThan(ROCK_RADIUS + 4);
        }
      }
      // (poursuivi de près)
      const { x, y } = foe.heart;
      until(
        () => at(x + 40, y + 10, { vx: 2 }),
        () => true
      );
    }
    until(
      () => at(foe.heart.x, foe.heart.y),
      (events) => events.scored
    );
    expect(foe.hp).toBe(3);
  });

  it("ses rochers repoussent, jamais sur le kart ; il en reste toujours", () => {
    const { foe, until, hidden, step } = fight(12);
    for (let k = 0; k < 3; k++) {
      until(hidden, (events) => events.crashed !== null);
      foe.hp = COLOSSE_HP;
      until(
        () => at(SIM_ARENA.x, SIM_ARENA.y + 270),
        (events) => events.rebuilt
      );
    }
    expect(
      foe.rocks.filter((one) => one.back === 0).length
    ).toBeGreaterThanOrEqual(3);
    const down = foe.rocks.find((one) => one.back > 0);
    if (down) {
      for (let k = 0; k < 60 * 20; k++) {
        step(at(down.x + 20, down.y, { airborne: true }));
      }
      expect(down.back).toBeGreaterThan(0);
    }
    expect(foe.rocks).toHaveLength(ROCKS);
  });

  it("un rocher arrête le kart ; pris dedans, il en sort", () => {
    const { foe } = fight();
    const [rock] = foe.rocks;
    expect(foe.solid(rock.x, rock.y, { x: rock.x + 40, y: rock.y })).toBe(true);
    expect(foe.solid(rock.x + 5, rock.y, { x: rock.x + 2, y: rock.y })).toBe(
      false
    );
  });

  it("la pause ne change rien : tout est décalé d'autant", () => {
    const [a, b] = [fight(6, 1), fight(6, 1)];
    const prey = at(SIM_ARENA.x + 60, SIM_ARENA.y + 200);
    const seen = (foe: Colosse) => [
      foe.state,
      Math.round(foe.x * 1000),
      Math.round(foe.y * 1000),
      foe.hp,
    ];
    let now = 0;
    for (let k = 0; k < 60 * 40; k++) {
      now += STEP;
      a.foe.tick(now, prey);
      if (k === 900) {
        b.foe.shift(5000);
      }
      b.foe.tick(now + (k >= 900 ? 5000 : 0), prey);
    }
    expect(seen(b.foe)).toEqual(seen(a.foe));
    expect(b.foe.frost.list.length).toBe(a.foe.frost.list.length);
  });

  it("chaque phase a son idée, de plus en plus serrée", () => {
    const [rocks, ice, storm, heart] = COLOSSE_PHASES;
    expect(rocks.plates).toBe(0);
    expect(ice.plates).toBeGreaterThan(0);
    expect(storm.aim).toBeGreaterThan(rocks.aim);
    expect(heart.aim).toBeLessThan(ice.aim);
    expect(heart.slides).toBe(3);
  });
});
