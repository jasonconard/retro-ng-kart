import { facadeRepeats, roofRepeats } from "./facade";

describe("facade repeats", () => {
  it("keeps the exact pixel size without fit", () => {
    // A 128x32 face, a 128x64 texture at 2 px per map px
    expect(facadeRepeats(128, 32, 128, 64, 2)).toEqual([2, 1]);
    expect(facadeRepeats(130, 16, 128, 64, 2)).toEqual([130 / 64, 0.5]);
  });

  it("tiles a whole number of times, at least once", () => {
    expect(facadeRepeats(260, 48, 128, 128, 2, "tile")).toEqual([4, 1]);
    expect(facadeRepeats(280, 20, 128, 128, 2, "tile")).toEqual([4, 1]);
    expect(facadeRepeats(10, 10, 128, 128, 2, "tile")).toEqual([1, 1]);
    expect(facadeRepeats(100, 100, 64, 48, 2, "tile")).toEqual([3, 4]);
  });

  it("stretches once across, stacking whole copies vertically", () => {
    // A 128x32 container side, a 256x64 texture: once
    expect(facadeRepeats(128, 32, 256, 64, 2, "stretch")).toEqual([1, 1]);
    // Twice as high: two containers stacked
    expect(facadeRepeats(128, 64, 256, 64, 2, "stretch")).toEqual([1, 2]);
    // Half as high: still once (squeezed)
    expect(facadeRepeats(128, 16, 256, 64, 2, "stretch")).toEqual([1, 1]);
    // The doors end, 52x32 with a 104x64 texture
    expect(facadeRepeats(52, 32, 104, 64, 2, "stretch")).toEqual([1, 1]);
  });

  it("stretches the roof once unless tiled", () => {
    expect(roofRepeats(128, 52, 256, 104, 2, "stretch")).toEqual([1, 1]);
    expect(roofRepeats(128, 52, 256, 104, 2)).toEqual([1, 1]);
    expect(roofRepeats(260, 84, 128, 128, 2, "tile")).toEqual([4, 1]);
  });
});
