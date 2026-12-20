import { Scene } from "three";
import { Racer } from "../models/racer";
import type { PowerThingKind } from "../world/powers";
import { ArenaHost } from "./arena-mode";
import { PaintGrid } from "./paint-grid";
import { KART_TRAIL, OWN_SPEED, PaintMode, RIVAL_SPEED } from "./paint";
import { PaintLayer } from "./paint-layer";

function kart(x: number, y: number, ai = true): Racer {
  const racer = new Racer({
    x,
    y,
    rotation: 0,
    ai: ai
      ? { lineIndex: 0, offset: 0, skill: 1, stuckTicks: 0, recoverTicks: 0 }
      : null,
  });
  racer.angle = 0;
  return racer;
}

interface Thing {
  kind: PowerThingKind;
  x: number;
  y: number;
  owner: Racer;
}

/** A flat open arena round (0, 0), radius 200; its objects listed by the test */
function host(racers: Racer[], things: Thing[] = []): ArenaHost {
  return {
    scene: new Scene(),
    racers,
    player: racers[0],
    active: () => racers.filter((racer) => racer.outAt < 0),
    heightAt: () => 0,
    open: (x, y) => Math.hypot(x, y) < 200,
    arena: { x: 0, y: 0, radius: 200 },
    spots: [{ x: 100, y: 0 }],
    bases: [
      { x: -150, y: 0 },
      { x: 150, y: 0 },
    ],
    knockOut: () => {},
    spin: () => true,
    sound: () => {},
    elapsed: (now) => now,
    boost: () => {},
    things: (visit) => {
      for (const thing of things) {
        visit(thing.kind, thing.x, thing.y, thing.owner, thing);
      }
    },
  };
}

/** Four karts: blue (the player), red, blue, red */
function four(): Racer[] {
  return [kart(0, 0, false), kart(100, 0), kart(-100, 0), kart(0, 100)];
}

describe("PaintGrid", () => {
  const box = [-100, -100, 100, 100] as const;

  it("lays its cells on the floor only, counts every splash as it paints", () => {
    const grid = new PaintGrid(box, (x) => x < 0, 2, 64);
    // (the left half is floor)
    expect(grid.paintable).toBe(64 * 32);
    const changed = grid.splat(-50, 0, 20, 0, 0);
    expect(changed).toBeGreaterThan(0);
    expect(grid.teamCells).toEqual([changed, 0]);
    expect(grid.held[0]).toBe(changed);
    expect(grid.laid[0]).toBe(changed);
    // (nothing on the right half: no floor)
    expect(grid.splat(50, 0, 20, 1, 1)).toBe(0);
    // The same team again: nothing new
    expect(grid.splat(-50, 0, 10, 0, 0)).toBe(0);
  });

  it("takes the rivals' cells: their count, their painter's down", () => {
    const grid = new PaintGrid(box, () => true, 2, 64);
    const blue = grid.splat(0, 0, 30, 0, 0);
    const taken = grid.splat(0, 0, 10, 1, 1);
    expect(taken).toBeGreaterThan(0);
    expect(grid.teamCells).toEqual([blue - taken, taken]);
    expect(grid.held[0]).toBe(blue - taken);
    expect(grid.held[1]).toBe(taken);
    // (painted in all: what was taken back stays laid)
    expect(grid.laid[0]).toBe(blue);
    expect(grid.teamAt(0, 0)).toBe(1);
    expect(grid.teamAt(20, 0)).toBe(0);
    const [b, r] = grid.shares();
    expect(b + r).toBe(100);
    expect(b).toBeGreaterThan(r);
  });

  it("writes its texels (red the blues, green the reds), its version bumped", () => {
    const grid = new PaintGrid(box, () => true, 2, 64);
    const before = grid.version;
    grid.splat(0, 0, 4, 1, 0);
    expect(grid.version).toBeGreaterThan(before);
    const i = grid.index(0, 0) * 4;
    expect([grid.texels[i], grid.texels[i + 1]]).toEqual([0, 255]);
  });

  it("throws drops round a big splash, its edge ragged (not a perfect disc)", () => {
    const grid = new PaintGrid(box, () => true, 1, 128);
    const cells = grid.splat(0, 0, 30, 0, 0);
    const disc = Math.PI * (30 / grid.cell) ** 2;
    expect(cells).toBeGreaterThan(disc * 0.6);
    expect(cells).toBeLessThan(disc * 1.4);
    // (a cell past its edge painted: a drop)
    let far = 0;
    for (let iy = 0; iy < grid.size; iy++) {
      for (let ix = 0; ix < grid.size; ix++) {
        const x = grid.x0 + (ix + 0.5) * grid.cell;
        const y = grid.y0 + (iy + 0.5) * grid.cell;
        if (grid.owner[iy * grid.size + ix] && Math.hypot(x, y) > 33) {
          far++;
        }
      }
    }
    expect(far).toBeGreaterThan(0);
  });

  it("keeps only the floor reached from the starts (a walled pocket: none)", () => {
    // (two islands of floor: x < -20 and x > 20)
    const open = (x: number) => Math.abs(x) > 20;
    const grid = new PaintGrid(box, open, 1, 64, [{ x: -50, y: 0 }]);
    expect(grid.floorAt(-50, 0)).toBe(true);
    expect(grid.floorAt(50, 0)).toBe(false);
    expect(grid.splat(50, 0, 10, 0, 0)).toBe(0);
  });
});

