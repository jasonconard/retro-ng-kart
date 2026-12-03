import { Scene } from "three";
import { Racer } from "../models/racer";
import { ArenaHost, fleePoint } from "./arena-mode";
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
});
