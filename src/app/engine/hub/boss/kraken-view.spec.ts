// @ts-expect-error: node (vitest), the types come without it
import * as fs from "node:fs";
import {
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Raycaster,
  Scene,
  Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { KRAKEN_ARENA, around } from "./kraken-cove";
import { Kraken } from "./kraken";
import { SEABED } from "./kraken-sea";
import { KrakenView } from "./kraken-view";

const TICK = 1000 / 60;
/** Une image par phase écrite en .ply, pour Blender (KRAKEN_DUMP=dossier) */
const DUMP = (
  globalThis as unknown as { process: { env: Record<string, string> } }
).process.env["KRAKEN_DUMP"];

async function model(name: string): Promise<Object3D> {
  const file: Uint8Array = fs.readFileSync(`src/assets/models/${name}.glb`);
  const data = new Uint8Array(file).buffer;
  return (await new GLTFLoader().parseAsync(data, "")).scene;
}

function dump(name: string, scene: Scene) {
  const spots: string[] = [];
  const faces: string[] = [];
  const v = new Vector3();
  const local = new Matrix4();
  let used = 0;
  scene.updateMatrixWorld(true);
  scene.traverseVisible((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) {
      return;
    }
    const many = mesh as InstancedMesh;
    const at = mesh.geometry.getAttribute("position");
    const tint = mesh.geometry.getAttribute("color");
    const order = mesh.geometry.getIndex();
    const { color } = mesh.material as MeshBasicMaterial;
    const range = mesh.geometry.drawRange;
    const total = Math.min(range.count, order?.count ?? at.count);
    for (let one = 0; one < (many.isInstancedMesh ? many.count : 1); one++) {
      local.copy(mesh.matrixWorld);
      if (many.isInstancedMesh) {
        const own = new Matrix4();
        many.getMatrixAt(one, own);
        local.multiply(own);
      }
      for (let k = 0; k < total; k++) {
        const i = order ? order.getX(range.start + k) : range.start + k;
        v.fromBufferAttribute(at, i).applyMatrix4(local);
        const rgb = [0, 1, 2].map((c) =>
          Math.round(
            255 *
              Math.min(
                1,
                (tint ? tint.getComponent(i, c) : 1) *
                  (color ? color.toArray()[c] : 0.3)
              )
          )
        );
        spots.push(
          `${v.x - KRAKEN_ARENA.x} ${v.y + KRAKEN_ARENA.y} ${v.z} ${rgb.join(" ")}`
        );
      }
      for (let k = 0; k < total; k += 3) {
        faces.push(`3 ${used + k} ${used + k + 1} ${used + k + 2}`);
      }
      used += total;
    }
  });
  fs.writeFileSync(
    `${DUMP}/kraken-${name}.ply`,
    `ply\nformat ascii 1.0\nelement vertex ${used}\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nelement face ${faces.length}\nproperty list uchar int vertex_indices\nend_header\n${spots.join("\n")}\n${faces.join("\n")}\n`
  );
}

describe("KrakenView", () => {
  it("dessine tout le combat sans rien créer, dans son budget", async () => {
    const [near, deep] = await Promise.all([
      model("boss-kraken"),
      model("boss-kraken-deep"),
    ]);
    const scene = new Scene();
    const foe = new Kraken(KRAKEN_ARENA, 0, () => 0.5);
    const view = new KrakenView(
      scene,
      foe,
      { near, deep },
      new MeshBasicMaterial({ color: "#2b87b0" })
    );
    let meshes = 0;
    scene.traverse((child) => (meshes += (child as Mesh).isMesh ? 1 : 0));
    const seen = new Set<string>();
    const kart = {
      ...around(KRAKEN_ARENA, 0.4, 200),
      h: 0,
    };
    let most = 0;
    let broken = false;
    for (let now = 0; now < 260_000 && foe.state !== "dead"; now += TICK) {
      // (sa vie qui baisse, phase après phase)
      if (now % 20_000 < TICK && now > 0) {
        foe.hp = Math.max(
          1,
          Math.round((foe.notches[foe.phase] ?? 0) * foe.maxHp)
        );
      }
      const events = foe.tick(now, {
        ...kart,
        vx: 0,
        vy: 0,
        airborne: false,
      });
      view.moved(events);
      if (Math.round(now / TICK) % 24 === 0) {
        kart.h = foe.sea.deep ? SEABED + 30 : 0;
        view.render(now, kart);
        const name = `${foe.phase + 1}-${foe.state}`;
        if (foe.progress(now) > 0.55 && !seen.has(name)) {
          seen.add(name);
          if (DUMP) {
            dump(name, scene);
          }
        }
        let triangles = 0;
        scene.traverseVisible((child) => {
          const mesh = child as InstancedMesh;
          if (mesh.isMesh) {
            const { geometry } = mesh;
            const of = geometry.getIndex()?.count ?? Infinity;
            const corners = Math.min(
              geometry.drawRange.count,
              of,
              geometry.getAttribute("position").count * (of < Infinity ? 99 : 1)
            );
            triangles +=
              (corners / 3) * (mesh.isInstancedMesh ? mesh.count : 1);
            const spots = geometry.getAttribute("position").array;
            for (let k = 0; k < Math.min(corners, spots.length); k += 97) {
              broken ||= !Number.isFinite(spots[k]);
            }
          }
        });
        most = Math.max(most, triangles);
      }
    }
    // (toutes les phases vues ; peu de triangles : 1 M au plus par image pour tout)
    expect([...seen].some((name) => name.startsWith("5-"))).toBe(true);
    expect(most).toBeLessThan(70_000);
    expect(broken).toBe(false);
    let after = 0;
    scene.traverse((child) => (after += (child as Mesh).isMesh ? 1 : 0));
    expect(after).toBe(meshes);
    view.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it("montre le sable du fond vu d'au-dessus (ses facettes vers le haut)", async () => {
    const deep = await model("boss-kraken-deep");
    deep.updateMatrixWorld(true);
    const ray = new Raycaster();
    const down = new Vector3(0, -1, 0);
    for (let k = 0; k < 60; k++) {
      const a = k * 2.4;
      const out = 5 * k;
      ray.set(new Vector3(Math.sin(a) * out, 200, Math.cos(a) * out), down);
      const names = ray
        .intersectObject(deep, true)
        .map((hit) => ((hit.object as Mesh).material as Material).name);
      expect(names.some((name) => name.startsWith("kraken_sand"))).toBe(true);
    }
  });
});
