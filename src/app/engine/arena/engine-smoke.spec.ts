import { Color, Matrix4, Scene, Vector3 } from "three";
import { EngineSmoke, MOST, SMOKE } from "./engine-smoke";

const far = { x: 500, y: 0, z: 20 };

describe("la fumée des moteurs", () => {
  it("huit karts qui vont lâcher tiennent dans la réserve", () => {
    const each = (SMOKE[3].life * 1.15) / SMOKE[3].every;
    expect(each * 8).toBeLessThan(MOST);
  });

  it("blanche, grise, noire ; elle monte, puis s'en va", () => {
    const scene = new Scene();
    const smoke = new EngineSmoke(scene);
    const light = ([1, 2, 3] as const).map((state, k) => {
      smoke.puff(0, state, 10, 20, 4, 0.05, 0);
      const color = new Color();
      smoke.mesh.getColorAt(k, color);
      return color.r;
    });
    expect(light[0]).toBeGreaterThan(light[1] * 2);
    expect(light[1]).toBeGreaterThan(light[2] * 2);
    const at = (now: number) => {
      const matrix = new Matrix4();
      smoke.render(now, far);
      smoke.mesh.getMatrixAt(2, matrix);
      return new Vector3().setFromMatrixPosition(matrix);
    };
    const [soon, later] = [at(100), at(600)];
    expect(later.z).toBeGreaterThan(soon.z + 5);
    expect(later.x).toBeGreaterThan(soon.x + 5);
    smoke.render(1500, far);
    expect(smoke.mesh.visible).toBe(false);
    smoke.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it("tout près de la caméra, elle s'efface", () => {
    const smoke = new EngineSmoke(new Scene());
    smoke.puff(0, 3, 10, 20, 4, 0, 0);
    const size = (eye: { x: number; y: number; z: number }) => {
      const matrix = new Matrix4();
      smoke.render(300, eye);
      smoke.mesh.getMatrixAt(0, matrix);
      return matrix.getMaxScaleOnAxis();
    };
    expect(size(far)).toBeGreaterThan(1);
    expect(size({ x: 10, y: 21, z: 8 })).toBe(0);
    smoke.dispose();
  });
});
