import { Color, InstancedMesh, Matrix4, Vector3 } from "three";
import {
  CLOUD_SHAPES,
  CloudWeather,
  HubClouds,
  cloudGeometry,
  cloudGrowth,
  outline,
} from "./hub-clouds";
import { createSkyState, skyAt } from "./time-of-day";

const weather = (more: Partial<CloudWeather> = {}): CloudWeather => ({
  clouds: 0,
  front: 0,
  color: new Color(0.55, 0.58, 0.64),
  day: 1,
  shown: 1,
  windAngle: 0,
  windStrength: 0.4,
  ...more,
});

/** The clouds shown: their size, their direction, their color's light */
const shown = (clouds: HubClouds) => {
  const out: { size: number; at: Vector3; light: number }[] = [];
  const matrix = new Matrix4();
  const color = new Color();
  for (const child of clouds.group.children) {
    const mesh = child as InstancedMesh;
    for (let k = 0; k < mesh.count; k++) {
      mesh.getMatrixAt(k, matrix);
      mesh.getColorAt(k, color);
      const e = matrix.elements;
      const size = Math.hypot(e[4], e[5], e[6]);
      if (size > 1) {
        out.push({
          size,
          at: new Vector3().setFromMatrixPosition(matrix),
          light: color.r + color.g + color.b,
        });
      }
    }
  }
  return out;
};

describe("hub clouds", () => {
  const sky = skyAt(12, createSkyState());

  it("draws light flat shapes, on a flat base", () => {
    for (const puffs of CLOUD_SHAPES) {
      const geometry = cloudGeometry(puffs);
      expect(geometry.index!.count / 3).toBeLessThanOrEqual(120);
      const position = geometry.getAttribute("position");
      for (let k = 0; k < position.count; k++) {
        expect(position.getY(k)).toBeGreaterThanOrEqual(-1e-6);
        expect(Math.abs(position.getX(k))).toBeLessThan(1.1);
        expect(position.getZ(k)).toBe(0);
      }
      expect(outline(puffs, Math.PI / 2)).toBeGreaterThan(0.2);
    }
  });

  it("covers more, bigger and darker, with the rain coming", () => {
    const clouds = new HubClouds(1000);
    clouds.update(0, sky, weather());
    const fair = shown(clouds);
    clouds.update(0, sky, weather({ front: 1 }));
    const rain = shown(clouds);
    expect(fair.length).toBeGreaterThan(4);
    expect(rain.length).toBeGreaterThan(fair.length * 2);
    const mean = (list: { light: number }[]) =>
      list.reduce((sum, c) => sum + c.light, 0) / list.length;
    expect(mean(rain)).toBeLessThan(mean(fair) * 0.8);
    clouds.dispose();
  });

  it("stands them over the horizon, none in space", () => {
    const clouds = new HubClouds(1000);
    clouds.update(0, sky, weather({ clouds: 1 }));
    for (const { at } of shown(clouds)) {
      expect(at.length()).toBeCloseTo(900, 0);
      expect(at.z).toBeGreaterThan(0);
    }
    clouds.update(0, sky, weather({ clouds: 1, shown: 0 }));
    expect(shown(clouds)).toHaveLength(0);
    clouds.dispose();
  });

  it("drifts with the wind, without a jump", () => {
    const clouds = new HubClouds(1000);
    clouds.update(0, sky, weather({ clouds: 1 }));
    const matrices = () =>
      clouds.group.children.map((child) => [
        ...(child as InstancedMesh).instanceMatrix.array,
      ]);
    let before = matrices();
    for (let k = 0; k < 600; k++) {
      clouds.update(0.05, sky, weather({ clouds: 1, windStrength: 1.6 }));
      const after = matrices();
      for (const [m, array] of after.entries()) {
        for (let at = 0; at < array.length; at += 16) {
          // (a cloud coming back on the other side has no size there)
          const size = Math.hypot(array[at + 4], array[at + 5], array[at + 6]);
          const moved = Math.hypot(
            array[at + 12] - before[m][at + 12],
            array[at + 13] - before[m][at + 13]
          );
          expect(size < 0.5 || moved < 5).toBe(true);
        }
      }
      before = after;
    }
    clouds.dispose();
  });

  it("holds them still in the sky: level, turned to its middle", () => {
    const clouds = new HubClouds(1000);
    clouds.update(0, sky, weather({ clouds: 1 }));
    let seen = 0;
    const right = new Vector3();
    const up = new Vector3();
    const back = new Vector3();
    const matrix = new Matrix4();
    for (const child of clouds.group.children) {
      const mesh = child as InstancedMesh;
      for (let k = 0; k < mesh.count; k++) {
        mesh.getMatrixAt(k, matrix);
        if (Math.abs(matrix.determinant()) < 1) {
          // (not grown: no size, no way to face)
          continue;
        }
        seen++;
        matrix.extractBasis(right, up, back);
        const at = new Vector3().setFromMatrixPosition(matrix).normalize();
        expect(right.z).toBe(0);
        expect(up.z).toBeGreaterThanOrEqual(0);
        expect(back.dot(at)).toBeCloseTo(-1, 4);
        expect(Math.abs(up.dot(at))).toBeLessThan(0.01);
      }
    }
    expect(seen).toBeGreaterThan(10);
    clouds.dispose();
  });

  it("grows a cloud from nothing", () => {
    expect(cloudGrowth(0, 0.5)).toBe(0);
    expect(cloudGrowth(1, 0.5)).toBe(1);
  });
});
