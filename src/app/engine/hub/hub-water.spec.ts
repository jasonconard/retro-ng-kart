import { Object3D } from "three";
import {
  FAR_WATER,
  HubWater,
  WATER_TINTS,
  WATER_UNIFORMS,
  gridLines,
  passageBox,
  patchShore,
  seaWaveDrop,
  setWaterTints,
} from "./hub-water";
import type { ShorePatch } from "./archipel/plot";
import type { IslandInfo } from "./island";

describe("hub water: the tinted waters", () => {
  const boxes = FAR_WATER.uniforms.uWaterTintBox.value;
  const tints = FAR_WATER.uniforms.uWaterTint.value;

  afterEach(() => setWaterTints([]));

  it("reads island.json's boxes: the crater's lake glowing, the gorge's torrent not", () => {
    setWaterTints([
      {
        x: 100,
        y: 200,
        width: 50,
        height: 60,
        color: [0, 255, 0],
        glow: true,
      },
      { x: 1000, y: 2000, width: 500, height: 600, color: [64, 190, 172] },
    ]);
    expect(boxes.length).toBe(WATER_TINTS);
    expect(boxes[0].toArray()).toEqual([100, 200, 150, 260]);
    expect(tints[0].y).toBeCloseTo(1);
    expect(tints[0].w).toBe(1);
    expect(boxes[1].toArray()).toEqual([1000, 2000, 1500, 2600]);
    // (linear: darker than its sRGB share)
    expect(tints[1].y).toBeLessThan(190 / 255);
    expect(tints[1].y).toBeGreaterThan(tints[1].x);
    expect(tints[1].w).toBe(0);
    // (no third one: no box)
    expect(boxes[2].toArray()).toEqual([0, 0, 0, 0]);
  });

  it("drops the boxes beyond those the shaders read, and the old ones", () => {
    setWaterTints(
      Array.from({ length: WATER_TINTS + 2 }, (_, k) => ({
        x: k,
        y: 0,
        width: 10,
        height: 10,
        color: [255, 255, 255] as [number, number, number],
      }))
    );
    expect(boxes.map((b) => b.x)).toEqual([0, 1, 2, 3]);
    setWaterTints([]);
    expect(boxes.every((b) => b.lengthSq() === 0)).toBe(true);
  });
});

describe("hub water: the sea's surface under the kart", () => {
  it("is the sea's level on the shore, its waves' troughs under it out at sea", () => {
    expect(seaWaveDrop(100, 200, 0, 3, 1, 0, 1)).toBe(0);
    let low = 0;
    let high = Infinity;
    for (let t = 0; t < 20; t += 0.1) {
      const drop = seaWaveDrop(100, 200, 400, t, 1, 0, 1);
      expect(drop).toBeGreaterThanOrEqual(0);
      low = Math.max(low, drop);
      high = Math.min(high, drop);
    }
    // (rolling: up and down by a few px)
    expect(low - high).toBeGreaterThan(3);
  });

  it("is calm around the kart (WAVE_CALM)", () => {
    expect(seaWaveDrop(100, 200, 400, 3, 1, 0, 1, 1)).toBe(0);
    expect(seaWaveDrop(100, 200, 400, 3, 1, 0, 1, 0.5)).toBeCloseTo(
      seaWaveDrop(100, 200, 400, 3, 1, 0, 1) / 2,
      5
    );
  });
});

describe("hub water: the waves' grid", () => {
  it("is finer round its middle, keeping its cells' lines and its size", () => {
    const plain = gridLines(40, 48);
    const fine = gridLines(40, 48, true);
    expect(plain.length).toBe(41);
    expect(fine[0]).toBe(plain[0]);
    expect(fine.at(-1)).toBe(plain.at(-1));
    for (const line of plain) {
      expect(fine.some((l) => Math.abs(l - line) < 1e-6)).toBe(true);
    }
    const gaps = fine.slice(1).map((l, k) => l - fine[k]);
    expect(Math.min(...gaps)).toBeCloseTo(16);
    expect(gaps.every((gap) => gap > 0 && gap <= 48.001)).toBe(true);
  });
});

