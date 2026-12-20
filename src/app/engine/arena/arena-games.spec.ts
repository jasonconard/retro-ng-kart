import { Mesh, Scene, Vector3 } from "three";
import { Racer } from "../models/racer";
import {
  AntiGravity,
  AntiGravityFold,
  AntiGravitySection,
} from "../world/antigravity";
import { SurfacePlacer } from "../world/antigravity-place";
import rooftop from "../../../assets/json/maps/rooftop-arena.json";
import { ArenaHost, fleePoint } from "./arena-mode";
import { SurvivalMode } from "./survival";
import { BombMode, FUSE } from "./bomb";
import { VirusMode } from "./virus";
import { ZONE_POINTS, ZoneMode } from "./zone";
import { FlagMode } from "./flag";

function kart(x: number, y: number, ai = true): Racer {
  return new Racer({
    x,
    y,
    rotation: 0,
    ai: ai
      ? { lineIndex: 0, offset: 0, skill: 1, stuckTicks: 0, recoverTicks: 0 }
      : null,
  });
}

/** A flat arena round (0, 0), radius 200, every kart in play */
function host(racers: Racer[]): ArenaHost & { out: Racer[] } {
  const out: Racer[] = [];
  return {
    out,
    scene: new Scene(),
    racers,
    player: racers[0],
    active: () => racers.filter((racer) => racer.outAt < 0),
    heightAt: () => 0,
    open: () => true,
    arena: { x: 0, y: 0, radius: 200 },
    spots: [{ x: 100, y: 0 }],
    bases: [
      { x: -150, y: 0 },
      { x: 150, y: 0 },
    ],
    knockOut: (racer) => {
      racer.outAt = 1;
      out.push(racer);
    },
    spin: () => true,
    sound: () => {},
    elapsed: (now) => now,
    boost: () => {},
  };
}

describe("fleePoint", () => {
  it("goes away from the threat, inside the arena", () => {
    const arena = { x: 0, y: 0, radius: 200 };
    const point = fleePoint({ x: 0, y: 0 }, { x: -10, y: 0 }, arena);
    expect(point.x).toBeGreaterThan(50);
    // Backed against the edge: along it, still inside
    const edge = fleePoint({ x: 160, y: 0 }, { x: 140, y: 0 }, arena);
    expect(Math.hypot(edge.x, edge.y)).toBeLessThan(200);
  });
});

describe("BombMode", () => {
  it("is passed on by a bump, not straight back, and goes off after its fuse", () => {
    const racers = [kart(0, 0, false), kart(5, 0), kart(50, 0)];
    const h = host(racers);
    const bomb = new BombMode(h);
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    bomb.tick(0);
    vi.restoreAllMocks();
    // (the second kart: index floor(0.5 * 3) = 1)
    expect(bomb.status(0)).toContain(racers[1].name);
    bomb.contact(racers[1], racers[0], 1000);
    expect(bomb.status(1000)).toContain("Tu as la bombe");
    // Not back to the one who gave it right away
    bomb.contact(racers[0], racers[1], 1700);
    expect(bomb.status(1700)).toContain("Tu as la bombe");
    bomb.tick(1000 + FUSE);
    expect(h.out).toEqual([racers[0]]);
    expect(bomb.over()).toBe(true);
    expect(bomb.outcome().title).toBe("Boum !");
  });
});

