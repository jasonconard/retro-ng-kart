import { PlatformSet } from "../hub-platforms";
import { LEVEL_HEIGHT } from "./pieces";
import { at, eight, lay, ring, round } from "./testing/tracks";
import { loopOf, trackPath } from "./track";
import { TRACK_DECK, trackDecks } from "./track-decks";
import { TRACK_LIFT } from "./track-line";
import { finishOf, trackRace } from "./track-race";

const BASE = { x: 15_360, y: 21_504, h: 20, coast: 0 };
const FLOOR = BASE.h + TRACK_LIFT;

describe("la piste en tabliers", () => {
  it("fait un seul tablier d'une boucle, un par suite sinon", () => {
    expect(trackDecks(ring(), BASE, "wood")).toHaveLength(1);
    const cut = eight().filter((piece) => piece.id !== 2 && piece.id !== 6);
    expect(trackDecks(cut, BASE, "wood")).toHaveLength(2);
    expect(trackDecks([], BASE, "wood")).toEqual([]);
    expect(trackDecks(ring(), BASE, "neon")[0].id).toBe(`${TRACK_DECK}neon-0`);
  });

  it.each([
    ["l'ovale", ring()],
    ["le huit", eight()],
    ["le rond", round()],
  ])("%s : un sol continu tout le tour, d'un bord à l'autre", (_, pieces) => {
    const set = new PlatformSet([], trackDecks(pieces, BASE, "wood"));
    for (const piece of pieces) {
      for (const point of trackPath(piece)) {
        const angle = (point.dir * Math.PI) / 180;
        const want = FLOOR + point.level * LEVEL_HEIGHT;
        for (const off of [-52, -47, -20, 0, 20, 47, 52]) {
          const floor = set.floor(
            BASE.x + point.x + Math.cos(angle) * off,
            BASE.y + point.y - Math.sin(angle) * off,
            want + 1
          );
          expect(floor).not.toBeNull();
          expect(Math.abs(floor.h - want)).toBeLessThan(1.2);
          // (une rambarde seulement en hauteur)
          expect(floor.rim).toBe(Math.abs(off) > 48 && want - BASE.h > 7);
        }
      }
    }
  });

  it("trouve le dessous et le dessus d'un croisement", () => {
    const set = new PlatformSet([], trackDecks(eight(), BASE, "wood"));
    const [x, y] = [BASE.x, BASE.y];
    expect(set.floor(x, y, FLOOR)?.h).toBeCloseTo(FLOOR, 1);
    expect(set.floor(x, y, FLOOR + LEVEL_HEIGHT)?.h).toBeCloseTo(
      FLOOR + LEVEL_HEIGHT,
      1
    );
    expect(set.over(x, y, FLOOR)).toBeCloseTo(FLOOR + LEVEL_HEIGHT, 1);
  });

  it("pose des piliers sous les ponts, jamais sur la piste du dessous", () => {
    const pieces = eight();
    const [deck] = trackDecks(pieces, BASE, "wood");
    expect(deck.piers.length).toBeGreaterThan(4);
    const set = new PlatformSet([], [deck]);
    for (const pier of deck.piers) {
      expect(pier[2]).toBeGreaterThan(BASE.h + 20);
    }
    for (const piece of pieces) {
      for (const point of trackPath(piece)) {
        const angle = (point.dir * Math.PI) / 180;
        for (let off = -48; off <= 48; off += 12) {
          const x = BASE.x + point.x + Math.cos(angle) * off;
          const y = BASE.y + point.y - Math.sin(angle) * off;
          expect(set.pier(x, y, FLOOR + point.level * LEVEL_HEIGHT)).toBe(
            false
          );
        }
      }
    }
  });

  it("n'a ni pilier ni rambarde au sol", () => {
    const [deck] = trackDecks(ring(), BASE, "wood");
    expect(deck.piers).toEqual([]);
    expect(deck.rails).toEqual([]);
    const [climb] = trackDecks(lay(at(0, 0), [["climb"]]), BASE, "wood");
    expect(climb.rails).toHaveLength(1);
    expect(climb.rails[0][0]).toBeGreaterThan(0);
    expect(climb.rails[0][1]).toBe(climb.line.length - 1);
  });

  it("dessine l'arrivée de la boucle sur sa piste, au sol", () => {
    for (const pieces of [ring(), eight()]) {
      const course = trackRace("a", "A", loopOf(pieces), BASE);
      const finish = finishOf(course);
      const [deck] = trackDecks(pieces, BASE, "road", finish);
      const [x, y, h] = deck.line[deck.finish];
      expect(Math.hypot(x - finish.x, y - finish.y)).toBeLessThan(9);
      expect(h).toBe(finish.h);
      const gate = course.checkpoints.at(-1);
      const middle = {
        x: (gate.a.x + gate.b.x) / 2,
        y: (gate.a.y + gate.b.y) / 2,
      };
      expect(Math.hypot(middle.x - finish.x, middle.y - finish.y)).toBeLessThan(
        9
      );
    }
    expect(trackDecks(ring(), BASE, "road")[0].finish).toBeUndefined();
  });
});
