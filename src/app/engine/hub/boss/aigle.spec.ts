import {
  aerieBoxes,
  aerieCrags,
  aerieOf,
  inNest,
  LEE_LONG,
  sheltered,
} from "./aerie";
import {
  Aigle,
  AIGLE_HP,
  AIGLE_NOTCHES,
  AIGLE_PHASES,
  AigleEvents,
  AigleState,
  BLOW_TIME,
  DIVE_RADIUS,
  DIVE_TIME,
  EXPOSED_TIME,
  KART_HALF,
  laneAt,
  LANES,
  SKIM_HALF,
  SKIM_SPEED,
  STONE_HALF,
  STONE_WARN,
} from "./aigle";
import { SIM_ARENA, sequence } from "./aigle-sim";
import type { BossPrey } from "./boss-foe";
import { bossCourse, bossStart, makeBossFoe } from "./hub-boss";
import { CragGround, wallSpot, wallTop } from "../progression/climber";

const STEP = 1000 / 60;
/** Un kart sans turbo (px par ms) */
const KART = 0.08;

describe("l'aire de l'Aigle des cimes", () => {
  const arena = SIM_ARENA;
  const aerie = aerieOf(arena);
  const crags = new CragGround();
  crags.set("aire", [{ kind: "wall", wall: aerie.wall }, ...aerieCrags(aerie)]);
  const clear = (x: number, y: number, r: number) => {
    for (let a = 0; a < 16; a++) {
      const t = (a / 16) * Math.PI * 2;
      if (!Number.isNaN(crags.at(x + Math.cos(t) * r, y + Math.sin(t) * r))) {
        return false;
      }
    }
    return Number.isNaN(crags.at(x, y));
  };

  it("tient dans l'arène, laisse passer un kart partout", () => {
    const posts = [...aerie.rocks, ...aerie.perches];
    for (const [i, one] of posts.entries()) {
      expect(Math.hypot(one.x - arena.x, one.y - arena.y) + one.r).toBeLessThan(
        arena.radius
      );
      for (const other of posts.slice(i + 1)) {
        const gap =
          Math.hypot(one.x - other.x, one.y - other.y) - one.r - other.r;
        expect(gap).toBeGreaterThan(24);
      }
    }
    const { wall } = aerie;
    for (const u of [-wall.rock / 2, wall.rock / 2]) {
      for (const d of [0, wall.depth]) {
        const at = wallSpot(wall, u, d);
        expect(Math.hypot(at.x - arena.x, at.y - arena.y)).toBeLessThan(
          arena.radius
        );
      }
    }
  });

  it("laisse libres le départ, les caisses et le pied de la paroi", () => {
    const start = bossStart({ ...arena, id: "aigle", name: "", zone: "" });
    expect(clear(start.x, start.y, 22)).toBe(true);
    for (const box of aerieBoxes(arena)) {
      expect(clear(box.x, box.y, 12)).toBe(true);
    }
    const foot = wallSpot(aerie.wall, 0, -30);
    expect(clear(foot.x, foot.y, 24)).toBe(true);
  });

  it("devient une course de l'île : ses caisses, son anneau hors des pierres", () => {
    const boss = { ...arena, id: "aigle", name: "", zone: "" };
    const course = bossCourse(boss);
    expect(course.boxes).toEqual(aerieBoxes(arena));
    for (const point of course.racingLine.points) {
      expect(clear(point.x, point.y, 10)).toBe(true);
    }
    expect(makeBossFoe("aigle", boss, 0)).toBeInstanceOf(Aigle);
  });

  it("de partout, un abri est à portée avant la bourrasque", () => {
    // (le temps de l'annonce et du début du souffle, moins une demi-seconde)
    const shortest = Math.min(
      ...AIGLE_PHASES.filter((one) => one.gust > 0).map((one) => one.gust)
    );
    const reach = (shortest + EXPOSED_TIME - 500) * KART * 0.85;
    for (let turn = 60; turn <= 300; turn += 15) {
      const a = ((arena.direction + turn) * Math.PI) / 180;
      const wx = -Math.sin(a);
      const wy = -Math.cos(a);
      const lees = [...aerie.rocks, ...aerie.perches].map((rock) => ({
        x: rock.x + wx * (rock.r + LEE_LONG * 0.4),
        y: rock.y + wy * (rock.r + LEE_LONG * 0.4),
      }));
      for (const lee of lees) {
        expect(sheltered(aerie, lee.x, lee.y, wx, wy)).toBe(true);
      }
      for (let k = 0; k < 400; k++) {
        const far = Math.sqrt(k / 400) * (arena.radius - 14);
        const x = arena.x + Math.cos(k * 2.4) * far;
        const y = arena.y + Math.sin(k * 2.4) * far;
        if (!clear(x, y, 4)) {
          continue;
        }
        const near = Math.min(
          ...lees.map((lee) => Math.hypot(lee.x - x, lee.y - y))
        );
        expect(near, `${turn}° ${far.toFixed(0)}`).toBeLessThan(reach);
      }
    }
  });
});

