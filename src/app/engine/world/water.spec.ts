import { computeWaterMap } from "./water";

/** A 6x1 map: road, wall (bank), water, water, wall far from it... */
function pixels(colors: [number, number, number][]): Uint8ClampedArray {
  const data = new Uint8ClampedArray(colors.length * 4);
  colors.forEach(([r, g, b], i) => data.set([r, g, b, 255], i * 4));
  return data;
}

describe("water map", () => {
  const blue: [number, number, number] = [13, 24, 61];
  const grey: [number, number, number] = [66, 70, 71];

  it("marks the pixels of the water colors (with a tolerance) and their banks", () => {
    const map = pixels([grey, grey, blue, [15, 26, 60], grey, grey, grey]);
    // mapGrounds[x][y]: road, bank (wall), water x2 (wall), bank (wall), road, wall
    const grounds = [[1], [0], [0], [0], [0], [1], [0]];

    const water = computeWaterMap(map, 7, 1, ["#0d183d"], 4, grounds, 1);

    expect([...water]).toEqual([0, 1, 1, 1, 1, 0, 0]);
  });

  it("never turns a road into water", () => {
    const map = pixels([grey, blue]);
    const water = computeWaterMap(map, 2, 1, ["#0d183d"], 4, [[1], [0]], 2);
    expect([...water]).toEqual([0, 1]);
  });
});
