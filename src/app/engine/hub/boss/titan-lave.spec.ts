import type { BossPrey } from "./boss-foe";
import {
  GEYSERS,
  LEDGE_LONG,
  MOUNDS,
  PADS,
  ledgeSpot,
  spotAt,
} from "./titan-crater";
import {
  BRITTLE_TIME,
  CRACKS,
  CRACK_LONG,
  LEAP_AT,
  REACH,
  TIDE_LEVEL,
  TIDE_RISE,
  TIDE_WARN,
  TIDE_WAVES,
  TITAN_AT,
  TITAN_BUBBLES,
  TITAN_HP,
  TITAN_NOTCHES,
  TitanEvents,
  TitanLave,
} from "./titan-lave";

const ARENA = { x: 1000, y: 2000, radius: 330 };
const STEP = 1000 / 60;

function sequence(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16_807) % 2_147_483_647;
    return s / 2_147_483_647;
  };
}

/** Un combat mené à la main : le kart là où on le pose (depuis le milieu) */
function game(phase = 0) {
  const foe = new TitanLave(ARENA, 0, sequence(9));
  if (phase > 0) {
    foe.hp = Math.round(TITAN_NOTCHES[phase - 1] * TITAN_HP);
    foe.restart(0);
  }
  const at = { x: 0, y: 200, z: 0, airborne: false, heading: 0 };
  let now = 0;
  const seen: TitanEvents[] = [];
  const run = (ms: number, each?: (events: TitanEvents) => void) => {
    for (const end = now + ms; now < end;) {
      now += STEP;
      const prey: BossPrey = {
        x: ARENA.x + at.x,
        y: ARENA.y + at.y,
        vx: 0,
        vy: 0,
        airborne: at.airborne,
        z: at.z,
        heading: at.heading,
      };
      const events = foe.tick(now, prey);
      seen.push(events);
      each?.(events);
    }
  };
  const until = (want: () => boolean, limit = 30_000) => {
    for (let left = limit; left > 0 && !want(); left -= STEP) {
      run(STEP);
    }
    expect(want()).toBe(true);
  };
  return {
    foe,
    at,
    seen,
    run,
    until,
    get now() {
      return now;
    },
  };
}

