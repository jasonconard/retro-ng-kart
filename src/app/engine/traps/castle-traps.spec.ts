import {
  AdditiveBlending,
  Color,
  EqualStencilFunc,
  Material,
  Mesh,
  MeshBasicMaterial,
  Scene,
  Vector3,
} from "three";
import { FlameTrap } from "./castle-trap";
import { solidFloorPit } from "./castle-traps";
import { TrapHost, Traps } from "./traps";

describe("traps lit by the island's hour (setLight)", () => {
  const host: TrapHost = {
    heightAt: () => 0,
    isWall: () => false,
    hit: () => false,
    hopHeight: () => 0,
    active: () => true,
    sound: () => undefined,
  };
  const lantern: FlameTrap = {
    type: "flame",
    x: 100,
    y: 100,
    to: [160, 100],
    period: 3000,
    on: 800,
  };

  function materials(scene: Scene): MeshBasicMaterial[] {
    const out: MeshBasicMaterial[] = [];
    scene.traverse((object) => {
      if (object instanceof Mesh) {
        out.push(object.material as MeshBasicMaterial);
      }
    });
    return out;
  }

  it("dims the stone at night, the firebox left glowing, back by day", () => {
    const scene = new Scene();
    const traps = new Traps(scene, [lantern], host);
    traps.render(0, 0, []);
    const before = materials(scene).map((m) => m.color.clone());
    traps.setLight(new Color(0.25, 0.3, 0.5));
    const all = materials(scene);
    const lit = all.filter(
      (m) => !m.userData["glow"] && m.blending !== AdditiveBlending
    );
    expect(lit.length).toBeGreaterThan(0);
    for (const m of lit) {
      const was = before[all.indexOf(m)];
      expect(m.color.r).toBeCloseTo(was.r * 0.25, 6);
      expect(m.color.b).toBeCloseTo(was.b * 0.5, 6);
    }
    const fire = all.find((m) => m.userData["glow"])!;
    expect(fire.color.r).toBeGreaterThan(0.5);
    traps.setLight(new Color(1, 1, 1));
    for (const m of lit) {
      expect(m.color.equals(before[all.indexOf(m)])).toBe(true);
    }
    traps.dispose();
    expect(scene.children.length).toBe(0);
  });
});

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