describe("VirusMode", () => {
  it("infects by contact, over when everyone is infected", () => {
    const racers = [kart(0, 0, false), kart(5, 0)];
    const virus = new VirusMode(host(racers));
    virus.tick(0);
    expect(virus.board().find((row) => !row.isPlayer)?.text).toBe("contaminé");
    expect(virus.over()).toBe(false);
    virus.contact(racers[0], racers[1], 100);
    expect(virus.over()).toBe(true);
    expect(virus.outcome(false).title).toBe("Victoire des contaminés !");
  });

  it("surrounds a healthy kart: one chases, one cuts its way, one comes from the middle", () => {
    // The healthy player at (100, 0) heading +y; three infected AIs round it
    const player = kart(100, 0, false);
    player.angle = 0;
    player.speed = 1.5;
    const hunters = [kart(60, -10), kart(170, -40), kart(40, 60)];
    const racers = [player, ...hunters];
    const virus = new VirusMode(host(racers));
    vi.spyOn(Math, "random").mockReturnValue(0);
    virus.tick(0);
    vi.restoreAllMocks();
    for (const hunter of hunters.slice(1)) {
      virus.contact(hunters[0], hunter, 10);
    }
    // (each one's way drawn hunting together: the draws high)
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const targets = hunters.map((hunter) => virus.aiTarget(hunter, 20));
    vi.restoreAllMocks();
    // (the nearest: just ahead of it; the next: further along its way; the third:
    // between it and the middle, the prey pushed toward the wall)
    expect(targets[0].y).toBeCloseTo(21);
    expect(targets[1].y).toBeGreaterThan(40);
    expect(targets[1].x).toBeCloseTo(100);
    expect(targets[2].x).toBeLessThan(100);
    expect(targets[2].x).toBeCloseTo(45);
    // (the same plan asked again: the same targets)
    expect(hunters.map((hunter) => virus.aiTarget(hunter, 20))).toEqual(
      targets
    );
  });

  it("changes each AI's way every few seconds, not all the same", () => {
    const racers = [kart(0, 0, false)];
    for (let i = 0; i < 7; i++) {
      racers.push(kart(-150 + i * 50, 120));
    }
    const virus = new VirusMode(host(racers));
    vi.spyOn(Math, "random").mockReturnValue(0);
    virus.tick(0);
    vi.restoreAllMocks();
    const healthy = racers.slice(2);
    const seen = new Set<string>();
    const before = healthy.map((racer) => {
      const target = virus.aiTarget(racer, 100);
      return `${Math.round(target.x)},${Math.round(target.y)}`;
    });
    for (let now = 100; now < 30_000; now += 500) {
      for (const racer of healthy) {
        const target = virus.aiTarget(racer, now);
        seen.add(`${Math.round(target.x)},${Math.round(target.y)}`);
      }
    }
    // (many places aimed at; not all the karts round the same way)
    expect(seen.size).toBeGreaterThan(healthy.length);
    expect(new Set(before).size).toBeGreaterThan(1);
  });

  it("gives a boost to the healthy, the potion to the infected; its puddle contaminates", () => {
    const racers = [kart(0, 0, false), kart(150, 0), kart(-150, 0)];
    const h = host(racers);
    const virus = new VirusMode(h);
    vi.spyOn(Math, "random").mockReturnValue(0);
    virus.tick(0);
    vi.restoreAllMocks();
    const [player, zero, other] = racers;
    expect(["carrot", "burger"]).toContain(virus.draw(player));
    expect(virus.draw(zero)).toBe("potion");
    // An infected's puddle: a healthy kart in it contaminated, not sickened
    expect(virus.puddle(other, zero, 500)).toBe(true);
    expect(virus.over()).toBe(false);
    // ...the infected spared, a healthy kart's puddle (none: a normal one) not taken
    expect(virus.puddle(zero, zero, 600)).toBe(true);
    expect(virus.puddle(zero, player, 600)).toBe(false);
    const facts = virus.outcome(true).facts;
    expect(facts?.get(other)?.byPotion).toBe(true);
    expect(facts?.get(zero)?.potions).toBe(1);
    expect(facts?.get(player)?.byPotion).toBeUndefined();
  });

  it("an AI boosts off an infected kart close behind, lobs its potion ahead of a healthy one", () => {
    // A healthy AI heading +y, an infected one close behind it
    const runner = kart(0, 0);
    runner.angle = 0;
    runner.power = "carrot";
    const chaser = kart(0, -50);
    chaser.angle = 0;
    const racers = [kart(150, 150, false), chaser, runner];
    const virus = new VirusMode(host(racers));
    vi.spyOn(Math, "random").mockReturnValue(0.4);
    virus.tick(0);
    vi.restoreAllMocks();
    expect(virus.aiItem(chaser, 10)).toBeUndefined();
    expect(virus.aiItem(runner, 10)).toEqual(expect.objectContaining({ y: 1 }));
    // Far: kept
    chaser.y = -150;
    expect(virus.aiItem(runner, 10)).toBeNull();
    // The infected one, a healthy kart ahead of it: thrown forward, its way
    chaser.y = -50;
    chaser.power = "potion";
    runner.speed = 1;
    const aim = virus.aiItem(chaser, 10);
    expect(aim?.y).toBeGreaterThan(0.9);
    expect(aim?.reach).toBeGreaterThan(0);
  });

  it("tells the guests who the potions contaminated", () => {
    const racers = [kart(0, 0, false), kart(150, 0), kart(-150, 0)];
    const ids = new Map(racers.map((racer, i) => [racer, `k${i}`]));
    const link = {
      id: (racer: Racer) => ids.get(racer),
      racer: (id: string) => racers.find((racer) => ids.get(racer) === id),
    };
    const host1 = host(racers);
    const virus = new VirusMode(host1);
    vi.spyOn(Math, "random").mockReturnValue(0.4);
    virus.tick(0);
    vi.restoreAllMocks();
    virus.puddle(racers[2], racers[1], 200);
    const guest = new VirusMode({ ...host(racers), follower: true });
    guest.follow(virus.snapshot(link), link, 300);
    const facts = guest.outcome(true).facts;
    expect(facts?.get(racers[2])?.byPotion).toBe(true);
    expect(facts?.get(racers[1])?.potions).toBe(1);
  });
});