describe("le Titan de lave", () => {
  it("attiré sur un geyser, son poing casse, et le kart le brise : un coup", () => {
    const one = game();
    const { foe, at, until } = one;
    Object.assign(at, GEYSERS[0]);
    until(() => foe.fists.some((fist) => fist.state === "locked"));
    const fist = foe.fists.find((other) => other.state === "locked")!;
    expect(fist.geyser).toBe(0);
    expect(foe.bubble(one.now)).toBe(TITAN_BUBBLES.blue);
    Object.assign(at, { x: 60, y: 60 });
    until(() => fist.state === "brittle");
    expect(foe.weak()).toBe(true);
    expect(foe.weakTargets()).toHaveLength(1);
    expect(foe.geyserReady(0, one.now)).toBe(false);
    const { hp } = foe;
    Object.assign(at, { x: fist.x, y: fist.y + 20 });
    one.run(STEP);
    expect(foe.hp).toBe(hp - 1);
    expect(one.seen.at(-1)!.scored).toBe(true);
    expect(one.seen.at(-1)!.launch).toBeGreaterThan(0);
    expect(foe.weak()).toBe(false);
  });

  it("loin d'un geyser : le poing est dur, aucun objet n'y fait rien", () => {
    const { foe, at, until, now } = game();
    Object.assign(at, { x: 0, y: 20 });
    until(() => foe.fists.some((fist) => fist.state === "stuck"));
    expect(foe.weak()).toBe(false);
    expect(foe.target()).toBeNull();
    expect(foe.struckBy("missile", now)).toBe(false);
    expect(foe.hp).toBe(TITAN_HP);
    const fist = foe.fists.find((other) => other.state === "stuck")!;
    // (un rocher : on ne le traverse pas, on en sort toujours)
    const x = ARENA.x + fist.x;
    const y = ARENA.y + fist.y;
    expect(foe.solid(x + 10, y, { x: x + 40, y })).toBe(true);
    expect(foe.solid(x + 14, y, { x: x + 8, y })).toBe(false);
  });

  it("les fissures laissent toujours un couloir entre deux branches", () => {
    const { foe, at, until, run } = game();
    Object.assign(at, { x: 0, y: 20 });
    until(() => foe.fists.some((fist) => fist.state === "stuck"));
    const fist = foe.fists.find((other) => other.state === "stuck")!;
    const each = (Math.PI * 2) / CRACKS;
    for (let k = 0; k < CRACKS; k++) {
      const on = foe.crackWay(fist, k);
      for (const d of [40, 80, CRACK_LONG - 4]) {
        const spot = (a: number) => ({
          x: fist.x + Math.sin(a) * d,
          y: fist.y + Math.cos(a) * d,
        });
        expect(foe.onCrack(fist, spot(on), 1, 0)).toBe(true);
        // (tout un kart passe entre deux : 5 px de chaque côté)
        expect(foe.onCrack(fist, spot(on + each / 2), 1, 5)).toBe(false);
      }
    }
    // (dessus quand elles brûlent : un coup ; entre deux : rien)
    const lane = foe.crackWay(fist, 0) + each / 2;
    Object.assign(at, {
      x: fist.x + Math.sin(lane) * 70,
      y: fist.y + Math.cos(lane) * 70,
    });
    let hit = false;
    run(900, (events) => (hit ||= events.rock || events.heavy));
    expect(hit).toBe(false);
  });

  it("un objet sur le poing cassant : un coup, jamais plus d'un cran", () => {
    const { foe, at, until, now } = game();
    foe.hp = Math.round(TITAN_NOTCHES[0] * TITAN_HP) + 1;
    Object.assign(at, GEYSERS[0]);
    until(() => foe.fists.some((fist) => fist.state === "locked"));
    Object.assign(at, { x: 60, y: 60 });
    until(() => foe.weak());
    const target = foe.target()!;
    expect(foe.struck(target.x, target.y, target.z, 3)).toBe(true);
    expect(foe.struckBy("rock", now)).toBe(true);
    expect(foe.struckBy("rock", now)).toBe(false);
    expect(foe.phase).toBe(1);
    until(() => foe.phaseShown === 1);
  });

  it("le geyser se repose, puis souffle de nouveau", () => {
    const one = game();
    const { foe, at, until, run } = one;
    Object.assign(at, GEYSERS[0]);
    until(() => foe.weak());
    Object.assign(at, { x: -200, y: 40 });
    run(BRITTLE_TIME + 200);
    expect(foe.weak()).toBe(false);
    until(() => foe.geyserReady(0, one.now), 20_000);
  });

  it("hors de portée de ses poings : des bombes de lave, annoncées", () => {
    const { foe, at, until, seen } = game();
    Object.assign(at, spotAt(0, 290));
    expect(Math.hypot(at.x - TITAN_AT.x, at.y - TITAN_AT.y)).toBeGreaterThan(
      REACH + 20
    );
    until(() => foe.embers.length > 0);
    expect(foe.fists.every((fist) => fist.state === "rest")).toBe(true);
    until(() => seen.some((events) => events.rock));
  });

  it("la marée : annoncée, les tertres au sec, le fond brûle et renvoie vers un tertre", () => {
    const one = game(1);
    const { foe, at, until, run } = one;
    Object.assign(at, MOUNDS[0], { z: 0 });
    until(() => foe.state === "tide");
    const from = one.now;
    let burnt = 0;
    run(TIDE_WARN + TIDE_RISE + 1000, (events) => {
      burnt += events.burn ? 1 : 0;
    });
    expect(one.now - from).toBeGreaterThan(4000);
    expect(foe.level(one.now)).toBeCloseTo(TIDE_LEVEL);
    expect(burnt).toBe(0);
    // (descendu dans la lave : un cœur, un jaillissement, une seule fois)
    Object.assign(at, { x: 0, y: 0 });
    run(300, (events) => {
      burnt += events.burn ? 1 : 0;
    });
    expect(burnt).toBe(1);
    expect(one.seen.some((events) => (events.launch ?? 0) > 0)).toBe(true);
  });

  it("la marée se signale : trois vagues de lumière avant qu'elle monte, plus après", () => {
    const one = game(1);
    const { foe, until, run } = one;
    expect(foe.tideWave(one.now)).toBe(-1);
    expect(foe.tideRefuge(one.now)).toBe(false);
    until(() => foe.state === "tide");
    let waves = 1;
    let last = foe.tideWave(one.now);
    expect(last).toBeGreaterThanOrEqual(0);
    run(TIDE_WARN - 60, () => {
      const wave = foe.tideWave(one.now);
      waves += wave < last ? 1 : 0;
      last = wave;
      // (jamais pendant que la lave est haute : elle prévient)
      expect(foe.level(one.now)).toBeLessThan(0);
    });
    expect(waves).toBe(TIDE_WAVES);
    run(120);
    expect(foe.tideWave(one.now)).toBe(-1);
    expect(foe.tideRefuge(one.now)).toBe(true);
    run(TIDE_RISE);
    expect(foe.tideRefuge(one.now)).toBe(false);
  });

  it("la pluie : les dalles lancent vers le poing gelé, le coup compte double", () => {
    const { foe, at, until, run, seen } = game(2);
    expect(foe.padsOut).toBe(true);
    Object.assign(at, GEYSERS[0]);
    until(() => {
      Object.assign(at, foe.weak() ? { x: 60, y: 120 } : GEYSERS[0]);
      return foe.weak();
    });
    const fist = foe.fists.find((other) => other.state === "brittle")!;
    const { hp } = foe;
    Object.assign(at, PADS[0], {
      heading: Math.atan2(fist.x - PADS[0].x, fist.y - PADS[0].y),
    });
    run(STEP);
    expect(seen.at(-1)!.padded).toBe(true);
    expect(seen.at(-1)!.launch).toBeGreaterThan(0.5);
    Object.assign(at, {
      x: fist.x,
      y: fist.y + 10,
      z: 26,
      airborne: true,
    });
    run(STEP);
    expect(foe.hp).toBe(hp - 2);
  });

  it("la pluie laisse toujours passer entre deux flaques", () => {
    const { foe, at, run } = game(2);
    for (let k = 0; k < 200; k++) {
      Object.assign(at, spotAt(k * 37, 120 + ((k * 53) % 160)));
      run(100);
      for (const [i, a] of foe.embers.entries()) {
        for (const b of foe.embers.slice(i + 1)) {
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(41);
        }
      }
    }
  });

  it("la fuite : le front suit sans être injuste, le Titan brise une moitié, le saut le finit", () => {
    const { foe, at, until, run, seen } = game(3);
    expect(foe.state).toBe("break");
    until(() => foe.open);
    let s = 0;
    Object.assign(at, ledgeSpot(20), { z: 0 });
    for (; s < LEDGE_LONG - 40; s += 2.4) {
      Object.assign(at, ledgeSpot(s), { z: 0 });
      run(STEP);
      // (jamais plus près que ça d'un kart qui roule)
      if (s > 400) {
        expect(foe.front).toBeLessThan(s - 60);
        expect(foe.front).toBeGreaterThan(s - 700);
      }
    }
    expect(seen.filter((events) => events.burn)).toHaveLength(0);
    expect(foe.smashes.length).toBeGreaterThan(1);
    for (const smash of foe.smashes) {
      // (l'autre moitié de la corniche reste libre)
      const free = ledgeSpot(smash.s, -smash.side * 20);
      expect(Math.hypot(free.x - smash.x, free.y - smash.y)).toBeGreaterThan(
        28
      );
    }
    expect(foe.barring).toBe(true);
    expect(foe.weak()).toBe(true);
    run(900);
    Object.assign(at, ledgeSpot(LEAP_AT + 4), { z: 0 });
    run(STEP);
    expect(foe.state).toBe("leap");
    expect(seen.at(-1)!.launch).toBeGreaterThan(0.5);
    Object.assign(at, { ...foe.at, z: 150, airborne: true });
    run(STEP);
    expect(foe.hp).toBe(0);
    expect(seen.at(-1)!.died).toBe(true);
  });

  it("rattrapé pendant la fuite : un cœur, et lancé devant le front", () => {
    const { foe, at, until, seen } = game(3);
    until(() => foe.open);
    Object.assign(at, { x: 0, y: 40 });
    until(() => seen.some((events) => events.burn));
    const last = seen.at(-1)!;
    expect(last.launch).toBeGreaterThan(0.5);
    expect(foe.run).toBeGreaterThan(foe.front + 100);
  });

  it("la pause décale tout : rien ne tombe pendant", () => {
    const { foe, at, until } = game(2);
    Object.assign(at, { x: 0, y: 20 });
    until(() => foe.embers.length > 0);
    const { at: falls } = foe.embers[0];
    foe.shift(5000);
    expect(foe.embers[0].at).toBe(falls + 5000);
  });
});
