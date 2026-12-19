import {
  TAG_SCALE_FAR,
  TAG_SCALE_NEAR,
  clearArc,
  spreadTags,
  tagFade,
  tagKind,
  tagScale,
} from "./pilot-tags";
import { newPin, pinToScreen } from "../arena-hud/screen-pin";

describe("the pilots' tags", () => {
  it("shows the name close, the avatar far, pinned out of view under 60 m", () => {
    expect(tagKind(20, true, "all")).toBe("near");
    expect(tagKind(45, true, "all")).toBe("far");
    expect(tagKind(45, false, "all")).toBe("edge");
    expect(tagKind(80, false, "all")).toBeNull();
    // (very close: the kart is seen by itself)
    expect(tagKind(4, true, "all")).toBeNull();
  });

  it("follows the setting: far ones only, or none", () => {
    expect(tagKind(20, true, "far")).toBeNull();
    expect(tagKind(45, true, "far")).toBe("far");
    expect(tagKind(45, false, "far")).toBeNull();
    expect(tagKind(45, true, "none")).toBeNull();
  });

  it("keeps about the same size on the screen: 105 % close to 70 % far", () => {
    expect(tagScale(5)).toBe(TAG_SCALE_NEAR);
    expect(tagScale(200)).toBe(TAG_SCALE_FAR);
    expect(tagScale(40)).toBeLessThan(TAG_SCALE_NEAR);
    expect(tagScale(40)).toBeGreaterThan(TAG_SCALE_FAR);
  });

  it("fades out very close", () => {
    expect(tagFade(5)).toBe(0);
    expect(tagFade(20)).toBe(1);
    expect(tagFade(7.5)).toBeCloseTo(0.5, 5);
  });

  it("pushes apart the tags overlapping, the nearest staying", () => {
    const xs = [100, 110, 400];
    const ys = [200, 205, 200];
    spreadTags(3, [0, 1, 2], xs, ys, [100, 100, 100], [30, 30, 30]);
    expect(ys[0]).toBe(200);
    expect(ys[1]).toBeLessThanOrEqual(200 - 30);
    expect(ys[2]).toBe(200);
  });

  it("pushes up over the player's hearts' arc the tags in view on it", () => {
    const xs = [100, 300, 100];
    const ys = [120, 120, 60];
    const widths = [104, 104, 22];
    const heights = [30, 30, 30];
    const arc = { left: 60, right: 140, top: 80, bottom: 150 };
    clearArc(3, xs, ys, widths, heights, ["near", "near", "edge"], arc);
    // (on it: over it; aside: untouched; pinned on the edge: kept)
    expect(ys).toEqual([78, 120, 60]);
  });

  it("projects on the layer, pinned on the edge out of view (the marks' own)", () => {
    const box = { left: 0, top: 0, width: 800, height: 400 };
    const host = { left: 0, top: 0 };
    const pin = newPin();
    pinToScreen(0, 0, 0.5, box, host, 40, pin);
    expect([pin.x, pin.y, pin.out]).toEqual([400, 200, false]);
    pinToScreen(3, 0, 0.5, box, host, 40, pin);
    expect(pin.out).toBe(true);
    expect(pin.x).toBeCloseTo(760, 5);
    expect(pin.toward).toBeCloseTo(0, 5);
    // (behind the camera: the other way)
    pinToScreen(0.5, 0, 1.5, box, host, 40, pin);
    expect(pin.out).toBe(true);
    expect(pin.x).toBeLessThan(400);
  });
});
