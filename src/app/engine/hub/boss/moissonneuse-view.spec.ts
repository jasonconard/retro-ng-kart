import {
  Box3,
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
  Moissonneuse,
  MOISSONNEUSE_HP,
  MOISSONNEUSE_NOTCHES,
  MOISSONNEUSE_TALL,
  ENGINE_HEIGHT,
  HEADER_HALF,
  NOSE,
  stopsHer,
} from "./moissonneuse";
import { sequence } from "./moissonneuse-sim";
import { MoissonneuseView } from "./moissonneuse-view";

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

describe("la vue de la Moissonneuse", () => {
  it("ses quatre phases dessinées : le budget tenu, rien de créé en route", async () => {
    const models = {
      near: await model("boss-moissonneuse"),
      far: await model("boss-moissonneuse-far"),
    };
    const height = (name: string) =>
      models.near.scene.getObjectByName(name)!.position.y;
    expect(height("Moteur")).toBeCloseTo(ENGINE_HEIGHT, 0);
    const size = new Box3().setFromObject(models.near.scene);
    // (ses cornes, son nez, sa barre : ce que disent ses règles)
    expect(size.max.y).toBeGreaterThan(MOISSONNEUSE_TALL);
    expect(size.max.y).toBeLessThan(MOISSONNEUSE_TALL + 8);
    expect(size.max.z).toBeGreaterThan(NOSE + 6);
    expect(size.max.x).toBeCloseTo(HEADER_HALF + 3, -1);
    const scene = new Scene();
    const foe = new Moissonneuse(ARENA, 0, sequence(6));
    const view = new MoissonneuseView(scene, foe, models, () => 70);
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
    const seen = new Set<string>();
    for (const phase of [0, 1, 2, 3, 4]) {
      foe.hp =
        phase === 0
          ? MOISSONNEUSE_HP
          : phase === 4
            ? 0
            : Math.round(MOISSONNEUSE_NOTCHES[phase - 1] * MOISSONNEUSE_HP);
      for (let k = 0; k < 60 * 40; k++) {
        now += 1000 / 60;
        // (derrière un roc, puis dans son moteur : tout se joue)
        const rock = foe.rocks.find((one) => stopsHer(one, foe.strong))!;
        const d = Math.hypot(rock.x - foe.x, rock.y - foe.y);
        const prey = foe.open(now)
          ? { ...PREY, ...foe.spot(-60, 0) }
          : {
              ...PREY,
              x: rock.x + ((rock.x - foe.x) / d) * 48,
              y: rock.y + ((rock.y - foe.y) / d) * 48,
            };
        const events = foe.tick(now, prey);
        view.moved(events);
        for (const name of Object.keys(events) as (keyof typeof events)[]) {
          if (events[name] && events[name] !== -1) {
            seen.add(name);
          }
        }
        if (k % 3 === 0) {
          view.render(now, camera);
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
    for (const name of ["landed", "burst", "lit", "crashed", "hurt", "died"]) {
      expect(seen).toContain(name);
    }
    // (son moteur est derrière elle, là où ses règles le disent)
    foe.facing = 0.9;
    foe.state = "wait";
    view.render(now, camera);
    view.root.updateMatrixWorld(true);
    const at = view.root
      .getObjectByName("Moteur")!
      .getWorldPosition(new Vector3());
    const spot = foe.spot(-31, 0);
    expect(Math.hypot(at.x - spot.x, at.y + spot.y)).toBeLessThan(6);
    expect(at.z).toBeCloseTo(70 + ENGINE_HEIGHT, -1);
    expect(list()).toEqual(objects);
    view.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it("la caméra dans sa barre, puis dans son corps : la vue dégagée, puis tout revient", async () => {
    const foe = new Moissonneuse(ARENA, 0, sequence(3));
    const view = new MoissonneuseView(
      new Scene(),
      foe,
      {
        near: await model("boss-moissonneuse"),
        far: await model("boss-moissonneuse-far"),
      },
      () => 0
    );
    const seen = (ahead: number, up = 20) => {
      const at = new Vector3(
        foe.x + Math.sin(foe.facing) * ahead,
        -(foe.y + Math.cos(foe.facing) * ahead),
        up
      );
      view.render(100, at);
      const { root } = view["rig"];
      const header = view["rig"]["header"];
      return [root.visible, header.visible];
    };
    expect(seen(200)).toEqual([true, true]);
    expect(seen(NOSE - 4)).toEqual([true, false]);
    expect(seen(0)[0]).toBe(false);
    // (d'au-dessus d'elle : elle se voit)
    expect(seen(0, MOISSONNEUSE_TALL + 30)).toEqual([true, true]);
    expect(seen(200)).toEqual([true, true]);
  });
});
