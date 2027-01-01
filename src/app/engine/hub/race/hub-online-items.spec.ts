import { Mesh, PlaneGeometry, Scene } from "three";
import { STRIKE } from "../../world/powers";
import { Driver } from "../../models/driver";
import { Racer } from "../../models/racer";
import { ItemMessage, decode, encode } from "../../multi/multi-protocol";
import { PowerHost } from "../../world/powers";
import { OnlineItemsLink, OnlinePowers, ROLL_TIME } from "./hub-online-items";

/**
 * The objects of a race together, a host and a guest side by side: their messages
 * go from one to the other (through the protocol's encode / decode) when `flush`ed
 */

function kart(x: number, y: number): Racer {
  const racer = new Racer({
    driver: { stats: { traction: 3, handling: 3 } } as Driver,
    rotation: 0,
  });
  racer.x = x;
  racer.y = y;
  racer.angle = 0;
  racer.fallStart = -1;
  racer.accelerationLevel = 200;
  return racer;
}

interface Side {
  powers: OnlinePowers;
  /** The karts by id: h (the host's), g (the guest's), a1 (the host's AI) */
  karts: Map<string, Racer>;
  scene: Scene;
  sounds: string[];
  /** The karts whose object stayed in hand (Hat Trick's talent) */
  kept: Racer[];
  out: [ItemMessage, string | undefined][];
}

function side(host: boolean, remotes: string[], me: string): Side {
  const karts = new Map<string, Racer>([
    ["h", kart(0, 0)],
    ["g", kart(0, 40)],
    ["a1", kart(30, 0)],
  ]);
  const racers = [...karts.values()];
  const ids = new Map([...karts].map(([id, racer]) => [racer, id]));
  const sounds: string[] = [];
  const kept: Racer[] = [];
  const out: [ItemMessage, string | undefined][] = [];
  const scene = new Scene();
  const powerHost: PowerHost = {
    heightAt: () => 0,
    isWall: () => false,
    setBonus: () => undefined,
    push: () => undefined,
    rankOf: () => 0.5,
    swap: () => undefined,
    sound: (kind) => sounds.push(kind),
    draw: () => "lightning",
    kept: (racer) => kept.push(racer),
  };
  const link: OnlineItemsLink = {
    host,
    me: karts.get(me) as Racer,
    idOf: (racer) => ids.get(racer),
    racerOf: (id) => karts.get(id),
    remote: (racer) => remotes.includes(ids.get(racer) ?? ""),
    send: (message, except) => out.push([message, except]),
  };
  const powers = new OnlinePowers(scene, racers, powerHost, link, {
    spots: [{ x: 200, y: 200 }],
  });
  return { powers, karts, scene, sounds, kept, out };
}

/** The messages each side sent, to the other (as the network would carry them) */
function flush(host: Side, guest: Side, now: number) {
  for (let k = 0; k < 4; k++) {
    for (const [message] of host.out.splice(0)) {
      guest.powers.receive("h", decode(encode(message)) as ItemMessage, now);
    }
    for (const [message] of guest.out.splice(0)) {
      host.powers.receive("g", decode(encode(message)) as ItemMessage, now);
    }
  }
}

function pair() {
  return {
    host: side(true, ["g"], "h"),
    guest: side(false, ["h", "a1"], "g"),
  };
}

