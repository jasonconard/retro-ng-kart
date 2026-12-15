import { describe, expect, it } from "vitest";
import { HubPerf } from "./hub-perf";
import type { HubRenderer } from "./hub-node-materials";

/** A node renderer without the GPU's timer (jsdom: no GPU) */
const renderer = {
  isWebGPURenderer: true,
  backend: {},
} as unknown as HubRenderer;

describe("HubPerf", () => {
  it("measures the load to the first frame, then the frames' CPU time", async () => {
    const perf = new HubPerf();
    perf.started();
    expect(perf.loadTime()).toBeNull();
    perf.frame(renderer, 1);
    expect(perf.loadTime()).not.toBeNull();

    const measured = perf.run(3, "webgpu Ordinateur");
    perf.frame(renderer, 1);
    perf.frame(renderer, 2);
    perf.frame(renderer, 3);
    const result = await measured;
    expect(result.renderer).toBe("webgpu Ordinateur");
    expect(result.frames).toBe(3);
    expect(result.cpu).toBe(2);
    expect(result.gpu).toBeNull();
  });
});
