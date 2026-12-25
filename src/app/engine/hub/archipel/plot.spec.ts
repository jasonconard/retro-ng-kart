import { ATTR_WATER, Island, IslandInfo, WADE_SHIFT } from "../island";
import { newDecor } from "./decor";
import { BARE, bareOf, landOf } from "./land";
import {
  GRASS,
  PLOTS,
  changedBox,
  plotBase,
  plotBox,
  plotCorner,
  plotRegion,
  plotShore,
} from "./plot";
import { DOCK_Y, PLOT_SIZE, offShore, shoreDistance } from "./plot-shape";
import { newShape } from "./shapes";

const INFO = {
  region: 128,
  cell: 16,
  heightUnit: 0.1,
  biomes: ["sea", "beach", "city", "meadow"].map((id) => ({ id })),
  propTypes: ["pine", "palm", "house"],
} as unknown as IslandInfo;
const [PLOT] = PLOTS;
const { x: X, y: Y } = PLOT;
const SIDE = 129;

/** Une carte de pleine mer, ses régions telles qu'exportées ; `at` : un îlot à elle */
async function seaMap(islet?: { rx: number; ry: number; k: number }) {
  const make = Island as unknown as new (info: unknown, base: string) => Island;
  const map = { regionCols: 14, regionRows: 12, cols: 1792, rows: 1536 };
  vi.stubGlobal("fetch", async (url: string) => {
    const count = SIDE * SIDE;
    // (hauteurs, drapeaux, rivage : decodeRegion, format 1)
    const bytes = new Uint8Array(count * 4);
    const shore = new Int8Array(bytes.buffer, count * 3);
    const flags = new Uint8Array(bytes.buffer, count * 2, count);
    shore.fill(127);
    flags.fill(ATTR_WATER >> 8);
    if (islet && url.startsWith(`r${islet.rx}-${islet.ry}`)) {
      new Int16Array(bytes.buffer, 0, count)[islet.k] = 500;
    }
    return {
      ok: true,
      arrayBuffer: async () => bytes.buffer,
      json: async () => [] as number[][],
    };
  });
  return new make({ ...INFO, ...map }, "");
}

