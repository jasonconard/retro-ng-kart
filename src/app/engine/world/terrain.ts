import { PlaneGeometry } from "three";

/** Map pixels between two points of the terrain's grid (and of the ground's mesh) */
export const TERRAIN_CELL = 4;
/** Grey level of the ground level in the heightmaps */
const ZERO_LEVEL = 128;

/**
 * Relief of a circuit, from a heightmap (grey levels, 128 = ground level): heights on a
 * grid of TERRAIN_CELL map pixels, read in between with a bilinear interpolation (as the
 * ground's mesh shows it). Map coordinates (y down); heights in world units (z up).
 */
export class Terrain {
  /** Grid points per row / column */
  readonly columns: number;
  readonly rows: number;
  private readonly heights: Float32Array;

  constructor(
    readonly mapWidth: number,
    readonly mapHeight: number,
    heights: Float32Array,
    readonly cell = TERRAIN_CELL
  ) {
    this.columns = Math.floor(mapWidth / cell) + 1;
    this.rows = Math.floor(mapHeight / cell) + 1;
    this.heights = heights;
  }

  /**
   * From the heightmap's pixels (RGBA, row by row, the map's size): the red channel,
   * `scale` world units for 127 grey levels. Precise: the green channel adds 1/256 of
   * a level (big reliefs: no stairs).
   */
  static fromHeightmap(
    pixels: Uint8ClampedArray,
    width: number,
    height: number,
    scale: number,
    cell = TERRAIN_CELL,
    precise = false
  ): Terrain {
    const columns = Math.floor(width / cell) + 1;
    const rows = Math.floor(height / cell) + 1;
    const heights = new Float32Array(columns * rows);
    for (let row = 0; row < rows; row++) {
      const y = Math.min(height - 1, row * cell);
      for (let column = 0; column < columns; column++) {
        const x = Math.min(width - 1, column * cell);
        const index = (y * width + x) * 4;
        const level = pixels[index] + (precise ? pixels[index + 1] / 256 : 0);
        heights[row * columns + column] = ((level - ZERO_LEVEL) / 127) * scale;
      }
    }
    return new Terrain(width, height, heights, cell);
  }

  /** Height of the ground at a map position */
  heightAt(x: number, y: number): number {
    const gx = Math.min(this.columns - 1, Math.max(0, x / this.cell));
    const gy = Math.min(this.rows - 1, Math.max(0, y / this.cell));
    const x0 = Math.min(this.columns - 2, Math.floor(gx));
    const y0 = Math.min(this.rows - 2, Math.floor(gy));
    const fx = gx - x0;
    const fy = gy - y0;
    const i = y0 * this.columns + x0;
    const h = this.heights;
    const top = h[i] + (h[i + 1] - h[i]) * fx;
    const bottom =
      h[i + this.columns] +
      (h[i + this.columns + 1] - h[i + this.columns]) * fx;
    return top + (bottom - top) * fy;
  }

  /**
   * The ground's mesh: a plane of the map's size (centered on its middle, like the flat
   * one), one vertex per grid point, raised to its height
   */
  buildGeometry(): PlaneGeometry {
    const geometry = new PlaneGeometry(
      this.mapWidth,
      this.mapHeight,
      this.columns - 1,
      this.rows - 1
    );
    // (PlaneGeometry: row by row from the top, column by column from the left, as the
    // grid; its y is up, the map's y down)
    const position = geometry.getAttribute("position");
    for (let i = 0; i < position.count; i++) {
      position.setZ(i, this.heights[i]);
    }
    position.needsUpdate = true;
    geometry.computeBoundingSphere();
    return geometry;
  }
}