describe("hub water: no sea over the pits and the passages under it", () => {
  /** A small island's water, its lab's box and a tunnel's two parts */
  function water(info: Partial<IslandInfo>): HubWater {
    return new HubWater(
      { cols: 64, rows: 64, cell: 32, waterTints: [], ...info } as IslandInfo,
      "data:,",
      new Object3D(),
      new Object3D(),
      0,
      4000,
      { half: 400, cell: 40 }
    );
  }
  const tunnel: [number, number, number, number, number][] = [
    [500, 1000, 600, 1100, -10],
    [500, 1100, 600, 1200, 100],
  ];

  it("joins a passage's boxes", () => {
    expect(passageBox(tunnel)).toEqual([500, 1000, 600, 1200]);
  });

  it("keeps the lab's box (dryBox, else the first pit) away from the passages", () => {
    const made = water({
      pits: [[10, 20, 30, 40]],
      dryBox: [10, 20, 50, 40],
      seaPassages: [tunnel],
    });
    expect(made.dryNow()).toEqual([10, 20, 50, 40]);
    made.follow(2000, 2000, 0);
    expect(made.dryNow()).toEqual([10, 20, 50, 40]);
    made.dispose();
    const old = water({ pits: [[10, 20, 30, 40]] });
    expect(old.dryNow()).toEqual([10, 20, 30, 40]);
    old.dispose();
  });

  it("dries the whole passage while the camera is in one of its boxes, under its height", () => {
    const made = water({ dryBox: [10, 20, 50, 40], seaPassages: [tunnel] });
    // (in the tube under the sea)
    made.follow(550, 1050, -30);
    expect(made.dryNow()).toEqual([500, 1000, 600, 1200]);
    // (over the sea above it: its surface drawn)
    made.follow(550, 1050, 20);
    expect(made.dryNow()).toEqual([10, 20, 50, 40]);
    // (looking into its portal)
    made.follow(550, 1150, 60);
    expect(made.dryNow()).toEqual([500, 1000, 600, 1200]);
    made.dispose();
  });
});

describe("hub water : le rivage des îles construites", () => {
  it("écrit la plus proche côte de deux îles voisines, sans toucher au reste", () => {
    WATER_UNIFORMS.uShoreScale.value.set(1 / 1280, 1 / 1280);
    WATER_UNIFORMS.uShoreOffset.value.set(0, 0);
    WATER_UNIFORMS.uShoreUnit.value = 4;
    const size = 40;
    const rgba = new Uint8ClampedArray(size * size * 4).fill(250);
    const part = { rgba, left: 0, top: 0, width: size, height: size };
    const isle = (x: number, y: number): ShorePatch => ({
      box: [x - 400, y - 400, x + 400, y + 400],
      distance: (px, py) => Math.hypot(px - x, py - y) - 100,
    });
    const isles = [isle(400, 640), isle(880, 640)];
    for (const one of isles) {
      patchShore(part, size, size, one);
    }
    const at = (x: number, y: number) =>
      rgba[(Math.floor(y / 32) * size + Math.floor(x / 32)) * 4];
    expect(at(400, 640)).toBeLessThan(128);
    expect(at(880, 640)).toBeLessThan(128);
    // (entre les deux : aussi loin de l'une que de l'autre)
    expect(Math.abs(at(608, 640) - at(672, 640))).toBeLessThan(9);
    expect(at(640, 640)).toBeGreaterThan(150);
    expect(at(640, 20)).toBe(250);
    // (un morceau de l'image : les mêmes valeurs, à leur place)
    const small = { left: 10, top: 12, width: 9, height: 7 };
    const piece = new Uint8ClampedArray(9 * 7 * 4).fill(250);
    for (const one of isles) {
      patchShore({ rgba: piece, ...small }, size, size, one);
    }
    for (let j = 0; j < 7; j++) {
      for (let i = 0; i < 9; i++) {
        expect(piece[(j * 9 + i) * 4]).toBe(
          rgba[((j + 12) * size + i + 10) * 4]
        );
      }
    }
  });
});
