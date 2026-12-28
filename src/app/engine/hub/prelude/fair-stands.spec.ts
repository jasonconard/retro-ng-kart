import type { BossPrey } from "../boss/boss-foe";
import {
  CanAlley,
  ITEM_BUBBLE,
  ItemRaffle,
  RAFFLE_GOAL,
  RAFFLE_ITEMS,
  RAFFLE_TIME,
  STAND_ARENAS,
  STAND_BUBBLES,
  TOMATO_CHASE,
  TomatoCannon,
  neighbourGrid,
} from "./fair-stands";

const ARENA = {
  id: "x",
  name: "x",
  zone: "prelude",
  x: 1000,
  y: 1000,
  radius: 150,
  direction: 90,
};
const STEP = 1000 / 60;
const prey = (more: Partial<BossPrey> = {}): BossPrey => ({
  x: 950,
  y: 1000,
  vx: 0,
  vy: 0,
  airborne: false,
  heading: Math.PI / 2,
  ...more,
});

describe("le Casse-boîtes", () => {
  it("garde ses piles dans l'arène, au fond, espacées", () => {
    const alley = new CanAlley(ARENA);
    for (const [i, one] of alley.stacks.entries()) {
      expect(one.x).toBeGreaterThan(ARENA.x);
      expect(Math.hypot(one.x - ARENA.x, one.y - ARENA.y)).toBeLessThan(
        ARENA.radius - 20
      );
      for (const other of alley.stacks.slice(i + 1)) {
        expect(Math.hypot(one.x - other.x, one.y - other.y)).toBeGreaterThan(
          45
        );
      }
    }
  });

  it("vise la pile devant le kart, et fait tomber celle que l'objet touche", () => {
    const alley = new CanAlley(ARENA);
    const goal = alley.stacks[4];
    const heading = Math.atan2(goal.x - 950, goal.y - 1000);
    alley.tick(0, prey({ heading }));
    expect(alley.aimed()).toBe(goal);
    // (l'objet touche une autre pile : c'est elle qui tombe)
    const other = alley.stacks[2];
    expect(alley.reached(other.x + 4, other.y, 5)).toBe(true);
    expect(alley.struckBy("rock", 10)).toBe(true);
    expect(other.downAt).toBe(10);
    expect(goal.downAt).toBe(-1);
    expect(alley.tick(20, prey()).toppled).toBe(true);
    expect(alley.tick(30, prey()).toppled).toBe(false);
  });

  it("est gagné les cinq piles tombées, avec missiles et rochers seulement", () => {
    const alley = new CanAlley(ARENA);
    expect(alley.bubble()).toBe(STAND_BUBBLES.cans);
    for (let k = 0; k < 5; k++) {
      expect(alley.hp).toBe(5 - k);
      expect(alley.struckBy("missile", k)).toBe(true);
    }
    expect(alley.hp).toBe(0);
    expect(alley.struckBy("missile", 9)).toBe(false);
    expect(alley.target()).toBeNull();
    expect(alley.powers().map((one) => one.power)).toEqual(["missile", "rock"]);
  });
});