describe("PaintMode", () => {
  it("makes two teams (the player blue) and paints behind a moving kart", () => {
    const racers = four();
    const paint = new PaintMode(host(racers));
    expect(paint.teamColor(racers[0])).toBe(paint.teamColor(racers[2]));
    expect(paint.teamColor(racers[0])).not.toBe(paint.teamColor(racers[1]));
    racers[0].speed = 2;
    paint.tick(100);
    // (behind it, not under its nose)
    expect(paint.grid.teamAt(0, -5)).toBe(0);
    expect(paint.grid.teamAt(0, KART_TRAIL + 8)).toBe(-1);
    // A kart standing still paints nothing
    expect(paint.grid.teamAt(100, -5)).toBe(-1);
    paint.dispose();
  });

  it("is faster on its team's paint, slower on the rivals', eased", () => {
    const racers = four();
    const paint = new PaintMode(host(racers));
    const player = racers[0];
    paint.grid.splat(0, 6, 20, 0, 0);
    for (let t = 1; t < 80; t++) {
      paint.tick(t * 16);
    }
    expect(player.paint).toBeCloseTo(OWN_SPEED, 2);
    paint.grid.splat(0, 6, 20, 1, 1);
    paint.tick(2000);
    // (eased: not at once)
    expect(player.paint).toBeGreaterThan(RIVAL_SPEED);
    for (let t = 0; t < 80; t++) {
      paint.tick(2100 + t * 16);
    }
    expect(player.paint).toBeCloseTo(RIVAL_SPEED, 2);
    expect(paint.hud().ground).toBe("rival");
    paint.dispose();
    // (the game over: no speed of its own left)
    expect(player.paint).toBeUndefined();
  });

  it("splashes the objects: a trail in flight, a big splat where a rock lands, oil laid", () => {
    const racers = four();
    const things: Thing[] = [];
    const paint = new PaintMode(host(racers, things));
    const red = racers[1];
    const missile: Thing = { kind: "missile", x: 50, y: 50, owner: red };
    const rock: Thing = { kind: "rock", x: -60, y: 60, owner: red };
    things.push(missile, rock);
    paint.tick(100);
    expect(paint.grid.teamAt(50, 50)).toBe(1);
    // (a rock in flight paints nothing yet)
    expect(paint.grid.teamAt(-60, 60)).toBe(-1);
    things.length = 0;
    paint.tick(116);
    // Gone: a big splat where the rock was, a smaller one at the missile
    expect(paint.grid.teamAt(-60, 60 + 25)).toBe(1);
    expect(paint.grid.teamAt(50, 50 + 18)).toBe(1);
    const oil: Thing = { kind: "oil", x: -100, y: -60, owner: racers[0] };
    things.push(oil);
    paint.tick(132);
    expect(paint.grid.teamAt(-100, -60 + 12)).toBe(0);
    paint.dispose();
  });

  it("splashes round a kart using a shockwave, on a kart hit by its striker", () => {
    const racers = four();
    const paint = new PaintMode(host(racers));
    const player = racers[0];
    player.power = "shockwave";
    player.powerUses = 1;
    paint.tick(100);
    player.power = null;
    player.powerUses = 0;
    paint.tick(116);
    expect(paint.grid.teamAt(30, 30)).toBe(0);
    paint.hit(racers[3], racers[1]);
    expect(paint.grid.teamAt(0, 100)).toBe(1);
    paint.dispose();
  });

  it("ends at the time limit only: the team with the most paint wins, each kart's share", () => {
    const racers = four();
    const paint = new PaintMode(host(racers));
    paint.grid.splat(-60, 0, 50, 0, 0);
    paint.grid.splat(60, 0, 30, 1, 1);
    expect(paint.over()).toBe(false);
    const outcome = paint.outcome();
    expect(outcome.title).toBe("Victoire des Bleus !");
    expect(outcome.teams?.[0]).toBeGreaterThan(outcome.teams?.[1] ?? 100);
    expect(outcome.ranking[0]).toBe(racers[0]);
    expect(outcome.facts?.get(racers[0])).toMatchObject({
      team: 0,
      share: 100,
    });
    expect(outcome.facts?.get(racers[2])).toMatchObject({ team: 0, share: 0 });
    expect(outcome.stat).toBeGreaterThan(0);
    expect(outcome.stat).toBe(outcome.facts?.get(racers[0])?.painted);
    paint.dispose();
  });

  it("gives its HUD: the shares from the player's side, its own part of the arena", () => {
    const racers = four();
    const paint = new PaintMode(host(racers));
    expect(paint.hud()).toEqual({
      game: "paint",
      shares: [0, 0],
      ground: null,
      mine: 0,
    });
    paint.grid.splat(0, 6, 60, 0, 0);
    paint.grid.splat(120, 0, 20, 1, 1);
    const hud = paint.hud();
    expect(hud.shares[0] + hud.shares[1]).toBe(100);
    expect(hud.shares[0]).toBeGreaterThan(hud.shares[1]);
    expect(hud.ground).toBe("own");
    expect(hud.mine).toBeGreaterThan(5);
    expect(paint.minimapPaint().owner).toBe(paint.grid.owner);
    paint.dispose();
  });

  it("sends its AIs to the floor not their team's, ahead of them", () => {
    const racers = four();
    const paint = new PaintMode(host(racers));
    const ai = racers[2];
    // (all round it painted blue but for a red patch ahead)
    paint.grid.splat(-100, 0, 190, 0, 2);
    paint.grid.splat(-100, 120, 40, 1, 1);
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const goal = paint.aiTarget(ai, 0);
    vi.restoreAllMocks();
    expect(goal).not.toBeNull();
    expect(paint.grid.notOurs(goal!.x, goal!.y, 0, 4)).toBeGreaterThan(0);
    paint.dispose();
  });
});

describe("PaintLayer", () => {
  it("lays a sheet over the floor only, sends its texture again at most every 100 ms", () => {
    const racers = four();
    const h = host(racers);
    const paint = new PaintMode(h);
    const layer = (paint as unknown as { layer: PaintLayer }).layer;
    const mesh = layer.mesh;
    expect(h.scene.children).toContain(mesh);
    // (the floor's disc, not its whole box: fewer quads than the full grid's)
    const full = Math.ceil(paint.grid.size / 2) ** 2 * 6;
    const count = mesh.geometry.index?.count ?? 0;
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThan(full);
    layer.render(0);
    const sent = layer.uploads;
    paint.grid.splat(0, 0, 10, 0, 0);
    layer.render(50);
    expect(layer.uploads).toBe(sent);
    layer.render(120);
    expect(layer.uploads).toBe(sent + 1);
    // (nothing painted since: not sent again)
    layer.render(400);
    expect(layer.uploads).toBe(sent + 1);
    paint.dispose();
    expect(h.scene.children).not.toContain(mesh);
  });
});