describe("l'Aigle des cimes", () => {
  let foe: Aigle;
  let now: number;
  let prey: BossPrey;

  beforeEach(() => {
    foe = new Aigle({ ...SIM_ARENA }, 0, sequence(5));
    now = 0;
    prey = {
      x: SIM_ARENA.x + 60,
      y: SIM_ARENA.y,
      vx: 0,
      vy: 0,
      airborne: false,
      h: SIM_ARENA.floor,
    };
  });

  const step = () => {
    now += STEP;
    return foe.tick(now, prey);
  };
  /** Jusqu'à cet état ; les coups reçus en chemin */
  const until = (state: AigleState, each?: (e: AigleEvents) => void) => {
    let hits = 0;
    for (let k = 0; k < 6000 && foe.state !== state; k++) {
      const events = step();
      hits += events.rock ? 1 : 0;
      each?.(events);
    }
    expect(foe.state).toBe(state);
    return hits;
  };
  const toPhase = (phase: number) => {
    until("perched");
    foe.hp = Math.round(AIGLE_NOTCHES[phase - 1] * AIGLE_HP) + 1;
    expect(foe.struckBy("missile", now)).toBe(true);
    step();
    expect(foe.phase).toBe(phase);
  };
  const climbUp = () => {
    prey.x = foe.aerie.nest.x + 40;
    prey.y = foe.aerie.nest.y;
    prey.h = wallTop(foe.aerie.wall);
  };

  it("s'abat là où son ombre s'est figée : qui en sort à temps est sauf", () => {
    until("dive");
    const { x, y } = foe.shadow;
    expect(Math.hypot(prey.x - x, prey.y - y)).toBeLessThan(DIVE_RADIUS);
    expect(until("rise")).toBe(1);
    until("dive");
    prey.x = foe.shadow.x + DIVE_RADIUS + 2;
    prey.y = foe.shadow.y;
    expect(until("rise")).toBe(0);
    // (une demi-seconde suffit pour en sortir)
    expect((DIVE_TIME - 350) * KART).toBeGreaterThan(DIVE_RADIUS);
  });

  it("ne se blesse que posé, d'un point à la fois", () => {
    expect(foe.struckBy("missile", now)).toBe(false);
    expect(foe.target()).toBeNull();
    until("perched");
    const target = foe.target()!;
    expect(target.floor).toBe(SIM_ARENA.floor);
    expect(foe.struck(target.x, target.y, target.z, 3)).toBe(true);
    expect(foe.struckBy("missile", now)).toBe(true);
    expect(foe.struckBy("missile", now)).toBe(false);
    expect(foe.hp).toBe(AIGLE_HP - 1);
    step();
    expect(foe.state).toBe("leave");
  });

  it("sa bourrasque pousse et frappe à découvert, rien derrière un rocher", () => {
    toPhase(1);
    until("blow");
    let pushed = 0;
    let hits = 0;
    for (let k = 0; k < BLOW_TIME / STEP - 2; k++) {
      const events = step();
      pushed += events.push ? 1 : 0;
      hits += events.rock ? 1 : 0;
    }
    expect(pushed).toBeGreaterThan(50);
    expect(hits).toBe(1);
    until("flap");
    const [rock] = foe.aerie.rocks;
    prey.x = rock.x + foe.wind.x * (rock.r + 14);
    prey.y = rock.y + foe.wind.y * (rock.r + 14);
    const calm = (events: AigleEvents) => {
      if (foe.state === "blow") {
        expect(events.push).toBeNull();
      }
    };
    expect(until("land", calm)).toBe(0);
  });

  it("rase un couloir annoncé, jamais toute la largeur ni l'aiguille", () => {
    toPhase(2);
    for (let k = 0; k < 6; k++) {
      until("line");
      const { lane } = foe;
      const side = (at: { x: number; y: number }) =>
        Math.abs((at.x - lane.x) * lane.dy - (at.y - lane.y) * lane.dx);
      expect(side(prey)).toBeLessThan(2);
      expect(side(foe.aerie.nest)).toBeGreaterThan(SKIM_HALF);
      // (le temps d'en sortir)
      expect(AIGLE_PHASES[2].skim * KART).toBeGreaterThan(SKIM_HALF * 2);
      const stay = k % 2 === 0;
      if (!stay) {
        prey.x += lane.dy * (SKIM_HALF + 2);
        prey.y -= lane.dx * (SKIM_HALF + 2);
      }
      until("skim");
      expect(until("wait")).toBe(stay ? 1 : 0);
      expect(lane.long / SKIM_SPEED).toBeLessThan(2000);
      prey.x = SIM_ARENA.x + 60;
      prey.y = SIM_ARENA.y;
    }
  });

  it("au nid, prête les griffes, et laisse toujours un couloir libre", () => {
    expect(foe.lendsClaws).toBe(false);
    toPhase(3);
    expect(foe.lendsClaws).toBe(true);
    until("nest");
    const at = wallSpot(foe.aerie.wall, 0, -5);
    for (const lane of LANES) {
      const spot = wallSpot(foe.aerie.wall, laneAt(lane), -5);
      prey.x = spot.x;
      prey.y = spot.y;
      prey.h = foe.aerie.wall.base + 60;
      for (let k = 0; k < 600; k++) {
        step();
        const free = LANES.filter((one) =>
          foe.stones.every(
            (stone) =>
              Math.abs(laneAt(one) - laneAt(stone.lane)) >=
              STONE_HALF + KART_HALF
          )
        );
        expect(free.length).toBeGreaterThanOrEqual(1);
      }
    }
    expect(STONE_WARN).toBeGreaterThanOrEqual(1000);
    expect(at.x).toBeGreaterThan(foe.aerie.nest.x);
  });

  it("dans son nid, on lui fonce dedans ; il souffle le kart dehors sans dommage", () => {
    toPhase(3);
    until("nest");
    climbUp();
    until("brace");
    let hits = 0;
    let away = 0;
    until("hurl");
    for (let k = 0; k < 400 && foe.state === "hurl"; k++) {
      const events = step();
      hits += events.rock || events.heavy ? 1 : 0;
      if (events.push) {
        prey.x += events.push.x;
        prey.y += events.push.y;
        away++;
      }
      if (!inNest(foe.aerie, prey.x, prey.y, prey.h!)) {
        prey.h = SIM_ARENA.floor;
      }
    }
    expect(foe.state).toBe("nest");
    expect(hits).toBe(0);
    expect(away).toBeGreaterThan(3);
    expect(away).toBeLessThan(100);
    // Deux fois, et il s'apaise
    for (const left of [1, 0]) {
      until("nest");
      climbUp();
      until("brace");
      prey.x = foe.aerie.nest.x + 12;
      step();
      expect(foe.hp).toBe(left);
      prey.x = SIM_ARENA.x;
      prey.h = SIM_ARENA.floor;
      step();
    }
    until("dead");
    expect(foe.weak()).toBe(false);
  });

  it("personne ne monte : il redescend, le combat ne s'arrête jamais", () => {
    toPhase(3);
    until("nest");
    until("dive");
    until("nest");
  });

  it("en pause, ses horloges attendent avec lui", () => {
    until("perched");
    const { until: end } = foe;
    foe.shift(5000);
    expect(foe.until).toBe(end + 5000);
    now += 5000;
    step();
    expect(foe.state).toBe("perched");
  });

  it("le vent de côté s'entend une fois par souffle, à toute cadence", () => {
    for (const frame of [STEP, 1000 / 30, 1000 / 120]) {
      foe = new Aigle({ ...SIM_ARENA }, 0, sequence(5));
      now = 0;
      prey.x = SIM_ARENA.x + 60;
      prey.y = SIM_ARENA.y;
      prey.h = SIM_ARENA.floor;
      toPhase(3);
      until("nest");
      climbUp();
      prey.x = foe.aerie.nest.x + 12;
      until("hurl");
      prey.x = SIM_ARENA.x;
      prey.h = SIM_ARENA.floor;
      until("line");
      prey.x = SIM_ARENA.x + 200;
      until("nest");
      // (il reste sur la paroi, dans le couloir du milieu)
      const spot = wallSpot(foe.aerie.wall, 0, -5);
      prey.x = spot.x;
      prey.y = spot.y;
      prey.h = foe.aerie.wall.base + 60;
      let blown = 0;
      let gusts = 0;
      let last: unknown = null;
      for (const end = now + 15_000; now < end;) {
        now += frame;
        blown += foe.tick(now, prey).blew ? 1 : 0;
        if (foe.side && foe.side !== last && now >= foe.side.at) {
          last = foe.side;
          gusts++;
        }
      }
      expect(gusts).toBeGreaterThan(2);
      expect(blown).toBe(gusts);
    }
  });
});
