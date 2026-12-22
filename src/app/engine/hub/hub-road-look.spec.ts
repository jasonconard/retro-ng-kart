import {
  CURB_WIDTH,
  earthColor,
  earthy,
  farRoadColor,
  lookAt,
  roadOffsets,
  roadProfile,
  rutAt,
} from "./hub-road-look";

describe("le revêtement des routes", () => {
  it("se lit entre ses repères, en fondu", () => {
    const marks: [number, number][] = [
      [0, 1],
      [100, 1],
      [300, 3],
      [500, 3],
    ];
    expect(lookAt(marks, -5)).toBe(1);
    expect(lookAt(marks, 60)).toBe(1);
    expect(lookAt(marks, 200)).toBeCloseTo(2);
    expect(lookAt(marks, 900)).toBe(3);
    expect(lookAt([[0, 2]], 40)).toBe(2);
  });

  it("creuse des ornières dans la terre, borde l'asphalte, laisse une piste plate", () => {
    expect(roadProfile(rutAt(26), 26, 1)).toBeLessThan(-0.3);
    expect(roadProfile(0, 26, 1)).toBeGreaterThan(0.2);
    expect(roadProfile(26, 26, 1)).toBeLessThan(0);
    expect(roadProfile(26 - CURB_WIDTH / 2, 26, 3)).toBeGreaterThan(0.5);
    expect(roadProfile(rutAt(26), 26, 3)).toBeCloseTo(0);
    for (const offset of roadOffsets(26)) {
      expect(roadProfile(offset, 26, 0)).toBe(0);
    }
    expect(earthy(1)).toBe(1);
    expect(earthy(2)).toBe(0);
    expect(earthy(0)).toBe(0);
  });

  it("ses points vont d'un bord à l'autre, symétriques, l'axe au milieu", () => {
    for (const half of [5, 9, 13, 26]) {
      const offsets = roadOffsets(half);
      expect(offsets.length % 2).toBe(1);
      expect(offsets[(offsets.length - 1) / 2]).toBe(0);
      offsets.forEach((offset, k) => {
        expect(offsets[offsets.length - 1 - k]).toBeCloseTo(-offset);
        if (k > 0) {
          expect(offset).toBeGreaterThan(offsets[k - 1]);
        }
      });
      expect(offsets[0]).toBe(-half);
    }
  });

  it("de loin, la terre du biome puis l'asphalte", () => {
    const sand = earthColor("desert");
    expect(farRoadColor(1, sand)).toEqual(sand);
    expect(farRoadColor(3, sand)[0]).toBeLessThan(80);
    expect(earthColor("inconnu")).toEqual(earthColor(undefined));
  });
});
