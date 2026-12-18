import { loopBounds } from "./sound-buffers";

describe("loopBounds", () => {
  it("skips the encoder's silence at both ends", () => {
    const data = new Float32Array([0, 0, 0.2, -0.3, 0.1, 0, 0, 0]);
    expect(loopBounds(data, 1)).toEqual({ start: 2, end: 5 });
  });

  it("a silent file: an empty loop, not an error", () => {
    const { start, end } = loopBounds(new Float32Array(4), 1);
    expect(end).toBeGreaterThanOrEqual(start);
  });
});
