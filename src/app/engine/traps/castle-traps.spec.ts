import { EqualStencilFunc, Material, Vector3 } from "three";
import { solidFloorPit } from "./castle-traps";

describe("castle traps: a trapdoor's pit on a solid floor", () => {
  const { lid, pit } = solidFloorPit(30, 24, 3);
  const lidMaterial = lid.material as Material;
  const pitMaterial = pit.material as Material;
  const position = pit.geometry.getAttribute("position");
  const corner = (i: number) =>
    new Vector3(position.getX(i), position.getY(i), position.getZ(i));

  it("marks its opening, then draws its inside there only", () => {
    expect(lidMaterial.colorWrite).toBe(false);
    expect(lidMaterial.stencilRef).toBe(3);
    expect(pitMaterial.stencilRef).toBe(3);
    expect(pitMaterial.stencilFunc).toBe(EqualStencilFunc);
    expect(pit.renderOrder).toBeGreaterThan(lid.renderOrder);
  });

  it("has its bottom and four walls facing into it", () => {
    // (5 quads of 2 triangles)
    expect(position.count).toBe(30);
    let bottom = 0;
    for (let i = 0; i < position.count; i += 3) {
      const a = corner(i);
      const b = corner(i + 1);
      const c = corner(i + 2);
      const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      const middle = a.clone().add(b).add(c).divideScalar(3);
      // (the pit's middle, half way down)
      const inward = new Vector3(0, 0, -9).sub(middle);
      expect(normal.dot(inward)).toBeGreaterThan(0);
      if (normal.z > 0.99) {
        bottom++;
      }
    }
    expect(bottom).toBe(2);
  });
});
