import {
  InstancedMesh,
  Matrix4,
  Mesh,
  Object3D,
  Scene,
  SkinnedMesh,
  Vector3,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { node } from "../../ai/testing/circuit-files";
import { Carpe, CARPE_HP, CARPE_NOTCHES } from "./carpe";
import { CarpeSpine, CarpeTrail } from "./carpe-body";
import { CARPE_ARENA, CARPE_LONG } from "./carpe-falls";
import { sequence } from "./carpe-sim";
import { readySounds } from "../sounds/game-sounds";
import { carpeShots } from "./carpe-sounds";
import { CarpeView, carpeWaiting } from "./carpe-view";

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

describe("la vue de la Carpe céleste", () => {
  it("ses quatre phases dessinées : le budget tenu, rien de créé en route", async () => {
    const models = {
      near: await model("boss-carpe-celeste"),
      far: await model("boss-carpe-celeste-far"),
    };
    const scene = new Scene();
    const foe = new Carpe(CARPE_ARENA, 0, sequence(5));
    const view = new CarpeView(scene, foe, models, CARPE_ARENA.floor!);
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
    const states = new Set<string>();
    for (const phase of [0, 1, 2, 3, 4]) {
      foe.hp = [CARPE_HP, ...CARPE_NOTCHES.map((n) => n * CARPE_HP), 0][phase];
      if (phase < 4) {
        foe.restart(now);
      }
      let h = 0;
      for (let k = 0; k < 60 * 45; k++) {
        now += 1000 / 60;
        h = foe.pouring ? h + 1.4 : 0;
        const sky = foe.pouring;
        const at = sky
          ? { x: 30 * Math.sin(k / 60), y: -70 }
          : { x: 60 * Math.sin(k / 80), y: 60 };
        const kart = {
          x: CARPE_ARENA.x + at.x,
          y: CARPE_ARENA.y + at.y,
          h: CARPE_ARENA.floor! + Math.min(h, 800),
        };
        view.moved(
          foe.tick(now, {
            x: kart.x,
            y: kart.y,
            vx: 0,
            vy: 0,
            airborne: false,
            h: kart.h,
          }),
          now
        );
        states.add(foe.state).add(foe.step);
        if (k % 2 === 0) {
          view.render(
            now,
            new Vector3(kart.x, -kart.y - 90, kart.h + 60),
            kart
          );
        }
        if (k % 120 !== 0) {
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
    expect([...states]).toEqual(
      expect.arrayContaining(["lock", "sky", "lane", "station"])
    );
    expect(most).toBeLessThan(70_000);
    expect(list()).toEqual(objects);
    view.dispose();
    expect(scene.children).toHaveLength(0);
  }, 20_000);

  it("ses écailles d'or se voient : posées sur son flanc, dehors", async () => {
    const models = {
      near: await model("boss-carpe-celeste"),
      far: await model("boss-carpe-celeste-far"),
    };
    const foe = new Carpe(CARPE_ARENA, 0, sequence(5));
    const view = new CarpeView(new Scene(), foe, models, CARPE_ARENA.floor!);
    let now = 0;
    let drank = 0;
    for (let k = 0; k < 60 * 40 && drank < 40; k++) {
      now += 1000 / 60;
      const kart = { x: CARPE_ARENA.x + 90, y: CARPE_ARENA.y + 110 };
      foe.tick(now, { ...kart, vx: 0, vy: 0, airborne: false });
      view.render(now, null, kart);
      if (foe.state !== "drink" || foe.time(now) - foe.since < 1500) {
        continue;
      }
      drank++;
      const body = view.root.children.find(
        (one) => one instanceof SkinnedMesh
      ) as SkinnedMesh;
      view.root.updateMatrixWorld(true);
      const at = new Vector3();
      for (const { x, y, z } of foe.scales) {
        const scale = new Vector3(
          CARPE_ARENA.x + x,
          -(CARPE_ARENA.y + y),
          CARPE_ARENA.floor! + z
        );
        let near = Infinity;
        for (let i = 0; i < body.geometry.getAttribute("position").count; i++) {
          body.getVertexPosition(i, at);
          near = Math.min(
            near,
            at.applyMatrix4(body.matrixWorld).distanceTo(scale)
          );
        }
        expect(near).toBeLessThan(12);
      }
    }
    expect(drank).toBe(40);
    view.dispose();
  }, 20_000);

  it("en attendant : son modèle de loin plié en rond, léger et énorme", async () => {
    const waiting = carpeWaiting(await model("boss-carpe-celeste-far"));
    expect(triangles(waiting, false)).toBeGreaterThan(300);
    expect(triangles(waiting, true)).toBeLessThan(5000);
  });
});

describe("son corps suit sa tête (carpe-body.ts)", () => {
  it("un virage : la queue passe par où la tête est passée", () => {
    const trail = new CarpeTrail();
    const head = new Vector3(0, 0, 90);
    trail.reset(head, new Vector3(0, 1, 0), new Vector3(-1, 0, 0));
    for (let k = 0; k < 300; k++) {
      head.set(100 - 100 * Math.cos(k / 60), 100 * Math.sin(k / 60), 90);
      trail.follow(head, false);
    }
    const at = new Vector3();
    const left = new Vector3();
    for (const s of [0, 40, 120, 200]) {
      trail.sample(s, at, left);
      expect(Math.hypot(at.x - 100, at.y)).toBeCloseTo(100, 0);
      expect(at.z).toBeCloseTo(90, 5);
      // (à plat : son côté gauche est horizontal)
      expect(Math.abs(left.z)).toBeLessThan(0.05);
    }
  });

  it("tout droit vers le bas : ses vertèbres restent justes, sans vriller", () => {
    const trail = new CarpeTrail();
    const spine = new CarpeSpine(trail);
    const head = new Vector3(0, 0, 90);
    trail.reset(head, new Vector3(0, 1, 0), new Vector3(-1, 0, 0));
    for (let k = 0; k < 60; k++) {
      head.z -= 4;
      trail.follow(head, false);
      spine.pose(k / 10, 12);
      for (const { quaternion, position } of spine.bones) {
        expect(quaternion.length()).toBeCloseTo(1, 3);
        expect(position.toArray().every(Number.isFinite)).toBe(true);
      }
      for (let i = 1; i < spine.bones.length; i++) {
        const turn = spine.bones[i].quaternion.angleTo(
          spine.bones[i - 1].quaternion
        );
        expect(turn).toBeLessThan(1.7);
      }
    }
    expect(CARPE_LONG).toBe(210);
  });
});

describe("ses bruits (carpe-sounds.ts)", () => {
  it("ses quinze prises, jamais en rafale", () => {
    expect(readySounds("carpe")).toHaveLength(15);
    const foe = new Carpe(CARPE_ARENA, 0, sequence(9));
    let now = 0;
    let shots = 0;
    for (let k = 0; k < 60 * 60; k++) {
      now += 1000 / 60;
      const events = foe.tick(now, {
        x: CARPE_ARENA.x,
        y: CARPE_ARENA.y + 60,
        vx: 0,
        vy: 0,
        airborne: false,
      });
      shots += carpeShots(events, foe).length;
    }
    expect(shots).toBeGreaterThan(10);
    expect(shots).toBeLessThan(120);
  });
});
