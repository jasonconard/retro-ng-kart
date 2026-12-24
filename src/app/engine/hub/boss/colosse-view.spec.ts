import {
  Color,
  Fog,
  InstancedMesh,
  Matrix4,
  Mesh,
  Object3D,
  Scene,
  Vector3,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { node } from "../../ai/testing/circuit-files";
import {
  Colosse,
  COLOSSE_HP,
  COLOSSE_NOTCHES,
  COLOSSE_TALL,
  HEART_HEIGHT,
} from "./colosse";
import { sequence } from "./colosse-sim";
import { ColosseView } from "./colosse-view";

const ARENA = { x: 500, y: 300, radius: 300 };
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

describe("la vue du Colosse de givre", () => {
  it("ses quatre phases dessinées : le budget tenu, rien de créé en route", async () => {
    const models = {
      near: await model("boss-colosse"),
      far: await model("boss-colosse-far"),
    };
    const heart = models.near.scene.getObjectByName("Coeur")!;
    expect(heart.position.y).toBeCloseTo(HEART_HEIGHT, 0);
    let top = 0;
    models.near.scene.traverse((child) => {
      const mesh = child as Mesh;
      if (mesh.isMesh && child.name.startsWith("Colosse")) {
        mesh.geometry.computeBoundingBox();
        top = Math.max(top, mesh.geometry.boundingBox!.max.y + mesh.position.y);
      }
    });
    expect(top).toBeGreaterThan(COLOSSE_TALL);

    const scene = new Scene();
    const foe = new Colosse(ARENA, 0, sequence(6));
    const view = new ColosseView(scene, foe, models, () => 70);
    expect(triangles(view.root)).toBeLessThan(26_000);
    const list = () => {
      const all: Object3D[] = [];
      view.root.traverse((child) => void all.push(child));
      return all;
    };
    const objects = list();
    const matrix = new Matrix4();
    const camera = new Vector3(340, -200, 130);
    let now = 0;
    let stormed = 0;
    for (const phase of [0, 1, 2, 3, 4]) {
      foe.hp =
        phase === 0
          ? COLOSSE_HP
          : phase === 4
            ? 0
            : Math.round(COLOSSE_NOTCHES[phase - 1] * COLOSSE_HP);
      for (let k = 0; k < 60 * 40; k++) {
        now += 1000 / 60;
        // (derrière un rocher, puis sur son cœur : tout se joue)
        const rock = foe.rocks[2];
        const prey = foe.bare
          ? { ...PREY, x: foe.heart.x + 12, y: foe.heart.y }
          : { ...PREY, x: rock.x - 40, y: rock.y };
        view.moved(foe.tick(now, prey));
        if (k % 3 === 0) {
          view.render(now, camera, PREY);
        }
        const fog = new Fog(new Color("#88aaff"), 900, 4000);
        view.haze(fog);
        if (foe.storm >= 1) {
          stormed++;
          expect(fog.far).toBeLessThan(420);
        } else if (foe.storm === 0 && phase < 2) {
          expect(fog.far).toBe(4000);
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
        });
      }
    }
    expect(stormed).toBeGreaterThan(100);
    expect(list()).toEqual(objects);
    view.dispose();
    expect(scene.children).toHaveLength(0);
  });
});
