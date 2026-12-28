import { CRATE, CRATE_STYLES, crateFor, crateGeometry } from "./item-crates";

describe("les caisses à objet", () => {
  it.each(CRATE_STYLES)(
    "%s : à la taille commune, légère, bien finie",
    (style) => {
      const geometry = crateGeometry(style);
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      for (const axis of ["x", "y", "z"] as const) {
        const size = max[axis] - min[axis];
        expect(size, axis).toBeGreaterThan(CRATE * 0.75);
        expect(size, axis).toBeLessThan(CRATE * 1.25);
        expect(Math.abs(max[axis] + min[axis]), axis).toBeLessThan(1.6);
      }
      const position = geometry.getAttribute("position");
      expect(position.count / 3).toBeLessThan(700);
      expect([...position.array].every((v) => Number.isFinite(v))).toBe(true);
    }
  );

  it("chaque circuit a la sienne, un inconnu le colis", () => {
    expect(crateFor("lava-works")).toBe("minerai");
    expect(crateFor("gala")).toBe("cadeau");
    expect(crateFor("ninja-maze")).toBe("lanterne");
    expect(crateFor("nulle-part")).toBe("colis");
    expect(crateFor(null)).toBe("colis");
  });
});
