import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  LinearSRGBColorSpace,
  Mesh,
  MeshBasicMaterial,
  Vector2,
} from "three";
import { setHubGroundBiomes } from "./hub-ground";
import { GLOW, litByHub } from "./hub-light";
import { hubNodes } from "./hub-node-materials";
import { ShoreVertex, clipShore } from "./hub-shore";
import { FAR_RIVER } from "./hub-water";
import {
  ATTR_BIOME,
  ATTR_LAVA,
  ATTR_WATER,
  IslandInfo,
  NO_BIOME,
  pointWords,
} from "./island";

/** A colour as it is (0 to 255 a channel): the hub's light shades it */
export function farColor(rgb: readonly number[]): [number, number, number] {
  const { r, g, b } = new Color().setRGB(
    rgb[0] / 255,
    rgb[1] / 255,
    rgb[2] / 255,
    LinearSRGBColorSpace
  );
  return [r, g, b];
}

/** Facets for the far ground's material: their colours, their biome's weather */
export class FarFacets {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly biomes: number[] = [];

  /** A triangle (the scene's axes); `biome` NO_BIOME: its colour alone */
  add(
    corners: readonly (readonly number[])[],
    rgb: readonly number[],
    biome = NO_BIOME,
    glow = 0
  ) {
    this.biomes.push(biome, biome, biome);
    for (const corner of corners) {
      this.positions.push(corner[0], corner[1], corner[2]);
      // (the colors as they are: the hub's light shades them)
      this.colors.push(rgb[0] + glow, rgb[1], rgb[2]);
    }
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new Float32BufferAttribute(this.positions, 3)
    );
    geometry.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute(
      "hubBiome",
      new Float32BufferAttribute(this.biomes, 1)
    );
    geometry.setAttribute("hubCentre", facetCentres(this.positions));
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/** Each facet's middle (x, y) on its three corners (tsl farHoleLit) */
export function facetCentres(
  positions: ArrayLike<number>
): Float32BufferAttribute {
  const count = positions.length / 3;
  const centres = new Float32Array(count * 2);
  for (let v = 0; v < count; v += 3) {
    const p = v * 3;
    const x = (positions[p] + positions[p + 3] + positions[p + 6]) / 3;
    const y = (positions[p + 1] + positions[p + 4] + positions[p + 7]) / 3;
    for (let k = v; k < v + 3; k++) {
      centres[k * 2] = x;
      centres[k * 2 + 1] = y;
    }
  }
  return new Float32BufferAttribute(centres, 2);
}

/** A coarse grid of the ground: its points (words as the regions'), where they lie */
export interface FarGrid {
  cols: number;
  rows: number;
  heights: ArrayLike<number>;
  attrs: ArrayLike<number>;
  /** A column's, a row's place (map px) */
  px: (a: number) => number;
  py: (b: number) => number;
}

/** Its facets, the sea's left out: the shores and the lava cut along their edge */
export function farGround(
  info: Pick<
    IslandInfo,
    "biomes" | "heightUnit" | "iceColor" | "lavaColor" | "lavaTints"
  >,
  facets: FarFacets,
  { cols, rows, heights, attrs, px, py }: FarGrid,
  /** Deux biomes dans une facette : coupée entre les deux (une plage sans dents) */
  smooth = false
) {
  const biomes = info.biomes.map((biome) => farColor(biome.color));
  const ice = farColor(info.iceColor);
  const snow = info.biomes.findIndex((biome) => biome.id === "snow");
  const lava = farColor(info.lavaColor);
  // (the lava of another tint: the toxic lab's poison, island.json lavaTints)
  const lavaTints = (info.lavaTints ?? []).map((tint) => ({
    ...tint,
    rgb: farColor(tint.color),
  }));
  const lavaAt = (v: number[][]) => {
    const x = v[0][0];
    const y = -v[0][1];
    const tint = lavaTints.find(
      (t) => x >= t.x && x <= t.x + t.width && y >= t.y && y <= t.y + t.height
    );
    return tint ? tint.rgb : lava;
  };

  const point = (a: number, b: number) => b * cols + a;
  const xyz = (q: ShoreVertex) => [q.x, q.y, q.z];
  const tri = (p: number[]) => {
    const as = p.map((k) => attrs[k]);
    if (as.every((t) => t & ATTR_WATER && (t & ATTR_BIOME) === 0)) {
      return;
    }
    const v = p.map((k): [number, number, number] => {
      const a = k % cols;
      const b = Math.floor(k / cols);
      return [px(a), -py(b), heights[k] * info.heightUnit];
    });
    const wetFlags = as.map((t) => (t & ATTR_WATER) !== 0);
    const wet = wetFlags.filter(Boolean).length;
    if (wet === 1 || wet === 2) {
      // A shore: cut along the waterline (the sea's part: the plane below shows it)
      const w = wetFlags.indexOf(true);
      const sea = (as[w] & ATTR_BIOME) === 0;
      const frozen = (as[w] & ATTR_BIOME) === snow;
      const landBiome = as[wetFlags.indexOf(false)] & ATTR_BIOME;
      clipShore(
        v,
        wetFlags,
        (a, b, c) => {
          if (!sea) {
            facets.add(
              [xyz(a), xyz(b), xyz(c)],
              frozen ? ice : FAR_RIVER,
              frozen ? snow : NO_BIOME,
              0
            );
          }
        },
        (a, b, c) =>
          facets.add([xyz(a), xyz(b), xyz(c)], biomes[landBiome], landBiome, 0)
      );
      return;
    }
    const hotFlags = as.map((t) => (t & ATTR_LAVA) !== 0);
    const hot = hotFlags.filter(Boolean).length;
    if (wet === 0 && (hot === 1 || hot === 2)) {
      // The lava's edge: cut halfway as a shore (no lava climbing the banks in teeth)
      const landBiome = as[hotFlags.indexOf(false)] & ATTR_BIOME;
      clipShore(
        v,
        hotFlags,
        (a, b, c) =>
          facets.add([xyz(a), xyz(b), xyz(c)], lavaAt(v), NO_BIOME, GLOW),
        (a, b, c) =>
          facets.add([xyz(a), xyz(b), xyz(c)], biomes[landBiome], landBiome, 0)
      );
      return;
    }
    if (smooth && wet === 0 && hot === 0) {
      const kinds = as.map((t) => t & ATTR_BIOME);
      const odd = kinds.findIndex(
        (kind, k) =>
          kind !== kinds[(k + 1) % 3] &&
          kinds[(k + 1) % 3] === kinds[(k + 2) % 3]
      );
      if (odd >= 0) {
        const [o, a, b] = [0, 1, 2].map((k) => v[(odd + k) % 3]);
        const between = (end: number[]) => end.map((c, k) => (c + o[k]) / 2);
        const [toA, toB] = [between(a), between(b)];
        const other = kinds[(odd + 1) % 3];
        facets.add([o, toA, toB], biomes[kinds[odd]], kinds[odd]);
        facets.add([toA, a, b], biomes[other], other);
        facets.add([toA, b, toB], biomes[other], other);
        return;
      }
    }
    let rgb: number[];
    let glow = 0;
    const b1 = as[1] & ATTR_BIOME;
    let biome = b1 === (as[2] & ATTR_BIOME) ? b1 : as[0] & ATTR_BIOME;
    if (as.filter((t) => t & ATTR_LAVA).length >= 2) {
      rgb = lavaAt(v);
      glow = GLOW;
      biome = NO_BIOME;
    } else if (wet === 3) {
      const frozen = as.some((t) => (t & ATTR_BIOME) === snow);
      rgb = frozen ? ice : FAR_RIVER;
      biome = frozen ? snow : NO_BIOME;
    } else {
      rgb = biomes[biome];
    }
    facets.add(v, rgb, biome, glow);
  };
  for (let b = 0; b < rows - 1; b++) {
    for (let a = 0; a < cols - 1; a++) {
      tri([point(a, b), point(a + 1, b), point(a + 1, b + 1)]);
      tri([point(a, b), point(a + 1, b + 1), point(a, b + 1)]);
    }
  }
}

/**
 * The whole island, coarse (tools/hub/far_terrain.py: a point every few cells, the
 * peaks kept), drawn beyond the chunks: the mountains and the volcano on the horizon.
 * Its facets near the camera are not drawn (the chunks are, there: farHoleLit). Its shores
 * are cut along the waterline as the chunks' (the sea's part left to the plane below),
 * its rivers and lakes in the water's own tones (hub-water.ts FAR_WATER: the shore
 * map's bands and shallows, read in the ground's shader on the water's facets only), so
 * that a river and its fords keep their colors from afar to the chunks.
 *
 * Both sides drawn, as the chunks: the facets wind clockwise seen from above (their y
 * flipped); front faces alone, the ground seen from a height was left out and the
 * sea's plane under it (white: its foam) showed in its place.
 */

export class FarTerrain {
  readonly mesh: Mesh;
  private readonly uniforms = {
    uCamera: { value: new Vector2() },
    uHole: { value: 0 },
  };

