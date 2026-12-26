import { LIGHT_PILOTS } from "../engine/kart3d/kart3d-looks";
import { node } from "../engine/ai/testing/circuit-files";
import { PILOT_LOOKS } from "../engine/kart3d/kart3d-looks";
import { OUTFITS, outfitOf, outfitPortrait } from "./outfits";

interface Gltf {
  nodes: { name: string; children?: number[]; mesh?: number }[];
  meshes: {
    primitives: { indices: number; attributes: Record<string, number> }[];
  }[];
  accessors: {
    count: number;
    bufferView: number;
    byteOffset?: number;
    componentType: number;
  }[];
  bufferViews: { byteOffset?: number }[];
  skins: { joints: number[] }[];
}

/** Un .glb : son JSON, ses données, son poids */
async function read(id: string) {
  const { fs } = await node();
  const file = fs.readFileSync(`src/assets/models/${id}.glb`);
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const size = view.getUint32(12, true);
  const gltf = JSON.parse(
    new TextDecoder().decode(file.subarray(20, 20 + size))
  ) as Gltf;
  return { gltf, view, data: 20 + size + 8, bytes: file.byteLength };
}

/** Chaque os et son parent */
function bones({ nodes, skins }: Gltf): Record<string, string> {
  const joints = new Set(skins.flatMap((skin) => skin.joints));
  return Object.fromEntries(
    [...joints].map((joint) => [
      nodes[joint].name,
      nodes.find((n) => n.children?.includes(joint))?.name ?? "",
    ])
  );
}

const triangles = (gltf: Gltf) =>
  gltf.meshes
    .flatMap((mesh) => mesh.primitives)
    .reduce((sum, p) => sum + gltf.accessors[p.indices].count / 3, 0);

/** Combien de points suivent surtout cet os */
function following({ gltf, view, data }: Awaited<ReturnType<typeof read>>) {
  const names = gltf.skins[0].joints.map((joint) => gltf.nodes[joint].name);
  const start = (i: number) => {
    const { bufferView, byteOffset = 0 } = gltf.accessors[i];
    return data + (gltf.bufferViews[bufferView].byteOffset ?? 0) + byteOffset;
  };
  const count: Record<string, number> = {};
  for (const { attributes } of gltf.meshes.flatMap((m) => m.primitives)) {
    const joints = attributes["JOINTS_0"];
    const weights = attributes["WEIGHTS_0"];
    // (les os sur un octet, les poids en flottants : comme Blender les écrit)
    expect(gltf.accessors[joints].componentType).toBe(5121);
    expect(gltf.accessors[weights].componentType).toBe(5126);
    for (let v = 0; v < gltf.accessors[joints].count; v++) {
      let best = 0;
      let most = 0;
      for (let k = 0; k < 4; k++) {
        const w = view.getFloat32(start(weights) + v * 16 + k * 4, true);
        if (w > most) {
          [best, most] = [view.getUint8(start(joints) + v * 4 + k), w];
        }
      }
      expect(most).toBeGreaterThan(0);
      count[names[best]] = (count[names[best]] ?? 0) + 1;
    }
  }
  return count;
}

describe("les tenues des pilotes", () => {
  it("une par pilote, chacune son identifiant court, son prix entre 600 et 1 500", () => {
    expect(OUTFITS.map((o) => o.driverId).sort()).toEqual(
      Object.keys(PILOT_LOOKS).sort()
    );
    expect(new Set(OUTFITS.map((o) => o.id)).size).toBe(OUTFITS.length);
    for (const outfit of OUTFITS) {
      // (la place prévue en ligne : multi-protocol.ts readLook)
      expect(outfit.id.length, outfit.id).toBeLessThanOrEqual(40);
      expect(outfit.price, outfit.id).toBeGreaterThanOrEqual(600);
      expect(outfit.price, outfit.id).toBeLessThanOrEqual(1500);
      expect(outfit.model).toBe(`${outfit.driverId}-tenue`);
      for (const key of [
        "name",
        "nameEn",
        "description",
        "descriptionEn",
      ] as const) {
        expect(outfit[key], `${outfit.id} ${key}`).toBeTruthy();
      }
    }
  });

  it("une tenue inconnue, ou d'un autre pilote : aucune", () => {
    expect(outfitOf("loki", "loki-vacances")?.model).toBe("loki-tenue");
    expect(outfitOf("tooney", "loki-vacances")).toBeNull();
    for (const odd of [undefined, null, "", "loki-2030", 3, {}]) {
      expect(outfitOf("loki", odd)).toBeNull();
    }
  });

  it.each(OUTFITS.map((o) => [o.driverId, o] as const))(
    "%s : les mêmes os que l'original, dans le budget",
    async (driver, outfit) => {
      const dressed = await read(outfit.model);
      const original = await read(driver);
      expect(bones(dressed.gltf)).toEqual(bones(original.gltf));
      expect(triangles(dressed.gltf)).toBeGreaterThanOrEqual(4000);
      // (plus pour les pilotes refaits : leur modèle économique va aux petits appareils)
      expect(triangles(dressed.gltf)).toBeLessThanOrEqual(
        LIGHT_PILOTS.has(driver) ? 9600 : 7500
      );
      expect(dressed.bytes).toBeLessThan(
        (LIGHT_PILOTS.has(driver) ? 340 : 300) * 1024
      );
      // (sa tête, ses mains, sa cape bougent avec lui : rien d'oublié sur un autre os)
      const count = following(dressed);
      for (const bone of Object.keys(following(original))) {
        expect(count[bone] ?? 0, bone).toBeGreaterThan(0);
      }
      expect(count["head"]).toBeGreaterThan(300);
    }
  );

  it.each(OUTFITS.map((o) => [o.driverId, o] as const))(
    "%s : son portrait pour la boutique, 256 px, moins de 25 Ko",
    async (_, outfit) => {
      const { fs } = await node();
      const file = fs.readFileSync("src/" + outfitPortrait(outfit));
      expect(file.byteLength).toBeLessThan(25 * 1024);
      const text = new TextDecoder("latin1").decode(file.subarray(0, 16));
      expect(text.slice(8, 15)).toBe("WEBPVP8");
      // (« VP8X » : largeur et hauteur moins un, sur trois octets ; bit 4 : transparent)
      expect(text[15]).toBe("X");
      expect(file[20] & 0x10).toBe(0x10);
      expect([file[24] + file[25] * 256, file[27] + file[28] * 256]).toEqual([
        255, 255,
      ]);
    }
  );
});