describe("ZoneMode", () => {
  it("gives a point to the first kart in the zone", () => {
    const racers = [kart(0, 0, false), kart(100, 0)];
    const zone = new ZoneMode(host(racers));
    zone.tick(0);
    zone.tick(16);
    expect(zone.board()[0]).toEqual(
      expect.objectContaining({ name: racers[1].name, text: "1 pt" })
    );
    expect(zone.over()).toBe(false);
    expect(ZONE_POINTS).toBeGreaterThan(1);
  });
});

describe("FlagMode", () => {
  it("scores when a kart brings the enemy flag home", () => {
    // Blue: the player (index 0), red: the second kart
    const player = kart(150, 0, false);
    const red = kart(-100, 0);
    const flag = new FlagMode(host([player, red]));
    flag.tick(0);
    expect(flag.status()).toContain("ramène le drapeau");
    player.x = -150;
    flag.tick(16);
    expect(flag.status()).toBe("Bleus 1 – 0 Rouges");
  });

  it("drops the flag when its carrier is bumped by an enemy", () => {
    const player = kart(150, 0, false);
    const red = kart(-100, 0);
    const flag = new FlagMode(host([player, red]));
    flag.tick(0);
    flag.contact(player, red, 10);
    expect(flag.status()).toBe("Bleus 0 – 0 Rouges");
  });

  it("can't score while the enemies hold its own flag, scores once it is back", () => {
    // Blue: the player and the third kart; red: the second, on the blues' base
    const player = kart(150, 0, false);
    const red = kart(-150, 0);
    const blue = kart(0, 100);
    const flag = new FlagMode(host([player, red, blue]));
    flag.tick(0);
    expect(flag.hud().carrying).toBe(true);
    expect(flag.hud().stolen).toBe(true);
    // Home with the reds' flag, its own away: no point, the HUD says why
    red.x = 0;
    player.x = -150;
    flag.tick(16);
    expect(flag.status()).toContain("récupère ton drapeau");
    expect(flag.hud()).toMatchObject({ scores: [0, 0], blocked: true });
    // (its AI would circle its base, waiting)
    const wait = flag.aiTarget(player, 16);
    expect(Math.hypot(wait.x + 150, wait.y)).toBeCloseTo(36);
    // The red carrier hit: the blues' flag dropped, a blue touches it: home
    flag.hit(red, null, 20);
    blue.x = red.x;
    blue.y = red.y;
    flag.tick(32);
    expect(flag.hud().blocked).toBe(false);
    expect(flag.status()).toBe("Bleus 1 – 0 Rouges");
  });
});

