import {
  Box3,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  Texture,
  TextureLoader,
  Vector3,
} from "three/webgpu";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VEHICLES } from "../../menu/catalog";
import { DEFAULT_EFFECTS } from "../../menu/menu-state.service";
import { PAINTS, paintThumb } from "../../menu/paints";
import { node } from "../ai/testing/circuit-files";
import {
  PAINT_HUES,
  dropPaint,
  isPaint,
  paintUv,
  takePaint,
} from "./kart-paint";
import { DriftFx } from "./drift-fx";
import { Kart3d, Kart3dLook } from "./kart3d";

describe("la pose d'une peinture sur la carrosserie (paintUv)", () => {
  const box = new Box3(new Vector3(-0.6, 0.1, -1.1), new Vector3(0.6, 0.7, 1));
  const at = (x: number, y: number, z: number) => paintUv(x, y, z, box);

  it("l'axe du dessus au milieu de la planche, un bord par flanc, le nez à droite", () => {
    expect(at(0, 0.7, 0)[1]).toBe(0.5);
    expect(at(0.6, 0.7, 0)[1]).toBeCloseTo(0.75);
    expect(at(-0.6, 0.7, 0)[1]).toBeCloseTo(0.25);
    expect(at(0.6, 0.1, 0)[1]).toBeCloseTo(1);
    expect(at(-0.6, 0.1, 0)[1]).toBeCloseTo(0);
    expect(at(0, 0.7, -1.1)[0]).toBeCloseTo(0);
    expect(at(0, 0.1, 1)[0]).toBeCloseTo(1);
    // (une face avant, toute au même z : le motif y avance quand même)
    expect(at(0.2, 0.3, 1)[0]).toBeGreaterThan(at(0.2, 0.6, 1)[0] + 0.03);
  });

  it("continue partout : aucun saut de motif d'un point à son voisin", () => {
    const step = 0.004;
    for (let i = 0; i < 4000; i++) {
      const point = [
        -0.6 + 1.2 * ((i * 0.618) % 1),
        0.1 + 0.6 * ((i * 0.414) % 1),
        -1.1 + 2.1 * ((i * 0.732) % 1),
      ] as const;
      const [u, v] = at(...point);
      for (const axis of [0, 1, 2]) {
        const next = point.map((c, k) => (k === axis ? c + step : c));
        const [u2, v2] = at(next[0], next[1], next[2]);
        expect(Math.abs(u2 - u) + Math.abs(v2 - v)).toBeLessThan(step * 1.6);
      }
      expect(Math.min(u, v)).toBeGreaterThanOrEqual(0);
      expect(Math.max(u, v)).toBeLessThanOrEqual(1);
    }
  });

  it("une pièce sans épaisseur ne donne jamais de NaN", () => {
    const flat = new Box3(new Vector3(0, 0, 0), new Vector3(0, 0, 0));
    for (const n of paintUv(0, 0, 0, flat)) {
      expect(Number.isFinite(n)).toBe(true);
    }
  });
});

