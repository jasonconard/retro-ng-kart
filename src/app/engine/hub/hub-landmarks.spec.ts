import { afterEach, describe, expect, it, vi } from "vitest";
import { HUB_PROP_SCALE } from "./island";
import { loadLandmarks } from "./hub-landmarks";

describe("hub landmarks: the island's file", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads each landmark as a prop with its ground and biome", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => [[3, 100, 200, 150, 90, 2, 42.5, 7]],
      }))
    );
    const [landmark] = await loadLandmarks("base/");
    expect(landmark.type).toBe(3);
    expect(landmark.x).toBe(100);
    expect(landmark.y).toBe(200);
    expect(landmark.scale).toBeCloseTo(1.5 * HUB_PROP_SCALE);
    expect(landmark.rotation).toBeCloseTo(Math.PI / 2);
    expect(landmark.hue).toBe(2);
    expect(landmark.z).toBe(42.5);
    expect(landmark.biome).toBe(7);
  });

  it("draws none when the file is missing or broken", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false }))
    );
    expect(await loadLandmarks("base/")).toEqual([]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      })
    );
    expect(await loadLandmarks("base/")).toEqual([]);
  });
});
