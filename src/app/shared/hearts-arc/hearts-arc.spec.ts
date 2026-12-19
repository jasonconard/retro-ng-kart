import { PerspectiveCamera } from "three";
import {
  HEART_BURST_TIME,
  HeartsArcPlacer,
  battleHeartsShown,
  HEART_GAP,
  HEART_HEIGHT,
  HEART_MARGIN,
  HEART_RADIUS,
  HEART_STEP,
  clampHeartArc,
  heartArc,
  heartArcSize,
  heartScale,
  heartStates,
  heartsShown,
} from "./hearts-arc";

describe("boss hearts' arc", () => {
  it("lays 5 hearts on an 80° arc, the middle one the highest, tilted -16..16°", () => {
    const arc = heartArc(5);
    expect(arc.map((h) => h.rotate)).toEqual([-16, -8, 0, 8, 16]);
    // (the outer ones 40° off the middle: on the circle's 64 px radius)
    expect(arc[4].x).toBeCloseTo(
      HEART_RADIUS * Math.sin((40 * Math.PI) / 180),
      1
    );
    expect(arc[0].x).toBeCloseTo(-arc[4].x, 5);
    const top = Math.min(...arc.map((h) => h.y));
    expect(arc[2].y).toBe(top);
    expect(arc[2].x).toBe(0);
    // (the lowest ones: HEART_GAP over the anchor)
    expect(arc[0].y + HEART_HEIGHT / 2 + HEART_GAP).toBeCloseTo(0, 1);
    // (neighbours: about a heart and a bit apart)
    const gap = Math.hypot(arc[1].x - arc[0].x, arc[1].y - arc[0].y);
    expect(gap).toBeCloseTo(
      2 * HEART_RADIUS * Math.sin((10 * Math.PI) / 180),
      1
    );
  });

  for (const count of [3, 5, 7]) {
    it(`keeps ${count} hearts symmetric, ${HEART_STEP}° apart, rising to the middle`, () => {
      const arc = heartArc(count);
      expect(arc.length).toBe(count);
      for (let i = 0; i < count; i++) {
        const mirror = arc[count - 1 - i];
        expect(arc[i].x).toBeCloseTo(-mirror.x, 5);
        expect(arc[i].y).toBeCloseTo(mirror.y, 5);
        expect(arc[i].rotate).toBeCloseTo(-mirror.rotate, 5);
      }
      const middle = (count - 1) / 2;
      for (let i = 0; i < middle; i++) {
        expect(arc[i].y).toBeGreaterThan(arc[i + 1].y);
        expect(arc[i].x).toBeLessThan(arc[i + 1].x);
        expect(arc[i + 1].rotate - arc[i].rotate).toBe(8);
      }
      // (all over the anchor)
      expect(Math.max(...arc.map((h) => h.y + HEART_HEIGHT / 2))).toBeLessThan(
        0
      );
    });
  }

  it("widens the arc with more hearts", () => {
    expect(heartArcSize(7).half).toBeGreaterThan(heartArcSize(5).half);
    expect(heartArcSize(5).half).toBeGreaterThan(heartArcSize(3).half);
    expect(heartArcSize(0)).toEqual({ half: 0, height: 0 });
  });

  it("scales up on a tall screen only", () => {
    expect(heartScale(390)).toBe(1);
    expect(heartScale(1032)).toBeCloseTo(1032 / 760, 3);

    expect(heartScale(2160)).toBe(1.4);
  });

  it("keeps the arc on the screen and over the bottom HUD", () => {
    const screen = { left: 0, top: 0, width: 844, height: 390 };
    const size = heartArcSize(5);
    // (in the middle: untouched)
    expect(clampHeartArc(420, 280, 5, 1, screen, 316)).toEqual({
      x: 420,
      y: 280,
    });
    // (under the gauge's top: lifted over it)
    expect(clampHeartArc(420, 360, 5, 1, screen, 316).y).toBe(
      316 - HEART_MARGIN
    );
    // (off the sides, the top)
    const left = clampHeartArc(-50, -40, 5, 1, screen, 316);
    expect(left.x).toBeCloseTo(size.half + HEART_MARGIN, 5);
    expect(left.y).toBeCloseTo(size.height + HEART_MARGIN, 5);
    const right = clampHeartArc(900, 200, 5, 1.35, screen, 316);
    expect(right.x).toBeCloseTo(844 - size.half * 1.35 - HEART_MARGIN, 5);
  });
});

