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
import { setHubGroundBiomes, withHubGround } from "./hub-ground";
import { GLOW, litByHub } from "./hub-light";
import { hubNodes } from "./hub-node-materials";
import { ShoreVertex, clipShore } from "./hub-shore";
import { FAR_RIVER, FAR_WATER } from "./hub-water";
import {
  ATTR_BIOME,
  ATTR_LAVA,
  ATTR_WATER,
  IslandInfo,
  NO_BIOME,
  pointWords,
} from "./island";

/**
 * The whole island, coarse (tools/hub/far_terrain.py: a point every few cells, the
 * peaks kept), drawn beyond the chunks: the mountains and the volcano on the horizon.
 * Its fragments near the camera are dropped (the chunks are drawn there). Its shores
 * are cut along the waterline as the chunks' (the sea's part left to the plane below),
 * its rivers and lakes in the water's own tones (hub-water.ts FAR_WATER: the shore
 * map's bands and shallows, read in the ground's shader on the water's facets only), so
 * that a river and its fords keep their colors from afar to the chunks.
 *
 * Both sides drawn, as the chunks: the facets wind clockwise seen from above (their y
 * flipped); front faces alone, the ground seen from a height was left out and the
 * sea's plane under it (white: its foam) showed in its place.
 */
/** In the hub's light shader (hub-light.ts): where the albedo starts */
const FAR_WATER_ANCHOR = "float hubSwept = 0.0;";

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
    const px = (a: number) => Math.min(a * step, lastI) * cell;
    const py = (b: number) => Math.min(b * step, lastJ) * cell;

    const color = new Color();
    const linear = (rgb: [number, number, number]) => {
      color.setRGB(
        rgb[0] / 255,
        rgb[1] / 255,
        rgb[2] / 255,
        LinearSRGBColorSpace
      );
      return [color.r, color.g, color.b];
    };
    const biomes = info.biomes.map((biome) => linear(biome.color));
    const ice = linear(info.iceColor);
    const snow = info.biomes.findIndex((biome) => biome.id === "snow");
    const lava = linear(info.lavaColor);

    const positions: number[] = [];
    const colors: number[] = [];
    const vertexBiomes: number[] = [];
    const point = (a: number, b: number) => b * cols + a;
    const facet = (
      v: number[][],
      rgb: number[],
      biome: number,
      glow: number
    ) => {
      vertexBiomes.push(biome, biome, biome);
      for (const vertex of v) {
        positions.push(...vertex);
        // (the colors as they are: the hub's light shades them)
        colors.push(rgb[0] + glow, rgb[1], rgb[2]);
      }
    };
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
              facet(
                [xyz(a), xyz(b), xyz(c)],
                frozen ? ice : FAR_RIVER,
                frozen ? snow : NO_BIOME,
                0
              );
            }
          },
          (a, b, c) =>
            facet([xyz(a), xyz(b), xyz(c)], biomes[landBiome], landBiome, 0)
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
          (a, b, c) => facet([xyz(a), xyz(b), xyz(c)], lava, NO_BIOME, GLOW),
          (a, b, c) =>
            facet([xyz(a), xyz(b), xyz(c)], biomes[landBiome], landBiome, 0)
        );
        return;
      }
      let rgb: number[];
      let glow = 0;
      const b1 = as[1] & ATTR_BIOME;
      let biome = b1 === (as[2] & ATTR_BIOME) ? b1 : as[0] & ATTR_BIOME;
      if (as.filter((t) => t & ATTR_LAVA).length >= 2) {
        rgb = lava;
        glow = GLOW;
        biome = NO_BIOME;
      } else if (wet === 3) {
        const frozen = as.some((t) => (t & ATTR_BIOME) === snow);
        rgb = frozen ? ice : FAR_RIVER;
        biome = frozen ? snow : NO_BIOME;
      } else {
        rgb = biomes[biome];
      }
      facet(v, rgb, biome, glow);
    };
    for (let b = 0; b < rows - 1; b++) {
      for (let a = 0; a < cols - 1; a++) {
        tri([point(a, b), point(a + 1, b), point(a + 1, b + 1)]);
        tri([point(a, b), point(a + 1, b + 1), point(a, b + 1)]);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    geometry.setAttribute(
      "hubBiome",
      new Float32BufferAttribute(vertexBiomes, 1)
    );
    geometry.computeBoundingSphere();

    setHubGroundBiomes(info.biomes);
    // (a node renderer: the far water, the ground's look and the decals, the hole)
    const nodes = hubNodes();
    const material = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
      {
        ...withHubGround("far", {
          key: "-far",
          patch: (shader) => {
            Object.assign(shader.uniforms, this.uniforms, FAR_WATER.uniforms);
            shader.vertexShader = shader.vertexShader
              .replace("void main() {", "varying vec2 vFarXY;\nvoid main() {")
              .replace(
                "#include <project_vertex>",
                "#include <project_vertex>\nvFarXY = (modelMatrix * vec4(transformed, 1.0)).xy;"
              );
            shader.fragmentShader = shader.fragmentShader
              .replace(
                "void main() {",
                `varying vec2 vFarXY;\nuniform vec2 uCamera;\nuniform float uHole;\n${FAR_WATER.glsl}` +
                  "void main() {\nif (distance(vFarXY, uCamera) < uHole) discard;"
              )
              // (the liquid water's facets: no biome, no glow; before the ground's
              // look and the circuits' decals)
              .replace(
                FAR_WATER_ANCHOR,
                `${FAR_WATER_ANCHOR}
              if (vHubBiome > ${(NO_BIOME - 0.5).toFixed(1)} && hubGlow < 0.5) {
                diffuseColor.rgb = hubFarWater(vFarXY);
              }`
              );
          },
        }),
        nodes: nodes?.chain(
          nodes.farWater(),
          nodes.ground("far"),
          nodes.farHole(this.uniforms)
        ),
      }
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
