import { Mesh, Scene } from "three";
import { itemMaterial, starMaterial } from "./item-models";
import { STORM, Storms } from "./item-storm";

const make = () => {
  const scene = new Scene();
  const looks = { cloud: itemMaterial(), ring: starMaterial() };
  return {
    scene,
    storms: new Storms(
      scene,
      () => null,
      () => looks
    ),
  };
};
/** The bolt, the ring of sparks of the storm there */
const partsOf = (scene: Scene) => {
  const [cloud, bolt, ring] = scene.children[0].children;
  return { cloud, bolt, ring };
};

describe("Storms: the lightning", () => {
  it("the cloud gathers, the bolt comes down just before it strikes, then flickers", () => {
    const { scene, storms } = make();
    const key = {};
    storms.gather(key, 1000, 2500);
    storms.update(1800);
    const { cloud, bolt, ring } = partsOf(scene);
    expect(cloud.scale.x).toBeCloseTo(1, 1);
    expect(bolt.visible).toBe(false);
    const core = bolt.children[2] as Mesh;
    const drawn = () => core.geometry.drawRange.count;
    storms.update(2500 - STORM.lead * 0.6);
    expect(bolt.visible).toBe(true);
    const before = drawn();
    storms.update(2500 - STORM.lead * 0.2);
    expect(drawn()).toBeGreaterThan(before);
    expect(ring.visible).toBe(false);
    storms.strike(key, 2500);
    const shown = [0, 60, 170, 230, 360, 430].map((t) => {
      storms.update(2500 + t);
      return bolt.visible;
    });
    expect(shown).toEqual([true, true, false, true, false, true]);
    expect(ring.visible).toBe(true);
    storms.update(2500 + STORM.end);
    expect(storms.count).toBe(0);
    expect(scene.children).toHaveLength(0);
  });

  it("its prey gone: no bolt; used again by the next one", () => {
    const { scene, storms } = make();
    const first = {};
    const root = storms.gather(first, 0, 1500);
    storms.drop(first);
    expect(scene.children).toHaveLength(0);
    expect(storms.gather({}, 2000, 3500)).toBe(root);
  });

  it("its bolts reach the ground from the cloud", () => {
    const { scene, storms } = make();
    storms.gather({}, 0, 0);
    storms.update(20);
    const core = partsOf(scene).bolt.children[2] as Mesh;
    core.geometry.computeBoundingBox();
    const { min, max } = core.geometry.boundingBox;
    expect(min.z).toBeLessThan(0.3);
    expect(max.z).toBeGreaterThan(STORM.height - 1);
  });
});