describe("une île de l'archipel", () => {
  const region = plotRegion(INFO, PLOT);
  const at = (i: number, j: number) => j * SIDE + i;

  it("est posée sur la grille du sol, grande comme une région", () => {
    expect(plotBase(PLOT)).toEqual({ x: X, y: Y, h: GRASS, coast: 0 });
    expect(PLOT_SIZE).toBe(128 * 16);
    for (const plot of PLOTS) {
      const { i, j } = plotCorner(INFO, plot);
      expect([i % 1, j % 1]).toEqual([0, 0]);
      expect(plotBox(plot)[0]).toBe(i * 16);
      expect(plotBox(plot)[1]).toBe(j * 16);
    }
  });

  it("fait avec ses voisines un anneau autour de l'île du prélude", () => {
    const coast = (k: number) =>
      Array.from({ length: 180 }, (_, n) => {
        const { x, y } = offShore(k, (n * Math.PI) / 90, 0);
        return { x: PLOTS[k].x + x, y: PLOTS[k].y + y };
      });
    for (const k of PLOTS.keys()) {
      expect(PLOTS[k].coast).toBe(k);
      const others = [...PLOTS.keys()].filter((other) => other !== k);
      const near = others.flatMap((other) => coast(other));
      for (const { x, y } of coast(k)) {
        // (dans la carte, dôme de course compris ; loin de la tortue : islets.ts)
        expect(y).toBeLessThan(24_500);
        expect(Math.hypot(x - 6976, y - 21_700)).toBeGreaterThan(450);
        const gap = Math.min(...near.map((p) => Math.hypot(x - p.x, y - p.y)));
        expect(gap).toBeGreaterThan(300);
      }
    }
    // (de l'est à l'ouest par le sud, sans en sauter)
    const turns = PLOTS.map(({ x, y }) => Math.atan2(y - 21_264, x - 11_040));
    const [east, ...rest] = turns.map((turn) =>
      turn < -2 ? turn + 6.28 : turn
    );
    let last = east;
    for (const turn of rest) {
      expect(turn).toBeGreaterThan(last + 0.4);
      last = turn;
    }
  });

  it("a sa forme à elle, la même place à bâtir que les autres", () => {
    const seen = PLOTS.map(({ coast }) => {
      const land = landOf(bareOf(coast));
      expect(land.coast).toBe(coast);
      // (le ponton de la navette arrive au même endroit partout)
      const north = offShore(coast, -Math.PI / 2, 0);
      expect(north.x).toBeCloseTo(0, 6);
      expect(north.y).toBeCloseTo(DOCK_Y - 24, 0);
      expect(shoreDistance(coast, 0, DOCK_Y)).toBeCloseTo(24, 0);
      return land.liquid.filter((liquid) => liquid === 0).length;
    });
    // (cases de 16 px)
    for (const dry of seen) {
      expect(dry * 256).toBeGreaterThan(2.45e6);
      expect(dry * 256).toBeLessThan(2.9e6);
    }
    // (à l'est, le galet est à terre, le haricot a sa baie ; au sud, le fer à cheval)
    expect(shoreDistance(0, 700, 0)).toBeGreaterThan(200);
    expect(shoreDistance(1, 700, 0)).toBeLessThan(-50);
    expect(shoreDistance(2, 0, 500)).toBeLessThan(-50);
  });

  it("mesure la vraie distance à sa côte, dans les baies aussi", () => {
    for (const { coast } of PLOTS) {
      for (let n = 0; n < 90; n++) {
        const angle = (n * Math.PI) / 45;
        const on = offShore(coast, angle, 0);
        expect(Math.abs(shoreDistance(coast, on.x, on.y))).toBeLessThan(2);
        // (la plage, l'herbe : de proche en proche, jamais plus vite que le pas)
        for (const r of [300, 600, 900]) {
          const [x, y] = [Math.cos(angle) * r, Math.sin(angle) * r];
          const here = shoreDistance(coast, x, y);
          const next = shoreDistance(coast, x + 3, y + 4);
          expect(Math.abs(next - here)).toBeLessThan(5.01);
        }
      }
    }
  });

  it("laisse le large sur ses bords : la mer de la carte continue", () => {
    for (const plot of PLOTS) {
      const { heights, attrs, shore } = plotRegion(INFO, plot);
      for (let k = 0; k < SIDE; k++) {
        for (const p of [at(k, 0), at(k, 128), at(0, k), at(128, k)]) {
          // (les octets du large exporté : mer, sans haut-fond, 127 au rivage)
          expect(heights[p]).toBe(0);
          expect(attrs[p]).toBe(ATTR_WATER);
          expect(shore[p]).toBe(127);
        }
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
    // (plus large que son terrain : la mer fonce sur 300 px, sans marche au bord)
    expect(box).toEqual([X - 1280, Y - 1280, X + 1280, Y + 1280]);
    for (const t of [-900, -300, 0, 500, 1000]) {
      const step = distance(X + 1025, Y + t) - distance(X + 1023, Y + t);
      expect(Math.abs(step)).toBeLessThan(6);
    }
    expect(distance(box[2], Y)).toBeGreaterThan(320);
    expect(distance(X, Y)).toBeLessThan(-800);
    expect(distance(X - 1024, Y - 1024)).toBeGreaterThan(100);
    const shore = offShore(0, 0.7, 0);
    // (lue entre les points de la grille : au demi-pixel)
    expect(distance(X + shore.x, Y + shore.y)).toBeCloseTo(0, 0);
  });

  it("sait où deux terrains diffèrent : là, et un peu autour", () => {
    expect(changedBox(INFO, PLOT, region, plotRegion(INFO, PLOT))).toBeNull();
    // (une colline de 360 px, au nord-ouest du milieu)
    const land = landOf({ ...BARE, shapes: [newShape("hill", -400, -300, 1)] });
    const hill = plotRegion(INFO, PLOT, land);
    const [x0, y0, x1, y1] = changedBox(INFO, PLOT, region, hill);
    const { x, y } = plotBase(PLOT);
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
      const d = shoreDistance(0, x - X, y - Y);
      expect(d).toBeGreaterThan(8);
      expect(d).toBeLessThan(20);
    }
  });

  it("ajoute les décors après les palmiers, un palmier cède sa place", () => {
    const land = landOf(BARE);
    const away = newDecor("house", 100, 200, 1);
    expect(plotRegion(INFO, PLOT, land, [away]).props).toEqual([
      ...region.props,
      [2, X + 100, Y + 200, 135, 180, 0],
    ]);
    const [, x, y] = region.props[3];
    const on = newDecor("house", x - X, y - Y - 20, 2);
    const { props } = plotRegion(INFO, PLOT, land, [away, on]);
    expect(props.slice(0, -2)).toEqual(region.props.filter((_, k) => k !== 3));
    expect(props.slice(-2).map(([type]) => type)).toEqual([2, 2]);
  });

  it("arrête le kart sur un décor posé, comme sur l'île principale", async () => {
    const land = landOf(BARE);
    const island = await seaMap();
    let decor = [newDecor("house", 100, 200, 1)];
    const { i, j } = plotCorner(INFO, PLOT);
    island.setPatch(PLOT.id, i, j, () => plotRegion(INFO, PLOT, land, decor));
    await island.ensureAround(X, Y, 1100);
    expect(island.solidAt(X + 100, Y + 200)).toBe(true);
    expect(island.solidAt(X + 100, Y + 400)).toBe(false);
    decor = [];
    expect(island.refreshPatch(PLOT.id)).toBe(true);
    expect(island.solidAt(X + 100, Y + 200)).toBe(false);
  });

  it("se pose à cheval sur les régions de la mer, sans couture", async () => {
    const island = await seaMap();
    const { i, j } = plotCorner(INFO, PLOT);
    await island.ensureAround(X, Y, 1100);
    expect(island.isWater(X, Y)).toBe(true);
    // (achetée une fois la mer chargée)
    island.setPatch(PLOT.id, i, j, () => region);
    expect(island.patch(PLOT.id)).toBeNull();
    expect(island.isWater(X, Y)).toBe(true);
    expect(island.refreshPatch(PLOT.id)).toBe(true);
    expect(island.patch(PLOT.id)).toBe(region);
    const cut = [Math.floor(X / 2048), Math.floor((X - 1000) / 2048)];
    expect(cut[0]).not.toBe(cut[1]);
    for (let dy = -1000; dy <= 1000; dy += 40) {
      for (let dx = -1000; dx <= 1000; dx += 40) {
        const p = at(64 + Math.round(dx / 16), 64 + Math.round(dy / 16));
        const [px, py] = [
          X + Math.round(dx / 16) * 16,
          Y + Math.round(dy / 16) * 16,
        ];
        expect(island.heightAt(px, py)).toBeCloseTo(region.heights[p] / 10, 3);
      }
    }
    // (le même point, des deux côtés d'un bord commun)
    const rx = Math.floor(X / 2048);
    const ry = Math.floor(Y / 2048);
    const [west, east] = [island.region(rx - 1, ry), island.region(rx, ry)];
    for (let k = 0; k < SIDE; k++) {
      expect(west.heights[at(128, k)]).toBe(east.heights[at(0, k)]);
      expect(west.attrs[at(128, k)]).toBe(east.attrs[at(0, k)]);
      expect(west.shore[at(128, k)]).toBe(east.shore[at(0, k)]);
    }
  });

  it("laisse intacte la carte sous elle et l'île d'à côté", async () => {
    const island = await seaMap({ rx: 6, ry: 10, k: at(127, 127) });
    for (const plot of PLOTS) {
      const { i, j } = plotCorner(INFO, plot);
      island.setPatch(plot.id, i, j, () => plotRegion(INFO, plot));
    }
    await Promise.all(PLOTS.map(({ x, y }) => island.ensureAround(x, y, 1100)));
    const dry = () =>
      PLOTS.flatMap(({ x, y, coast }) =>
        [0, 1, 2, 3].map((k) => {
          const shore = offShore(coast, (k * Math.PI) / 2 + 0.6, -40);
          return !island.isWater(x + shore.x, y + shore.y);
        })
      );
    expect(dry()).toEqual(Array.from({ length: 20 }, () => true));
    island.refreshPatch(PLOTS[3].id);
    expect(dry()).toEqual(Array.from({ length: 20 }, () => true));
    expect(island.region(6, 10).heights[at(127, 127)]).toBe(500);
  });

  it("s'en va comme elle est venue : la mer d'origine, les autres îles restent", async () => {
    const island = await seaMap();
    const [first, second] = PLOTS;
    for (const plot of [first, second]) {
      const { i, j } = plotCorner(INFO, plot);
      island.setPatch(plot.id, i, j, () => plotRegion(INFO, plot));
      await island.ensureAround(plot.x, plot.y, 1100);
    }
    expect(island.isWater(first.x, first.y)).toBe(false);
    expect(island.removePatch(first.id)).toBe(true);
    expect(island.isWater(first.x, first.y)).toBe(true);
    expect(island.patch(first.id)).toBeNull();
    expect(island.isWater(second.x, second.y)).toBe(false);
    expect(island.removePatch(first.id)).toBe(false);
    // (et revient)
    const { i, j } = plotCorner(INFO, first);
    island.setPatch(first.id, i, j, () => plotRegion(INFO, first));
    expect(island.refreshPatch(first.id)).toBe(true);
    expect(island.isWater(first.x, first.y)).toBe(false);
  });
});
