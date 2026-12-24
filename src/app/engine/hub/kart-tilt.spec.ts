import {
  TILT_MAX,
  easeTilt,
  flightPitch,
  groundTilt,
  type TiltGround,
} from "./kart-tilt";

/** Un sol donné par sa hauteur */
const land = (height: (x: number, y: number) => number): TiltGround => ({
  heightToward: (_x, _y, _h, tx, ty) => height(tx, ty),
});
/** Une pente de 30 % qui monte vers le sud (y) */
const hill = land((_x, y) => y * 0.3);

describe("kart-tilt : le kart penché avec le sol", () => {
  it("reste à plat sur le plat", () => {
    const flat = groundTilt(
      land(() => 5),
      0,
      0,
      5,
      37
    );
    expect(flat.pitch).toBeCloseTo(0);
    expect(flat.roll).toBeCloseTo(0);
  });

  it("lève le nez en montée, le baisse en descente", () => {
    expect(groundTilt(hill, 0, 0, 0, 0).pitch).toBeCloseTo(Math.atan(0.3));
    expect(groundTilt(hill, 0, 0, 0, 180).pitch).toBeCloseTo(-Math.atan(0.3));
  });

  it("se couche dans un dévers, le côté du haut levé", () => {
    // (vers l'est, la montée est à sa droite)
    const across = groundTilt(hill, 0, 0, 0, 90);
    expect(across.pitch).toBeCloseTo(0);
    expect(across.roll).toBeCloseTo(-Math.atan(0.3));
    expect(groundTilt(hill, 0, 0, 0, 270).roll).toBeCloseTo(Math.atan(0.3));
  });

  it("ne se cabre pas contre un mur, ni au-dessus d'un vide", () => {
    const wall = land((_x, y) => (y > 4 ? 60 : 0));
    expect(groundTilt(wall, 0, 0, 0, 0).pitch).toBeCloseTo(0);
    const steep = land((_x, y) => y * 1.2);
    expect(groundTilt(steep, 0, 0, 0, 0).pitch).toBeLessThanOrEqual(TILT_MAX);
  });

  it("en l'air, son nez suit son vol, sans excès", () => {
    expect(flightPitch(1, 3)).toBeGreaterThan(0);
    expect(flightPitch(-1, 3)).toBeLessThan(0);
    expect(Math.abs(flightPitch(-50, 0))).toBeLessThan(0.4);
  });

  it("y va en douceur, et revient à plat", () => {
    const shown = { pitch: 0, roll: 0 };
    easeTilt(shown, { pitch: 0.4, roll: 0.2 }, 16);
    expect(shown.pitch).toBeGreaterThan(0);
    expect(shown.pitch).toBeLessThan(0.1);
    easeTilt(shown, null, 5000);
    expect(shown.pitch).toBeCloseTo(0);
  });
});
