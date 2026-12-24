import {
  AzureDragon,
  GONG_CHARGE,
  PHASE_REST,
  ROCKETS_MAX,
  ROCKETS_START,
  SKY_RISE,
} from "./azure-dragon";
import type { BossArena } from "./boss-catalog";
import { CloudRider, FALL_TIME, HOP_TIME, SWITCH_TIME } from "./cloud-rails";
import { DragonPilot } from "./dragon-pilot";
import { hazard } from "./dragon-patterns";

const STEP = 1000 / 60;
const ARENA: BossArena = {
  id: "dragon-azur",
  name: "",
  zone: "gres",
  x: 1000,
  y: 2000,
  radius: 120,
  direction: 0,
};
const NONE = { left: false, right: false, jump: false, fire: false };

export function sequence(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16_807) % 2_147_483_647;
    return s / 2_147_483_647;
  };
}

/** Un dragon sans coups prévus : on y pose les siens */
function calm() {
  const foe = new AzureDragon(ARENA, 0, sequence(5));
  foe.tick(0);
  foe.hazards = [];
  foe.openings = [];
  foe.crates = [];
  return foe;
}

const run = (
  foe: AzureDragon,
  from: number,
  to: number,
  input: Partial<typeof NONE> = {}
) => {
  const all: ReturnType<AzureDragon["tick"]>[] = [];
  for (let t = from; t < to; t += STEP) {
    foe.drive({ ...NONE, ...input });
    all.push(foe.tick(t));
  }
  return all;
};

describe("les rails de nuages", () => {
  it("changer de rail prend un instant, jamais au-delà des bords", () => {
    const rider = new CloudRider();
    rider.tick(0, { ...NONE, left: true });
    expect(rider.rail).toBe(0);
    expect(rider.over(10)).toBe(1);
    expect(rider.over(SWITCH_TIME / 2)).toBe(0);
    rider.tick(300, NONE);
    rider.tick(320, { ...NONE, left: true });
    expect(rider.rail).toBe(0);
    expect(rider.lane(900)).toBe(0);
  });

  it("la touche gardée passe au rail suivant", () => {
    const rider = new CloudRider();
    rider.tick(0, { ...NONE, left: true });
    for (let t = 10; t < 200; t += 10) {
      rider.tick(t, { ...NONE, right: true });
    }
    for (let t = 200; t < 900; t += 10) {
      rider.tick(t, { ...NONE, right: true });
    }
    expect(rider.rail).toBe(2);
  });

  it("un saut passe haut, puis retombe", () => {
    const rider = new CloudRider();
    rider.tick(0, { ...NONE, jump: true });
    expect(rider.high(HOP_TIME / 2)).toBe(true);
    expect(rider.lift(HOP_TIME / 2)).toBeGreaterThan(5);
    expect(rider.lift(HOP_TIME)).toBe(0);
    expect(rider.high(HOP_TIME)).toBe(false);
  });
});

