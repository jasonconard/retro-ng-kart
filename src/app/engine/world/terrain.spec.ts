import { Terrain } from "./terrain";

/** A 9x9 heightmap (grey levels): the left part at 128, the right part at 255 */
function heightmap(): Uint8ClampedArray {
  const size = 9;
  const pixels = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const level = x >= 4 ? 255 : 128;
      pixels.set([level, level, level, 255], (y * size + x) * 4);
    }
  }
  return pixels;
}

describe("Terrain", () => {
  const terrain = Terrain.fromHeightmap(heightmap(), 9, 9, 4, 4);

  it("reads the grey levels (128 = ground level, 127 levels = scale)", () => {
    expect(terrain.heightAt(0, 0)).toBe(0);
    expect(terrain.heightAt(8, 8)).toBeCloseTo(4);
  });

  it("interpolates between the grid points (a slope)", () => {
    // grid points at x = 0, 4, 8: 0, 4, 4
    expect(terrain.heightAt(2, 0)).toBeCloseTo(2);
    expect(terrain.heightAt(6, 3)).toBeCloseTo(4);
  });

  it("stays on the edges outside the map", () => {
    expect(terrain.heightAt(-10, -10)).toBe(0);
    expect(terrain.heightAt(100, 100)).toBeCloseTo(4);
  });

  it("raises the ground's mesh, one vertex per grid point", () => {
    const geometry = terrain.buildGeometry();
    const position = geometry.getAttribute("position");
    expect(position.count).toBe(terrain.columns * terrain.rows);
    // first row, last column: x = 8 on the map
    expect(position.getZ(terrain.columns - 1)).toBeCloseTo(4);
    expect(position.getZ(0)).toBe(0);
  });
});
