import { cragAt, wallPoint, wallTop } from "../progression/climber";
import { clashes, readIsland } from "../tiny/island-bench";
import {
  BROOK,
  CARPE_ARENA,
  CARPE_ID,
  CARPE_LONG,
  carpeBoxes,
  CLIFF_UP,
  DRINK_SPOTS,
  inDeep,
  inPool,
  MEADOW,
  onFall,
  POOL,
  shoreSpot,
  SKY_FALL,
  SKY_FOOT,
  skyCrags,
  skyWall,
  SOURCE,
  underFall,
  withCarpeFalls,
} from "./carpe-falls";
import { bossCourse } from "./hub-boss";
import { islandBossArenas } from "./kraken-cove";

describe("le Bassin de la Carpe", () => {
  it("caisses, anneau de l'aimant et départ : au sec, dans la prairie", () => {
    const course = bossCourse(CARPE_ARENA);
    const spots = [
      ...carpeBoxes(CARPE_ARENA),
      ...course.racingLine.points,
      course.start,
    ];
    for (const one of spots) {
      const x = one.x - CARPE_ARENA.x;
      const y = one.y - CARPE_ARENA.y;
      expect(inPool(x, y)).toBe(false);
      expect(underFall(x, y)).toBe(false);
      expect(Math.hypot(x, y)).toBeLessThan(CARPE_ARENA.radius - 20);
    }
    expect(MEADOW.y).toBeGreaterThan(0);
  });

  it("elle s'allonge sur la rive : son corps au sec, à longer du côté de la prairie", () => {
    for (const spot of DRINK_SPOTS) {
      const head = shoreSpot(spot, 0);
      expect(inPool(head.x, head.y)).toBe(true);
      for (let s = 50; s <= CARPE_LONG; s += 10) {
        const at = shoreSpot(spot, s);
        expect(inPool(at.x, at.y)).toBe(false);
        // (de la place pour un kart à côté d'elle, jamais dans l'eau profonde)
        const side = shoreSpot(spot, s, 35);
        expect(Math.hypot(side.x, side.y)).toBeLessThan(
          CARPE_ARENA.radius - 25
        );
        expect(inDeep(side.x, side.y)).toBe(false);
      }
    }
  });

  it("la cascade du ciel : son mur devant le bassin, la Source au-dessus", () => {
    const wall = skyWall();
    expect(wallTop(wall)).toBe(CARPE_ARENA.floor! + SKY_FALL);
    const { d, u } = wallPoint(
      wall,
      CARPE_ARENA.x + 20,
      CARPE_ARENA.y + SKY_FOOT + 5
    );
    expect(d).toBeCloseTo(-5);
    expect(Math.abs(u)).toBeCloseTo(20);
    const [crag] = skyCrags(wall);
    expect(
      cragAt(crag, CARPE_ARENA.x + SOURCE.x, CARPE_ARENA.y + SOURCE.y)
    ).toBe(wallTop(wall));
    expect(underFall(SOURCE.x, SOURCE.y)).toBe(true);
    // (elle couvre l'eau profonde : rien n'y tombe pendant la montée)
    expect(underFall(POOL.x, POOL.y)).toBe(true);
    expect(onFall(0, SKY_FOOT + 5, 200)).toBe(true);
    expect(onFall(0, SKY_FOOT + 60, 200)).toBe(false);
    // (son pied, lui, est au sec)
    expect(inPool(0, SKY_FOOT + 9)).toBe(false);
  });

  it("une seule fois dans la liste des arènes, celle de l'île d'abord", () => {
    expect(withCarpeFalls([]).map((one) => one.id)).toEqual([CARPE_ID]);
    const own = { ...CARPE_ARENA, floor: 41 };
    expect(withCarpeFalls([own])).toEqual([own]);
    expect(
      islandBossArenas({ id: "island1" }).filter((one) => one.id === CARPE_ID)
    ).toHaveLength(1);
  });

  it("le même dans l'île (tools/hub/carp_falls.py), une fois régénérée", async () => {
    const { x, y } = CARPE_ARENA;
    const { island, read } = await readIsland([{ x, y, r: 700 }]);
    // (loin des courses, des défis, des lieux et des routes)
    const near = clashes(island, read, { x, y, r: 400, own: [CARPE_ID] });
    expect(near.filter((one) => one !== CARPE_ID)).toEqual([]);
    const bosses = (read("island.json") as { bosses?: { id: string }[] })
      .bosses;
    const listed = bosses?.find((one) => one.id === CARPE_ID);
    if (!listed) {
      // (l'île n'est pas encore régénérée : rien à comparer)
      return;
    }
    expect(listed).toMatchObject({ ...CARPE_ARENA });
    const h = (dx: number, dy: number) =>
      island.heightAt(x + dx, y + dy) - CARPE_ARENA.floor!;
    for (let a = 0; a < 6.3; a += 0.3) {
      const dx = MEADOW.x + Math.cos(a) * MEADOW.r;
      const dy = MEADOW.y + Math.sin(a) * MEADOW.r;
      expect(h(dx, dy)).toBeCloseTo(0, 0);
      expect(island.waterDepth(x + dx, y + dy)).toBe(0);
    }
    // (profond au milieu, on y a pied au bord ; la falaise ; le ruisseau)
    expect(island.waterDepth(x + POOL.x, y + POOL.y)).toBeGreaterThan(1);
    expect(island.isWater(x + POOL.x, y + POOL.y)).toBe(true);
    const rim = island.waterDepth(x + POOL.x, y + POOL.y + POOL.r - 12);
    expect(rim).toBeGreaterThan(0);
    expect(rim).toBeLessThan(0.6);
    expect(h(60, -370)).toBeGreaterThan(CLIFF_UP - 15);
    for (const [dx, dy] of BROOK) {
      expect(island.waterDepth(x + dx, y + dy)).toBeGreaterThan(0);
    }
  });
});
