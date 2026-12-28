import { describe, expect, it } from "vitest";
import { type Glow, PlotGlows } from "./hub-glow";

/** Une île de 4 × 2 cases de 512 px, deux éclairées ; l'image : 2 × 2 cases de 34 px */
const TILES = {
  size: 512,
  columns: 4,
  rows: 2,
  across: 2,
  gutter: 1,
  index: [0, 1, 0, 0, 0, 0, 0, 2],
};
const image = () => {
  const data = new Uint8Array(68 * 68 * 4);
  // (la case 1, à droite de la noire : toute bleue)
  for (let y = 0; y < 34; y++) {
    for (let x = 34; x < 68; x++) {
      data[(y * 68 + x) * 4 + 2] = 90;
    }
  }
  return { width: 68, height: 68, data };
};
const glows = () =>
  new PlotGlows(TILES, image(), [
    { x: 768, y: 256, half: 200 },
    { x: 1024, y: 1536, half: 512 },
  ]);
const LAMP: Glow = {
  x: 1024,
  y: 1536,
  color: [255, 190, 104],
  power: 1,
  spread: 60,
};

/** Ce que lit le sol en ce point (hub-functions.tsl.ts hubGlowAt), au pixel près */
function read(map: PlotGlows, x: number, y: number): number[] {
  const [u, v] = [x / 512, y / 512];
  const slot = map.index[Math.floor(v) * 4 + Math.floor(u)];
  const px = (slot % 2) * 34 + 1 + (u % 1) * 32;
  const py = Math.floor(slot / 2) * 34 + 1 + (v % 1) * 32;
  const at = (Math.floor(py) * map.width + Math.floor(px)) * 4;
  return [...map.pixels.subarray(at, at + 3)];
}

describe("les lueurs des îles construites", () => {
  it("agrandissent la carte sans toucher aux cases de l'île", () => {
    const map = glows();
    expect(map.rows).toBe(5);
    expect(map.index.slice(0, 8)).toEqual(TILES.index);
    expect(map.index).toHaveLength(20);
    expect(map.height % 34).toBe(0);
    expect(map.pixels).toHaveLength(map.width * map.height * 4);
    expect(read(map, 768, 256)).toEqual([0, 0, 90]);
  });

  it("éclairent autour de la lampe, sans couture d'une case à l'autre", () => {
    const map = glows();
    expect(map.lay(1, [LAMP])).toBe(true);
    const here = read(map, 1030, 1542);
    expect(here[0]).toBeGreaterThan(120);
    expect(here[0]).toBeGreaterThan(here[2]);
    // (de part et d'autre du bord des cases, à 1024 et 1536 : presque pareil)
    const across = read(map, 1018, 1530);
    expect(Math.abs(across[0] - here[0])).toBeLessThan(6);
    expect(read(map, 1024 + 200, 1542)).toEqual([0, 0, 0]);
  });

  it("s'éteignent avec la lampe, et ne se refont pas pour rien", () => {
    const map = glows();
    map.lay(1, [LAMP]);
    expect(map.lay(1, [{ ...LAMP }])).toBe(false);
    expect(map.lay(1, [])).toBe(true);
    expect(read(map, 1030, 1542)).toEqual([0, 0, 0]);
  });

  it("s'ajoutent à celles de l'île", () => {
    const map = glows();
    map.lay(0, [{ ...LAMP, x: 768, y: 256 }]);
    const [red, , blue] = read(map, 770, 258);
    expect(red).toBeGreaterThan(100);
    expect(blue).toBeGreaterThan(90);
  });
});
