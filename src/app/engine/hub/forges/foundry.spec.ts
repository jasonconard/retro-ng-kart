import { Mesh, Scene } from "three";
import {
  BRIDGE,
  bridgeAt,
  foundryBlocks,
  foundryLight,
  forgeStrips,
  HALL,
  HUMP,
  inFoundry,
  SITE,
  type Spot,
  toHall,
  toMap,
  WALK,
  WORKERS,
} from "./foundry-layout";
import { insideModel } from "./foundry-inside";
import { outsideModel } from "./foundry-outside";
import { FoundryView, ramAt } from "./foundry-view";

/** Un kart va-t-il d'un point à l'autre, à `h` au-dessus du sol, sans rien toucher ? */
function free(line: readonly Spot[], h = 0): boolean {
  for (let k = 1; k < line.length; k++) {
    const [a, b] = [line[k - 1], line[k]];
    const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]));
    for (let n = 0; n < steps; n++) {
      const at = (t: number) =>
        toMap(
          a[0] + ((b[0] - a[0]) * t) / steps,
          a[1] + ((b[1] - a[1]) * t) / steps
        );
      const [x, y] = at(n);
      if (foundryBlocks({ x, y, h: SITE.floor + h }, ...at(n + 1))) {
        return false;
      }
    }
  }
  return true;
}
const { side, u: deck, high } = WALK;

describe("La grande fonderie de la Vallée des forges", () => {
  it("se place et se retrouve dans son repère", () => {
    const [u, v] = toHall(...toMap(120, -34));
    expect(u).toBeCloseTo(120);
    expect(v).toBeCloseTo(-34);
  });

  it("laisse libre la sortie de la Coulée, le passage de lave d'à côté", () => {
    for (const x of [25_510, 25_545, 25_572]) {
      // (80 px après ses bornes ; plus loin, les lanternes du parvis)
      for (let y = 6800; y < 6940; y += 2) {
        const kart = { x, y, h: SITE.floor };
        expect(foundryBlocks(kart, x, y + 2), `${x}, ${y}`).toBe(false);
      }
    }
  });

  it("se traverse d'une porte à l'autre, par l'un ou l'autre pont", () => {
    for (const way of [-1, 1]) {
      const lane = way * HUMP.v;
      const out: Spot[] =
        way > 0
          ? [
              [206, 48],
              [270, 60],
              [330, 60],
            ]
          : [[206, lane]];
      expect(
        free([[-110, 0], [20, 0], [120, 0], [138, lane], [200, lane], ...out])
      ).toBe(true);
    }
  });

  it("ne laisse passer ni par ses murs ni par la coulée", () => {
    expect(
      free([
        [-30, 80],
        [30, 80],
      ])
    ).toBe(false);
    expect(
      free([
        [150, 0],
        [190, 0],
      ])
    ).toBe(false);
    expect(
      free([
        [150, 60],
        [190, 60],
      ])
    ).toBe(false);
    expect(
      free([
        [120, -120],
        [120, -90],
      ])
    ).toBe(false);
    expect(
      free([
        [300, 0],
        [260, 0],
      ])
    ).toBe(false);
  });

  it("laisse la passerelle libre d'un bout à l'autre, et la nef dessous", () => {
    expect(
      free([
        [10, -side],
        [deck - 20, -side],
      ])
    ).toBe(true);
    const line: Spot[] = [
      [deck, -side],
      [deck, side],
      [deck + 8, side],
    ];
    expect(free(line, high)).toBe(true);
    expect(
      free(
        [
          [deck + 16, side],
          [262, side - 8],
        ],
        8
      )
    ).toBe(true);
    // (son garde-corps tient en haut, pas en bas)
    expect(
      free(
        [
          [deck, 0],
          [deck - 30, 0],
        ],
        high
      )
    ).toBe(false);
    expect(
      free([
        [deck, 0],
        [deck - 30, 0],
      ])
    ).toBe(true);
  });

  it("pose des passages qui se suivent sans marche", () => {
    const strips = forgeStrips();
    for (const [k, next] of [
      [0, 1],
      [3, 4],
      [5, 6],
      [6, 7],
      [8, 9],
      [9, 10],
    ]) {
      expect(Math.abs(strips[k].b[2] - strips[next].a[2])).toBeLessThan(0.01);
    }
    expect(bridgeAt(0)[2]).toBe(BRIDGE.za);
    expect(bridgeAt(1)[2]).toBeCloseTo(BRIDGE.zb);
  });

  it("s'éclaire dedans, pas dehors", () => {
    const [middle, yard] = [toMap(140, 0), toMap(-60, 0)];
    expect(inFoundry(...middle, SITE.floor)).toBe(true);
    expect(inFoundry(...yard, SITE.floor)).toBe(false);
    expect(foundryLight(...middle, SITE.floor)).toBe(1);
    expect(foundryLight(...yard, SITE.floor)).toBe(0);
  });

  it("dessine tout ce qui arrête, et rien de creux", () => {
    // (chaque obstacle : une taupe ou un sommet tout près, à hauteur de kart)
    const spots: Spot[] = WORKERS.map(({ u, v }): Spot => [u, v]);
    for (const geometry of [insideModel(), outsideModel(false)]) {
      const at = geometry.getAttribute("position");
      // (les sommets, et le milieu de chaque côté)
      for (let k = 0; k < at.count; k++) {
        const n = k % 3 === 2 ? k - 2 : k + 1;
        for (const t of [0, 0.5]) {
          const mid = (p: number, q: number) => p + (q - p) * t;
          const z = mid(at.getZ(k), at.getZ(n));
          if (z > 0.8 && z < 16) {
            spots.push([
              mid(at.getX(k), at.getX(n)),
              -mid(at.getY(k), at.getY(n)),
            ]);
          }
        }
      }
    }
    for (let u = -110; u < 320; u += 6) {
      for (let v = -112; v < 124; v += 6) {
        const [x, y] = toMap(u, v);
        const from = toMap(u - 0.01, v - 0.013);
        const back = toMap(u + 0.01, v + 0.013);
        const stopped = [from, back].some(([a, b]) =>
          foundryBlocks({ x: a, y: b, h: SITE.floor }, x, y)
        );
        if (stopped) {
          const near = Math.min(
            ...spots.map(([a, b]) => Math.hypot(a - u, b - v))
          );
          expect(near, `en (${u}, ${v})`).toBeLessThan(16);
        }
      }
    }
  });

  it("frappe : la masse tombe d'un coup puis remonte", () => {
    expect(ramAt(0)).toBeCloseTo(15);
    expect(ramAt(0.12)).toBeCloseTo(0);
    expect(ramAt(2.5)).toBeCloseTo(15);
  });

  it("reste légère, de près comme de loin, et se range", () => {
    const [scene, far] = [new Scene(), new Scene()];
    const view = new FoundryView(scene, far, 2400);
    view.render(0.016, ...toMap(-60, 0), ...toMap(0, 0));
    const count = (root: Scene) => {
      let sum = 0;
      root.traverse((one) => {
        if (one instanceof Mesh) {
          sum += one.geometry.getAttribute("position").count / 3;
        }
      });
      return sum;
    };
    console.info("fonderie :", count(scene), "de loin :", count(far));
    expect(count(scene)).toBeLessThan(45_000);
    expect(count(far)).toBeLessThan(900);
    view.dispose();
    expect(scene.children.length + far.children.length).toBe(0);
    expect(HALL.long).toBe(280);
  });
});