describe("the arena's games on the Toit Néon's façade", () => {
  const facade = rooftop.antiGravity[0] as AntiGravityFold;
  const surface = new SurfacePlacer(
    new AntiGravity(rooftop.antiGravity as AntiGravitySection[])
  );

  it("stands a zone on the façade, turned to its wall", () => {
    const racers = [kart(0, 0, false)];
    const spot = { x: 640, y: facade.from[1] + 150 };
    const h = { ...host(racers), surface, spots: [spot], wallSpots: [spot] };
    const zone = new ZoneMode(h);
    zone.tick(0);
    zone.render(0);
    const meshes = h.scene.children.filter((c): c is Mesh => c instanceof Mesh);
    const at = new Vector3();
    surface.at(spot.x, spot.y, 0, 0, at);
    for (const mesh of meshes) {
      // (its up: the façade's normal, the world's -y; on the wall, out of it)
      const up = new Vector3(0, 0, 1).applyQuaternion(mesh.quaternion);
      expect(up.y).toBeLessThan(-0.99);
      expect(Math.abs(mesh.position.x - at.x)).toBeLessThan(1e-6);
      expect(Math.abs(mesh.position.z - at.z)).toBeLessThan(1e-6);
      expect(mesh.position.y).toBeLessThan(at.y);
    }
  });

  it("drops some meteors on the façade, their marks on its wall", () => {
    const racers = [kart(0, 0, false)];
    const spot = { x: 640, y: facade.from[1] + 150 };
    const h = { ...host(racers), surface, wallSpots: [spot] };
    const survival = new SurvivalMode(h, 60_000);
    // (past the kart's share: the façade's)
    vi.spyOn(Math, "random").mockReturnValue(0.78);
    survival.tick(0);
    survival.tick(1600);
    vi.restoreAllMocks();
    const marks = h.scene.children.filter(
      (c): c is Mesh =>
        c instanceof Mesh &&
        (c.geometry as { type?: string }).type === "RingGeometry"
    );
    expect(marks.length).toBe(1);
    const up = new Vector3(0, 0, 1).applyQuaternion(marks[0].quaternion);
    expect(up.y).toBeLessThan(-0.99);
    expect(marks[0].position.z).toBeLessThan(-50);
  });
});

describe("SurvivalMode", () => {
  /** A kart at (0, -100) driving on toward +y at 1 px a step, a shot at it launched */
  function shotAt(open: (x: number, y: number) => boolean = () => true) {
    const racer = kart(0, -100, false);
    racer.angle = 0;
    racer.speed = 1;
    racer.h = 0;
    const h = { ...host([racer]), open };
    const survival = new SurvivalMode(h, 60_000);
    // (0.6: a shot at the kart, 95 % of the way, its spread)
    vi.spyOn(Math, "random").mockReturnValue(0.6);
    survival.tick(0);
    survival.tick(1500);
    vi.restoreAllMocks();
    const marks = h.scene.children.filter(
      (c): c is Mesh =>
        c instanceof Mesh &&
        (c.geometry as { type?: string }).type === "RingGeometry"
    );
    expect(marks.length).toBe(1);
    // (the scene's y is the map's -y)
    const at = { x: marks[0].position.x, y: -marks[0].position.y };
    return { racer, h, survival, at };
  }

  it("leads a kart: its meteor lands where it will be if it drives on", () => {
    const { racer, h, survival, at } = shotAt();
    // (1.7 s at 1 px a step: ~100 px further, give or take its spread)
    expect(at.y).toBeGreaterThan(-20);
    expect(at.y).toBeLessThan(10);
    expect(Math.abs(at.x)).toBeLessThan(10);
    // Driven on: crushed; the shot counted near it
    racer.y += 102;
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    survival.tick(3200);
    vi.restoreAllMocks();
    expect(h.out).toEqual([racer]);
    expect(survival.shots).toEqual({ fired: 1, hit: 1, near: 1 });
  });

  it("is dodged by a kart that brakes or turns", () => {
    const { racer, h, survival } = shotAt();
    // (stopped half-way)
    racer.y += 50;
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    survival.tick(3200);
    vi.restoreAllMocks();
    expect(h.out).toEqual([]);
    expect(survival.shots.fired).toBe(1);
    expect(survival.shots.hit).toBe(0);
  });

  it("stops its lead at a wall on the kart's way", () => {
    const { at } = shotAt((_x, y) => y < -50);
    expect(at.y).toBeLessThan(-50 + 10);
    expect(at.y).toBeGreaterThan(-80);
  });
});
