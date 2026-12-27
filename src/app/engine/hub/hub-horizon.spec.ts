import { Group } from "three";
import { describe, expect, it } from "vitest";
import {
  HorizonData,
  HorizonKind,
  HubHorizon,
  horizonGeometry,
  horizonShape,
  horizonTiles,
  readHorizon,
} from "./hub-horizon";
import { GLOW, LAMP } from "./hub-light";
import { HUB_PROFILES } from "./hub-profile";
import { propModel } from "./hub-props";
import { HUB_PROP_SCALE } from "./island";
import { FOG_CLEAR, fogRange } from "./weather/hub-weather-fx";

const ISLAND = "src/assets/hub/island1/";

interface NodeFs {
  readFileSync(path: string): Uint8Array;
}

async function islandHorizon(): Promise<HorizonData> {
  const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;
  const head = JSON.parse(
    new TextDecoder().decode(fs.readFileSync(`${ISLAND}horizon.json`))
  );
  const file = fs.readFileSync(`${ISLAND}horizon.bin`);
  expect(file.byteLength).toBe(head.count * 12);
  return readHorizon(head, new Uint8Array(file).buffer);
}

const kind = (shape: HorizonKind["shape"]): HorizonKind => ({
  type: "x",
  variant: 0,
  shape,
  size: [20, 16, 30],
  low: [100, 100, 100],
  high: [200, 200, 200],
});

const SHAPES: HorizonKind["shape"][] = [
  "cone",
  "crown",
  "palm",
  "cap",
  "house",
  "tower",
  "rock",
];

/** Deux arbres dans un secteur, un dans un autre */
function small(): HorizonData {
  return {
    tile: 1000,
    count: 3,
    kinds: [kind("cone"), kind("house")],
    x: new Uint16Array([100, 200, 5500]),
    y: new Uint16Array([300, 400, 500]),
    ground: new Int16Array([10, 20, 30]),
    far: new Int16Array([15, 20, 25]),
    kind: new Uint8Array([0, 1, 0]),
    biome: new Uint8Array([4, 4, 5]),
    turn: new Uint8Array([0, 64, 0]),
    scale: new Uint8Array([50, 50, 50]),
  };
}

describe("les formes de l'horizon", () => {
  it.each(SHAPES)("%s : peu de triangles, posée au sol, à sa taille", (s) => {
    const { vertices, triangles } = horizonShape(kind(s));
    expect(triangles.length % 3).toBe(0);
    expect(triangles.length / 3).toBeLessThanOrEqual(22);
    expect(Math.max(...triangles)).toBeLessThan(vertices.length / 6);
    const z = vertices.filter((_, k) => k % 6 === 2);
    expect(Math.min(...z)).toBeGreaterThanOrEqual(0);
    expect(Math.min(...z)).toBeLessThan(5);
    expect(Math.max(...z)).toBeCloseTo(30);
  });

  it("les maisons s'allument la nuit, les grands champignons luisent", () => {
    const reds = (s: HorizonKind["shape"]) =>
      horizonShape(kind(s), 5).vertices.filter((_, k) => k % 6 === 3);
    for (const s of ["house", "tower"] as const) {
      expect(reds(s).some((red) => red >= LAMP)).toBe(true);
    }
    expect(reds("cap").some((red) => red >= GLOW && red < LAMP - 0.5)).toBe(
      true
    );
    expect(reds("crown").every((red) => red < 1.5)).toBe(true);
  });
});

describe("un secteur de l'horizon", () => {
  it("chaque élément à sa place, tourné, à l'échelle des décors", () => {
    const data = small();
    const tiles = horizonTiles(data);
    expect(tiles).toEqual([[0, 1], [2]]);
    const { geometry, origin } = horizonGeometry(data, tiles[0], (k) =>
      horizonShape(data.kinds[k])
    );
    expect(origin.toArray()).toEqual([500, -500, 0]);
    const position = geometry.getAttribute("position");
    // (la pointe du premier : son sixième sommet)
    expect(position.getX(5) + origin.x).toBeCloseTo(100);
    expect(position.getY(5) + origin.y).toBeCloseTo(-300);
    expect(position.getZ(5)).toBeCloseTo(10 + 30 * HUB_PROP_SCALE);
    const rise = geometry.getAttribute("hubRise");
    expect(rise.getX(5)).toBeCloseTo(30 * HUB_PROP_SCALE);
    expect(rise.getY(5)).toBe(5);
    expect(geometry.getAttribute("hubBiome").getX(5)).toBe(4);
  });

  it("dessiné dans la passe où il se trouve, pas hors de portée", () => {
    const [scene, farScene] = [new Group(), new Group()];
    const horizon = new HubHorizon(small(), scene, farScene, 1200, 9000, 1);
    expect(scene.children).toHaveLength(2);
    expect(farScene.children).toHaveLength(2);
    // (le premier secteur sous le kart, le second à 5 000 px)
    horizon.update(500, 500, 500, -500, 3000);
    expect(scene.children.map((m) => m.visible)).toEqual([false, false]);
    expect(farScene.children.map((m) => m.visible)).toEqual([false, true]);
    horizon.update(3500, 500, 3500, -500, 3000);
    expect(scene.children.map((m) => m.visible)).toEqual([true, true]);
    horizon.update(20_000, 500, 20_000, -500, 3000);
    expect(farScene.children.some((m) => m.visible)).toBe(false);
    horizon.show(false);
    horizon.update(3500, 500, 3500, -500, 3000);
    expect(scene.children.some((m) => m.visible)).toBe(false);
    horizon.dispose();
    expect(scene.children).toHaveLength(0);
  });
});

describe("l'horizon de l'île", () => {
  it("ses sortes ressemblent encore à leurs modèles", async () => {
    for (const { type, variant, size } of (await islandHorizon()).kinds) {
      const glowing = type.startsWith("glow");
      const model = propModel(
        type,
        false,
        variant && !glowing ? variant : undefined
      );
      expect(model, type).not.toBeNull();
      model!.computeBoundingBox();
      const { min, max } = model!.boundingBox!;
      expect(Math.abs(max.z / size[2] - 1), `${type} ${variant}`).toBeLessThan(
        0.15
      );
      expect(size[0], `${type} ${variant}`).toBeLessThan(
        (max.x - min.x) * 1.25 + 1
      );
    }
  });

  it("tient dans son budget de triangles, sur chaque appareil", async () => {
    const data = await islandHorizon();
    const cost = data.kinds.map((k) => horizonShape(k).triangles.length / 3);
    const total = data.kind.reduce((sum, k) => sum + cost[k], 0);
    expect(total).toBeLessThan(220_000);
    for (const profile of Object.values(HUB_PROFILES)) {
      expect(profile.horizonRange).toBeGreaterThan(profile.propRange * 2);
      // (fondus dans la brume avant de rentrer dans le sol, le plus loin des repères
      // compris ; jamais plus loin que par temps clair)
      expect(profile.hazeRange).toBeLessThanOrEqual(FOG_CLEAR[1]);
      expect(profile.hazeRange).toBeGreaterThan(profile.horizonRange);
      expect(fogRange(0, profile.hazeRange)[1]).toBe(profile.hazeRange);
      expect(fogRange(1, profile.hazeRange)).toEqual(fogRange(1));
      expect(profile.horizonKeep).toBeGreaterThan(0);
      expect(profile.horizonKeep).toBeLessThanOrEqual(1);
    }
  });
});
