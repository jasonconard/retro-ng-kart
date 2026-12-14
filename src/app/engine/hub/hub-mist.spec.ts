import {
  GORGE_MIST,
  MistWeather,
  gorgeMistAt,
  gorgeMistField,
  gorgeMistGeometry,
  gorgeMistMaterial,
} from "./hub-mist";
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

    const geometry = gorgeMistGeometry(field, 3);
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
});
