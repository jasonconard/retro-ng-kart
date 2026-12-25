import { VEHICLES } from "../../menu/catalog";
import { node } from "../ai/testing/circuit-files";

interface Gltf {
  nodes: {
    name: string;
    scale?: number[];
    mesh?: number;
    extras?: Record<string, number>;
  }[];
  meshes: { primitives: { indices: number }[] }[];
  accessors: { count: number }[];
  materials: { name: string }[];
}

/** Ce que kart3d.ts attend de chaque .glb de véhicule, et son budget de triangles */
describe("les modèles des véhicules", () => {
  async function read(id: string): Promise<Gltf> {
    const { fs } = await node();
    // (l'en-tête d'un .glb : 12 octets, puis le JSON précédé de sa taille ; en latin1,
    // un octet par caractère)
    const file: string = fs.readFileSync(
      `src/assets/models/${id}.glb`,
      "latin1"
    );
    const size = [0, 1, 2, 3].reduce(
      (sum, i) => sum + file.charCodeAt(12 + i) * 256 ** i,
      0
    );
    return JSON.parse(file.slice(20, 20 + size)) as Gltf;
  }

  it.each(VEHICLES.map((v) => v.id))("%s", async (id) => {
    const gltf = await read(id);
    // (Blender numérote les noms déjà pris : « body.001 », comme `find` de kart3d.ts)
    const plain = (name: string) => name.replace(/\.\d{3}$/, "");
    const names = gltf.nodes.map((n) => plain(n.name));
    for (const name of [
      "body",
      "steer",
      "m_seat",
      "m_steer",
      "m_wing",
      "m_bumper",
      "m_antenna",
      "m_exhaust_R",
      "m_exhaust_L",
      "w_front_R",
      "w_front_L",
      "w_rear_R",
      "w_rear_L",
    ]) {
      expect(names, name).toContain(name);
    }
    for (const role of ["_paint", "_emblem"]) {
      expect(
        gltf.materials.some((m) => m.name.endsWith(role)),
        role
      ).toBe(true);
    }
    const body = gltf.nodes.find((n) => plain(n.name) === "body")!;
    for (const size of ["foot_w", "foot_l", "foot_h"]) {
      expect(body.extras?.[size], size).toBeGreaterThan(0);
    }
    const triangles = gltf.nodes
      .filter((n) => n.mesh !== undefined)
      .flatMap((n) => gltf.meshes[n.mesh!].primitives)
      .reduce((sum, p) => sum + gltf.accessors[p.indices].count / 3, 0);
    // (deux roues de plus : son corps d'autant plus léger, ~930 triangles la roue)
    const six = names.includes("w_mid_R");
    expect(names.includes("w_mid_L")).toBe(six);
    expect(triangles).toBeLessThan(six ? 3340 : 5200);
  });
});
