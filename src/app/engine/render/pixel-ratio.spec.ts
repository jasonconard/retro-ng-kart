import { MAX_CANVAS_SIDE, capPixelRatio } from "./pixel-ratio";

describe("capPixelRatio", () => {
  it("keeps the canvas within the GPU's largest texture", () => {
    expect(capPixelRatio(2, { clientWidth: 1280, clientHeight: 800 })).toBe(2);
    const ratio = capPixelRatio(2, { clientWidth: 5120, clientHeight: 1440 });
    expect(5120 * ratio).toBe(MAX_CANVAS_SIDE);
    expect(capPixelRatio(1.5, null)).toBe(1.5);
    expect(capPixelRatio(1.5, { clientWidth: 0, clientHeight: 0 })).toBe(1.5);
  });
});
