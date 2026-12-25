import { describe, expect, it } from "vitest";
import {
  BARE,
  GRASS,
  LAND_TOP,
  LIQUID,
  Land,
  LandPlan,
  coastDistance,
  landOf,
} from "./land";
import {
  LAND_SIDE,
  emptyGrid,
  gridAt,
  paintIndex,
  paintStroke,
  placeOf,
} from "./paint";
import { LEVEL_HEIGHT } from "./pieces";
import { offShore, shoreDistance } from "./plot-shape";
import { Shape, ShapeKind, newShape, riverLine, waterDistance } from "./shapes";
import { eight, ring } from "./testing/tracks";
import { trackPath } from "./track";

let ids = 1;
const shape = (
  kind: ShapeKind,
  x: number,
  y: number,
  more: Partial<Shape> = {}
): Shape => ({ ...newShape(kind, x, y, ids++), ...more });
const plan = (more: Partial<LandPlan>): LandPlan => ({ ...BARE, ...more });
const at = (land: Land, x: number, y: number) => land.heights[gridAt(x, y)];
const liquid = (land: Land, x: number, y: number) => land.liquid[gridAt(x, y)];

/** Chaque rive d'eau douce : jamais plus basse que son eau */
function banks(land: Land): number {
  let least = Infinity;
  for (let k = LAND_SIDE; k < land.heights.length - LAND_SIDE; k++) {
    if (land.liquid[k] !== LIQUID.fresh) {
      continue;
    }
    for (const step of [-1, 1, -LAND_SIDE, LAND_SIDE]) {
      if (land.liquid[k + step] === LIQUID.none) {
        least = Math.min(least, land.heights[k + step] - land.heights[k]);
      }
    }
  }
  return least;
}

/** Tout ce qu'on peut poser, un peu partout */
const busy = (): Shape[] => [
  shape("mountain", -420, -380),
  shape("volcano", 430, -300),
  shape("hill", 0, 0),
  shape("plateau", 420, 330),
  shape("cliff", -500, 120, { dir: 30 }),
  shape("ramp", -200, 420, { dir: 90 }),
  shape("valley", 300, 0, { dir: 45 }),
  shape("lake", -250, 200),
  shape("river", 200, 500, { dir: 60, size: 900 }),
  shape("cove", 890, 60),
];