describe("the objects of a race together (host and guest)", () => {
  it("draws the guest's object on the host: the guest's reel turns at once, the host fills it", () => {
    const { host, guest } = pair();
    // (the guest drives through the box, on both screens)
    for (const s of [host, guest]) {
      const g = s.karts.get("g") as Racer;
      g.x = 200;
      g.y = 200;
    }
    guest.powers.update(1000);
    const mine = guest.karts.get("g") as Racer;
    expect(mine.power).toBeNull();
    expect(mine.powerRollUntil).toBe(1000 + ROLL_TIME);
    expect(guest.sounds).toEqual(["pickup", "roll"]);
    host.powers.update(1100);
    expect(host.karts.get("g")?.power).toBe("lightning");
    // (the host heard no pickup of its own)
    expect(host.sounds).toEqual([]);
    flush(host, guest, 1150);
    expect(mine.power).toBe("lightning");
    expect(mine.powerUses).toBe(1);
    expect(mine.powerRollUntil).toBe(1000 + ROLL_TIME);
  });

  it("Hat Trick's talent: the host draws it, the guest's object comes back, told once", () => {
    const { host, guest } = pair();
    const mine = guest.karts.get("g") as Racer;
    const copy = host.karts.get("g") as Racer;
    for (const g of [mine, copy]) {
      g.driver = { ...g.driver, id: "hat-trick" } as Driver;
      g.power = "carrot";
      g.powerUses = 1;
    }
    host.powers.update(1900);
    host.out.splice(0);
    vi.spyOn(Math, "random").mockReturnValue(0);
    // (the guest draws nothing itself: gone on its screen, until the host's word)
    guest.powers.use(mine, 2000);
    expect(mine.power).toBeNull();
    expect(guest.kept).toEqual([]);
    flush(host, guest, 2050);
    host.powers.update(2060);
    expect(copy.power).toBe("carrot");
    expect(copy.powerKept).toBe(true);
    flush(host, guest, 2100);
    expect(mine.power).toBe("carrot");
    expect(mine.powerUses).toBe(1);
    expect(guest.kept).toEqual([mine]);
    // (used again: gone for good, on both sides)
    guest.powers.use(mine, 6000);
    flush(host, guest, 6050);
    host.powers.update(6060);
    flush(host, guest, 6100);
    expect(copy.power).toBeNull();
    expect(mine.power).toBeNull();
    expect(guest.kept).toHaveLength(1);
    vi.restoreAllMocks();
  });

  it("lets the host judge a guest's lightning: the kart ahead spins on the host only", () => {
    const { host, guest } = pair();
    const mine = guest.karts.get("g") as Racer;
    const copy = host.karts.get("g") as Racer;
    for (const g of [mine, copy]) {
      g.power = "lightning";
      g.powerUses = 1;
    }
    // (the host's kart ahead of the guest's, which heads +y)
    for (const s of [host, guest]) {
      const h = s.karts.get("h") as Racer;
      h.x = 0;
      h.y = 100;
    }
    guest.powers.use(mine, 2000);
    expect(mine.power).toBeNull();
    // (on the guest's screen: nobody hit by what it plays)
    expect(guest.karts.get("h")?.spinUntil).toBeLessThan(2000);
    expect(guest.out[0][0]).toEqual({
      t: "use",
      a: [0, 1, 1],
      s: [0, 40, 0, 0, 0],
    });
    flush(host, guest, 2050);
    host.powers.update(2050 + STRIKE.time);
    expect(host.karts.get("h")?.spinUntil).toBeGreaterThan(2050);
    expect(copy.power).toBeNull();
    // (its use told to the others, not back to it)
    const used = host.out.find(([m]) => m.t === "used");
    expect(used).toBeUndefined();
  });

  it("tells a guest its kart was hit: it spins on its own side", () => {
    const { host, guest } = pair();
    const ai = host.karts.get("a1") as Racer;
    ai.x = 0;
    ai.y = 0;
    ai.power = "lightning";
    ai.powerUses = 1;
    host.powers.use(ai, 3000);
    // (its prey told, the same mark on the guest's side)
    expect(host.out.map(([m]) => m.t)).toEqual(["used"]);
    expect(host.out[0][0]).toMatchObject({ v: "g" });
    flush(host, guest, 3000);
    const mine = guest.karts.get("g") as Racer;
    expect(guest.powers.threatsTo(mine, 3000)).toMatchObject([
      { power: "lightning", side: 0 },
    ]);
    host.powers.update(3000 + STRIKE.time);
    expect(host.out.map(([m]) => m.t)).toContain("fx");
    flush(host, guest, 3020);
    expect(mine.spinUntil).toBeGreaterThan(3020);
    expect(mine.safeUntil).toBeGreaterThan(mine.spinUntil);
    expect(mine.accelerationLevel).toBe(50);
  });

  it("refuses a guest's use the host sees no object for, and puts it right", () => {
    const { host, guest } = pair();
    const mine = guest.karts.get("g") as Racer;
    mine.power = "carrot";
    mine.powerUses = 1;
    guest.powers.use(mine, 1000);
    flush(host, guest, 1010);
    expect(host.out).toEqual([]);
    expect(mine.power).toBeNull();
    // (the host gave it nothing: the guest told so)
    mine.power = "carrot";
    mine.powerUses = 1;
    guest.out.length = 0;
    host.powers.receive(
      "g",
      { t: "use", a: [0, 1, 1], s: [0, 40, 0, 0, 0] },
      1100
    );
    expect(host.out[0][0]).toEqual({
      t: "fx",
      id: "g",
      fx: { item: [null, 0, 0] },
    });
  });

  it("plays the others' objects on a guest's screen, touching nobody there", () => {
    const { host, guest } = pair();
    const h = host.karts.get("h") as Racer;
    h.power = "oil";
    h.powerUses = 1;
    host.powers.use(h, 1000);
    flush(host, guest, 1000);
    // (the slick lies on the guest's road too)
    const slicks = (scene: Scene) =>
      // (flat on the road: not the boxes' crates)
      scene.children.filter(
        (child) =>
          child instanceof Mesh && child.geometry instanceof PlaneGeometry
      );
    expect(slicks(guest.scene)).toHaveLength(1);
    expect(guest.karts.get("h")?.power).toBeNull();
    // (the guest drives over it: its own side does not spin it)
    const mine = guest.karts.get("g") as Racer;
    mine.x = 0;
    mine.y = -14;
    guest.powers.update(2600);
    expect(mine.spinUntil).toBeLessThan(2600);
    expect(guest.sounds).toEqual([]);
  });

  it("tells everybody a shield is gone (its bubble)", () => {
    const { host, guest } = pair();
    const h = host.karts.get("h") as Racer;
    h.power = "shield";
    h.powerUses = 1;
    host.powers.use(h, 1000);
    flush(host, guest, 1000);
    const seen = guest.karts.get("h") as Racer;
    expect(seen.shieldUntil).toBeGreaterThan(1000);
    // (an AI's lightning on the host's kart: the shield takes it)
    const ai = host.karts.get("a1") as Racer;
    ai.x = 0;
    ai.y = -30;
    ai.power = "lightning";
    ai.powerUses = 1;
    host.powers.use(ai, 1500);
    host.powers.update(1500 + STRIKE.time);
    expect(h.spinUntil).toBeLessThan(1500);
    flush(host, guest, 1500);
    expect(seen.shieldUntil).toBe(-1);
  });

  it("lets a trap hit a kart on its own player's side only", () => {
    const { host, guest } = pair();
    expect(host.powers.trapHit(host.karts.get("g") as Racer, 1000, 900)).toBe(
      false
    );
    expect(guest.powers.trapHit(guest.karts.get("g") as Racer, 1000, 900)).toBe(
      true
    );
    expect(host.powers.trapHit(host.karts.get("a1") as Racer, 1000, 900)).toBe(
      true
    );
    // (nothing for the guests: an AI's spin is seen in its state)
    expect(host.out).toEqual([]);
  });

  it("tells a guest its kart somersaulted (a heavy hit) on a rock held by an AI, and who holds what", () => {
    const { host, guest } = pair();
    const ai = host.karts.get("a1") as Racer;
    const copy = host.karts.get("g") as Racer;
    (host.karts.get("h") as Racer).x = 100;
    ai.x = 0;
    ai.y = 0;
    ai.power = "rock";
    ai.powerUses = 1;
    expect(host.powers.hold(ai, 1000, true)).toBe(true);
    copy.x = 50;
    host.powers.update(1016);
    // (the AI's rock held: told to the guests, seen there behind it)
    const carried = host.out.filter(([m]) => m.t === "carry");
    expect(carried.map(([m]) => m)).toContainEqual({
      t: "carry",
      id: "a1",
      p: "rock",
      n: 1,
      h: 1,
    });
    flush(host, guest, 1020);
    const seen = guest.karts.get("a1") as Racer;
    expect(seen.holding).toBe(true);
    expect(seen.power).toBe("rock");
    // (the guest's kart runs into it on the host: a heavy hit, told)
    copy.x = 0;
    copy.y = -8;
    host.powers.update(1032);
    expect(copy.flipAt).toBe(1032);
    flush(host, guest, 1040);
    const mine = guest.karts.get("g") as Racer;
    expect(mine.spinUntil).toBeGreaterThan(1040);
    expect(mine.flipAt).toBe(1040);
    expect(seen.holding).toBe(false);
  });

  it("tells a guest its kart was slowed by a potion held, and the host its guest's object held", () => {
    const { host, guest } = pair();
    const ai = host.karts.get("a1") as Racer;
    const copy = host.karts.get("g") as Racer;
    (host.karts.get("h") as Racer).x = 100;
    ai.x = 0;
    ai.y = 0;
    ai.power = "potion";
    ai.powerUses = 1;
    host.powers.hold(ai, 1000, true);
    copy.x = 0;
    copy.y = -8;
    host.powers.update(1016);
    flush(host, guest, 1020);
    const mine = guest.karts.get("g") as Racer;
    expect(mine.poisonUntil).toBeGreaterThan(1020);
    expect(mine.slowUntil).toBe(1020 + 2000);
    // The guest holds its own object: the host knows
    mine.power = "magicHat";
    mine.powerUses = 1;
    copy.power = "magicHat";
    copy.powerUses = 1;
    guest.powers.hold(mine, 5000, true);
    expect(guest.out.map(([m]) => m)).toEqual([{ t: "hold", on: 1 }]);
    flush(host, guest, 5010);
    expect(copy.holding).toBe(true);
    guest.powers.hold(mine, 5100, false);
    flush(host, guest, 5110);
    expect(copy.holding).toBe(false);
  });

  it("the new objects together: the host's AI comet somersaults the guest, the guest's elek ball holds on the host", () => {
    const { host, guest } = pair();
    const mine = guest.karts.get("g") as Racer;
    const copy = host.karts.get("g") as Racer;
    const ai = host.karts.get("a1") as Racer;
    ai.x = 0;
    ai.y = 34;
    ai.power = "comet";
    ai.powerUses = 1;
    host.powers.use(ai, 1000);
    host.powers.update(1016);
    flush(host, guest, 1020);
    expect(mine.flipAt).toBe(1020);
    expect(mine.spinUntil).toBeGreaterThan(1020);
    // (its fire seen on the guest's screen too)
    expect(guest.karts.get("a1")?.cometUntil).toBe(3020);
    for (const g of [mine, copy]) {
      g.power = "elekBall";
      g.powerUses = 1;
      g.spinUntil = -1;
      g.safeUntil = -1;
    }
    guest.powers.use(mine, 5000);
    expect(mine.elekUntil).toBe(10_000);
    flush(host, guest, 5000);
    expect(copy.elekUntil).toBe(10_000);
    expect(host.powers.hit(copy, 5100, 800)).toBe(false);
  });

  it("decodes the objects' messages, refuses the wrong ones", () => {
    const messages: ItemMessage[] = [
      { t: "use", a: [0, -1, 1], s: [1, 2, 3, 0.5, 2] },
      {
        t: "used",
        id: "p1",
        p: "shuriken",
        a: [0.71, 0.71, 0.5],
        s: [1, 2, 3, 0.5, 2],
      },
      {
        t: "fx",
        id: "a2",
        fx: {
          spin: 1100,
          poison: 3000,
          knock: [1, -2],
          unshield: true,
          item: ["oil", 1, 1],
          place: [1, 2, 3, 90, 7, 1],
        },
      },
      { t: "fx", id: "p1", fx: { item: [null, 0, 0] } },
      { t: "fx", id: "p1", fx: { spin: 1800, heavy: true, slow: 2000 } },
      { t: "hold", on: 1 },
      { t: "carry", id: "a1", p: "tripleStar", n: 3, h: 0 },
      { t: "carry", id: "a1", p: null, n: 0, h: 0 },
    ];
    for (const message of messages) {
      expect(decode(encode(message))).toEqual(message);
    }
    expect(
      decode('{"t":"used","id":"p1","p":"banana","a":[0,1,1],"s":[1,2,3,4,5]}')
    ).toBeNull();
    expect(decode('{"t":"use","a":2,"s":[1,2,3,4,5]}')).toBeNull();
    expect(decode('{"t":"use","a":[0,5,1],"s":[1,2,3,4,5]}')).toBeNull();
    expect(decode('{"t":"use","a":[0,1],"s":[1,2,3,4,5]}')).toBeNull();
    expect(decode('{"t":"fx","id":"p1","fx":{"spin":-1}}')).toBeNull();
    expect(decode('{"t":"fx","id":"p1","fx":{"item":["oil",1]}}')).toBeNull();
    expect(decode('{"t":"hold","on":2}')).toBeNull();
    expect(
      decode('{"t":"carry","id":"a1","p":"banana","n":1,"h":1}')
    ).toBeNull();
    expect(decode('{"t":"fx","id":"p1","fx":{"slow":-5}}')).toBeNull();
  });
});
