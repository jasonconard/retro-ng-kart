import { bendOnRibbon, prepareRibbon } from "../../world/antigravity";
import { onBoostPad } from "../hub-boost";
import { PlatformSet } from "../hub-platforms";
import {
  CATALOG,
  LOOP,
  Piece,
  TRACK_HALF,
  WALL,
  isSpecial,
  variantsOf,
} from "./pieces";
import { at, backwards, lay, loops, trapped, walls } from "./testing/tracks";
import { loopOf, placeFault } from "./track";
import { trackDecks } from "./track-decks";
import { middleOf, ribbonOf, trackExtras, trackFeatures } from "./track-extras";
import { trackRace } from "./track-race";

const BASE = { x: 15_360, y: 21_504, h: 20, coast: 0 };

const one = (...parts: Parameters<typeof lay>[1]): Piece =>
  lay(at(0, 0, 45, 1), parts)[0];

describe("les pièces spéciales", () => {
  it.each(
    CATALOG.filter(({ family }) => family === "speed" || family === "trap").map(
      ({ kind }) => kind
    )
  )("laisse passer à côté de %s : jamais plus de la moitié", (kind) => {
    for (const variant of variantsOf(kind)) {
      const { pads, traps } = trackExtras([one([kind, variant])], BASE);
      for (const pad of pads) {
        const across = Array.from({ length: 97 }, (_, k) => k - TRACK_HALF);
        const piece = one([kind, variant]);
        const taken = across.filter((off) => {
          const { x, y } = middleOf(piece, BASE, off);
          return onBoostPad(pad, x, y);
        });
        expect(taken.length).toBeGreaterThan(20);
        expect(taken.length).toBeLessThanOrEqual(TRACK_HALF);
      }
      for (const trap of traps) {
        const wide =
          trap.type === "arc"
            ? trap.radius * 2
            : (trap as { width: number }).width;
        expect(wide).toBeLessThanOrEqual(TRACK_HALF);
      }
    }
  });

  it("pose les plaques et les pièges à la hauteur de la piste", () => {
    const pieces = trapped();
    const set = new PlatformSet([], trackDecks(pieces, BASE, "wood"));
    const { traps } = trackExtras(pieces, BASE);
    expect(traps).toHaveLength(6);
    for (const trap of traps) {
      const { x, y, level } = trap as { x: number; y: number; level: number };
      expect(set.floor(x, y, level + 2)?.h).toBeCloseTo(level, 1);
    }
    // (un pont en porte trois)
    expect(
      new Set(traps.map((trap) => (trap as { level: number }).level)).size
    ).toBe(2);
    const { pads } = trackExtras(walls(), BASE);
    expect(pads).toHaveLength(2);
    for (const [x, y, , back, front] of pads) {
      expect(set && back).toBe(front);
      expect(back).toBeCloseTo(BASE.h + 3, 6);
      expect(Math.hypot(x - BASE.x, y - BASE.y)).toBeLessThan(900);
    }
  });

  it("enroule un looping jusqu'en haut, puis revient à la piste", () => {
    const piece = one(["loop"]);
    const ribbon = prepareRibbon(ribbonOf(piece, BASE));
    const tops: number[] = [];
    for (const [x, y, z] of ribbon.ribbon.points) {
      const spot = [x, -y, z];
      bendOnRibbon(ribbon, spot);
      tops.push(spot[2] - z);
    }
    expect(Math.max(...tops)).toBeGreaterThan(LOOP.radius * 1.9);
    expect(Math.min(...tops)).toBeGreaterThan(-1);
    expect(tops[0]).toBeCloseTo(0, 1);
    expect(tops.at(-1)).toBeCloseTo(0, 1);
  });

  it("relève le dehors d'une paroi, son bord bas au ras de la piste", () => {
    for (const side of [1, -1] as const) {
      const piece = one(["wall", { side }]);
      const ribbon = prepareRibbon(ribbonOf(piece, BASE));
      const middle = middleOf(piece, BASE);
      const height = (off: number) => {
        const { x, y } = middleOf(piece, BASE, off);
        const spot = [x, -y, middle.h];
        bendOnRibbon(ribbon, spot);
        return spot[2] - middle.h;
      };
      const steep = Math.sin((WALL.angle * Math.PI) / 180);
      expect(height(-side * TRACK_HALF)).toBeGreaterThan(
        2 * TRACK_HALF * steep * 0.95
      );
      expect(height(side * TRACK_HALF)).toBeGreaterThan(-0.5);
      expect(height(side * TRACK_HALF)).toBeLessThan(12);
    }
  });

  it("garde la place d'un looping et d'une paroi au-dessus d'eux", () => {
    for (const [kind, level, fault] of [
      ["loop", 4, "overlap"],
      ["wall", 1, "overlap"],
      ["wall", 3, null],
      ["press", 1, "overlap"],
      ["press", 2, null],
      ["straight", 1, null],
    ] as const) {
      const [under] = lay(at(0, 0), [[kind]]);
      const middle = middleOf(under, { x: 0, y: 0, h: 0, coast: 0 });
      const across = {
        ...lay(at(middle.x, middle.y, middle.dir + 90, level), [["short"]])[0],
        id: 9,
      };
      expect(placeFault([under], across, 0), `${kind} ${level}`).toBe(fault);
    }
  });

  it("donne la même course quand ses pièces sont prises à l'envers", () => {
    for (const pieces of [loops(), walls(), trapped()]) {
      const [there, back] = [pieces, backwards(pieces)].map((track) =>
        trackRace("a", "a", loopOf(track), BASE)
      );
      expect(back.racingLine.points).toHaveLength(
        there.racingLine.points.length
      );
      for (const [i, point] of there.racingLine.points.entries()) {
        expect(back.racingLine.points[i].x).toBeCloseTo(point.x, 3);
        expect(back.racingLine.points[i].y).toBeCloseTo(point.y, 3);
        expect(back.heights[i]).toBeCloseTo(there.heights[i], 3);
      }
    }
  });

  it("fait passer les adversaires sur les plaques, à côté des pièges", () => {
    const near = (pieces: Piece[], spots: { x: number; y: number }[]) => {
      const { points } = trackRace("a", "a", loopOf(pieces), BASE).racingLine;
      return spots.map(({ x, y }) =>
        Math.min(...points.map((p) => Math.hypot(p.x - x, p.y - y)))
      );
    };
    const { pads } = trackExtras(walls(), BASE);
    for (const far of near(
      walls(),
      pads.map(([x, y]) => ({ x, y }))
    )) {
      expect(far).toBeLessThan(9);
    }
    const { traps } = trackExtras(trapped(), BASE);
    for (const far of near(trapped(), traps as { x: number; y: number }[])) {
      expect(far).toBeGreaterThan(38);
    }
  });

  it("part d'une pièce simple quand il y en a une", () => {
    const pieces = trapped();
    const course = trackRace("a", "a", loopOf(pieces), BASE);
    const { x, y } = course.start;
    for (const piece of pieces.filter(({ kind }) => isSpecial(kind))) {
      const middle = middleOf(piece, BASE);
      expect(Math.hypot(middle.x - x, middle.y - y)).toBeGreaterThan(100);
    }
  });

  it("n'a rien à faire vivre sans pièce spéciale", () => {
    const pieces = lay(at(0, 0), [["straight"], ["turn"]]);
    expect(trackFeatures(trackExtras(pieces, BASE), BASE)).toBeNull();
    const features = trackFeatures(trackExtras(loops(), BASE), BASE);
    expect(features.antiGravity).toHaveLength(2);
    expect(features.traps).toHaveLength(0);
  });
});
