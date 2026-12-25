import { clashes, readIsland } from "../tiny/island-bench";
import { bossCourse, bossBoxes } from "./hub-boss";
import {
  FOOT,
  GEYSERS,
  LEDGE_LONG,
  LEDGE_RISE,
  MOUNDS,
  MOUND_HEIGHT,
  PADS,
  TITAN_ARENA,
  TITAN_DOME,
  TITAN_ID,
  angleOf,
  craterZ,
  inLake,
  ledgeSpot,
  ledgeWay,
  onLedge,
  spotAt,
  withTitanCrater,
} from "./titan-crater";
import { islandBossArenas } from "./kraken-cove";

const apart = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

describe("le cratère du Titan de lave", () => {
  it("les angles : depuis le sud, dans le sens des aiguilles vu du ciel", () => {
    expect(spotAt(0, 10).y).toBeCloseTo(10);
    expect(spotAt(90, 10).x).toBeCloseTo(-10);
    for (const a of [3, 90, 200, 340]) {
      const { x, y } = spotAt(a, 50);
      expect(angleOf(x, y)).toBeCloseTo(a);
    }
  });

  it("la corniche monte sans marche, d'un bout à l'autre", () => {
    let before = craterZ(ledgeSpot(0).x, ledgeSpot(0).y);
    for (let s = 10; s < LEDGE_LONG - 6; s += 10) {
      const at = ledgeSpot(s);
      const z = craterZ(at.x, at.y);
      expect(z - before).toBeGreaterThanOrEqual(-0.01);
      expect((z - before) / 10).toBeLessThan(0.2);
      expect(z).toBeCloseTo(at.z, 0);
      expect(onLedge(at.x, at.y)).toBeCloseTo(s, 0);
      // (le cap suit la montée)
      const next = ledgeSpot(s + 5);
      const way = (Math.atan2(next.x - at.x, next.y - at.y) * 180) / Math.PI;
      expect(Math.abs(((ledgeWay(s) - way + 540) % 360) - 180)).toBeLessThan(3);
      before = z;
    }
    expect(before).toBeGreaterThan(LEDGE_RISE - 2);
  });

  it("geysers, dalles et caisses : au sec, à plat, pas les uns sur les autres", () => {
    const boxes = bossBoxes(TITAN_ARENA).map(({ x, y }) => ({
      x: x - TITAN_ARENA.x,
      y: y - TITAN_ARENA.y,
    }));
    const all = [...GEYSERS, ...PADS, ...boxes];
    for (const [k, one] of all.entries()) {
      expect(inLake(one.x, one.y)).toBe(false);
      expect(Math.hypot(one.x, one.y)).toBeLessThan(FOOT - 25);
      expect(Math.abs(craterZ(one.x, one.y))).toBeLessThan(1);
      for (const other of all.slice(k + 1)) {
        expect(apart(one, other)).toBeGreaterThan(30);
      }
    }
    for (const mound of MOUNDS) {
      expect(craterZ(mound.x, mound.y)).toBeCloseTo(MOUND_HEIGHT);
    }
  });

  it("un tertre est toujours tout près : la marée laisse le temps", () => {
    for (let a = 0; a < 360; a += 10) {
      for (let r = 0; r < FOOT - 20; r += 20) {
        const at = spotAt(a, r);
        if (!inLake(at.x, at.y)) {
          expect(
            Math.min(...MOUNDS.map((mound) => apart(mound, at)))
          ).toBeLessThan(310);
        }
      }
    }
  });

  it("le combat : le dôme contient la corniche, le kart entre par la brèche", () => {
    const course = bossCourse(TITAN_ARENA);
    expect(course.start.y).toBeGreaterThan(TITAN_ARENA.y + 200);
    expect(course.start.x).toBeCloseTo(TITAN_ARENA.x);
    for (const at of course.dome) {
      expect(apart(at, TITAN_ARENA)).toBeCloseTo(TITAN_DOME);
    }
    for (const at of course.racingLine.points) {
      const x = at.x - TITAN_ARENA.x;
      const y = at.y - TITAN_ARENA.y;
      expect(inLake(x, y)).toBe(false);
      expect(Math.abs(craterZ(x, y))).toBeLessThan(1);
    }
  });

  it("une seule fois dans la liste des arènes, celle de l'île d'abord", () => {
    expect(withTitanCrater([]).map((one) => one.id)).toEqual([TITAN_ID]);
    const own = { ...TITAN_ARENA, floor: 41 };
    expect(withTitanCrater([own])).toEqual([own]);
    expect(
      islandBossArenas({ id: "island1" }).filter((one) => one.id === TITAN_ID)
    ).toHaveLength(1);
  });

  it("le même creusé dans l'île (tools/hub/titan_crater.py), une fois régénérée", async () => {
    const { x, y } = TITAN_ARENA;
    const { island, read } = await readIsland([{ x, y, r: 700 }]);
    // (loin des courses, des défis, des lieux et des routes)
    // (son propre nom : l'arène elle-même, une fois l'île régénérée)
    const near = clashes(island, read, { x, y, r: 470, own: [TITAN_ID] });
    expect(near.filter((one) => one !== TITAN_ID)).toEqual([]);
    const bosses = (read("island.json") as { bosses?: { id: string }[] })
      .bosses;
    const listed = bosses?.find((one) => one.id === TITAN_ID);
    if (!listed) {
      // (l'île n'est pas encore régénérée : rien à comparer)
      return;
    }
    expect(listed).toMatchObject({ ...TITAN_ARENA });
    const h = (x: number, y: number) =>
      island.heightAt(TITAN_ARENA.x + x, TITAN_ARENA.y + y) -
      TITAN_ARENA.floor!;
    for (let a = 0; a < 360; a += 12) {
      expect(h(spotAt(a, 90).x, spotAt(a, 90).y)).toBeCloseTo(0, 0);
    }
    for (let s = 40; s < LEDGE_LONG - 40; s += 40) {
      const at = ledgeSpot(s);
      expect(Math.abs(h(at.x, at.y) - at.z)).toBeLessThan(3);
    }
    for (const mound of MOUNDS) {
      expect(Math.abs(h(mound.x, mound.y) - MOUND_HEIGHT)).toBeLessThan(3);
    }
    expect(island.isWater(TITAN_ARENA.x, TITAN_ARENA.y - 200)).toBe(true);
    expect(island.isWater(TITAN_ARENA.x, TITAN_ARENA.y)).toBe(false);
  });
});
