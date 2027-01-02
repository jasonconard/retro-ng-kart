import { Mesh, Quaternion, Scene, Sprite, Vector3 } from "three";
import { AuraKind, AuraPose, Auras } from "./item-auras";

const KINDS: AuraKind[] = ["shield", "elek", "comet", "rainbow"];
const pose = (x = 0, y = 0): AuraPose => ({
  position: new Vector3(x, y, 0),
  quaternion: new Quaternion(),
  size: 1,
});

describe("Auras: what surrounds the karts", () => {
  it("each kind shows, then goes with its object", () => {
    for (const kind of KINDS) {
      const scene = new Scene();
      const auras = new Auras(scene, () => null);
      const kart = {};
      auras.show(kart, kind, 1000, pose());
      auras.end();
      expect(auras.of(kart)).toBe(kind);
      expect(scene.children.length).toBe(1);
      auras.end();
      expect(auras.of(kart)).toBeNull();
      expect(scene.children.length).toBe(0);
    }
  });

  it("is used again by the next kart: nothing made as the race goes", () => {
    const scene = new Scene();
    const auras = new Auras(scene, () => null);
    auras.show({}, "elek", 0, pose());
    const first = scene.children[0];
    auras.end();
    auras.end();
    auras.show({}, "elek", 500, pose());
    expect(scene.children[0]).toBe(first);
  });

  it("changes with the kart's object", () => {
    const scene = new Scene();
    const auras = new Auras(scene, () => null);
    const kart = {};
    auras.show(kart, "shield", 0, pose());
    auras.show(kart, "comet", 16, pose());
    auras.end();
    expect(auras.of(kart)).toBe("comet");
    expect(scene.children.length).toBe(1);
  });

  it("the bubble is between the kart and the camera, as wide from there", () => {
    const scene = new Scene();
    const eye = { x: 0, y: 3.3, z: 14 };
    const auras = new Auras(scene, () => eye);
    auras.show({}, "shield", 0, pose());
    const bubble = scene.children[0].children.find(
      (one) => one instanceof Sprite
    ) as Sprite;
    expect(bubble.position.z).toBeCloseTo(5);
    expect(bubble.scale.x).toBeCloseTo((11.4 * 9) / 14);
  });

  /** The ribbon's points, all finite; how far its end is from the kart */
  const ribbon = (scene: Scene) => {
    const mesh = scene.children[0].children.find(
      (one) => one instanceof Mesh
    ) as Mesh;
    return [...(mesh.geometry.getAttribute("position").array as Float32Array)];
  };

  it("the ribbon lies on the way the kart came, round a bend", () => {
    const scene = new Scene();
    const auras = new Auras(scene, () => null);
    const kart = {};
    for (let i = 0; i < 20; i++) {
      // (along x, then along y)
      auras.show(
        kart,
        "rainbow",
        i * 16,
        i < 10 ? pose(i * 2, 0) : pose(20, (i - 10) * 2)
      );
    }
    const points = ribbon(scene);
    expect(points.every(Number.isFinite)).toBe(true);
    const xs = points.filter((_, i) => i % 3 === 0);
    expect(Math.min(...xs)).toBeLessThan(17);
    expect(Math.max(...xs)).toBeLessThan(25);
  });

  it("the ribbon does not stretch over a leap (a kart put back elsewhere)", () => {
    const scene = new Scene();
    const auras = new Auras(scene, () => null);
    const kart = {};
    for (let i = 0; i < 12; i++) {
      auras.show(kart, "rainbow", i * 16, pose(i * 2));
    }
    auras.show(kart, "rainbow", 300, pose(500));
    const xs = ribbon(scene).filter((_, i) => i % 3 === 0);
    expect(Math.min(...xs)).toBeGreaterThan(490);
  });
});
