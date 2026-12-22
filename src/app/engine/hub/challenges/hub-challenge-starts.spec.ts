import { Mesh, Scene } from "three";
import {
  HubChallengeStarts,
  beamGeometry,
  ringGeometry,
} from "./hub-challenge-starts";

describe("hub-challenge-starts: the challenges' starts seen on the island", () => {
  it("lays a glowing circle and its soft halo on the ground, by medal colour", () => {
    const flat = () => 10;
    const one = ringGeometry([{ x: 100, y: 200, medal: 0 }], flat);
    const gold = ringGeometry([{ x: 100, y: 200, medal: 3 }], flat);
    const silver = ringGeometry([{ x: 100, y: 200, medal: 2 }], flat);
    // (three bands of triangles, laid on the ground: z = its height + a lift)
    expect(one.positions.length).toBe(gold.positions.length);
    expect(one.positions.length % 9).toBe(0);
    for (let k = 2; k < one.positions.length; k += 3) {
      expect(one.positions[k]).toBeGreaterThan(10);
      expect(one.positions[k]).toBeLessThan(13);
    }
    // (world y: the map's y turned)
    expect(one.positions[1]).toBeLessThan(0);
    // (gold won: pale; silver brighter than it)
    const sum = (c: number[]) => c.reduce((a, b) => a + b, 0);
    expect(sum(gold.colors)).toBeLessThan(sum(silver.colors));
    // (the halo's outer edge fades to nothing: additive black)
    expect(Math.min(...one.colors)).toBe(0);
  });

  it("raises a column of light over a prelude's start, bright at its foot", () => {
    const beam = beamGeometry(1);
    const z = beam.getAttribute("position");
    const color = beam.getAttribute("color");
    let top = 0;
    for (let k = 0; k < z.count; k++) {
      top = Math.max(top, z.getZ(k));
      if (z.getZ(k) > 0) {
        expect(color.getX(k)).toBe(0);
      }
    }
    expect(top).toBeGreaterThan(500);
  });

  it("draws the circles near the kart in one mesh, the columns near or far", () => {
    const near = new Scene();
    const far = new Scene();
    const starts = new HubChallengeStarts(
      near,
      far,
      () => 0,
      () => true
    );
    starts.set("zones", [
      { x: 0, y: 0, medal: 0 },
      { x: 5000, y: 0, medal: 1 },
    ]);
    starts.set("prelude", [{ x: 100, y: 0, medal: 2, beacon: true }]);
    starts.update(0.016, 0, 0, 0, 0, 1500, 0, false);
    const meshes = (scene: Scene) =>
      scene.children.filter((c): c is Mesh => c instanceof Mesh);
    // (near: one mesh for both close starts' circles, the column; far: a hidden
    // witness and the column, hidden while near)
    const rings = meshes(near)[0];
    const per = ringGeometry([{ x: 0, y: 0, medal: 0 }], () => 0).positions
      .length;
    expect(rings.geometry.getAttribute("position").count * 3).toBe(per * 2);
    expect(meshes(near).length).toBe(2);
    expect(meshes(near)[1].visible).toBe(true);
    expect(meshes(far).filter((m) => m.visible).length).toBe(0);
    // (far from it: the far scene's column shown, the near one hidden)
    for (let k = 0; k < 20; k++) {
      starts.update(0.016, 0, 0, 4000, 0, 1500, 0, false);
    }
    expect(meshes(far).filter((m) => m.visible).length).toBe(1);
    // (a challenge on: nothing)
    starts.update(0.016, 0, 0, 0, 0, 1500, 0, true);
    expect(meshes(near).every((m) => !m.visible)).toBe(true);
    starts.dispose();
    expect(near.children.length).toBe(0);
  });
});
