import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  LinearSRGBColorSpace,
  Mesh,
  MeshBasicMaterial,
  Vector2,
} from "three";
import { AMBIENT, DIFFUSE, SUN } from "../world/lowpoly";
import { ATTR_BIOME, ATTR_LAVA, ATTR_WATER, IslandInfo } from "./island";

/**
 * The whole island, coarse (tools/hub/far_terrain.py: a point every few cells, the
 * peaks kept), drawn beyond the chunks: the mountains and the volcano on the horizon.
 * Its fragments near the camera are dropped (the chunks are drawn there).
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
    const attrs = new Uint8Array(data, 12 + count * 2, count);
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
    const water = linear(info.waterColor);
    const lava = linear(info.lavaColor);

    const positions: number[] = [];
    const colors: number[] = [];
    const point = (a: number, b: number) => b * cols + a;
    const tri = (p: number[]) => {
      const as = p.map((k) => attrs[k]);
      if (as.every((t) => t & ATTR_WATER && (t & ATTR_BIOME) === 0)) {
        return;
      }
      const v = p.map((k) => {
        const a = k % cols;
        const b = Math.floor(k / cols);
        return [px(a), -py(b), heights[k] * info.heightUnit];
      });
      let rgb: number[];
      let shade = 1;
      const wet = as.filter((t) => t & ATTR_WATER).length;
      if (as.filter((t) => t & ATTR_LAVA).length >= 2) {
        rgb = lava;
      } else if (wet >= 2) {
        rgb = water;
      } else {
        const b1 = as[1] & ATTR_BIOME;
        rgb = biomes[b1 === (as[2] & ATTR_BIOME) ? b1 : as[0] & ATTR_BIOME];
        const ux = v[1][0] - v[0][0];
        const uy = v[1][1] - v[0][1];
        const uz = v[1][2] - v[0][2];
        const wx = v[2][0] - v[0][0];
        const wy = v[2][1] - v[0][1];
        const wz = v[2][2] - v[0][2];
        let nx = uy * wz - uz * wy;
        let ny = uz * wx - ux * wz;
        let nz = ux * wy - uy * wx;
        if (nz < 0) {
          nx = -nx;
          ny = -ny;
          nz = -nz;
        }
        const light =
          (nx * SUN.x + ny * SUN.y + nz * SUN.z) /
          (Math.hypot(nx, ny, nz) || 1);
        shade = AMBIENT + DIFFUSE * Math.max(0, light);
      }
      for (const vertex of v) {
        positions.push(...vertex);
        colors.push(
          Math.min(1, rgb[0] * shade),
          Math.min(1, rgb[1] * shade),
          Math.min(1, rgb[2] * shade)
        );
      }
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
    geometry.computeBoundingSphere();

    const material = new MeshBasicMaterial({ vertexColors: true });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("void main() {", "varying vec2 vFarXY;\nvoid main() {")
        .replace(
          "#include <project_vertex>",
          "#include <project_vertex>\nvFarXY = (modelMatrix * vec4(transformed, 1.0)).xy;"
        );
      shader.fragmentShader = shader.fragmentShader.replace(
        "void main() {",
        "varying vec2 vFarXY;\nuniform vec2 uCamera;\nuniform float uHole;\n" +
          "void main() {\nif (distance(vFarXY, uCamera) < uHole) discard;"
      );
    };
    material.customProgramCacheKey = () => "hub-far";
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
