import { type BufferGeometry, Vector3 } from "three";
import { LID, lidFaces } from "./chest-lid";
import { chestGeometry } from "./deep/deep-view";
import { chestBox, chestLid } from "./islets/islet-models";

describe("Le couvercle des coffres", () => {
  const mid = new Vector3(-LID.deep / 2, 0, 1.6);

  it("est creux : rien dans son bombé, ouvert dessous", () => {
    const inside = lidFaces().filter(({ part }) => part === "inside");
    expect(inside.length).toBeGreaterThan(8);
    for (const { p } of lidFaces()) {
      const at = new Vector3();
      for (const one of p) {
        at.add(new Vector3(...one).divideScalar(4));
      }
      // (aucune face ne bouche le milieu, vu de dessous)
      const over =
        Math.abs(at.x - mid.x) < 3.4 &&
        Math.abs(at.y) < LID.wide / 2 - LID.thick - 0.1;
      expect(over && at.z < 3.6, `${at.toArray()}`).toBe(false);
    }
  });

  it("tourne ses faces du bon côté : le bois vers le dehors, le creux vers le dedans", () => {
    for (const { part, p } of lidFaces()) {
      if (part === "rim" || part === "gold") {
        continue;
      }
      const [a, b, c] = p.map((one) => new Vector3(...one));
      const normal = b.clone().sub(a).cross(c.clone().sub(a));
      if (normal.length() < 1e-6) {
        continue;
      }
      const out = normal.dot(a.clone().add(c).multiplyScalar(0.5).sub(mid));
      expect(out > 0, `${part} ${JSON.stringify(p)}`).toBe(part !== "inside");
    }
  });

  it("ferme le bac au ras, et reste léger", () => {
    const box = (g: BufferGeometry) => {
      g.computeBoundingBox();
      return g.boundingBox!;
    };
    const [bac, lid] = [box(chestBox()), box(chestLid())];
    // (posé en 6.5, 0, 8 : hub/…-view.ts)
    expect(lid.min.x + 6.5).toBeCloseTo(-7.4, 1);
    expect(lid.max.x + 6.5).toBeLessThan(bac.max.x + 0.1);
    expect(lid.max.y).toBeCloseTo(9, 1);
    const tris = [chestBox(), chestLid(), chestGeometry(true)].map(
      (g) => (g.index?.count ?? g.getAttribute("position").count) / 3
    );
    expect(Math.max(...tris)).toBeLessThan(360);
    // (celui du fond marin s'ouvre vers l'arrière, au-dessus de son bac)
    expect(box(chestGeometry(true)).max.z).toBeGreaterThan(
      box(chestGeometry(false)).max.z + 2
    );
  });
});
