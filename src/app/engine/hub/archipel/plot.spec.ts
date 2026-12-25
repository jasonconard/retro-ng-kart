import { ATTR_WATER, Island, IslandInfo, WADE_SHIFT } from "../island";
import { newDecor } from "./decor";
import { BARE, landOf } from "./land";
import {
  GRASS,
  PLOTS,
  changedBox,
  plotBase,
  plotRegion,
  plotShore,
} from "./plot";
import { PLOT_SIZE, offShore, shoreDistance } from "./plot-shape";
import { newShape } from "./shapes";

const INFO = {
  region: 128,
  cell: 16,
  heightUnit: 0.1,
  biomes: ["sea", "beach", "city", "meadow"].map((id) => ({ id })),
  propTypes: ["pine", "palm", "house"],
} as unknown as IslandInfo;
const [PLOT] = PLOTS;
const SIDE = 129;

describe("une île de l'archipel", () => {
  const region = plotRegion(INFO, PLOT);
  const at = (i: number, j: number) => j * SIDE + i;

  it("est au milieu de sa case de la carte", () => {
    expect(plotBase(INFO, PLOT)).toEqual({ x: 15_360, y: 21_504, h: GRASS });
    expect(PLOT_SIZE).toBe(128 * 16);
  });

  it("laisse le large sur ses bords, partagés avec les cases voisines", () => {
    for (let k = 0; k < SIDE; k++) {
      for (const p of [at(k, 0), at(k, 128), at(0, k), at(128, k)]) {
        // (les octets du large exporté : mer, sans haut-fond, 127 au rivage)
        expect(region.heights[p]).toBe(0);
        expect(region.attrs[p]).toBe(ATTR_WATER);
        expect(region.shore[p]).toBe(127);
      }
    }
  });

  it("monte du sable à l'herbe, plate au milieu", () => {
    const middle = at(64, 64);
    expect(region.heights[middle]).toBe(GRASS * 10);
    expect(region.attrs[middle]).toBe(3);
    let last = GRASS * 10;
    const seen = new Set<number>();
    for (let i = 64; i < SIDE; i++) {
      const p = at(i, 64);
      expect(region.heights[p]).toBeLessThanOrEqual(last);
      expect(last - region.heights[p]).toBeLessThan(45);
      last = region.heights[p];
      seen.add(region.attrs[p]);
      expect(region.shore[p] > 0).toBe((region.attrs[p] & ATTR_WATER) > 0);
    }
    const wade = (level: number) => ATTR_WATER | (level << WADE_SHIFT);
    expect([...seen]).toEqual([3, 1, wade(3), wade(2), wade(1), ATTR_WATER]);
  });

  it("met la distance au rivage à la même échelle que la carte", () => {
    const { box, distance } = plotShore(INFO, PLOT);
    // (plus large que sa case : la mer fonce sur 300 px, sans marche au bord)
    expect(box).toEqual([14_080, 20_224, 16_640, 22_784]);
    for (const t of [-900, -300, 0, 500, 1000]) {
      const step = distance(16_385, 21_504 + t) - distance(16_383, 21_504 + t);
      expect(Math.abs(step)).toBeLessThan(6);
    }
    expect(distance(box[2], 21_504)).toBeGreaterThan(320);
    expect(distance(15_360, 21_504)).toBeLessThan(-800);
    expect(distance(14_336, 20_480)).toBeGreaterThan(100);
    const shore = offShore(0.7, 0);
    // (lue entre les points de la grille : au demi-pixel)
    expect(distance(15_360 + shore.x, 21_504 + shore.y)).toBeCloseTo(0, 0);
  });

  it("sait où deux terrains diffèrent : là, et un peu autour", () => {
    expect(changedBox(INFO, PLOT, region, plotRegion(INFO, PLOT))).toBeNull();
    // (une colline de 360 px, au nord-ouest du milieu)
    const land = landOf({ ...BARE, shapes: [newShape("hill", -400, -300, 1)] });
    const hill = plotRegion(INFO, PLOT, land);
    const [x0, y0, x1, y1] = changedBox(INFO, PLOT, region, hill);
    const { x, y } = plotBase(INFO, PLOT);
    expect(x0).toBeLessThan(x - 400 - 170);
    expect(x0).toBeGreaterThan(x - 400 - 300);
    expect(x1).toBeLessThan(x);
    expect(y0).toBeLessThan(y - 300 - 170);
    expect(y1).toBeLessThan(y);
  });

  it("plante ses palmiers sur le sable, hors de la piste", () => {
    expect(region.props.length).toBeGreaterThan(5);
    for (const [type, x, y] of region.props) {
      expect(type).toBe(1);
      const d = shoreDistance(x - 15_360, y - 21_504);
      expect(d).toBeGreaterThan(8);
      expect(d).toBeLessThan(20);
    }
  });

  it("ajoute les décors après les palmiers, un palmier cède sa place", () => {
    const land = landOf(BARE);
    const away = newDecor("house", 100, 200, 1);
    expect(plotRegion(INFO, PLOT, land, [away]).props).toEqual([
      ...region.props,
      [2, 15_460, 21_704, 135, 180, 0],
    ]);
    const [, x, y] = region.props[3];
    const on = newDecor("house", x - 15_360, y - 21_504 - 20, 2);
    const { props } = plotRegion(INFO, PLOT, land, [away, on]);
    expect(props.slice(0, -2)).toEqual(region.props.filter((_, k) => k !== 3));
    expect(props.slice(-2).map(([type]) => type)).toEqual([2, 2]);
  });

  it("arrête le kart sur un décor posé, comme sur l'île principale", async () => {
    const land = landOf(BARE);
    const make = Island as unknown as new (
      info: unknown,
      base: string
    ) => Island;
    const map = { regionCols: 12, regionRows: 14, cols: 1537, rows: 1793 };
    const island = new make({ ...INFO, ...map }, "");
    let decor = [newDecor("house", 100, 200, 1)];
    island.setLocalRegion(PLOT.rx, PLOT.ry, () =>
      plotRegion(INFO, PLOT, land, decor)
    );
    await island.ensureRegion(PLOT.rx, PLOT.ry);
    expect(island.solidAt(15_460, 21_704)).toBe(true);
    expect(island.solidAt(15_460, 21_904)).toBe(false);
    decor = [];
    expect(island.refreshLocalRegion(PLOT.rx, PLOT.ry)).toBe(true);
    expect(island.solidAt(15_460, 21_704)).toBe(false);
  });
});
