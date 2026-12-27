import { Color, type Mesh, Scene } from "three";
import { createSkyState, skyAt } from "../time-of-day";
import { CITY } from "./city-ground";
import { applyForgeSky, forgeWarmth } from "./forge-sky";
import {
  LAVA,
  LAVA_FACES,
  LAVA_PATHS,
  LAVA_POINTS,
  LAVA_SHORES,
} from "./lava.data";
import { platesTexture } from "./lava-plates";
import { bubbleSpots, lavaSheet, LavaView } from "./lava-view";

describe("La lave vivante de la vallée", () => {
  it("descend : de la source, chaque croûte finit dans un des deux bassins", () => {
    const ends = LAVA_PATHS.map((path) => {
      expect(path.length).toBeGreaterThan(30);
      expect(path[0][2]).toBeGreaterThan(path.at(-1)[2] + 20);
      expect(path[0][0]).toBeLessThan(24_800);
      return path.at(-1)[0] > 25_680;
    });
    expect(new Set(ends).size).toBe(2);
    // (jamais à contre-pente)
    for (const path of LAVA_PATHS) {
      for (let k = 1; k < path.length; k++) {
        expect(path[k][2]).toBeLessThanOrEqual(path[k - 1][2] + 1);
      }
    }
  });

  it("garde un courant doux, nul en travers des rives", () => {
    const count = LAVA_POINTS.length / 6;
    for (let k = 0; k < count; k++) {
      const [, , , fx, fy, away] = LAVA_POINTS.slice(k * 6, k * 6 + 6);
      expect(Math.hypot(fx, fy)).toBeLessThan(1.35);
      expect(away).toBeGreaterThanOrEqual(0);
    }
    expect(Math.max(...LAVA_FACES)).toBeLessThan(count);
  });

  it("tourne ses facettes vers le ciel", () => {
    const geometry = lavaSheet();
    geometry.computeVertexNormals();
    const normal = geometry.getAttribute("normal");
    for (let k = 0; k < normal.count; k++) {
      expect(normal.getZ(k)).toBeGreaterThan(0);
    }
    geometry.dispose();
  });

  it("répète ses plaques sans couture", () => {
    const { image } = platesTexture();
    const data = image.data as Uint8Array;
    const side = image.width;
    const jump = (a: number, b: number) =>
      Math.abs(data[a * 4 + 2] - data[b * 4 + 2]);
    for (let n = 0; n < side; n++) {
      expect(jump(n * side, n * side + side - 1)).toBeLessThan(20);
      expect(jump(n, (side - 1) * side + n)).toBeLessThan(20);
    }
  });

  it("reste légère, s'anime sans rien allouer de visible, et se range", () => {
    expect(bubbleSpots().every(Boolean)).toBe(true);
    const scene = new Scene();
    const view = new LavaView(scene, 3000);
    let triangles = 0;
    scene.traverse((one) => {
      const mesh = one as Mesh & { count?: number };
      if (mesh.geometry) {
        const { index, attributes } = mesh.geometry;
        const each = (index?.count ?? attributes["position"].count) / 3;
        triangles += each * (mesh.count ?? 1);
        expect(attributes["position"].array.every(Number.isFinite)).toBe(true);
      }
    });
    console.info(`lave : ${triangles} triangles`);
    expect(triangles).toBeLessThan(16_000);
    view.render(0.5, LAVA[0], LAVA[1]);
    expect(scene.children[0].visible).toBe(true);
    view.render(0.5, LAVA[0] + 6000, LAVA[1]);
    expect(scene.children[0].visible).toBe(false);
    view.dispose();
    expect(scene.children).toHaveLength(0);
    expect(LAVA_SHORES.flat().some((point) => !point[6])).toBe(true);
  });
});

describe("La nuit de la vallée", () => {
  it("rougeoie dans la vallée, la nuit seulement", () => {
    expect(forgeWarmth(CITY[0], CITY[1])).toBe(1);
    expect(forgeWarmth(CITY[0] + 1500, CITY[1])).toBe(0);
    const [noon, plain] = [
      skyAt(12, createSkyState()),
      skyAt(12, createSkyState()),
    ];
    applyForgeSky(noon, 1);
    expect(noon.ambient).toEqual(plain.ambient);
    const [night, cold] = [
      skyAt(23, createSkyState()),
      skyAt(23, createSkyState()),
    ];
    applyForgeSky(night, 1);
    const warm = ({ r, b }: Color) => r - b;
    expect(warm(night.ambient)).toBeGreaterThan(warm(cold.ambient) + 0.1);
    expect(warm(night.skyHorizon)).toBeGreaterThan(warm(cold.skyHorizon) + 0.1);
  });
});
