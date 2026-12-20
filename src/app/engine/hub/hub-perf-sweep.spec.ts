import { describe, expect, it } from "vitest";
import type { HubPerfResult } from "./hub-perf";
import {
  PerfSweepHost,
  SweepConfig,
  runPerfSweep,
  sweepSteps,
} from "./hub-perf-sweep";

const result = (median: number): HubPerfResult => ({
  renderer: "webgpu Tablette",
  frames: 10,
  cpu: 2,
  gpu: null,
  fps: Math.round(1000 / median),
  load: 1000,
  interval: { median, p95: median, slow: median > 20 ? 1 : 0 },
  work: 3,
  drawCalls: 100,
  triangles: 1000,
});

describe("sweepSteps", () => {
  it("cuts each layer, each pass, then lowers the resolution under the current one", () => {
    const steps = sweepSteps(["sol", "eau"], 1.5);
    const names = steps.map((step) => step.step);
    expect(names[0]).toBe("référence");
    expect(names).toContain("rien dessiné");
    expect(names).toContain("sans sol");
    expect(names.at(-1)).toBe("référence (fin)");
    const half = steps.find((step) => step.step === "résolution ×0,5");
    expect(half?.config.ratio).toBe(0.75);
  });
});

describe("runPerfSweep", () => {
  it("measures each step with its cuts, gives everything back, tells a table", async () => {
    const configs: (SweepConfig | null)[] = [];
    let current: SweepConfig | null = null;
    const host: PerfSweepHost = {
      measure: async () => result(current?.hide.includes("sol") ? 16.7 : 33.3),
      layers: () => [{ name: "sol", objects: 3 }],
      configure: (config) => {
        configs.push(config);
        current = config;
      },
      ratio: () => 1,
      header: () => ["En-tête"],
    };
    const text = await runPerfSweep(host, { only: ["sol"] });
    expect(configs.at(-1)).toBeNull();
    const lines = text.split("\n");
    expect(lines[0]).toBe("En-tête");
    expect(text).toContain("Couches : sol (3)");
    expect(lines.find((line) => line.startsWith("sans sol"))).toContain("16.7");
    expect(lines.find((line) => line.startsWith("référence"))).toContain(
      "33.3"
    );
  });
});
