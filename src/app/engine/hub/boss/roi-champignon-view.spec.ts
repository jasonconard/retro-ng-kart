import { InstancedMesh, Matrix4, Mesh, Object3D, Scene, Vector3 } from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { node } from "../../ai/testing/circuit-files";
import {
  CROWN_HEIGHT,
  KING_NOTCHES,
  KING_HP,
  RoiChampignon,
} from "./roi-champignon";
import { sequence } from "./roi-champignon-sim";
import { RoiChampignonView } from "./roi-champignon-view";

const ARENA = { x: 500, y: 300, radius: 230 };
const PREY = { x: 340, y: 300, vx: 0, vy: 0, airborne: false, z: 0 };

async function model(name: string): Promise<GLTF> {
  const { fs } = await node();
  const raw = fs.readFileSync(
    `src/assets/models/${name}.glb`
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

describe("la vue du Roi champignon", () => {
  it("ses quatre phases dessinées : le budget tenu, rien de créé en route, une seule ombre", async () => {
    const models = {
      near: await model("boss-roi-champignon"),
      far: await model("boss-roi-champignon-far"),
    };
    // (sa couronne est à la hauteur que dit le modèle)
    const crown = models.near.scene.getObjectByName("Roi_crown")!;
    const at = crown.getWorldPosition(new Vector3());
    expect(at.y).toBeLessThan(CROWN_HEIGHT);
    expect(at.y).toBeGreaterThan(CROWN_HEIGHT - 5);

    const scene = new Scene();
    const foe = new RoiChampignon(ARENA, 0, sequence(6));
    const view = new RoiChampignonView(scene, foe, models, () => 70);
    // (tout, montré ou non : trois rois de près et de loin, l'herbe, les spores)
    expect(triangles(view.root)).toBeLessThan(150_000);
    const list = () => {
      const all: Object3D[] = [];
      view.root.traverse((child) => void all.push(child));
      return all;
    };
    const objects = list();
    const matrix = new Matrix4();
    let now = 0;
    for (const phase of [0, 1, 2, 3, 4]) {
      foe.hp =
        phase === 0
          ? KING_HP
          : phase === 4
            ? 0
            : Math.round(KING_NOTCHES[phase - 1] * KING_HP);
      for (let k = 0; k < 60 * 25; k++) {
        now += 1000 / 60;
        view.moved(foe.tick(now, PREY));
        if (k % 3 === 0) {
          view.render(now, new Vector3(340, -300, 95));
        }
        if (k % 300 !== 0) {
          continue;
        }
        view.root.traverse((child) => {
          child.updateMatrix();
          expect(child.matrix.elements.every(Number.isFinite)).toBe(true);
          if (child instanceof InstancedMesh) {
            for (let i = 0; i < child.count; i++) {
              child.getMatrixAt(i, matrix);
              expect(matrix.elements.every(Number.isFinite)).toBe(true);
            }
          }
          // (aucune ombre vraie : elle trahirait les faux rois, ou manquerait)
          expect((child as Mesh).castShadow).toBe(false);
        });
      }
    }
    expect(list()).toEqual(objects);
    view.dispose();
    expect(scene.children).toHaveLength(0);
  });
});
