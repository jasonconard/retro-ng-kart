import { Actions } from "../ai/ai-driver";
import { Driver } from "../models/driver";
import { MoveAction, Racer } from "../models/racer";
import { ITEM_SOUNDS } from "../world/item-sounds";
import { AIM_FORWARD, PowerAim } from "../models/power";
import {
  PowerKey,
  clearItems,
  poisonAi,
  powerSound,
  rankShare,
  swapKarts,
  topSpeed,
} from "./kart-items";
import {
  DRAFT_BOOST,
  DRAFT_BOOST_TIME,
  DRAFT_PACE,
  DRAFT_TICKS,
  inSlipstream,
  slipstreamGauge,
  updateSlipstream,
} from "./slipstream";

function kart(x: number, y: number, angle = 0): Racer {
  const racer = new Racer({
    driver: { stats: { speed: 3, traction: 3, handling: 3 } } as Driver,
    rotation: 0,
    difficulty: 150,
  });
  racer.x = x;
  racer.y = y;
  racer.angle = angle;
  racer.fallStart = -1;
  return racer;
}

describe("the races' objects (kart-items)", () => {
  it("the object key: one use per press, dropped behind when held back", () => {
    const uses: string[] = [];
    const items = {
      use: (_racer: Racer, _now: number, aim: PowerAim = AIM_FORWARD) =>
        uses.push(aim.y < 0 ? "back" : "forward"),
      sight: () => undefined,
      hold: () => false,
    };
    const key = new PowerKey();
    const racer = kart(0, 0);
    // (an object that takes no aim: used as pressed)
    racer.power = "oil";
    const pressed: Actions = { [MoveAction.object]: true };
    key.press(items, racer, pressed, 0);
    key.press(items, racer, pressed, 16);
    expect(uses).toEqual(["forward"]);
    key.press(items, racer, {}, 32);
    key.press(items, racer, { ...pressed, [MoveAction.go_backward]: true }, 48);
    expect(uses).toEqual(["forward", "back"]);
    // (a new race: the key as never pressed)
    key.release();
    key.press(items, racer, pressed, 64);
    expect(uses).toHaveLength(3);
    // (a race without objects: nothing to use)
    key.release();
    expect(() => key.press(null, racer, pressed, 80)).not.toThrow();
  });

  it("the object key: an aimed object aimed while held, used as let go", () => {
    const uses: PowerAim[] = [];
    const sights: (PowerAim | null)[] = [];
    const items = {
      use: (_racer: Racer, _now: number, aim: PowerAim = AIM_FORWARD) =>
        uses.push(aim),
      sight: (_racer: Racer, aim: PowerAim | null) => sights.push(aim),
      hold: (racer: Racer, _now: number, on: boolean) => (racer.holding = on),
    };
    const key = new PowerKey();
    const racer = kart(0, 0);
    racer.power = "rock";
    const pressed: Actions = { [MoveAction.object]: true };
    // The keys: the reach grows with the time held
    key.press(items, racer, pressed, 0);
    key.press(items, racer, pressed, 450);
    expect(uses).toEqual([]);
    expect(key.aiming).toEqual({ x: 0, y: 1, reach: 0.5 });
    expect(sights.at(-1)).toEqual({ x: 0, y: 1, reach: 0.5 });
    key.press(items, racer, {}, 466);
    expect(uses).toEqual([{ x: 0, y: 1, reach: 0.5 }]);
    expect(sights.at(-1)).toBeNull();
    expect(key.aiming).toBeNull();
    // Held long, Down held: behind, the longest throw (capped)
    racer.power = "potion";
    const back = { ...pressed, [MoveAction.go_backward]: true };
    key.press(items, racer, back, 1000);
    key.press(items, racer, back, 5000);
    key.press(items, racer, {}, 5016);
    expect(uses.at(-1)).toEqual({ x: 0, y: -1, reach: 1 });
    // A slide or a stick: its aim, the last one held when let go
    racer.power = "shuriken";
    const right = { x: 1, y: 0, reach: 0.8 };
    key.press(items, racer, pressed, 6000, right);
    key.press(items, racer, pressed, 6016, right);
    key.press(items, racer, {}, 6032, null);
    expect(uses.at(-1)).toEqual(right);
    // (its object gone while aiming: nothing used, the sight hidden)
    key.press(items, racer, pressed, 7000);
    racer.power = null;
    key.press(items, racer, pressed, 7016);
    key.press(items, racer, {}, 7032);
    expect(uses).toHaveLength(3);
    expect(sights.at(-1)).toBeNull();
  });

  it("the object key: an object held behind while its key is held, the pause keeps it", () => {
    const uses: PowerAim[] = [];
    const holds: boolean[] = [];
    const items = {
      use: (racer: Racer, _now: number, aim: PowerAim = AIM_FORWARD) => {
        racer.holding = false;
        uses.push(aim);
      },
      sight: () => undefined,
      hold: (racer: Racer, _now: number, on: boolean) => {
        holds.push(on);
        racer.holding = on;
        return on;
      },
    };
    const key = new PowerKey();
    const racer = kart(0, 0);
    racer.power = "rock";
    const pressed: Actions = { [MoveAction.object]: true };
    key.press(items, racer, pressed, 0);
    expect(racer.holding).toBe(true);
    key.press(items, racer, pressed, 300);
    expect(racer.holding).toBe(true);
    expect(uses).toEqual([]);
    // (let go: thrown where it is aimed, no longer held)
    key.press(items, racer, {}, 316);
    expect(uses).toHaveLength(1);
    expect(racer.holding).toBe(false);
    // The pause while it is held: kept, neither thrown nor held
    key.press(items, racer, pressed, 1000);
    expect(racer.holding).toBe(true);
    key.cancel(items, racer, 1100);
    expect(racer.holding).toBe(false);
    expect(holds.at(-1)).toBe(false);
    // (the key let go after the pause: nothing thrown; pressed again: held again)
    key.press(items, racer, {}, 2000);
    expect(uses).toHaveLength(1);
    key.press(items, racer, pressed, 2016);
    expect(racer.holding).toBe(true);
  });

  it("a poisoned AI zigzags, a healthy one keeps its line", () => {
    const racer = kart(0, 0);
    const actions: Actions = {
      [MoveAction.go_forward]: true,
      [MoveAction.no_turn]: true,
    };
    expect(poisonAi(racer, actions, 1000)).toBe(actions);
    racer.poisonUntil = 5000;
    const left = poisonAi(racer, actions, 0);
    const right = poisonAi(racer, actions, 260);
    expect(left[MoveAction.go_forward]).toBe(true);
    expect(left[MoveAction.turn_left]).toBe(true);
    expect(left[MoveAction.no_turn]).toBe(false);
    expect(right[MoveAction.turn_right]).toBe(true);
    expect(right[MoveAction.turn_left]).toBe(false);
  });

  it("two karts swapped: their places and their progress, not their objects", () => {
    const a = kart(10, 20, 1);
    const b = kart(300, 400, 2);
    a.turn = 2;
    a.nbCheckpoint = 17;
    a.power = "oil";
    b.turn = 1;
    b.nbCheckpoint = 9;
    swapKarts(a, b);
    expect([a.x, a.y, a.angle, a.turn, a.nbCheckpoint]).toEqual([
      300, 400, 2, 1, 9,
    ]);
    expect([b.x, b.y, b.angle, b.turn, b.nbCheckpoint]).toEqual([
      10, 20, 1, 2, 17,
    ]);
    expect(a.power).toBe("oil");
    expect(b.power).toBeNull();
  });

  it("a kart's place for the draw: 0 the first, 1 the last", () => {
    const karts = [kart(0, 0), kart(0, 0), kart(0, 0)];
    expect(rankShare(karts, karts[0])).toBe(0);
    expect(rankShare(karts, karts[1])).toBe(0.5);
    expect(rankShare(karts, karts[2])).toBe(1);
    expect(rankShare([karts[0]], karts[0])).toBe(0.5);
    expect(rankShare(karts, kart(0, 0))).toBe(0.5);
  });

  it("the sounds of an object taken and used; a kart let go holds nothing", () => {
    expect(powerSound("pickup")).toBe("pickup");
    expect(powerSound("roll")).toBe("roulette");
    expect(powerSound("hit")).toBe("spin");
    expect(powerSound("flip")).toBe("flip");
    // (an object used: its own sound, PowerHost.itemSound)
    expect(powerSound("use")).toBeNull();
    // (each one a file of its own)
    for (const kind of ["pickup", "roll", "hit", "flip"] as const) {
      const key = powerSound(kind);
      expect(key && ITEM_SOUNDS[key].url).toMatch(
        /^assets\/sfx\/items\/.+\.mp3$/
      );
    }
    const racer = kart(0, 0);
    racer.power = "shuriken";
    racer.powerUses = 2;
    racer.powerRollUntil = 900;
    racer.shieldUntil = 5000;
    racer.poisonUntil = 5000;
    racer.draftTicks = 30;
    clearItems(racer);
    expect([
      racer.power,
      racer.powerUses,
      racer.powerRollUntil,
      racer.shieldUntil,
      racer.poisonUntil,
      racer.draftTicks,
    ]).toEqual([null, 0, -1, -1, -1, 0]);
  });
});

