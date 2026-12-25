import { PlatformSet } from "../hub-platforms";
import { insidePolygon } from "../race/hub-race-data";
import { shoreDistance } from "./plot-shape";
import { eight, ring, round } from "./testing/tracks";
import { loopOf } from "./track";
import { trackDecks } from "./track-decks";
import { trackRace } from "./track-race";

const BASE = { x: 15_360, y: 21_504, h: 20, coast: 0 };

describe.each([
  ["l'ovale", ring()],
  ["le huit", eight()],
  ["le rond", round()],
])("la course de %s", (_, pieces) => {
  const loop = loopOf(pieces);
  const course = trackRace("archipel-1", "Mon île", loop, BASE);
  const set = new PlatformSet([], trackDecks(pieces, BASE, "wood"));

  it("est acceptée par le moteur des courses", () => {
    expect(course).not.toBeNull();
    expect(course.checkpoints.length).toBeGreaterThanOrEqual(3);
    expect(course.racingLine.checkpointIndexes.at(-1)).toBe(0);
    expect(course.fallsToCheckpoint).toBe(true);
    expect(course.heights).toHaveLength(course.racingLine.points.length);
  });

  it("garde la ligne, la grille et les boîtes sur la piste", () => {
    const line = course.racingLine.points;
    for (const [i, { x, y }] of line.entries()) {
      const floor = set.floor(x, y, course.heights[i] + 2);
      expect(floor?.rim).toBe(false);
      expect(Math.abs(floor.h - course.heights[i])).toBeLessThan(2.5);
      const next = line[(i + 1) % line.length];
      expect(Math.hypot(next.x - x, next.y - y)).toBeLessThan(9);
    }
    expect(course.grid).toHaveLength(8);
    for (const { x, y } of course.grid) {
      expect(set.floor(x, y, course.heights.at(-10) + 2)?.rim).toBe(false);
    }
    expect(course.boxes).toHaveLength(16);
    for (const { x, y, level } of course.boxes) {
      expect(set.floor(x, y, level + 2)?.h).toBeCloseTo(level, 0);
    }
  });

  it("part derrière la ligne d'arrivée, dans le sens de la marche", () => {
    const angle = (course.start.direction * Math.PI) / 180;
    const [finish] = course.racingLine.points;
    const ahead =
      (finish.x - course.start.x) * Math.sin(angle) +
      (finish.y - course.start.y) * Math.cos(angle);
    expect(ahead).toBeGreaterThan(30);
    for (const { x, y } of course.grid) {
      const back =
        (x - course.start.x) * Math.sin(angle) +
        (y - course.start.y) * Math.cos(angle);
      expect(back).toBeLessThan(6);
    }
  });

  it("a son dôme en mer, tout autour de l'île", () => {
    for (const { x, y } of course.dome) {
      expect(shoreDistance(0, x - BASE.x, y - BASE.y)).toBeLessThan(-30);
      expect(Math.abs(x - BASE.x)).toBeLessThan(1024);
      expect(Math.abs(y - BASE.y)).toBeLessThan(1024);
    }
    for (const { x, y } of course.racingLine.points) {
      expect(insidePolygon(course.dome, x, y)).toBe(true);
    }
  });
});

describe("le départ et les croisements", () => {
  it("part d'une ligne droite quand il y en a une", () => {
    const course = trackRace("a", "a", loopOf(ring()), BASE);
    expect(course.start.direction % 90).toBeCloseTo(0, 6);
    const xs = course.grid.map((p) => Math.round(Math.abs(p.x - BASE.x)));
    // (deux colonnes nettes, à 22 px de l'axe de la ligne droite)
    expect(new Set(xs)).toEqual(new Set([234, 278]));
  });

  it("note le tronçon qui passe au-dessus", () => {
    expect(trackRace("a", "a", loopOf(ring()), BASE).over).toEqual([]);
    const course = trackRace("a", "a", loopOf(eight()), BASE);
    expect(course.over).toHaveLength(1);
    const [[from, to]] = course.over;
    const middle = course.racingLine.points[(from + to) >> 1];
    expect(Math.hypot(middle.x - BASE.x, middle.y - BASE.y)).toBeLessThan(40);
  });
});