  private constructor(info: IslandInfo, data: ArrayBuffer) {
    const [cols, rows, step] = new Int32Array(data, 0, 3);
    const count = cols * rows;
    const heights = new Int16Array(data.slice(12, 12 + count * 2));
    // (the flags, then the biomes from format 2: the points' words, as the regions')
    const attrs = pointWords(
      new Uint8Array(data, 12 + count * 2, count),
      (info.format ?? 1) >= 2
        ? new Uint8Array(data, 12 + count * 3, count)
        : null
    );
    const cell = info.cell;
    const lastI = info.cols - 1;
    const lastJ = info.rows - 1;
    const facets = new FarFacets();
    farGround(info, facets, {
      cols,
      rows,
      heights,
      attrs,
      px: (a) => Math.min(a * step, lastI) * cell,
      py: (b) => Math.min(b * step, lastJ) * cell,
    });
    const geometry = facets.geometry();

    setHubGroundBiomes(info.biomes);
    // (the far water, the ground's look and the decals, the hole)
    const nodes = hubNodes();
    const material = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
      nodes?.chain(
        nodes.farWater(),
        nodes.ground("far"),
        nodes.farHole(this.uniforms),
        // (au-delà de la portée des ombres au sol : rien à lire)
        { shadow: "none" }
      )
    );
    this.mesh = new Mesh(geometry, material);
    this.mesh.matrixAutoUpdate = false;
  }

  static async load(
    base: string,
    info: IslandInfo
  ): Promise<FarTerrain | null> {
    const response = await fetch(`${base}far.bin`);
    if (!response.ok) {
      return null;
    }
    return new FarTerrain(info, await response.arrayBuffer());
  }

  /** Drops the coarse ground within `radius` of the camera (world x, y) */
  update(x: number, y: number, radius: number) {
    this.uniforms.uCamera.value.set(x, y);
    this.uniforms.uHole.value = radius;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshBasicMaterial).dispose();
  }
}
