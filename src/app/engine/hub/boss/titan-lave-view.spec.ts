import {
  Color,
  InstancedMesh,
  Matrix4,
  Mesh,
  Object3D,
  Scene,
  Vector3,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { node } from "../../ai/testing/circuit-files";
import { ledgeSpot } from "./titan-crater";
import {
  TIDE_RISE,
  TIDE_WARN,
  TITAN_HP,
  TITAN_NOTCHES,
  TitanLave,
} from "./titan-lave";
import { TitanLaveView, titanAsleep } from "./titan-lave-view";

const ARENA = { x: 500, y: 300, radius: 330 };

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

function triangles(root: Object3D, all: boolean): number {
  let sum = 0;
  const walk = (one: Object3D) => {
    if (!all && !one.visible) {
      return;
    }
    const mesh = one as Mesh;
    if (mesh.isMesh) {
      const { index, attributes } = mesh.geometry;
      sum +=
        ((index ?? attributes["position"]).count / 3) *
        (mesh instanceof InstancedMesh ? mesh.count : 1);
    }
    one.children.forEach(walk);
  };
  walk(root);
  return sum;
}

describe("la vue du Titan de lave", () => {
  it("ses quatre phases dessinées : le budget tenu, rien de créé en route", async () => {
    const models = {
      near: await model("boss-titan-lave"),
      far: await model("boss-titan-lave-far"),
    };
    const scene = new Scene();
    const foe = new TitanLave(ARENA, 0, Math.random);
    foe.floor = 40;
    const view = new TitanLaveView(
      scene,
      foe,
      models,
      () => 40,
      new Color("#ff7a20")
    );
    expect(triangles(view.root, true)).toBeLessThan(110_000);
    const list = () => {
      const all: Object3D[] = [];
      view.root.traverse((child) => void all.push(child));
      return all;
    };
    const objects = list();
    const matrix = new Matrix4();
    let now = 0;
    let most = 0;
    for (const phase of [0, 1, 2, 3, 4]) {
      if (phase === 4) {
        foe.hp = 0;
      } else {
        foe.hp =
          phase === 0
            ? TITAN_HP
            : Math.round(TITAN_NOTCHES[phase - 1] * TITAN_HP);
        foe.restart(now);
      }
      let s = 0;
      for (let k = 0; k < 60 * 20; k++) {
        now += 1000 / 60;
        s += foe.open ? 2.3 : 0;
        const at = foe.open
          ? ledgeSpot(s)
          : { x: 40 * Math.sin(k / 40), y: 40 };
        const kart = { x: ARENA.x + at.x, y: ARENA.y + at.y };
        view.moved(
          foe.tick(now, { ...kart, vx: 0, vy: 0, airborne: false, z: 0 })
        );
        if (k % 3 === 0) {
          view.render(now, new Vector3(kart.x, -kart.y, 60), kart);
        }
        if (k % 240 !== 0) {
          continue;
        }
        most = Math.max(most, triangles(view.root, false));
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
    expect(most).toBeLessThan(70_000);
    expect(list()).toEqual(objects);
    view.dispose();
    expect(scene.children).toHaveLength(0);
  }, 20_000);

  it("la marée s'annonce : une vague balaie le fond, chaque tertre est montré", async () => {
    const models = {
      near: await model("boss-titan-lave"),
      far: await model("boss-titan-lave-far"),
    };
    const foe = new TitanLave(ARENA, 0, () => 0.5);
    const lava = new Color("#ff7a20");
    const view = new TitanLaveView(new Scene(), foe, models, () => 40, lava);
    const { wave, refuges } = view as unknown as {
      wave: Mesh;
      refuges: Mesh[];
    };
    const shown = () => refuges.filter((one) => one.visible).length;
    expect([wave.visible, shown()]).toEqual([false, 0]);
    foe.state = "tide";
    foe.since = 1000;
    view.render(1000 + 300, null);
    const small = wave.scale.x;
    view.render(1000 + 900, null);
    expect(wave.visible).toBe(true);
    expect(wave.scale.x).toBeGreaterThan(small + 100);
    expect(shown()).toBe(4);
    view.render(1000 + TIDE_WARN + TIDE_RISE + 10, null);
    expect([wave.visible, shown()]).toEqual([false, 0]);
    view.dispose();
  });

  it("endormi dans son lac : son modèle de loin, léger", async () => {
    const { scene } = await model("boss-titan-lave-far");
    const asleep = titanAsleep(scene);
    expect(triangles(asleep, false)).toBeGreaterThan(500);
    expect(triangles(asleep, true)).toBeLessThan(5000);
    // (vraiment énorme : dix fois un kart et plus)
    let top = 0;
    asleep.updateMatrixWorld(true);
    asleep.traverse((child) => {
      const mesh = child as Mesh;
      if (mesh.isMesh) {
        mesh.geometry.computeBoundingBox();
        top = Math.max(
          top,
          mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld).max
            .y
        );
      }
    });
    expect(top).toBeGreaterThan(130);
  });

  it("sa lave garde sa couleur : orange, jamais blanchie par son éclat", async () => {
    const models = {
      near: await model("boss-titan-lave"),
      far: await model("boss-titan-lave-far"),
    };
    const foe = new TitanLave(ARENA, 0, Math.random);
    const lava = new Color("#ff7a20");
    const view = new TitanLaveView(new Scene(), foe, models, () => 40, lava);
    for (let now = 0; now < 1500; now += 50) {
      view.render(now, null, null);
    }
    const shown = (view as unknown as { lava: { color: Color } }).lava.color;
    expect(shown.b / shown.r).toBeCloseTo(lava.b / lava.r, 5);
    expect(shown.g / shown.r).toBeCloseTo(lava.g / lava.r, 5);
    view.dispose();
  });
});
