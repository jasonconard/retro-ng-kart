import { BufferAttribute, BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import { withoutSmallPieces } from "./hub-far-pieces";
import { LAMP } from "./hub-light";
import { hasFarModel, farModelFrom, propModel } from "./hub-props";

/** A model of triangles, each `[x, y, z]` ×3, colored `red` each */
function model(triangles: number[][][], red = 0.5): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(triangles.flat(2)), 3)
  );
  geometry.setAttribute(
    "color",
    new BufferAttribute(
      new Float32Array(triangles.length * 3 * 3).map((_, i) =>
        i % 3 === 0 ? red : 0.5
      ),
      3
    )
  );
  return geometry;
}

/** Two triangles sharing an edge, `size` wide, from `x` */
const quad = (x: number, size: number) => [
  [
    [x, 0, 0],
    [x + size, 0, 0],
    [x + size, size, 0],
  ],
  [
    [x, 0, 0],
    [x + size, size, 0],
    [x, size, 0],
  ],
];

describe("withoutSmallPieces", () => {
  it("leaves out the pieces fitting in the size, keeps the others whole", () => {
    const geometry = model([...quad(0, 10), ...quad(20, 1)]);
    const lighter = withoutSmallPieces(geometry, 3);
    expect(lighter.getAttribute("position").count).toBe(6);
    expect(lighter.getAttribute("position").getX(1)).toBe(10);
    expect(lighter.getAttribute("color").count).toBe(6);
  });

  it("keeps a small piece glowing at night", () => {
    const geometry = model([...quad(0, 10), ...quad(20, 1)], LAMP + 0.5);
    expect(withoutSmallPieces(geometry, 3).getAttribute("position").count).toBe(
      12
    );
  });

  it("gives the model back when all of it is small", () => {
    const geometry = model(quad(0, 1));
    expect(withoutSmallPieces(geometry, 3)).toBe(geometry);
  });
});

describe("the lighter profiles' poorer models", () => {
  it("are made for the heavy props only on the lighter profiles", () => {
    expect(hasFarModel("streetprop")).toBe(false);
    expect(hasFarModel("streetprop", true)).toBe(true);
    expect(farModelFrom("streetprop")).toBe(0);
    expect(farModelFrom("streetprop", true)).toBeGreaterThan(0);
    expect(propModel("streetprop", true)).toBeNull();
    const full = propModel("streetprop") as BufferGeometry;
    const poor = propModel(
      "streetprop",
      true,
      undefined,
      true
    ) as BufferGeometry;
    expect(poor.getAttribute("position").count).toBeLessThan(
      full.getAttribute("position").count
    );
    expect(Object.keys(poor.attributes).sort()).toEqual(
      Object.keys(full.attributes).sort()
    );
  });
});
