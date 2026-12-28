import {
  Box3,
  Material,
  Mesh,
  Object3D,
  SkinnedMesh,
  TextureLoader,
  Vector3,
} from "three/webgpu";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DEFAULT_EFFECTS } from "../../menu/menu-state.service";
import { TYRES, VEHICLES } from "../../menu/catalog";
import { OUTFITS } from "../../menu/outfits";
import { node } from "../ai/testing/circuit-files";
import type { DriftFx } from "./drift-fx";
import { Grip } from "./kart-grip";
import { LIGHT_PARTS, LIGHT_PILOTS, PILOT_LOOKS } from "./kart3d-looks";
import { Kart3d } from "./kart3d";

/** Chaque véhicule monté pour de bon (les vrais .glb), roues au sol, pilote assis */
describe("Kart3d monté", () => {
  beforeEach(() => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockImplementation(
      async function (this: GLTFLoader, url: string) {
        const { fs } = await node();
        const file = fs.readFileSync("src/" + url);
        const data = new Uint8Array(file).buffer;
        return new Promise<GLTF>((done, fail) =>
          this.parse(data, "", done, fail)
        );
      }
    );
    vi.spyOn(TextureLoader.prototype, "loadAsync").mockRejectedValue(
      "no image"
    );
    // (les dégradés des effets : un canevas qui ne dessine rien)
    const context: unknown = new Proxy(
      {},
      { get: () => () => ({ addColorStop: () => undefined }), set: () => true }
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      context as never
    );
  });
  afterEach(() => vi.restoreAllMocks());

  async function build(
    vehicle: string,
    wheel = "classique",
    driver = "tooney",
    outfit?: string
  ) {
    const kart = await Kart3d.create({
      driver,
      vehicle,
      wheel,
      accessory: "",
      effects: DEFAULT_EFFECTS,
      outfit,
    } as Parameters<typeof Kart3d.create>[0]);
    kart!.group.updateMatrixWorld(true);
    return kart!;
  }
  const inner = (kart: Kart3d) =>
    (
      kart as unknown as {
        vehicle: {
          root: Object3D;
          body: Object3D;
          wheels: { pivot: Object3D; r: number }[];
        };
      }
    ).vehicle;

  it.each(
    VEHICLES.map((v) => v.id).filter(
      (id) => !["traineau", "nuage"].includes(id)
    )
  )("%s : ses roues touchent le sol", async (id) => {
    for (const wheel of TYRES.flatMap(({ model }) => model ?? [])) {
      const kart = await build(id, wheel);
      for (const { pivot, r } of inner(kart).wheels) {
        const box = new Box3().setFromObject(pivot, true);
        // (les crampons du tout-terrain dépassent un peu du rayon)
        expect(Math.abs(box.min.y), `${id} ${wheel}`).toBeLessThan(r * 0.13);
        expect(box.max.y / 2, `${id} ${wheel}`).toBeCloseTo(r, 0.5);
      }
    }
  });

  it("le rover : six roues, les deux du milieu droites dans le virage", async () => {
    const kart = await build("rover");
    const { wheels } = inner(kart);
    expect(wheels).toHaveLength(6);
    kart.update(1 / 60, { speed: 5, steer: 1, boost: 0 });
    expect(wheels[0].pivot.rotation.y).not.toBe(0);
    expect(wheels[4].pivot.rotation.y).toBe(0);
    // (la fumée et les traînées : aux deux roues arrière seulement)
    const { trails } = kart as unknown as { trails: Object3D[] };
    expect(trails).toHaveLength(2);
  });

  it("le traîneau : ses patins au sol, sans roue, quels que soient les pneus et l'allure", async () => {
    for (const wheel of ["slick", "classique", "tout-terrain"]) {
      const kart = await build("traineau", wheel);
      const { body, wheels } = inner(kart);
      for (const { pivot } of wheels) {
        expect(new Box3().setFromObject(pivot, true).isEmpty()).toBe(true);
      }
      for (const state of [
        { speed: 0, steer: 0, boost: 0 },
        { speed: 10, steer: 1, boost: 1 },
        { speed: 10, steer: 1, boost: 0, drift: 1 },
      ]) {
        kart.update(1 / 60, state);
        kart.group.updateMatrixWorld(true);
        const low = new Box3().setFromObject(body, true).min.y;
        expect(low, wheel).toBeGreaterThan(-0.02);
        expect(low, wheel).toBeLessThan(0.05);
      }
    }
  });

  it("le nuage : aucune roue, il flotte à la même hauteur quels que soient les pneus", async () => {
    for (const wheel of ["slick", "classique", "tout-terrain"]) {
      const kart = await build("nuage", wheel);
      const { body, wheels } = inner(kart);
      for (const { pivot } of wheels) {
        expect(new Box3().setFromObject(pivot, true).isEmpty()).toBe(true);
      }
      for (const state of [
        { speed: 0, steer: 0, boost: 0 },
        { speed: 10, steer: 1, boost: 1 },
        { speed: 10, steer: 1, boost: 0, drift: 1 },
        { speed: 10, steer: 0, boost: 0, claws: 1, studs: 1, obsidian: 1 },
      ]) {
        for (let k = 0; k < 9; k++) {
          kart.update(1 / 3, state);
          kart.group.updateMatrixWorld(true);
          const low = new Box3().setFromObject(body, true).min.y;
          expect(low, wheel).toBeGreaterThan(0.01);
          expect(low, wheel).toBeLessThan(0.2);
        }
      }
    }
  });

  it("le nuage laisse un peu de vapeur en roulant, rien à l'arrêt ni de loin", async () => {
    const kart = await build("nuage");
    const fx = { up: new Vector3(0, 1, 0), puff: vi.fn(), spark: vi.fn() };
    const run = (speed: number, far = false) => {
      fx.puff.mockClear();
      for (let k = 0; k < 60; k++) {
        const state = { speed, steer: 0, boost: 0 };
        kart.update(1 / 60, state, fx as unknown as DriftFx, far);
      }
      return fx.puff.mock.calls.length;
    };
    expect(run(0)).toBe(0);
    expect(run(10, true)).toBe(0);
    expect(run(10)).toBeGreaterThan(3);
    expect(run(10)).toBeLessThan(8);
  });

  it("la fusée : trois roues, celle de l'avant seule au milieu, une grosse flamme qui grossit au turbo", async () => {
    const kart = await build("fusee");
    const { wheels } = inner(kart);
    expect(wheels.map(({ pivot }) => Math.sign(pivot.position.x))).toEqual([
      0, -1, 1,
    ]);
    const { flames } = kart as unknown as { flames: Object3D[] };
    const size = (boost: number) => {
      kart.update(1 / 60, { speed: 10, steer: 0, boost });
      return flames[0].scale.clone();
    };
    const [plain, boosted] = [size(0), size(1)];
    expect(plain.x).toBeGreaterThan(2);
    expect(boosted.x).toBeGreaterThan(plain.x);
    expect(boosted.z).toBeGreaterThan(plain.z);
  });

  it("le tracteur : de grandes roues arrière", async () => {
    const { wheels } = inner(await build("tracteur"));
    expect(wheels[2].r).toBeGreaterThan(wheels[0].r * 1.3);
  });

  it("la moto se penche dans le virage (à droite : x négatif), le kart non", async () => {
    const top = (kart: Kart3d) =>
      new Vector3(0, 1, 0).applyQuaternion(inner(kart).root.quaternion).x;
    for (const [id, lean] of [
      ["moto-neon", true],
      ["kart", false],
    ] as const) {
      const kart = await build(id);
      for (let i = 0; i < 60; i++) {
        kart.update(1 / 60, { speed: 10, steer: 1, boost: 0 });
      }
      expect(top(kart) < -0.1, id).toBe(lean);
    }
  });

  it("à moto, chaque pilote a les pieds sur les cale-pieds et les mains au guidon", async () => {
    for (const driver of Object.keys(PILOT_LOOKS)) {
      const kart = await build("moto-neon", "classique", driver);
      kart.update(1 / 60, { speed: 5, steer: 0, boost: 0 });
      kart.group.updateMatrixWorld(true);
      const at = (name: string) =>
        kart.group.getObjectByName(name)!.getWorldPosition(new Vector3());
      const [left, right, foot] = [at("handL"), at("handR"), at("footL")];
      expect(left.x, driver).toBeCloseTo(-right.x, 2);
      expect(left.y, driver).toBeCloseTo(right.y, 2);
      // (en hauteurs de pied : la moto grandit avec son pilote, petit ou lourd)
      expect(left.y / foot.y, driver).toBeGreaterThan(1.6);
      expect(left.y / foot.y, driver).toBeLessThan(2);
      expect(foot.x / foot.y, driver).toBeGreaterThan(0.4);
      expect(foot.x / foot.y, driver).toBeLessThan(0.8);
    }
  }, 30_000);

  /** Les couleurs du pilote monté (celles de la tenue, ou de l'original) */
  const colours = (kart: Kart3d) => {
    const found = new Set<string>();
    kart.group.traverse((o) => {
      const mesh = o as SkinnedMesh;
      if (mesh.isSkinnedMesh) {
        const { array } = mesh.geometry.getAttribute("color") ?? { array: [] };
        for (let i = 0; i < array.length; i += 3) {
          found.add([0, 1, 2].map((k) => array[i + k].toFixed(3)).join());
        }
      }
    });
    return found;
  };

  it.each(OUTFITS.map((o) => [o.driverId, o.model] as const))(
    "%s en tenue : assis au même endroit, les mains et la tête où elles étaient",
    async (driver, model) => {
      for (const vehicle of ["kart", "moto-neon"]) {
        const plain = await build(vehicle, "classique", driver);
        const dressed = await build(vehicle, "classique", driver, model);
        expect(colours(dressed)).not.toEqual(colours(plain));
        for (const state of [
          { speed: 0, steer: 0, boost: 0 },
          { speed: 14, steer: 1, boost: 1 },
        ]) {
          for (const kart of [plain, dressed]) {
            kart.update(1 / 60, state);
            kart.group.updateMatrixWorld(true);
          }
          for (const name of ["head", "handL", "handR", "footL", "footR"]) {
            const [a, b] = [plain, dressed].map((kart) =>
              kart.group.getObjectByName(name)!.getWorldPosition(new Vector3())
            );
            expect(a.distanceTo(b), `${vehicle} ${name}`).toBeLessThan(0.01);
          }
        }
        plain.dispose();
        dressed.dispose();
      }
    },
    30_000
  );

  it("le fichier de la tenue absent : le pilote d'origine, sans erreur", async () => {
    const plain = await build("kart", "classique", "loki");
    const lost = await build("kart", "classique", "loki", "loki-perdue");
    expect(colours(plain).size).toBeGreaterThan(0);
    expect(colours(lost)).toEqual(colours(plain));
  });

  it("à moto, le pilote a les cuisses écartées", async () => {
    const spread = async (id: string) => {
      const kart = await build(id);
      const at = (name: string) => {
        const found = kart.group.getObjectByName(name);
        expect(found, name).toBeTruthy();
        return found!.getWorldPosition(new Vector3());
      };
      return Math.abs(at("shinL").x - at("shinR").x);
    };
    expect(await spread("moto-neon")).toBeGreaterThan(
      (await spread("kart")) * 1.3
    );
  });

  it.each(VEHICLES.map((v) => v.id))(
    "%s : les mains tiennent le volant, droit comme tourné",
    async (id) => {
      const kart = await build(id, "classique", "turbo-tina");
      const { steer } = (kart as unknown as { vehicle: { steer: Object3D } })
        .vehicle;
      const { grip } = (kart as unknown as { pilot: { grip: Grip } }).pilot;
      for (const turn of [0, 0.5, 1, -1]) {
        kart.update(1 / 60, { speed: 5, steer: turn, boost: 0 });
        kart.group.updateMatrixWorld(true);
        for (const [name, side] of [
          ["handL", 1],
          ["handR", -1],
        ] as const) {
          const hand = kart.group.getObjectByName(name)!;
          // (sur un volant rond, la main glisse : la moitié du tour)
          const slide = grip.ring ? turn * 1.3 * 0.5 : 0;
          const rim = steer.localToWorld(
            new Vector3(grip.at.x * side, grip.at.y, grip.at.z).applyAxisAngle(
              new Vector3(0, 0, 1),
              slide
            )
          );
          const size = kart.group.getWorldScale(new Vector3()).x;
          // (la jante à portée de doigts : 6 cm du poignet, au creux de la main)
          const far = rim.distanceTo(hand.getWorldPosition(new Vector3()));
          expect(far / size, `${id} ${turn} ${name}`).toBeGreaterThan(0.045);
          expect(far / size, `${id} ${turn} ${name}`).toBeLessThan(0.066);
        }
      }
      kart.dispose();
    },
    30_000
  );

  it("les petits appareils : le pilote économique, le même squelette, moitié moins de triangles", async () => {
    const { fs } = await node();
    for (const id of [...LIGHT_PILOTS].flatMap((k) => [k, k + "-tenue"])) {
      const count = (name: string) => {
        const file = fs.readFileSync(`src/assets/models/${name}.glb`);
        const bytes = new Uint8Array(file);
        const size = new DataView(bytes.buffer).getUint32(12, true);
        const json = JSON.parse(
          new TextDecoder().decode(bytes.subarray(20, 20 + size))
        );
        const names = json.skins[0].joints
          .map((k: number) => json.nodes[k].name)
          .sort();
        const triangles = json.meshes[0].primitives.reduce(
          (sum: number, { indices }: { indices: number }) =>
            sum + json.accessors[indices].count / 3,
          0
        );
        return { names, triangles };
      };
      const [full, light] = [count(id), count(id + "-eco")];
      expect(light.names, id).toEqual(full.names);
      expect(light.triangles, id).toBeLessThan(full.triangles * 0.6);
      const mini = count(id + "-mini");
      expect(mini.names, id).toEqual(full.names);
      expect(mini.triangles, id).toBeLessThan(1300);
      expect(full.triangles, id).toBeLessThan(9600);
    }
  });

  it("les véhicules et les roues légers : mêmes noms, mêmes attaches, bien moins de triangles", async () => {
    const { fs } = await node();
    const read = (name: string) => {
      const file = fs.readFileSync(`src/assets/models/${name}.glb`);
      const bytes = new Uint8Array(file);
      const size = new DataView(bytes.buffer).getUint32(12, true);
      const { nodes, meshes, accessors, materials } = JSON.parse(
        new TextDecoder().decode(bytes.subarray(20, 20 + size))
      );
      const mounts: Record<string, unknown> = {};
      let triangles = 0;
      for (const node of nodes) {
        const { mesh, translation, scale, extras } = node;
        // (« body.001 » : les numéros de Blender, que `find` de kart3d.ts accepte)
        const name = node.name.replace(/\.\d{3}$/, "");
        // (une pièce dont plus rien ne se voit de loin : son nom reste, vide)
        if (/^[mw]_/.test(name)) {
          mounts[name] = {
            at: (translation ?? [0, 0, 0]).map((k: number) => k.toFixed(3)),
            scale,
          };
          continue;
        }
        mounts[name] = extras ?? null;
        if (mesh === undefined) {
          continue;
        }
        for (const { indices } of meshes[mesh].primitives) {
          triangles += accessors[indices].count / 3;
        }
      }
      const roles = materials
        .map(({ name }: { name: string }) => name)
        .filter((name: string) => /_(paint|stripe|pin)$/.test(name))
        .sort();
      return { mounts, triangles, roles };
    };
    for (const id of LIGHT_PARTS) {
      const wheel = id.startsWith("wheel-");
      const [full, eco, mini] = ["", "-eco", "-mini"].map((k) => read(id + k));
      if (!wheel) {
        expect(eco.mounts, id).toEqual(full.mounts);
        expect(mini.mounts, id).toEqual(full.mounts);
        expect(eco.roles, id).toEqual(full.roles);
        // (le liseré, 1 cm de large : perdu de loin)
        expect(
          full.roles.filter(
            (name: string) =>
              !name.endsWith("_pin") && !mini.roles.includes(name)
          ),
          id
        ).toEqual([]);
      }
      expect(eco.triangles, id).toBeLessThan(full.triangles * 0.6);
      expect(mini.triangles, id).toBeLessThan(wheel ? 101 : 1550);
    }
  });

  it("de loin, le kart le plus léger prend la place de l'autre, à la même taille", async () => {
    const kart = await build("kart", "classique", "dark-bald");
    const { near, distant } = (
      kart as unknown as { bodies: { near: Object3D[]; distant: Object3D[] } }
    ).bodies;
    const root = distant.find((o) => !(o as SkinnedMesh).isSkinnedMesh)!;
    const plain = near.filter((o) => !(o as SkinnedMesh).isSkinnedMesh);
    const state = { speed: 0, steer: 0, boost: 0 };
    const drawn = (list: Object3D[]) => {
      const meshes: Mesh[] = [];
      for (const o of list) {
        o.traverseVisible((child) => {
          const mesh = child as Mesh;
          if (mesh.isMesh && (mesh.material as Material).visible) {
            meshes.push(mesh);
          }
        });
      }
      return meshes;
    };
    const box = (list: Object3D[]) => {
      const all = new Box3();
      for (const mesh of drawn(list)) {
        all.expandByObject(mesh, true);
      }
      return all;
    };
    const before = drawn(plain).length;
    const a = box(plain);
    expect(drawn([root])).toHaveLength(0);
    kart.update(0, state, undefined, true);
    kart.group.updateMatrixWorld(true);
    expect(drawn(plain)).toHaveLength(0);
    // (un seul maillage : carrosserie, volant et roues)
    expect(drawn([root])).toHaveLength(1);
    const b = box([root]);
    expect(a.min.distanceTo(b.min)).toBeLessThan(0.08);
    expect(a.max.distanceTo(b.max)).toBeLessThan(0.08);
    kart.update(0, state);
    expect(drawn(plain)).toHaveLength(before);
    expect(drawn([root])).toHaveLength(0);
    kart.dispose();
  });

  it("de loin, le pilote le plus léger prend sa place, sur les mêmes os", async () => {
    for (const outfit of [undefined, "dark-bald-tenue"]) {
      const kart = await build("kart", "classique", "dark-bald", outfit);
      const { near, distant } = (
        kart as unknown as {
          bodies: { near: SkinnedMesh[]; distant: SkinnedMesh[] };
        }
      ).bodies;
      const seen = (list: SkinnedMesh[]) => list.map(({ visible }) => visible);
      expect(near.length).toBeGreaterThan(0);
      expect(distant.length).toBeGreaterThan(0);
      expect(distant.length).toBeLessThanOrEqual(near.length);
      const state = { speed: 5, steer: 1, boost: 0 };
      kart.update(1 / 60, state);
      expect(seen(near)).not.toContain(false);
      expect(seen(distant)).not.toContain(true);
      kart.group.updateMatrixWorld(true);
      const box = (list: SkinnedMesh[]) => {
        const all = new Box3();
        for (const mesh of list) {
          all.expandByObject(mesh, true);
        }
        return all;
      };
      const [a, b] = [box(near), box(distant)];
      expect(a.min.distanceTo(b.min)).toBeLessThan(0.12);
      expect(a.max.distanceTo(b.max)).toBeLessThan(0.12);
      kart.update(1 / 60, state, undefined, true);
      expect(seen(near)).not.toContain(true);
      expect(seen(distant)).not.toContain(false);
      kart.dispose();
    }
  });
});
