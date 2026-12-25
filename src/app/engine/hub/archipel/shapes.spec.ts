import { describe, expect, it } from "vitest";
import {
  SHAPES,
  Shape,
  clampShape,
  craterOf,
  cutOf,
  fromLocal,
  liftOf,
  local,
  newShape,
  outlineOf,
  reachOf,
  riverLine,
  shapeAt,
  shapeFault,
  waterDistance,
} from "./shapes";

const one = (kind: Shape["kind"], more: Partial<Shape> = {}): Shape => ({
  ...newShape(kind, 0, 0, 1),
  dir: 0,
  ...more,
});

describe("les formes de relief", () => {
  it("se posent à leurs réglages de départ, dans leurs bornes", () => {
    for (const { kind, size, height, round } of SHAPES) {
      const made = newShape(kind, 10, 20, 3);
      expect(clampShape(made), kind).toEqual(made);
      expect(made.size).toBe(size[2]);
      expect(made.height).toBe(height?.[2] ?? 0);
      expect(made.round).toBe(round);
      const wild = clampShape({
        ...made,
        size: 1e6,
        height: -5,
        round: 7,
        dir: -90,
      });
      expect([wild.size, wild.height, wild.round, wild.dir]).toEqual([
        size[1],
        height?.[0] ?? 0,
        1,
        270,
      ]);
    }
  });

  it("montent à leur hauteur et finissent à zéro au bord", () => {
    for (const kind of ["hill", "mountain", "plateau", "cliff"] as const) {
      const made = one(kind);
      expect(liftOf(made, 0, 0), kind).toBeCloseTo(made.height, 3);
    }
    for (const { kind } of SHAPES) {
      const made = one(kind);
      const far = reachOf(made) + 1;
      for (let k = 0; k < 24; k++) {
        const angle = (k / 24) * 2 * Math.PI;
        const [x, y] = [far * Math.cos(angle), far * Math.sin(angle)];
        expect(liftOf(made, x, y) + 0, kind).toBe(0);
        expect(waterDistance(made, x, y), kind).toBeGreaterThan(0);
      }
    }
  });

  it("une rampe monte vers son cap, puis tombe à pic", () => {
    const ramp = one("ramp", { dir: 90, size: 240, height: 30 });
    const along = (u: number) => liftOf(ramp, u, 0);
    expect(along(-118)).toBeLessThan(1);
    expect(along(0)).toBeGreaterThan(along(-60));
    expect(along(100)).toBeGreaterThan(20);
    expect(along(121)).toBe(0);
  });

  it("un volcan a un cratère plat sous son bord ; une vallée creuse", () => {
    const volcano = one("volcano");
    const { rim, lava } = craterOf(volcano);
    expect(liftOf(volcano, rim, 0)).toBeCloseTo(volcano.height, 3);
    expect(liftOf(volcano, 0, 0)).toBeLessThan(volcano.height * 0.85);
    expect(liftOf(volcano, lava * 0.9, 0)).toBeCloseTo(
      liftOf(volcano, 0, 0),
      6
    );
    // (une vallée : son fond sous l'herbe, une crête de chaque côté, ouverte aux bouts)
    const valley = one("valley", { size: 600, height: 60 });
    expect(liftOf(valley, 0, 0)).toBeLessThan(0);
    expect(liftOf(valley, 0.62 * 0.55 * 300, 0)).toBeCloseTo(51, 0);
    expect(liftOf(valley, 0.62 * 0.55 * 300, 299)).toBeLessThan(1);
    expect(cutOf(valley, 0, 0)).toBe(1);
    expect(cutOf(valley, 0.62 * 0.55 * 300, 0)).toBe(0);
  });

  it("passe d'un repère à l'autre sans se perdre", () => {
    const made = one("river", { x: 120, y: -40, dir: 37 });
    const at = fromLocal(made, 80, -25);
    const back = local(made, at.x, at.y);
    expect(back[0]).toBeCloseTo(80, 6);
    expect(back[1]).toBeCloseTo(-25, 6);
  });

  it("une rivière coule vers son cap, d'un bout à l'autre", () => {
    const river = one("river", { dir: 90, size: 600 });
    const line = riverLine(river);
    expect(line[0].x).toBeCloseTo(-300, 6);
    expect(line.at(-1).x).toBeCloseTo(300, 6);
    for (let k = 1; k < line.length; k++) {
      const gap = Math.hypot(
        line[k].x - line[k - 1].x,
        line[k].y - line[k - 1].y
      );
      expect(gap).toBeLessThan(20);
    }
  });

  it("montre un contour là où la forme finit", () => {
    const lake = one("lake", { round: 0, x: 50 });
    for (const { x, y } of outlineOf(lake)) {
      expect(waterDistance(lake, x, y)).toBeCloseTo(0, 6);
    }
    const cove = one("cove", { dir: 40 });
    for (const { x, y } of outlineOf(cove)) {
      expect(waterDistance(cove, x, y)).toBeCloseTo(0, 6);
    }
  });

  it("choisit la plus petite des formes sous le pointeur", () => {
    const big = one("mountain", { id: 1 });
    const small = one("lake", { id: 2, size: 120 });
    expect(shapeAt([big, small], 10, 0)?.id).toBe(2);
    expect(shapeAt([big, small], 150, 0)?.id).toBe(1);
    expect(shapeAt([big, small], 800, 0)).toBeNull();
  });

  it("refuse la mer, et une crique loin de la côte", () => {
    expect(shapeFault([], one("hill"), 0)).toBeNull();
    expect(shapeFault([], one("hill", { x: 1000 }), 0)).toBe("sea");
    expect(shapeFault([], one("cove"), 0)).toBe("inland");
    expect(shapeFault([], one("cove", { x: 890 }), 0)).toBeNull();
    const many = Array.from({ length: 40 }, (_, k) => one("hill", { id: k }));
    expect(shapeFault(many, one("hill", { id: 99 }), 0)).toBe("full");
    expect(shapeFault(many, one("hill", { id: 5 }), 0)).toBeNull();
  });
});