describe("le sol d'une île construite", () => {
  it("neuve, elle est plate : la plage, puis l'herbe", () => {
    const land = landOf(BARE);
    expect(at(land, 0, 0)).toBe(GRASS);
    expect(land.biomes[gridAt(0, 0)]).toBe(paintIndex("meadow"));
    expect(land.biomes[gridAt(896, 0)]).toBe(paintIndex("beach"));
    expect(at(land, 1008, 0)).toBe(0);
    expect(land.liquid.includes(LIQUID.fresh)).toBe(false);
  });

  it("chargée, elle garde ses bords en mer, et des hauteurs sages", () => {
    const land = landOf(plan({ shapes: busy(), pieces: eight() }));
    for (let k = 0; k < LAND_SIDE; k++) {
      for (const p of [
        k,
        (LAND_SIDE - 1) * LAND_SIDE + k,
        k * LAND_SIDE,
        k * LAND_SIDE + LAND_SIDE - 1,
      ]) {
        expect(land.liquid[p]).toBe(LIQUID.sea);
        expect(land.heights[p]).toBe(0);
      }
    }
    for (const [k, height] of land.heights.entries()) {
      expect(Number.isFinite(height)).toBe(true);
      expect(height).toBeLessThanOrEqual(LAND_TOP);
      if (land.liquid[k] !== LIQUID.sea) {
        expect(height).toBeGreaterThan(0.5);
      }
      const wet =
        land.liquid[k] === LIQUID.sea || land.liquid[k] === LIQUID.fresh;
      if (Math.abs(land.shore[k]) > 0.01) {
        expect(land.shore[k] < 0).toBe(wet);
      }
    }
    // (la rivière finit sur la plage, plus basse : jamais sous son eau)
    expect(banks(land)).toBeGreaterThan(1.5);
  });

  it("donne deux fois le même sol pour les mêmes données", () => {
    const shapes = busy();
    expect(landOf(plan({ shapes })).heights).toEqual(
      landOf(plan({ shapes })).heights
    );
  });

  it("laisse le ponton dégagé, quoi qu'on pose dessus", () => {
    const { x, y } = offShore(0, -Math.PI / 2, -24);
    const bare = landOf(BARE);
    const land = landOf(
      plan({
        shapes: [
          shape("mountain", x, y + 60),
          shape("lake", x, y + 60),
          shape("cove", x, y, { size: 600 }),
          shape("river", x, y + 80, { size: 1200 }),
        ],
      })
    );
    for (const dy of [0, 20, 60]) {
      for (const dx of [-32, 0, 32]) {
        const k = gridAt(x + dx, y + dy);
        expect(land.liquid[k]).toBe(LIQUID.none);
        expect(land.heights[k]).toBeCloseTo(bare.heights[k], 1);
      }
    }
  });

  it("s'aplatit sous la piste, à la hauteur de chaque niveau", () => {
    const pieces = eight();
    const land = landOf(
      plan({ pieces, shapes: [shape("mountain", 0, 0, { size: 900 })] })
    );
    let raised = 0;
    for (const piece of pieces) {
      for (const point of trackPath(piece)) {
        for (const off of [-50, 0, 50]) {
          const angle = (point.dir * Math.PI) / 180;
          const h = at(
            land,
            point.x + Math.cos(angle) * off,
            point.y - Math.sin(angle) * off
          );
          expect(h).toBeLessThanOrEqual(
            GRASS + point.level * LEVEL_HEIGHT + 0.01
          );
          raised = Math.max(raised, h);
        }
      }
    }
    // (la montagne monte quand même jusque sous la piste haute)
    expect(raised).toBeGreaterThan(GRASS + 20);
  });

  it("met un lac à plat, sous sa rive la plus basse", () => {
    const lake = shape("lake", 60, 0, { size: 300 });
    const land = landOf(
      plan({ shapes: [shape("hill", -100, 0, { size: 700 }), lake] })
    );
    const levels = new Set<number>();
    for (let k = 0; k < land.heights.length; k++) {
      const { x, y } = placeOf(k);
      if (waterDistance(lake, x, y) < 0) {
        expect(land.liquid[k]).toBe(LIQUID.fresh);
        levels.add(land.heights[k]);
      }
    }
    expect(levels.size).toBe(1);
    expect(banks(land)).toBeGreaterThan(2.5);
  });

  it("fait descendre une rivière, même à travers une colline", () => {
    const river = shape("river", 0, 0, { dir: 90, size: 1200 });
    const land = landOf(
      plan({ shapes: [shape("hill", 200, 0, { size: 500 }), river] })
    );
    let last = Infinity;
    let wet = 0;
    for (const { x, y } of riverLine(river)) {
      if (liquid(land, x, y) === LIQUID.fresh) {
        const level = at(land, x, y);
        expect(level).toBeLessThanOrEqual(last + 0.01);
        last = level;
        wet++;
      }
    }
    expect(wet).toBeGreaterThan(90);
    expect(banks(land)).toBeGreaterThan(2.5);
  });

  it("passe l'eau sous la piste", () => {
    const pieces = ring();
    const land = landOf(
      plan({ pieces, shapes: [shape("lake", -256, 0, { size: 500 })] })
    );
    let over = 0;
    for (const point of pieces.flatMap((piece) => trackPath(piece))) {
      if (liquid(land, point.x, point.y) === LIQUID.fresh) {
        expect(at(land, point.x, point.y)).toBeLessThan(GRASS - 2.9);
        over++;
      }
    }
    expect(over).toBeGreaterThan(5);
  });

  it("entame la côte d'une crique, la mer dedans et du sable autour", () => {
    const cove = shape("cove", 880, 0);
    const land = landOf(plan({ shapes: [cove] }));
    expect(shoreDistance(0, 760, 0)).toBeGreaterThan(100);
    expect(liquid(land, 768, 0)).toBe(LIQUID.sea);
    expect(coastDistance(0, [cove], 768, 0)).toBeLessThan(0);
    expect(land.biomes[gridAt(640, 0)]).toBe(paintIndex("beach"));
  });

  it("emplit de lave le cratère d'un volcan, à plat", () => {
    const land = landOf(plan({ shapes: [shape("volcano", 0, 0)] }));
    const levels = new Set<number>();
    for (const [k, one] of land.liquid.entries()) {
      if (one === LIQUID.lava) {
        levels.add(Math.round(land.heights[k]));
      }
    }
    expect(liquid(land, 0, 0)).toBe(LIQUID.lava);
    expect(levels.size).toBe(1);
    expect(at(land, 64, 0)).toBeGreaterThan(at(land, 0, 0) + 10);
    expect(land.biomes[gridAt(150, 0)]).toBe(paintIndex("volcano"));
  });

  it("montre la peinture avant tout, et adoucit une falaise", () => {
    const snow = paintIndex("snow");
    const brush = { radius: 300, edge: 0 };
    const here = { x: 0, y: 0 };
    const shapes = [shape("cliff", 0, 0, { round: 1 })];
    const soft = emptyGrid().fill(255);
    const hard = landOf(plan({ shapes }));
    const land = landOf(
      plan({
        shapes,
        soft,
        paint: paintStroke(emptyGrid(), here, here, brush, snow),
      })
    );
    expect(land.biomes[gridAt(100, 0)]).toBe(snow);
    const steepest = (one: Land) => {
      let most = 0;
      for (let x = 0; x < 400; x += 16) {
        most = Math.max(most, Math.abs(at(one, x, 0) - at(one, x + 16, 0)));
      }
      return most;
    };
    expect(steepest(land)).toBeLessThan(steepest(hard) / 2);
  });

  it("se refait assez vite pour suivre le doigt", () => {
    const [shapes, pieces] = [busy(), eight()];
    landOf(plan({ shapes, pieces }));
    const start = performance.now();
    for (let k = 0; k < 10; k++) {
      landOf(plan({ shapes, pieces }));
    }
    expect((performance.now() - start) / 10).toBeLessThan(60);
  });
});