describe("le Canon à tomates", () => {
  /** Joue jusqu'à la prochaine tomate éclatée ; vrai : elle a touché le kart */
  function next(cannon: TomatoCannon, from: number, more: Partial<BossPrey>) {
    for (let t = from; t < from + 30_000; t += STEP) {
      const events = cannon.tick(t, prey(more));
      if (events.landed) {
        return { hit: !!events.rock, at: t };
      }
    }
    throw new Error("aucune tomate");
  }

  it("attend l'objet en main, mais pas toujours", () => {
    const armed = new TomatoCannon(ARENA, 0);
    const bare = new TomatoCannon(ARENA, 0);
    let [a, b] = [0, 0];
    for (let t = 0; t < 12_000 && !(a && b); t += STEP) {
      a ||= armed.tick(t, prey({ armed: true })).fired ? t : 0;
      b ||= bare.tick(t, prey()).fired ? t : 0;
    }
    expect(a).toBeLessThan(2500);
    expect(b).toBeGreaterThan(8000);
  });

  it("se gagne : deux tomates au bouclier, deux avec un objet tenu derrière", () => {
    const cannon = new TomatoCannon(ARENA, 0);
    let at = 0;
    for (const [k, geste] of [
      { shielded: true },
      { shielded: true },
      { holding: true, armed: true },
      { holding: true, armed: true },
    ].entries()) {
      expect(cannon.phase).toBe(k < 2 ? 0 : 1);
      const shot = next(cannon, at + STEP, geste);
      expect(shot.hit).toBe(true);
      expect(cannon.parried()).toBe(true);
      at = shot.at;
    }
    expect(cannon.hp).toBe(0);
  });

  it("vient sur un kart qui roule, bouclier levé", () => {
    const cannon = new TomatoCannon(ARENA, 0);
    let hit = false;
    let x = 900;
    for (let t = 0; t < 20_000 && !hit; t += STEP) {
      const up = !!cannon.tomato && t > cannon.tomato.at - 700;
      x += up ? 3 : 0;
      hit = cannon.tick(t, prey({ x, armed: true, shielded: up })).rock;
    }
    expect(hit).toBe(true);
    expect(cannon.parried()).toBe(true);
  });

  it("ne compte pas un objet tenu contre celle du ciel, ni un kart sans rien", () => {
    const cannon = new TomatoCannon(ARENA, 0);
    next(cannon, 0, { holding: true, armed: true });
    expect(cannon.parried()).toBe(false);
    next(cannon, 40_000, {});
    expect(cannon.parried()).toBe(false);
    expect(cannon.hp).toBe(4);
  });

  it("fait rouler les deux dernières derrière un kart qui avance", () => {
    const cannon = new TomatoCannon(ARENA, 0);
    cannon.hp = 2;
    let x = 900;
    let fired = -1;
    let least = Infinity;
    for (let t = 0; t < 20_000; t += STEP) {
      x += 1.2;
      const events = cannon.tick(t, prey({ x, armed: true, holding: true }));
      if (events.fired) {
        fired = t;
        expect(cannon.tomato!.x).toBeLessThan(x - 100);
      }
      if (cannon.tomato) {
        least = Math.min(least, x - cannon.tomato.x);
      }
      if (events.landed) {
        expect(t - fired).toBeGreaterThanOrEqual(TOMATO_CHASE - 1);
        expect(events.rock).toBe(true);
        expect(events.from!.x).toBeLessThan(x);
        break;
      }
    }
    expect(least).toBeGreaterThan(0);
    expect(least).toBeLessThan(25);
  });
});

describe("la Loterie des objets", () => {
  it("ne redonne jamais un objet essayé, et les a tous", () => {
    const raffle = new ItemRaffle(ARENA, 0);
    expect(raffle.powers().length).toBe(RAFFLE_ITEMS.length);
    for (const [k, power] of RAFFLE_ITEMS.entries()) {
      expect(raffle.powers().some((one) => one.power === power)).toBe(true);
      raffle.tick(k * 100, prey({ power, uses: 1 }));
      expect(raffle.bubble()).toBe(ITEM_BUBBLE + power);
      raffle.tick(k * 100 + 50, prey({ power: null }));
      expect(raffle.tried.has(power)).toBe(true);
    }
    expect(raffle.hp).toBe(0);
    expect(raffle.powers()).toEqual([]);
  });

  it("compte un objet à plusieurs coups dès le premier", () => {
    const raffle = new ItemRaffle(ARENA, 0);
    raffle.tick(0, prey({ power: "missile", uses: 3 }));
    expect(raffle.tried.size).toBe(0);
    raffle.tick(10, prey({ power: "missile", uses: 2 }));
    expect(raffle.tried.size).toBe(1);
  });

  it("finit à l'heure, la pause ne compte pas", () => {
    const raffle = new ItemRaffle(ARENA, 0);
    raffle.tick(1000, prey());
    expect(raffle.left()).toBe(RAFFLE_TIME / 1000 - 1);
    raffle.shift(5000);
    expect(raffle.ended(RAFFLE_TIME + 1000)).toBeNull();
    expect(raffle.ended(RAFFLE_TIME + 5000)).toBe("lost");
    for (const power of RAFFLE_ITEMS.slice(0, RAFFLE_GOAL)) {
      raffle.tick(1, prey({ power, uses: 1 }));
    }
    raffle.tick(2, prey());
    expect(raffle.ended(RAFFLE_TIME + 5000)).toBe("won");
  });

  it("répartit les voisins sur l'anneau", () => {
    const points = Array.from({ length: 40 }, (_, k) => ({
      x: Math.sin((k / 40) * Math.PI * 2) * 100,
      y: Math.cos((k / 40) * Math.PI * 2) * 100,
    }));
    const grid = neighbourGrid(
      { racingLine: { points } } as unknown as Parameters<
        typeof neighbourGrid
      >[0],
      3
    );
    expect(grid.length).toBe(3);
    for (const [k, a] of grid.entries()) {
      const b = grid[(k + 1) % 3];
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(150);
      expect(a.direction).toBeTypeOf("number");
    }
  });
});

it("les deux disques des stands ne se touchent pas", () => {
  const [a, , c] = STAND_ARENAS;
  expect(Math.hypot(a.x - c.x, a.y - c.y)).toBeGreaterThan(
    a.radius + c.radius + 60
  );
});
