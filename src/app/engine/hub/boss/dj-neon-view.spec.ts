import { InstancedMesh, Matrix4, Mesh, Object3D, Scene } from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { node } from "../../ai/testing/circuit-files";
import { DjNeon, NEON_HP, NEON_NOTCHES, NEON_TALL } from "./dj-neon";
import { neonAsleep } from "./dj-neon-rig";
import { NeonPilot, SimKart, sequence } from "./dj-neon-sim";
import { DjNeonView } from "./dj-neon-view";
import { NEON_ARENA } from "./neon-stage";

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

describe("DJ Néon dessiné", () => {
  it("ses quatre phases : le budget tenu, rien de créé en route", async () => {
    const models = {
      near: await model("boss-dj-neon"),
      far: await model("boss-dj-neon-far"),
    };
    const scene = new Scene();
    const foe = new DjNeon(NEON_ARENA, 0, sequence(6));
    const view = new DjNeonView(scene, foe, models);
    expect(triangles(view.root)).toBeLessThan(26_000);
    const list = () => {
      const all: Object3D[] = [];
      view.root.traverse((child) => void all.push(child));
      return all;
    };
    const objects = list();
    const matrix = new Matrix4();
    const seen = new Set<string>();
    const { x, y } = NEON_ARENA;
    const pilot = new NeonPilot(
      foe,
      { speed: 2.4, reaction: 300, dodge: 1, aims: true },
      sequence(3)
    );
    const kart: SimKart = { x: -200, y: 0, way: 1.5, speed: 0 };
    let now = 0;
    for (const phase of [0, 1, 2, 3, 4]) {
      if (phase < 4) {
        foe.hp = phase > 0 ? NEON_NOTCHES[phase - 1] * NEON_HP : NEON_HP;
        foe.restart(now);
      } else {
        foe.hp = 1;
      }
      for (let k = 0; k < 60 * 45; k++) {
        now += 1000 / 60;
        // (un kart sans inertie, là où le joueur scripté veut aller)
        const { want, pace } = pilot.steer(now, kart, false);
        const [vx, vy] = [Math.sin(want) * pace, Math.cos(want) * pace];
        kart.x += vx;
        kart.y += vy;
        kart.way = want;
        const moved = foe.tick(now, {
          x: x + kart.x,
          y: y + kart.y,
          vx,
          vy,
          airborne: false,
          heading: want,
        });
        view.moved(moved, now);
        seen.add(foe.state);
        for (const [name, on] of [
          ["lasers", foe.lasers],
          ["vinyl", foe.vinyls.length > 0],
          ["burnt", foe.burnt],
        ] as const) {
          if (on) {
            seen.add(name);
          }
        }
        if (k % 3 === 0) {
          view.render(now, { x: x + kart.x, y: y + kart.y });
        }
        if (k % 240 !== 0) {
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
    for (const one of [
      "show",
      "cut",
      "blur",
      "switch",
      "dead",
      "lasers",
      "vinyl",
      "burnt",
    ]) {
      expect(seen).toContain(one);
    }
    expect(list()).toEqual(objects);
    view.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it("de loin, au-dessus de l'héliport : entier, léger, à sa taille", async () => {
    const far = neonAsleep((await model("boss-dj-neon-far")).scene);
    expect(triangles(far)).toBeLessThan(2600);
    far.updateMatrixWorld(true);
    let top = 0;
    far.traverse((child) => {
      const mesh = child as Mesh;
      if (mesh.isMesh) {
        mesh.geometry.computeBoundingBox();
        const box = mesh.geometry.boundingBox!.clone();
        top = Math.max(top, box.applyMatrix4(mesh.matrixWorld).max.y);
      }
    });
    expect(top).toBeGreaterThan(NEON_TALL);
    expect(top).toBeLessThan(NEON_TALL + 24);
  });
});