describe("boss hearts' states", () => {
  it("fills the hearts left, empties the lost ones", () => {
    expect(heartStates(4, 5)).toEqual([
      "full",
      "full",
      "full",
      "full",
      "empty",
    ]);
  });

  it("bursts the hearts just lost (a heavy hit: two)", () => {
    expect(heartStates(2, 5, 3)).toEqual([
      "full",
      "full",
      "burst",
      "empty",
      "empty",
    ]);
    expect(heartStates(1, 5, 3)).toEqual([
      "beat",
      "burst",
      "burst",
      "empty",
      "empty",
    ]);
  });

  it("beats the last heart left", () => {
    expect(heartStates(1, 3)).toEqual(["beat", "empty", "empty"]);
    expect(heartStates(0, 3)).toEqual(["empty", "empty", "empty"]);
  });

  it("hides them on the card, the victory and the defeat", () => {
    expect(heartsShown(false, null)).toBe(true);
    expect(heartsShown(true, null)).toBe(false);
    expect(heartsShown(false, "won")).toBe(false);
    expect(heartsShown(false, "lost")).toBe(false);
  });
});

describe("a Bataille's hearts' arc", () => {
  it("shows in play, hides after the end and under the scores", () => {
    expect(battleHeartsShown(false, -1, false)).toBe(true);
    expect(battleHeartsShown(true, -1, false)).toBe(false);
    expect(battleHeartsShown(false, -1, true)).toBe(false);
  });

  it("keeps the last heart's burst a moment on a knock-out, then hides", () => {
    expect(battleHeartsShown(true, 0, false)).toBe(true);
    expect(battleHeartsShown(true, HEART_BURST_TIME - 1, false)).toBe(true);
    expect(battleHeartsShown(true, HEART_BURST_TIME, false)).toBe(false);
    expect(battleHeartsShown(true, 10, true)).toBe(false);
  });
});

describe("the hearts' arc placed", () => {
  const screen = {
    left: 0,
    top: 0,
    width: 844,
    height: 390,
    right: 844,
    bottom: 390,
    x: 0,
    y: 0,
  } as DOMRect;

  /** An element's style as written (not parsed) */
  function element(): HTMLElement {
    return { style: {}, offsetParent: null } as unknown as HTMLElement;
  }

  function camera(): PerspectiveCamera {
    const camera = new PerspectiveCamera(60, 844 / 390, 1, 1000);
    camera.position.set(0, 0, 100);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    return camera;
  }

  it("goes over the point, writes its transform once while still, its box known", () => {
    const placer = new HeartsArcPlacer();
    const slot = element();
    const view = camera();
    placer.place(slot, view, screen, 0, 0, 0, 3, null);
    expect(slot.style.visibility).toBe("visible");
    expect(slot.style.transform).toBe(
      "translate(422.0px, 195.0px) scale(1.000)"
    );
    expect(placer.shown).toBe(true);
    const size = heartArcSize(3);
    expect(placer.box.left).toBeCloseTo(422 - size.half, 3);
    expect(placer.box.top).toBeCloseTo(195 - size.height, 3);
    expect(placer.box.bottom).toBeCloseTo(195, 3);
    // (still: not written again)
    slot.style.transform = "none";
    placer.place(slot, view, screen, 0, 0, 0, 3, null);
    expect(slot.style.transform).toBe("none");
  });

  it("hides behind the camera and when told, once", () => {
    const placer = new HeartsArcPlacer();
    const slot = element();
    const view = camera();
    placer.place(slot, view, screen, 0, 0, 0, 3, null);
    placer.place(slot, view, screen, 0, 0, 200, 3, null);
    expect(slot.style.visibility).toBe("hidden");
    expect(placer.shown).toBe(false);
    placer.place(slot, view, screen, 0, 0, 0, 3, null);
    placer.hide(slot);
    expect(slot.style.visibility).toBe("hidden");
    slot.style.visibility = "x";
    placer.hide(slot);
    expect(slot.style.visibility).toBe("x");
  });
});
