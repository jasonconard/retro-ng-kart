import { describe, expect, it } from "vitest";
import {
  FROZEN_WIND,
  HUB_DEBUG_VIEWS,
  freezeHubUniforms,
  hubDebugRotation,
  hubDebugViewFromUrl,
  installHubDebug,
} from "./hub-debug-views";
import { HUB_TIME, HUB_WIND } from "./hub-wind";
import { HUB_WEATHERS } from "./weather/hub-weather-catalog";

describe("the island's image comparison views", () => {
  it("are found by the URL's parameter", () => {
    expect(hubDebugViewFromUrl("?hubView=village")?.x).toBe(10_895);
    expect(hubDebugViewFromUrl("?renderer=webgpu&hubView=maize")?.name).toBe(
      "maize"
    );
    expect(hubDebugViewFromUrl("", "#/hub?hubView=snow")?.name).toBe("snow");
    expect(hubDebugViewFromUrl("?hubView=nowhere")).toBeNull();
    expect(hubDebugViewFromUrl("")).toBeNull();
  });

  it("have unique names and real weathers", () => {
    const names = HUB_DEBUG_VIEWS.map((view) => view.name);
    expect(new Set(names).size).toBe(names.length);
    for (const view of HUB_DEBUG_VIEWS) {
      expect(Object.keys(HUB_WEATHERS)).toContain(view.weather);
    }
  });

  it("face the point they look at (rotation 0: the map's +y)", () => {
    const base = { ...HUB_DEBUG_VIEWS[0], x: 0, y: 0 };
    // (east: the scene's +x, heading 0 = rotation 90)
    expect(hubDebugRotation({ ...base, lookX: 10, lookY: 0 })).toBeCloseTo(90);
    // (north on the map: -y, the scene's +y, heading 90 = rotation 180)
    expect(hubDebugRotation({ ...base, lookX: 0, lookY: -10 })).toBeCloseTo(
      180
    );
    expect(hubDebugRotation({ ...base, lookX: 0, lookY: 10 })).toBeCloseTo(0);
  });

  it("hold the wind and the hub's clock", () => {
    HUB_WIND.uWindPhase.value = 99;
    HUB_TIME.uHubTime.value = 7;
    freezeHubUniforms(23);
    expect(HUB_WIND.uWindPhase.value).toBe(FROZEN_WIND.phase);
    expect(HUB_WIND.uWindTravel.value).toBe(FROZEN_WIND.travel);
    expect(HUB_TIME.uHubTime.value).toBe(FROZEN_WIND.time);
    expect(HUB_TIME.uHubHour.value).toBe(23);
  });
});

describe("hubDebug: the hour and the weather where one stands", () => {
  it("forwards hubDebug.hour and hubDebug.weather to the hub (no argument: null)", () => {
    const calls: string[] = [];
    const host = {
      debugHour: (h: number | null, frozen?: boolean) => (
        calls.push(`h${h}${frozen ? "!" : ""}`),
        ""
      ),
      debugWeather: (w: string | null) => (calls.push(`w${w}`), ""),
    } as unknown as Parameters<typeof installHubDebug>[0];
    installHubDebug(host);
    const debug = (
      window as unknown as {
        hubDebug: {
          hour(h?: number | null, frozen?: boolean): string;
          weather(w?: string | null): string;
        };
      }
    ).hubDebug;
    debug.hour(7);
    debug.hour(5, true);
    debug.weather("fog");
    debug.hour();
    debug.weather();
    expect(calls).toEqual(["h7", "h5!", "wfog", "hnull", "wnull"]);
  });
});
