import { describe, expect, it, vi } from "vitest";
import { HubPerf, frameIntervals } from "./hub-perf";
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

describe("frameIntervals", () => {
  it("tells the median, the 95th percentile and the share over 20 ms", () => {
    const intervals = [...Array.from({ length: 18 }, () => 16.7), 33.4, 33.4];
    const result = frameIntervals(intervals);
    expect(result.median).toBe(16.7);
    expect(result.p95).toBe(33.4);
    expect(result.slow).toBe(0.1);
  });

  it("is all zeros without frames", () => {
    expect(frameIntervals([])).toEqual({ median: 0, p95: 0, slow: 0 });
  });
});

describe("HubPerf's loading steps", () => {
  it("measures each step up to the next one, the last up to the first frame", () => {
    const perf = new HubPerf();
    let now = 0;
    const spy = vi.spyOn(performance, "now").mockImplementation(() => now);
    perf.started();
    perf.step("Lecture");
    now = 100;
    perf.step("Matériaux");
    now = 400;
    perf.step("Matériaux");
    now = 1000;
    perf.frame(renderer, 1);
    // (after the first frame: not a step of the loading)
    perf.step("Plus tard");
    expect(perf.loadSteps()).toEqual([
      { step: "Lecture", ms: 100 },
      { step: "Matériaux", ms: 900 },
    ]);
    spy.mockRestore();
  });

  it("measures one thing at a time: a second measure waits for the first", async () => {
    const perf = new HubPerf();
    perf.started();
    const first = perf.run(2, "a");
    const second = perf.run(1, "b");
    perf.frame(renderer, 1);
    perf.frame(renderer, 1);
    expect((await first).frames).toBe(2);
    await Promise.resolve();
    perf.frame(renderer, 3);
    const result = await second;
    expect(result.renderer).toBe("b");
    expect(result.cpu).toBe(3);
  });
});
