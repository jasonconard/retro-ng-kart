import { Mesh, Scene } from "three";
import { LAVA_PASSAGES } from "../progression/obsidian-places";
import { SHOPS, SQUARE, STREETS } from "./city.data";
import {
  cityBlocks,
  cityPlace,
  openGround,
  SHOP_IDS,
  shopLight,
  shopStrips,
  shopToMap,
  STREET_LANTERNS,
} from "./city-layout";
import { CityView } from "./city-view";
import {
  BRIDGE,
  bridgeAt,
  foundryBlocks,
  NORTH_BRIDGE,
  type Spot,
} from "./foundry-layout";

/** Rien n'arrête un kart posé au sol, d'un point au suivant */
function free(line: readonly (readonly number[])[], h: number): string | null {
  for (let k = 1; k < line.length; k++) {
    const [a, b] = [line[k - 1], line[k]];
    const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2);
    for (let n = 0; n < steps; n++) {
      const at = (t: number): Spot => [
        a[0] + ((b[0] - a[0]) * t) / steps,
        a[1] + ((b[1] - a[1]) * t) / steps,
      ];
      const [x, y] = at(n);
      const kart = { x, y, h: a[2] ?? h };
      const to = at(n + 1);
      if (cityBlocks(kart, ...to) || foundryBlocks(kart, ...to)) {
        return `${x.toFixed(0)}, ${y.toFixed(0)}`;
      }
    }
  }
  return null;
}

describe("La cité autour de la fonderie", () => {
  it("laisse chaque rue libre, au milieu et sur ses deux côtés", () => {
    for (const { half, line } of STREETS) {
      for (const share of [-0.7, 0, 0.7]) {
        const side = line.map(([x, y, z], k) => {
          const [a, b] = [
            line[Math.max(0, k - 1)],
            line[Math.min(line.length - 1, k + 1)],
          ];
          const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
          return [
            x - ((b[1] - a[1]) / long) * half * share,
            y + ((b[0] - a[0]) / long) * half * share,
            z,
          ];
        });
        expect(free(side, 0)).toBeNull();
      }
    }
  });

  it("laisse entrer dans chaque atelier, pas à travers ses murs", () => {
    for (const id of SHOP_IDS) {
      const { z, half, deep } = SHOPS[id];
      const way = (u: number, v: number) => shopToMap(id, u, v);
      expect(free([way(-30, 0), way(26, 0)], z), id).toBeNull();
      expect(free([way(30, half + 14), way(30, half - 14)], z)).not.toBeNull();
      expect(free([way(deep + 14, 0), way(deep - 14, 0)], z)).not.toBeNull();
      expect(cityPlace(...way(20, 0), z)).toBe(id);
      expect(shopLight(...way(24, 0), z)).toBe(1);
      expect(shopLight(...way(-6, 0), z)).toBe(0);
    }
    expect(cityPlace(SQUARE.x, SQUARE.y, SQUARE.z)).toBe("square");
    expect(shopStrips()).toHaveLength(SHOP_IDS.length);
  });

  it("franchit la lave par deux ponts, raccordés à leurs rues", () => {
    for (const span of [BRIDGE, NORTH_BRIDGE]) {
      const deck = Array.from({ length: 21 }, (_, k) => bridgeAt(k / 20, span));
      expect(free(deck, 0)).toBeNull();
      for (const [x, y, z] of [deck[0], deck[20]]) {
        const near = Math.min(
          ...STREETS.flatMap(({ line }) =>
            line.map((p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z))
          )
        );
        expect(near).toBeLessThan(26);
      }
    }
  });

  it("ne gêne pas les passages de lave", () => {
    for (const { id, path } of LAVA_PASSAGES) {
      expect(free(path, 45), id).toBeNull();
    }
  });

  it("plante ses lanternes hors de tout ce qui se roule", () => {
    expect(STREET_LANTERNS.length).toBeGreaterThan(12);
    for (const [x, y] of STREET_LANTERNS) {
      expect(openGround([x, y], -1, 2)).toBe(true);
    }
  });

  it("reste légère, de près comme de loin, et se range", () => {
    const [scene, far] = [new Scene(), new Scene()];
    const view = new CityView(scene, far, 2400);
    view.render(0.016, 25_300, 7300, 25_300, 7300);
    const count = (root: Scene) => {
      let sum = 0;
      root.traverse((one) => {
        if (one instanceof Mesh) {
          const at = one.geometry.getAttribute("position");
          expect(at.array.some(Number.isNaN), one.name).toBe(false);
          sum += at.count / 3;
        }
      });
      return sum;
    };
    console.info("cité :", count(scene), "de loin :", count(far));
    expect(count(scene)).toBeLessThan(60_000);
    expect(count(far)).toBeLessThan(1800);
    view.dispose();
    expect(scene.children.length + far.children.length).toBe(0);
  });
});
