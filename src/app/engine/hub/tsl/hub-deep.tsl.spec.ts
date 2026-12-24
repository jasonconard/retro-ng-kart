import { BufferAttribute, BufferGeometry } from "three";
import { deepUniforms } from "../deep/deep-uniforms";
import { HUB_NODE_MATERIALS } from "./hub-materials.tsl";
import { overBudget } from "./tsl-budget";
import { compileMaterial } from "./tsl-test-kit";

function witness(names: Record<string, number>): BufferGeometry {
  const geometry = new BufferGeometry();
  for (const [name, size] of Object.entries(names)) {
    geometry.setAttribute(
      name,
      new BufferAttribute(new Float32Array(size * 3), size)
    );
  }
  return geometry;
}

const SHAPES = {
  ground: { position: 3, deepNormal: 4, deepColor: 4 },
  sea: { position: 3 },
  swim: {
    position: 3,
    deepColor: 4,
    deepHome: 4,
    deepSwim: 4,
    deepShift: 3,
  },
  light: { position: 3, deepColor: 4, deepHome: 4, deepSwim: 4 },
} as const;

describe("les matières du grand fond (TSL)", () => {
  for (const id of ["ground", "sea", "swim", "light"] as const) {
    for (const backend of ["glsl", "wgsl"] as const) {
      it(`${id} se construit en ${backend}, sans texture`, () => {
        const material = HUB_NODE_MATERIALS.deep[id](deepUniforms());
        const built = compileMaterial(material, witness(SHAPES[id]), backend);
        expect(built.fragment).toContain("uDeepTime");
        expect(built.budget.textures).toBe(0);
        expect(overBudget(built.budget)).toEqual([]);
      });
    }
  }
});