describe("les planches des peintures", () => {
  it("une par peinture du catalogue, sa vignette, et rien d'oublié ; légères", async () => {
    const { fs } = await node();
    const ids = PAINTS.map((paint) => paint.id);
    expect(Object.keys(PAINT_HUES).sort()).toEqual([...ids].sort());
    expect(new Set(ids).size).toBe(ids.length);
    let total = 0;
    for (const paint of PAINTS) {
      const size = (path: string) => fs.readFileSync("src/" + path).length;
      const sheet = size(`assets/img/paints/${paint.id}.webp`);
      expect(sheet, paint.id).toBeLessThan(40_000);
      expect(size(paintThumb(paint)), paint.id).toBeLessThan(10_000);
      total += sheet;
      for (const hue of PAINT_HUES[paint.id]) {
        expect(hue).toMatch(/^#[\da-f]{6}$/);
      }
    }
    expect(total).toBeLessThan(700_000);
    expect(isPaint("damier")).toBe(true);
    expect(isPaint("peinture-2030")).toBe(false);
    expect(isPaint("toString")).toBe(false);
    expect(isPaint(undefined)).toBe(false);
  });
});

describe("un kart peint", () => {
  let missing = false;
  const loads: string[] = [];
  const disposed = vi.fn();

  beforeEach(() => {
    missing = false;
    loads.length = 0;
    disposed.mockClear();
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockImplementation(
      async function (this: GLTFLoader, url: string) {
        const { fs } = await node();
        const data = new Uint8Array(fs.readFileSync("src/" + url)).buffer;
        return new Promise<GLTF>((done, fail) =>
          this.parse(data, "", done, fail)
        );
      }
    );
    vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(
      async (url: string) => {
        loads.push(url);
        if (missing && url.includes("paints/")) {
          throw new Error("absente");
        }
        const texture = new Texture({ width: 4, height: 4 } as never);
        texture.addEventListener("dispose", () => disposed(url));
        return texture;
      }
    );
    const context: unknown = new Proxy(
      {},
      { get: () => () => ({ addColorStop: () => undefined }), set: () => true }
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      context as never
    );
  });
  afterEach(() => vi.restoreAllMocks());

  const build = async (vehicle: string, look: Partial<Kart3dLook> = {}) =>
    (await Kart3d.create({
      driver: "tooney",
      vehicle,
      wheel: "classique",
      accessory: null,
      effects: DEFAULT_EFFECTS,
      ...look,
    }))!;
  const drawn = (kart: Kart3d) => {
    const meshes: Mesh[] = [];
    kart.group.traverseVisible((o) => {
      const mesh = o as Mesh;
      if (mesh.isMesh && (mesh.material as MeshToonMaterial).visible) {
        meshes.push(mesh);
      }
    });
    return meshes;
  };
  const coatOf = (kart: Kart3d) =>
    drawn(kart).find((mesh) => mesh.name === "coat");
  const triangles = (meshes: Mesh[]) =>
    meshes.reduce(
      (sum, { geometry: g }) =>
        sum + (g.index?.count ?? g.getAttribute("position").count) / 3,
      0
    );
  /** Ce qui fait un pipeline : le matériau et les attributs, sans leurs valeurs */
  const recipe = (mesh: Mesh) => {
    const m = mesh.material as MeshToonMaterial;
    return {
      type: m.type,
      map: [m.map!.magFilter, m.map!.minFilter, m.map!.wrapS, m.map!.wrapT],
      space: m.map!.colorSpace,
      flags: [m.alphaTest, m.transparent, m.vertexColors, m.side, m.opacity],
      gradient: m.gradientMap!.uuid,
      color: m.color.getHex(),
      attributes: Object.entries(mesh.geometry.attributes)
        .map(([name, a]) => `${name}${a.itemSize}${a.normalized}`)
        .sort(),
      shadow: [mesh.castShadow, mesh.receiveShadow],
    };
  };

  it.each(VEHICLES.map(({ model }) => model!))(
    "%s : un seul maillage de plus, la recette de l'emblème (aucun pipeline), pas un triangle de plus",
    async (vehicle) => {
      const plain = await build(vehicle);
      const kart = await build(vehicle, { paint: "damier" });
      const coat = coatOf(kart)!;
      expect(coat, vehicle).toBeDefined();
      const emblem = drawn(kart).find(
        (mesh) => mesh !== coat && (mesh.material as MeshToonMaterial).alphaTest
      );
      // (un véhicule sans emblème : celui du kart, chargé avec l'île)
      if (emblem) {
        expect(recipe(coat)).toEqual(recipe(emblem));
      }
      expect(triangles(drawn(kart))).toBe(triangles(drawn(plain)));
      expect(drawn(kart).length).toBeLessThanOrEqual(drawn(plain).length + 1);
      // (assez de carrosserie pour que le motif se voie)
      expect(area(coat), vehicle).toBeGreaterThan(1.5);
      const uv = coat.geometry.getAttribute("uv").array;
      expect(uv.every((n) => n >= 0 && n <= 1)).toBe(true);
      plain.dispose();
      kart.dispose();
    }
  );

  it("sa planche chargée une fois pour tous, rendue avec le dernier kart qui la porte", async () => {
    const one = await build("kart", { paint: "flammes" });
    const two = await build("carpe", { paint: "flammes" });
    const sheets = () => loads.filter((url) => url.includes("paints/"));
    expect(sheets()).toEqual(["assets/img/paints/flammes.webp"]);
    one.dispose();
    // (rendu deux fois : compté une)
    one.dispose();
    await Promise.resolve();
    expect(disposed).not.toHaveBeenCalled();
    two.dispose();
    await Promise.resolve();
    expect(disposed).toHaveBeenCalledWith("assets/img/paints/flammes.webp");
    // (reportée : rechargée)
    (await build("kart", { paint: "flammes" })).dispose();
    expect(sheets()).toHaveLength(2);
    // (rendue sans être portée : rien)
    dropPaint("flammes");
    expect(await takePaint("flammes")).not.toBeNull();
    dropPaint("flammes");
  });

  it("la Météorite : ses cristaux brillent la nuit seulement, de près ; ses étoiles, dans un vrai saut", async () => {
    const kart = await build("kart", { paint: "meteorite" });
    const shine = kart.group.getObjectByName("shine") as Mesh;
    const fx = new DriftFx(kart.group, new Vector3(0, 1, 0));
    const star = vi.spyOn(fx, "star");
    const still = { speed: 8, steer: 0, boost: 0 };
    kart.update(0.02, still, fx);
    expect(shine.visible).toBe(false);
    fx.night = 1;
    kart.update(0.02, still, fx);
    expect(shine.visible).toBe(true);
    expect((shine.material as MeshBasicMaterial).opacity).toBeGreaterThan(0.5);
    // (de loin, ou sans les effets de la scène : éteinte)
    kart.update(0.02, still, fx, true);
    expect(shine.visible).toBe(false);
    const fly = (seconds: number, one = kart) => {
      for (let t = 0; t < seconds; t += 0.02) {
        one.update(0.02, { ...still, airborne: true }, fx);
      }
    };
    // (le petit saut du dérapage : rien)
    fly(0.24);
    kart.update(0.02, still, fx);
    fly(0.24);
    expect(star).not.toHaveBeenCalled();
    fly(1);
    expect(star.mock.calls.length).toBeGreaterThan(12);
    star.mockClear();
    const other = await build("kart", { paint: "pois" });
    fly(1, other);
    expect(star).not.toHaveBeenCalled();
    expect(other.group.getObjectByName("shine")).toBeUndefined();
    kart.dispose();
    other.dispose();
    await Promise.resolve();
    expect(disposed).toHaveBeenCalledWith(
      "assets/img/paints/meteorite-nuit.webp"
    );
  });

  it("inconnue ou absente : les couleurs du pilote ; la livrée légendaire passe devant", async () => {
    const kart = await build("kart", { paint: "peinture-2030" });
    expect(loads.some((url) => url.includes("paints/"))).toBe(false);
    expect(coatOf(kart)).toBeUndefined();
    missing = true;
    expect(coatOf(await build("kart", { paint: "zebre" }))).toBeUndefined();
    missing = false;
    expect(
      coatOf(await build("kart", { paint: "pois", legend: true }))
    ).toBeUndefined();
  });

  function area(mesh: Mesh): number {
    const p = mesh.geometry.getAttribute("position");
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    let sum = 0;
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i);
      b.fromBufferAttribute(p, i + 1).sub(a);
      c.fromBufferAttribute(p, i + 2).sub(a);
      sum += b.cross(c).length() / 2;
    }
    return sum;
  }
});
