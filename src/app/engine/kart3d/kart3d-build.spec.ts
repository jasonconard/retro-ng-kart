import { Box3, Object3D, TextureLoader, Vector3 } from "three/webgpu";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DEFAULT_EFFECTS } from "../../menu/menu-state.service";
import { VEHICLES } from "../../menu/catalog";
import { node } from "../ai/testing/circuit-files";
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

  async function build(vehicle: string, wheel = "classique", accessory = "") {
    const kart = await Kart3d.create({
      driver: "tooney",
      vehicle,
      wheel,
      accessory,
      effects: DEFAULT_EFFECTS,
    } as Parameters<typeof Kart3d.create>[0]);
    kart!.group.updateMatrixWorld(true);
    return kart!;
  }
  const inner = (kart: Kart3d) =>
    (
      kart as unknown as {
        vehicle: {
          root: Object3D;
          wheels: { pivot: Object3D; r: number }[];
        };
      }
    ).vehicle;

  it.each(VEHICLES.map((v) => v.id))(
    "%s : ses roues touchent le sol",
    async (id) => {
      for (const wheel of ["slick", "classique", "tout-terrain"]) {
        const kart = await build(id, wheel);
        for (const { pivot, r } of inner(kart).wheels) {
          const box = new Box3().setFromObject(pivot, true);
          // (les crampons du tout-terrain dépassent un peu du rayon)
          expect(Math.abs(box.min.y), `${id} ${wheel}`).toBeLessThan(r * 0.13);
          expect(box.max.y / 2, `${id} ${wheel}`).toBeCloseTo(r, 0.5);
        }
      }
    }
  );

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
});
