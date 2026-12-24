import { CARNET_REGIONS } from "../../../engine/hub/carnet/carnet-catalog";
import { ZONE_FADE, type MapIndex, zoneNames } from "./map-zones";

const FILE = "src/assets/hub/island1/map/index.json";

describe("map-zones : les zones de la grande carte", () => {
  let index: MapIndex;
  let there: (path: string) => boolean;

  beforeAll(async () => {
    const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
      readFileSync(path: string, encoding: "utf8"): string;
      existsSync(path: string): boolean;
    };
    index = JSON.parse(fs.readFileSync(FILE, "utf8")) as MapIndex;
    there = (path) => fs.existsSync(path);
  });

  const at = (scale: number) => (x: number, y: number) =>
    [x * scale, y * scale] as [number, number];

  it("a chaque région du carnet, sauf le littoral (il fait le tour)", () => {
    expect(index.zones.map((z) => z.id).sort()).toEqual(
      CARNET_REGIONS.map((r) => r.id)
        .filter((id) => id !== "cote")
        .sort()
    );
  });

  it("a tous les carrés de son index, des lignes entières", () => {
    for (const { scale, tiles } of index.levels) {
      for (const key of tiles) {
        expect(there(FILE.replace("index.json", `${scale}/${key}.webp`))).toBe(
          true
        );
      }
    }
    for (const line of [...index.borders, ...index.edges]) {
      expect(line.length % 2).toBe(0);
      expect(line.length).toBeGreaterThanOrEqual(4);
    }
  });

  it("écrit les noms carte entière, sans qu'ils se touchent", () => {
    const scale = 0.031;
    const names = zoneNames(index.zones, 1, scale, at(scale));
    expect(names.length).toBe(index.zones.length);
    for (const [i, a] of names.entries()) {
      expect(a.opacity).toBe(1);
      for (const b of names.slice(i + 1)) {
        const apart =
          a.box[2] <= b.box[0] ||
          b.box[2] <= a.box[0] ||
          a.box[3] <= b.box[1] ||
          b.box[3] <= a.box[1];
        expect(apart, `${a.name} / ${b.name}`).toBe(true);
      }
    }
  });

  it("les efface en s'approchant", () => {
    const [full, gone] = ZONE_FADE;
    const middle = zoneNames(index.zones, (full + gone) / 2, 0.1, at(0.1));
    expect(middle[0].opacity).toBeCloseTo(0.5);
    expect(zoneNames(index.zones, gone, 0.1, at(0.1))).toEqual([]);
  });
});
