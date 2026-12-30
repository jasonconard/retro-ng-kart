import { InstancedMesh, Matrix4, Scene, Vector3 } from "three";
import { MOST, Sparks } from "./sparks";

describe("les éclats d'un choc", () => {
  const places = (mesh: InstancedMesh) => {
    const matrix = new Matrix4();
    const out: Vector3[] = [];
    for (let k = 0; k < MOST; k++) {
      mesh.getMatrixAt(k, matrix);
      if (matrix.getMaxScaleOnAxis() > 0) {
        out.push(new Vector3().setFromMatrixPosition(matrix));
      }
    }
    return out;
  };

  it("un petit choc : des étincelles ; un gros : bien plus, et de la tôle qui reste au sol", () => {
    const scene = new Scene();
    const sparks = new Sparks(scene);
    sparks.burst(0, 10, 20, 5, 0.3, 1, 0);
    sparks.render(30);
    const small = places(sparks.mesh).length;
    expect(small).toBeGreaterThan(4);
    sparks.render(600);
    expect(sparks.mesh.visible).toBe(false);
    sparks.burst(1000, 10, 20, 5, 1, 1, 0);
    sparks.render(1030);
    expect(places(sparks.mesh).length).toBeGreaterThan(small * 1.8);
    sparks.render(2100);
    const plates = places(sparks.mesh);
    expect(plates.length).toBeGreaterThan(2);
    for (const { x, y, z } of plates) {
      expect(z).toBeCloseTo(5.4, 1);
      expect(Math.hypot(x - 10, y - 20)).toBeLessThan(60);
    }
    sparks.render(5000);
    expect(sparks.mesh.visible).toBe(false);
    sparks.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it("beaucoup de chocs à la fois : jamais plus que la réserve, une pause ne les efface pas", () => {
    const sparks = new Sparks(new Scene());
    for (let k = 0; k < 30; k++) {
      sparks.burst(0, k, 0, 0, 1.6, 0, 1);
    }
    sparks.shift(10_000);
    sparks.render(10_050);
    const seen = places(sparks.mesh);
    expect(seen).toHaveLength(MOST);
    expect(seen.every(({ x, y, z }) => Number.isFinite(x + y + z))).toBe(true);
    sparks.dispose();
  });
});