describe("the slipstream", () => {
  it("is right behind another kart: not beside it, not too close, not too far", () => {
    // (heading +y: angle 0)
    const me = kart(0, 0);
    expect(inSlipstream(me, [me, kart(0, 40)])).toBe(true);
    expect(inSlipstream(me, [me, kart(4, 40)])).toBe(true);
    expect(inSlipstream(me, [me, kart(15, 40)])).toBe(false);
    expect(inSlipstream(me, [me, kart(0, 5)])).toBe(false);
    expect(inSlipstream(me, [me, kart(0, 90)])).toBe(false);
    expect(inSlipstream(me, [me, kart(0, -40)])).toBe(false);
    const fallen = kart(0, 40);
    fallen.fallStart = 10;
    expect(inSlipstream(me, [me, fallen])).toBe(false);
    expect(inSlipstream(me, [me])).toBe(false);
  });

  it("fills the gauge of a kart going fast behind another, then boosts it", () => {
    const me = kart(0, 0);
    const ahead = kart(0, 40);
    const racers = [me, ahead];
    const top = topSpeed(me);
    expect(top).toBeGreaterThan(0);
    const bonuses: [Racer, number, number][] = [];
    const boosted: Racer[] = [];
    const step = () =>
      updateSlipstream(
        racers,
        topSpeed,
        (racer, amount, duration) => bonuses.push([racer, amount, duration]),
        (racer) => boosted.push(racer)
      );
    // (too slow: nothing)
    me.speed = top * 0.5;
    step();
    expect(me.draftTicks).toBe(0);
    me.speed = top * 0.9;
    for (let i = 0; i < DRAFT_TICKS - 1; i++) {
      step();
    }
    expect(me.draftTicks).toBe(DRAFT_TICKS - 1);
    expect(slipstreamGauge(me)).toBe(1);
    expect(bonuses).toHaveLength(0);
    step();
    expect(bonuses).toEqual([[me, DRAFT_BOOST, DRAFT_BOOST_TIME]]);
    expect(boosted).toEqual([me]);
    expect(me.draftTicks).toBe(0);
    expect(slipstreamGauge(me)).toBe(0);
    expect(ahead.draftTicks).toBe(0);
  });

  it("empties twice as fast out of the slipstream", () => {
    const me = kart(0, 0);
    const ahead = kart(0, 40);
    me.speed = topSpeed(me);
    const step = () => updateSlipstream([me, ahead], topSpeed, () => undefined);
    for (let i = 0; i < 20; i++) {
      step();
    }
    expect(me.draftTicks).toBe(20);
    expect(slipstreamGauge(me)).toBe(0.3);
    // (sa pointe a monté avec la jauge, sans rien changer au kart de devant)
    expect(topSpeed(me) / topSpeed(ahead)).toBeCloseTo(
      1 + (DRAFT_PACE * 20) / DRAFT_TICKS,
      5
    );
    ahead.x = 60;
    step();
    expect(me.draftTicks).toBe(18);
    for (let i = 0; i < 20; i++) {
      step();
    }
    expect(me.draftTicks).toBe(0);
  });
});
