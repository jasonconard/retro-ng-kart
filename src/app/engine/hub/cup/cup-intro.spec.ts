import { Vector3 } from "three";
import { INTRO_CUT, INTRO_TIME, alongLine, introShot } from "./cup-intro";

const LINE = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 100 },
];

describe("le plan de caméra d'une course de coupe", () => {
  it("suit la ligne, et sa boucle", () => {
    const out = { x: 0, y: 0 };
    expect(alongLine(LINE, 50, out)).toEqual({ x: 50, y: 0 });
    expect(alongLine(LINE, 150, out)).toEqual({ x: 100, y: 50 });
    expect(alongLine(LINE, 350, out)).toEqual({ x: 0, y: 50 });
    expect(alongLine(LINE, 9999, out)).toEqual({ x: 0, y: 0 });
  });

  it("se rapproche de la grille, jamais sous le sol, et finit près du kart", () => {
    const kart = { x: 0, y: 0, z: 10, heading: 0 };
    const at = new Vector3();
    const aim = new Vector3();
    let last = Infinity;
    for (let ms = 0; ms <= INTRO_TIME; ms += 100) {
      introShot(ms, kart, LINE, () => 30, at, aim);
      expect(at.z).toBeGreaterThanOrEqual(35);
      if (ms < INTRO_CUT) {
        expect(at.z).toBeLessThanOrEqual(last);
        last = at.z;
      }
    }
    expect(Math.hypot(at.x, at.y)).toBeLessThan(15);
    introShot(0, kart, LINE, () => Infinity, at, aim);
    expect(Number.isFinite(at.z)).toBe(true);
  });
});
