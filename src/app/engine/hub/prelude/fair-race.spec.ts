import { START_LANE } from "./fair-catalog";
import {
  FAIR_LAP,
  FAIR_PADS,
  FAIR_RACE,
  FAIR_RULES,
  FAIR_TREATS,
  fairCourse,
} from "./fair-race";
import { WAYS } from "../kermesse/kermesse-ground.data";

const HALF = WAYS.at(-1)!.half;
const off = (x: number, y: number) => {
  let least = Infinity;
  for (let k = 1; k < FAIR_LAP.length; k++) {
    const [[ax, ay], [bx, by]] = [FAIR_LAP[k - 1], FAIR_LAP[k]];
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.max(
      0,
      Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))
    );
    least = Math.min(least, Math.hypot(x - ax - dx * t, y - ay - dy * t));
  }
  return least;
};

describe("la Course des Voisins", () => {
  const course = fairCourse();

  it("a sa place sur la grille pour chacun, derrière la ligne, sur la piste", () => {
    expect(course.id).toBe(FAIR_RACE);
    expect(course.grid.length).toBe(FAIR_RULES.opponents + 1);
    for (const { x, y } of course.grid) {
      expect(off(x, y)).toBeLessThan(HALF - 8);
    }
    for (const [i, a] of course.grid.entries()) {
      for (const b of course.grid.slice(i + 1)) {
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(13);
      }
    }
  });

  it("pose planches et pièces sur la piste, les planches sur un seul bord", () => {
    for (const [x, y] of FAIR_PADS) {
      const from = off(x, y);
      expect(from).toBeGreaterThan(6);
      expect(from).toBeLessThan(HALF - 6);
    }
    for (const [x, y] of FAIR_TREATS.coins) {
      expect(off(x, y)).toBeLessThan(HALF - 4);
    }
  });

  it("laisse la piste des Feux à part", () => {
    for (let k = 0; k <= START_LANE.length; k += 40) {
      expect(off(START_LANE.x + k, START_LANE.y)).toBeGreaterThan(HALF);
    }
  });
});
