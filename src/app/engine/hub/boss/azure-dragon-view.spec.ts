import {
  AmbientLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  Object3D,
  PerspectiveCamera,
  Scene,
  Vector3,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { node } from "../../ai/testing/circuit-files";
import { AzureDragon, SKY_RISE } from "./azure-dragon";
import { AzureDragonView } from "./azure-dragon-view";
import { dragonShots } from "./dragon-sounds";

const ARENA = {
  id: "dragon-azur",
  name: "Terrasse du Dragon",
  zone: "gres",
  x: 500,
  y: 300,
  radius: 120,
  direction: 37,
};

async function model(): Promise<GLTF> {
  const { fs } = await node();
  const raw = fs.readFileSync(
    "src/assets/models/boss-dragon-azur.glb"
  ) as unknown as Uint8Array;
  const bytes = new Uint8Array(raw.length);
  bytes.set(raw);
  return new Promise((done, failed) => {
    new GLTFLoader().parse(bytes.buffer, "", done, failed);
  });
}

function triangles(root: Object3D): number {
  let sum = 0;
  root.traverse((child) => {
    const mesh = child as Mesh;
    if (mesh.isMesh) {
      const { index, attributes } = mesh.geometry;
      const one = (index ?? attributes["position"]).count / 3;
      sum += one * (mesh instanceof InstancedMesh ? mesh.count : 1);
    }
  });
  return sum;
}

describe("la vue du Dragon azur", () => {
  it("un combat entier dessiné : le budget tenu, aucun nombre perdu, rien de créé", async () => {
    const scene = new Scene();
    const far = new Scene();
    const foe = new AzureDragon(ARENA, 0, () => 0.3);
    const view = new AzureDragonView(scene, far, foe, await model(), 222);
    expect(triangles(view.root)).toBeLessThan(120_000);
    const count = () => {
      let n = 0;
      view.root.traverse(() => n++);
      return n;
    };
    const objects = count();
    const at = new Matrix4();
    for (let now = 0; foe.hp > 0 && now < 400_000; now += 25) {
      foe.drive(foe.autopilot(now));
      const events = foe.tick(now);
      view.moved(events);
      expect(dragonShots(events).length).toBeLessThanOrEqual(4);
      if (now % 100 === 0) {
        view.render(now, 0.1);
      }
      if (now % 5000 === 0) {
        view.root.traverse((child) => {
          child.updateMatrix();
          expect(child.matrix.elements.every(Number.isFinite)).toBe(true);
          if (child instanceof InstancedMesh) {
            for (let k = 0; k < child.count; k++) {
              child.getMatrixAt(k, at);
              expect(at.elements.every(Number.isFinite)).toBe(true);
            }
          }
        });
      }
    }
    expect(foe.hp).toBe(0);
    expect(count()).toBe(objects);
    view.dispose();
    expect(scene.children).toHaveLength(0);
    expect(far.children).toHaveLength(0);
  });

  it("le kart, la caméra et les rails dans le même repère", async () => {
    const foe = new AzureDragon(ARENA, 0, () => 0.3);
    const view = new AzureDragonView(
      new Scene(),
      null,
      foe,
      await model(),
      222
    );
    view.root.updateMatrixWorld(true);
    const local = (p: { x: number; y: number; z: number }) =>
      view.root.worldToLocal(new Vector3(p.x, -p.y, 222 + p.z));
    // (le rail de droite, 50 px devant)
    const right = local(foe.place(1, 50, 3));
    expect(right.x).toBeCloseTo(12, 3);
    expect(right.y).toBeCloseTo(50, 3);
    expect(right.z).toBeCloseTo(3, 3);
    const camera = new PerspectiveCamera();
    view.camera(camera, new Vector3(), 0);
    const eye = view.root.worldToLocal(camera.position.clone());
    expect(eye.y).toBeLessThan(-20);
    expect(camera.position.z).toBeGreaterThan(222 + SKY_RISE);
    view.dispose();
  });

  it("l'île cachée le temps d'une image, ses lumières et le kart gardés", async () => {
    const scene = new Scene();
    const far = new Scene();
    const [island, kart, off] = [
      new Object3D(),
      new Object3D(),
      new Object3D(),
    ];
    const light = new AmbientLight();
    off.visible = false;
    scene.add(island, kart, off, light);
    const foe = new AzureDragon(ARENA, 0);
    const view = new AzureDragonView(scene, far, foe, await model(), 0);
    view.veil(scene, far, [kart, null]);
    expect(island.visible).toBe(false);
    expect(kart.visible && light.visible && view.root.visible).toBe(true);
    view.unveil();
    expect(island.visible).toBe(true);
    expect(off.visible).toBe(false);
    view.dispose();
  });
});
