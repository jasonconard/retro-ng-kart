import {
  GORGE_MIST,
  MistWeather,
  gorgeMistAt,
  gorgeMistField,
  gorgeMistGeometry,
  gorgeMistMaterial,
  gorgeMistPieces,
  mistPieceLevel,
} from "./hub-mist";
import { Vector3 } from "three";
import { HUB_PROFILES } from "./hub-profile";

const CALM: MistWeather = {
  clouds: 0.3,
  fog: 0,
  rain: 0,
  drizzle: 0,
  wind: 0.3,
};
const SUNNY: MistWeather = {
  clouds: 0,
  fog: 0,
  rain: 0,
  drizzle: 0,
  wind: 0.3,
};
const RAIN: MistWeather = {
  clouds: 0.9,
  fog: 0.2,
  rain: 0.8,
  drizzle: 0,
  wind: 0.4,
};

describe("Gorge rouage's morning mist", () => {
  it("is thick at dawn, rises and thins in the morning, gone by day and at night", () => {
    const at = (hour: number, weather = CALM) => ({
      ...gorgeMistAt(hour, weather),
    });
    expect(at(2).amount).toBe(0);
    expect(at(5.5).amount).toBeGreaterThan(0.5);
    expect(at(6.5).amount).toBeGreaterThan(0.5);
    expect(at(8.5).amount).toBeLessThan(at(7).amount);
    expect(at(8.5).lift).toBeGreaterThan(at(6).lift);
    expect(at(8.5).thick).toBeGreaterThan(at(6).thick);
    for (const hour of [10.5, 12, 15, 17.5, 23, 0, 3]) {
      expect(at(hour).amount, `${hour} h`).toBe(0);
    }
    // (a thin return at dusk, lower than the dawn's)
    expect(at(20.5).amount).toBeGreaterThan(0);
    expect(at(20.5).amount).toBeLessThan(at(6).amount);
  });

  it("is denser in the rain, lighter under a clear sky, lingers when wet", () => {
    expect(gorgeMistAt(6, RAIN).amount).toBeGreaterThan(
      gorgeMistAt(6, SUNNY).amount
    );
    expect(gorgeMistAt(9.8, RAIN).amount).toBeGreaterThan(
      gorgeMistAt(9.8, SUNNY).amount
    );
    expect(gorgeMistAt(10.4, RAIN).amount).toBeGreaterThan(0);
    expect(gorgeMistAt(11.5, RAIN).amount).toBe(0);
  });

  it("fills the canyon's floor, not the plateaus, the rock, other biomes, the tunnels", () => {
    const [x0, y0, x1] = GORGE_MIST.box;
    const cell = 16;
    const middle = (x0 + x1) / 2;
    // (a canyon 600 px wide running north-south, plateaus at 270 either side; the
    // gorge's biome (index 3) east of x0 + 600 only; a tunnel's points at one place)
    const gorgeFrom = x0 + 600;
    const source = {
      cell,
      biome: 3,
      height: (i: number) => (Math.abs(i * cell - middle) < 300 ? 40 : 270),
      attr: (i: number, j: number) => {
        const tunnel =
          Math.abs(i * cell - middle) < 40 && Math.abs(j * cell - 17_000) < 40;
        return (i * cell >= gorgeFrom ? 3 : 4) | (tunnel ? 0x01_00 : 0);
      },
    };
    const field = gorgeMistField(source);
    const at = (x: number, y: number) => {
      const a = Math.round((x - x0) / GORGE_MIST.step);
      const b = Math.round((y - y0) / GORGE_MIST.step);
      return a + b * field.cols;
    };
    const centre = at(middle, 18_000);
    expect(field.zone[centre]).toBeGreaterThan(0.9);
    expect(field.floor[centre]).toBeCloseTo(40, 0);
    expect(field.rock[centre]).toBe(40);
    // (the plateau: no mist; by the cliff, the rock high)
    expect(field.zone[at(middle + 900, 18_000)]).toBe(0);
    expect(field.rock[at(middle + 290, 18_000)]).toBe(270);
    // (out of the biome: none, faded at its edge)
    expect(field.zone[at(x0 + 100, 18_000)]).toBe(0);
    // (the tunnel: less)
    expect(field.zone[at(middle, 17_000)]).toBeLessThan(field.zone[centre]);

    const geometry = gorgeMistGeometry(field, 3)!;
    const info = geometry.getAttribute("mistInfo");
    const count = info.count / 3;
    expect(count).toBeGreaterThan(0);
    // (only the canyon's cells laid: far fewer than the whole box)
    expect(count).toBeLessThan(field.cols * field.rows * 0.5);
    // (the sheets bottom first, each over the floor)
    expect(info.getW(0)).toBeCloseTo(1 / 6, 5);
    expect(info.getW(count * 2)).toBeCloseTo(5 / 6, 5);
    expect(geometry.index!.count).toBeGreaterThan(0);
  });

  it("each profile has its sheets, fewer on a phone, each one more opaque", () => {
    expect(HUB_PROFILES.phone.mistSheets).toBeGreaterThan(0);
    expect(HUB_PROFILES.phone.mistSheets).toBeLessThan(
      HUB_PROFILES.desktop.mistSheets
    );
    const alpha = (layers: number) =>
      gorgeMistMaterial(layers).vertexShader.match(/uAmount \* ([\d.]+)/)![1];
    expect(Number(alpha(3))).toBeGreaterThan(Number(alpha(5)));
  });

  it("is cut in pieces in view and in range, coarser far: a phone draws a fraction of it", () => {
    const [x0, y0, x1, y1] = GORGE_MIST.box;
    const cell = 16;
    // (a canyon 600 px wide winding along the whole box, plateaus either side)
    const middle = (x0 + x1) / 2;
    const axis = (y: number) => middle + 900 * Math.sin((y - y0) / 700);
    const source = {
      cell,
      biome: 3,
      height: (i: number, j: number) =>
        Math.abs(i * cell - axis(j * cell)) < 300 ? 40 : 270,
      attr: () => 3,
    };
    const field = gorgeMistField(source);
    const tris = (g: { index: { count: number } | null }) => g.index!.count / 3;
    for (const layers of [3, 6]) {
      const whole = gorgeMistGeometry(field, layers)!;
      const pieces = gorgeMistPieces(field, layers);
      expect(pieces.length).toBeGreaterThan(4);
      // (the pieces: the whole sheets, each within its square, the coarse a quarter)
      const fine = pieces.reduce((n, p) => n + tris(p.fine), 0);
      const coarse = pieces.reduce((n, p) => n + tris(p.coarse), 0);
      expect(fine).toBe(tris(whole));
      expect(coarse).toBeLessThan(fine * 0.35);
      for (const piece of pieces) {
        const size = piece.bounds.getSize(new Vector3());
        expect(size.x).toBeLessThanOrEqual(GORGE_MIST.piece);
        expect(size.y).toBeLessThanOrEqual(GORGE_MIST.piece);
        // (its bounds over the sheets' heights: the camera sees what it draws)
        expect(size.z).toBeGreaterThan(240);
        expect(piece.fine.boundingSphere!.radius).toBeLessThan(
          GORGE_MIST.piece
        );
      }
    }
    // The budget: drawn from the canyon's middle (in the scene: x, -y) and from the box's
    // corner, each profile's triangles in range (before the view's culling)
    const budget = (id: keyof typeof HUB_PROFILES, x: number, y: number) => {
      const profile = HUB_PROFILES[id];
      const camera = new Vector3(x, -y, 120);
      let n = 0;
      for (const piece of gorgeMistPieces(field, profile.mistSheets)) {
        const level = mistPieceLevel(
          piece.bounds,
          camera,
          profile.mistRange,
          profile.mistCoarse
        );
        n += level === "none" ? 0 : tris(piece[level]);
      }
      return { n, all: tris(gorgeMistGeometry(field, profile.mistSheets)!) };
    };
    const centre = budget("phone", axis(18_000), 18_000);
    expect(centre.n).toBeGreaterThan(0);
    expect(centre.n).toBeLessThan(centre.all * 0.7);
    expect(budget("phone", x0 - 1100, y1).n).toBeLessThan(centre.all * 0.15);
    expect(budget("desktop", axis(18_000), 18_000).n).toBeGreaterThan(centre.n);
    for (const id of ["phone", "tablet", "desktop", "ultra"] as const) {
      const profile = HUB_PROFILES[id];
      expect(profile.mistCoarse).toBeLessThan(profile.mistRange);
      // (the canyon's width and more finely round the kart)
      expect(profile.mistCoarse).toBeGreaterThanOrEqual(600);
    }
    expect(HUB_PROFILES.phone.mistRange).toBeLessThan(
      HUB_PROFILES.desktop.mistRange
    );
    // (the mist fading to nothing at the profile's range: no piece cut short)
    expect(gorgeMistMaterial(3, 2600).uniforms["uRange"].value.y).toBe(2600);
  });
});
