import { Mesh, Quaternion, Scene, SpriteMaterial, Vector3 } from "three";
import { AuraPose } from "./item-auras";
import { LASSO, Lassos } from "./item-lasso";
import { itemMaterial, starMaterial } from "./item-models";

const pose: AuraPose = {
  position: new Vector3(),
  quaternion: new Quaternion(),
  size: 1,
};
const make = () => {
  const scene = new Scene();
  const looks = { claw: itemMaterial(), rope: starMaterial() };
  return { scene, lassos: new Lassos(scene, () => looks) };
};

describe("Lassos: the snatch's grapple", () => {
  it("turns wider and wider to its prey, catches it once, comes back, then goes", () => {
    const { scene, lassos } = make();
    const kart = {};
    const prey = new Vector3(30, 0, -20);
    lassos.throw(kart, {}, new SpriteMaterial(), 1000);
    const far: number[] = [];
    let catches = 0;
    for (let t = 0; t < LASSO.spin + LASSO.back; t += 10) {
      const step = lassos.show(kart, 1000 + t, pose, prey);
      far.push(Math.hypot(step.spot.x, step.spot.z));
      catches += step.catches ? 1 : 0;
    }
    expect(catches).toBe(1);
    expect(far[0]).toBeLessThan(10);
    expect(Math.max(...far)).toBeCloseTo(prey.length(), 0);
    expect(far.at(-1)).toBeLessThan(5);
    expect(lassos.show(kart, 1000 + 2000, pose, prey)).toBeNull();
    expect(lassos.preyOf(kart)).toBeUndefined();
    expect(scene.children).toHaveLength(0);
  });

  it("nobody in reach: it turns and comes back empty", () => {
    const { scene, lassos } = make();
    const kart = {};
    lassos.throw(kart, null, null, 0);
    const step = lassos.show(kart, LASSO.spin + 10, pose, null);
    expect(step.catches).toBe(false);
    const [, , , loot] = scene.children;
    expect(loot.visible).toBe(false);
  });

  it("is used again: nothing made for the next one", () => {
    const { scene, lassos } = make();
    const [first, second] = [{}, {}];
    lassos.throw(first, null, null, 0);
    const claw = scene.children[0];
    lassos.show(first, 5000, pose, null);
    lassos.throw(second, null, null, 6000);
    expect(scene.children[0]).toBe(claw);
    // (the rope reaches the claw)
    const step = lassos.show(second, 6300, pose, null);
    const rope = scene.children[2] as Mesh;
    const at = rope.geometry.getAttribute("position");
    const end = new Vector3(at.getX(15 * 6), at.getY(15 * 6), at.getZ(15 * 6));
    expect(end.distanceTo(step.spot)).toBeLessThan(0.5);
  });
});
