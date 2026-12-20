import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  LinearFilter,
  Mesh,
  RGBAFormat,
  Scene,
  UnsignedByteType,
} from "three";
import {
  HubUniformsMaterial,
  PaintUniforms,
  hubNodes,
  untranslated,
} from "../hub/hub-node-materials";
import { PaintGrid } from "./paint-grid";

/** The paint's colours (the teams': the Pencil mock-up « 12 · Peinture ») */
export const PAINT_COLORS = ["#2E6FE0", "#D93445"];
/** Over the ground (map px) */
const LIFT = 0.18;
/** The sheet's vertices: one every this many cells (it follows the ground's relief) */
const STEP = 2;
/** The texture sent again at most this often (ms) */
const UPLOAD_EVERY = 100;

/**
 * The Peinture's paint seen (paint.ts): a sheet laid on the arena's floor, following
 * its relief (a vertex every STEP cells, its height the ground's; only the quads over
 * the floor), its grid's texels a texture (DataTexture: the cells' colours, filtered,
 * thresholded by its material in TSL: hub/tsl/hub-paint.tsl.ts). The texture is sent
 * again only when painted, at most every UPLOAD_EVERY ms; its material is made with
 * the game (compiled with the race's, before the start); nothing made after.
 */
export class PaintLayer {
  readonly mesh: Mesh<BufferGeometry, HubUniformsMaterial<PaintUniforms>>;
  private readonly texture: DataTexture;
  private sent = -1;
  private sentAt = -Infinity;

  constructor(
    private readonly scene: Scene,
    private readonly grid: PaintGrid,
    heightAt: (x: number, y: number) => number
  ) {
    const { size } = grid;
    this.texture = new DataTexture(
      grid.texels,
      size,
      size,
      RGBAFormat,
      UnsignedByteType
    );
    this.texture.magFilter = LinearFilter;
    this.texture.minFilter = LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.needsUpdate = true;
    const uniforms: PaintUniforms = {
      tPaint: { value: this.texture },
      uBlue: { value: new Color(PAINT_COLORS[0]) },
      uRed: { value: new Color(PAINT_COLORS[1]) },
    };
    const material = hubNodes()?.paint(uniforms) ?? untranslated(uniforms);
    this.mesh = new Mesh(PaintLayer.sheet(grid, heightAt), material);
    this.mesh.name = "arena-paint";
    this.mesh.frustumCulled = false;
    // (over the floor's own decals, under the karts' rings)
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
  }

  /**
   * The sheet: a vertex every STEP cells of the grid at the ground's height, the
   * quads touching the floor only; its uv the grid's (v down the map's y)
   */
  static sheet(
    grid: PaintGrid,
    heightAt: (x: number, y: number) => number
  ): BufferGeometry {
    const { size, cell, x0, y0 } = grid;
    const n = Math.ceil(size / STEP);
    const side = n + 1;
    const positions = new Float32Array(side * side * 3);
    const uvs = new Float32Array(side * side * 2);
    for (let j = 0; j < side; j++) {
      for (let i = 0; i < side; i++) {
        const gx = Math.min(size, i * STEP);
        const gy = Math.min(size, j * STEP);
        const x = x0 + gx * cell;
        const y = y0 + gy * cell;
        const k = j * side + i;
        positions[k * 3] = x;
        positions[k * 3 + 1] = -y;
        positions[k * 3 + 2] = heightAt(x, y) + LIFT;
        uvs[k * 2] = gx / size;
        uvs[k * 2 + 1] = gy / size;
      }
    }
    const indices: number[] = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        if (!PaintLayer.touchesFloor(grid, i * STEP - 1, j * STEP - 1)) {
          continue;
        }
        const a = j * side + i;
        const b = a + 1;
        const c = a + side;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    return geometry;
  }

  /** A floor's cell in the block of STEP + 2 cells from (ix, iy) */
  private static touchesFloor(
    grid: PaintGrid,
    ix: number,
    iy: number
  ): boolean {
    for (let y = iy; y < iy + STEP + 2; y++) {
      for (let x = ix; x < ix + STEP + 2; x++) {
        if (
          x >= 0 &&
          y >= 0 &&
          x < grid.size &&
          y < grid.size &&
          grid.mask[y * grid.size + x] === 1
        ) {
          return true;
        }
      }
    }
    return false;
  }

  /** A frame: the texture sent again if painted since, at most every UPLOAD_EVERY ms */
  render(now: number) {
    if (this.grid.version === this.sent || now - this.sentAt < UPLOAD_EVERY) {
      return;
    }
    this.sent = this.grid.version;
    this.sentAt = now;
    this.texture.needsUpdate = true;
  }

  /** Its texture's uploads so far (three's count: the tests) */
  get uploads(): number {
    return this.texture.version;
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.texture.dispose();
  }
}