describe("le Dragon azur", () => {
  it("une chute coûte un cœur et remet sur un rail, le combat continue", () => {
    const foe = calm();
    foe.hazards = [hazard("hole", [1], 200), hazard("bolt", [0], 1500)];
    const events = run(foe, STEP, 400);
    const fell = events.filter((one) => one.fell);
    expect(fell).toHaveLength(1);
    expect(fell[0].burn).toBe(true);
    expect(foe.rider.falling(500)).toBe(true);
    expect(foe.rider.falling(200 + FALL_TIME + 2 * STEP)).toBe(false);
    expect(foe.rider.rail).not.toBe(0);
    expect(foe.hp).toBe(foe.maxHp);
  });

  it("un trou se saute, la foudre non", () => {
    const foe = calm();
    foe.hazards = [hazard("gap", [0, 1, 2], 300), hazard("bolt", [1], 1500)];
    let events = run(foe, STEP, 100);
    events = [...events, ...run(foe, 100, 700, { jump: true })];
    expect(events.some((one) => one.fell)).toBe(false);
    events = [...run(foe, 700, 1400), ...run(foe, 1400, 2000, { jump: true })];
    expect(events.filter((one) => one.rock)).toHaveLength(1);
  });

  it("une fusée ne le blesse que du rail en face, sa gorge ouverte", () => {
    const foe = calm();
    foe.openings = [{ rail: 1, from: 100, to: 3000, hits: 0 }];
    run(foe, STEP, 200);
    run(foe, 200, 200 + STEP, { fire: true });
    expect(run(foe, 230, 1000).filter((one) => one.hurt)).toHaveLength(1);
    expect(foe.hp).toBe(foe.maxHp - 1);
    expect(foe.rockets).toBe(ROCKETS_START - 1);
    run(foe, 1000, 1100, { left: true });
    run(foe, 1300, 1300 + STEP, { fire: true });
    const events = run(foe, 1330, 2100);
    expect(events.some((one) => one.blocked)).toBe(true);
    expect(foe.hp).toBe(foe.maxHp - 1);
  });

  it("une fusée partie pendant l'ouverture compte, même arrivée juste après", () => {
    const foe = calm();
    foe.openings = [
      { rail: 1, from: 100, to: 1000, hits: 0 },
      { rail: 2, from: 9000, to: 9900, hits: 0 },
    ];
    run(foe, STEP, 800);
    run(foe, 800, 800 + STEP, { fire: true });
    const events = run(foe, 830, 1600);
    expect(events.some((one) => one.blocked)).toBe(false);
    expect(foe.hp).toBe(foe.maxHp - 1);
    // (partie une fois refermée : arrêtée)
    run(foe, 1600, 1600 + STEP, { fire: true });
    expect(run(foe, 1630, 2400).some((one) => one.blocked)).toBe(true);
    expect(foe.hp).toBe(foe.maxHp - 1);
  });

  it("une fusée renvoie la perle de son rail, qui le blesse", () => {
    const foe = calm();
    foe.hazards = [hazard("pearl", [1], 1700)];
    run(foe, STEP, 600);
    run(foe, 600, 600 + STEP, { fire: true });
    const events = run(foe, 630, 2500);
    expect(events.some((one) => one.returned)).toBe(true);
    expect(events.some((one) => one.rock)).toBe(false);
    expect(foe.hp).toBe(foe.maxHp - 1);
  });

  it("le gong chargé renvoie toutes les perles et compte double de n'importe où", () => {
    const foe = calm();
    foe.gongs = 1;
    foe.openings = [{ rail: 0, from: 0, to: 4000, hits: 0 }];
    foe.hazards = [hazard("pearl", [1, 2], 2200)];
    run(foe, STEP, 200);
    run(foe, 700, 700 + GONG_CHARGE + 60, { fire: true });
    const events = run(foe, 780 + GONG_CHARGE, 3200);
    expect(events.some((one) => one.gong)).toBe(true);
    expect(foe.gongs).toBe(0);
    expect(foe.hp).toBe(foe.maxHp - 4);
  });

  it("un appui bref avec le gong en main tire une fusée", () => {
    const foe = calm();
    foe.gongs = 1;
    run(foe, STEP, 100, { fire: true });
    const events = run(foe, 100, 200);
    expect(events.some((one) => one.shot)).toBe(true);
    expect(foe.gongs).toBe(1);
  });

  it("jamais plus d'une phase d'un coup, un répit entre deux", () => {
    const foe = calm();
    foe.hp = 22;
    foe.openings = [{ rail: 1, from: 0, to: 9000, hits: 0 }];
    foe.gongs = 1;
    run(foe, STEP, 800, { fire: true });
    const events = run(foe, 800, 1500);
    expect(foe.hp).toBe(21);
    expect(foe.phase).toBe(1);
    expect(events.some((one) => one.phaseUp)).toBe(true);
    const at = foe.phaseAt;
    expect(foe.hazards.every((one) => one.from > at + PHASE_REST)).toBe(true);
  });

  it("la pause ne fait pas avancer son horloge", () => {
    const foe = new AzureDragon(ARENA, 1000, sequence(2));
    foe.tick(2000);
    foe.shift(5000);
    foe.tick(7000 + STEP);
    expect(foe.clock).toBeCloseTo(1000 + STEP);
  });

  it("les caisses redonnent des fusées, pas au-delà du plein", () => {
    const foe = calm();
    foe.rockets = 5;
    foe.crates = [{ kind: "rockets", rail: 1, at: 300, taken: false }];
    const events = run(foe, STEP, 600);
    expect(events.filter((one) => one.crate)).toHaveLength(1);
    expect(foe.rockets).toBe(ROCKETS_MAX);
  });

  it("ses points sont dans le ciel, à droite du sens de la marche", () => {
    const foe = calm();
    const at = foe.place(1, 100, 5);
    // (cap 0 : vers le sud de la carte ; la droite est à l'ouest)
    expect(at.y).toBeCloseTo(2100);
    expect(at.x).toBeLessThan(1000);
    expect(at.z).toBe(SKY_RISE + 5);
  });
});

/** Un combat entier ; `skill` : un joueur moyen, ou parfait */
function fight(seed: number, average: boolean) {
  const foe = new AzureDragon(ARENA, 0, sequence(seed));
  const luck = sequence(seed * 13 + 7);
  const judged = new Map<number, boolean>();
  const pilot = new DragonPilot(
    average
      ? {
          reaction: 420,
          misses: (id) => {
            if (!judged.has(id)) {
              judged.set(id, luck() < 0.14);
            }
            return judged.get(id)!;
          },
          aim: 1150,
        }
      : undefined
  );
  let now = 0;
  let hearts = 0;
  // (cinq cœurs, un rendu à chaque phase passée)
  let left = 5;
  let lost = false;
  const times = [0, 0, 0, 0];
  const kinds = new Set<string>();
  while (foe.hp > 0 && now < 900_000) {
    now += STEP;
    times[foe.phase] += STEP / 1000;
    foe.drive(pilot.drive(foe, now));
    const events = foe.tick(now);
    if (events.heal) {
      left = Math.min(5, left + 1);
    }
    if (events.rock || events.burn) {
      hearts++;
      left--;
      lost ||= left <= 0;
    }
    if (events.landed) {
      kinds.add(events.landed.kind);
    }
  }
  return { seconds: now / 1000, hearts, times, kinds, hp: foe.hp, lost };
}

describe("un combat contre le Dragon azur", () => {
  const middle = (values: number[]) =>
    values.sort((a, b) => a - b)[Math.floor(values.length / 2)];

  it("qui voit et esquive tout n'est jamais touché", () => {
    let bad = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const one = fight(seed, false);
      expect(one.hp).toBe(0);
      bad += one.hearts;
    }
    expect(bad).toBe(0);
  });

  it("un joueur moyen gagne le plus souvent, en deux à trois minutes", () => {
    const fights = Array.from({ length: 80 }, (_, k) => fight(k + 1, true));
    const seconds = middle(fights.map((one) => one.seconds));
    const hearts = middle(fights.map((one) => one.hearts));
    const won = fights.filter((one) => !one.lost).length / fights.length;
    expect(seconds).toBeGreaterThan(95);
    expect(seconds).toBeLessThan(200);
    expect(hearts).toBeGreaterThanOrEqual(2);
    expect(won).toBeGreaterThan(0.55);
    expect(won).toBeLessThan(0.97);
    const kinds = new Set(fights.flatMap((one) => [...one.kinds]));
    expect(kinds.size).toBe(8);
  });
});
