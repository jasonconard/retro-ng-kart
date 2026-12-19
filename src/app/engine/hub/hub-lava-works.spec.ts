import { MeshBasicMaterial } from "three";
import {
  GORGE_STEAM,
  LAVA_PROP,
  LAVA_WORKS,
  LOOSE_VARIANTS,
  PropMaterials,
  propModel,
  SPLIT_VARIANTS,
} from "./hub-props";
import { SOLID_PROPS, SOLID_VARIANTS } from "./island";
import type { SolidBox } from "./island";

/** A model's triangles (its variant's own, its poorer model's if `far`) */
const triangles = (type: string, variant?: number, far = false) =>
  (propModel(type, far, variant)?.getAttribute("position").count ?? 0) / 3;

/** A variant's vertices' extent */
function extent(type: string, variant: number) {
  const position = propModel(type, false, variant)?.getAttribute("position");
  const box = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 };
  for (let i = 0; i < (position?.count ?? 0); i++) {
    const [x, y, z] = [
      position?.getX(i) ?? 0,
      position?.getY(i) ?? 0,
      position?.getZ(i) ?? 0,
    ];
    box.x0 = Math.min(box.x0, x);
    box.x1 = Math.max(box.x1, x);
    box.y0 = Math.min(box.y0, y);
    box.y1 = Math.max(box.y1, y);
    box.z0 = Math.min(box.z0, z);
    box.z1 = Math.max(box.z1, z);
  }
  return box;
}

describe("hub props: Lava Works' factory models", () => {
  const types = [
    ["lavaworks", LAVA_WORKS.bits],
    ["lavaprop", LAVA_PROP.bits],
  ] as const;

  it("draws each piece in its own light mesh, lighter afar", () => {
    for (const [type, bits] of types) {
      expect(SPLIT_VARIANTS[type]).toEqual(Object.values(bits));
      let total = 0;
      for (const bit of Object.values(bits)) {
        const near = triangles(type, bit);
        const far = triangles(type, bit, true);
        expect(near, `${type} ${bit}`).toBeGreaterThan(20);
        expect(near, `${type} ${bit}`).toBeLessThanOrEqual(1100);
        expect(far, `${type} ${bit} afar`).toBeGreaterThan(0);
        expect(far, `${type} ${bit} afar`).toBeLessThan(near);
        total += near;
      }
      // (its pieces each in theirs, none repeated)
      expect(total).toBeLessThanOrEqual(triangles(type) + 1);
    }
  });

  it("stops the kart at each piece as drawn", () => {
    for (const [type, bits] of types) {
      expect(SOLID_PROPS[type]).toBeDefined();
      for (const bit of Object.values(bits)) {
        expect(SOLID_VARIANTS[type]?.[bit], `${type} ${bit}`).toBeDefined();
      }
    }
    // (the gantry crane's legs at its ends, the kart under its girder)
    const legs = SOLID_VARIANTS["lavaworks"][
      LAVA_WORKS.bits.gantry
    ] as readonly SolidBox[];
    expect(legs.map((box) => box[0])).toEqual([
      -LAVA_WORKS.gantry.half,
      LAVA_WORKS.gantry.half,
    ]);
    expect(SOLID_PROPS["lavafall"]).toBeUndefined();
  });

  it("turns the great gear's train meshing, its trolley sliding", () => {
    const geometry = propModel("lavaworks", false, LAVA_WORKS.bits.gear);
    const turn = geometry?.getAttribute("hubTurn");
    expect(turn).toBeDefined();
    const speeds = new Map<string, number>();
    for (let i = 0; i < (turn?.count ?? 0); i++) {
      if (turn?.getZ(i)) {
        const at = `${turn.getX(i).toFixed(2)},${turn.getY(i).toFixed(2)}`;
        speeds.set(at, turn.getZ(i));
      }
    }
    expect(speeds.size).toBe(3);
    for (const gear of LAVA_WORKS.train) {
      const speed =
        speeds.get(`${gear.x.toFixed(2)},${gear.z.toFixed(2)}`) ?? 0;
      // (the pitch circles rolling on each other, a turn a divisor of the clock's wrap)
      expect(speed * gear.r).toBeCloseTo(
        (Math.sign(gear.turn) * Math.PI * 2 * 26) / 30,
        3
      );
      const turns = 3600 / Math.abs(gear.turn);
      expect(turns).toBeCloseTo(Math.round(turns), 6);
    }
    const crane = propModel("lavaworks", false, LAVA_WORKS.bits.gantry);
    const slide = crane?.getAttribute("hubTurn");
    let sliding = 0;
    for (let i = 0; i < (slide?.count ?? 0); i++) {
      if ((slide?.getZ(i) ?? 0) > 400) {
        sliding++;
        expect(slide?.getX(i)).toBe(LAVA_WORKS.gantry.slide);
      }
    }
    expect(sliding).toBeGreaterThan(20);
  });

  it("hangs the ladle's pot on its tilt axis, between its legs", () => {
    const { pivot, legs } = LAVA_WORKS.ladle;
    const box = extent("lavaworks", LAVA_WORKS.bits.ladle);
    expect(box.y0).toBeGreaterThan(-legs - 4.1);
    expect(box.y1).toBeLessThan(legs + 4.1);
    // (the pot's rim over its axis, its bottom under it)
    expect(pivot[1]).toBeGreaterThan(16);
    expect(pivot[1]).toBeLessThan(45);
  });

  it("smokes from its stacks and furnace, sparks at its welder's seam", () => {
    const { bits } = GORGE_STEAM;
    for (const bit of [
      bits.lavastack,
      bits.lavapair,
      bits.furnace,
      bits.sparks,
    ]) {
      expect(LOOSE_VARIANTS["gorgesteam"][bit]).toBeNull();
      const own = propModel("gorgesteam", false, bit);
      const count = own?.getAttribute("position").count ?? 0;
      expect(count, `${bit}`).toBeGreaterThan(0);
      expect(count, `${bit}`).toBeLessThan(600);
    }
    const stack = extent("gorgesteam", bits.lavastack);
    expect((stack.z0 + stack.z1) / 2).toBeCloseTo(
      LAVA_WORKS.stack.top + 1.5,
      0
    );
    // (the sparks glowing)
    const sparks = propModel("gorgesteam", false, bits.sparks);
    const color = sparks?.getAttribute("color");
    expect(color?.getX(0) ?? 0).toBeGreaterThanOrEqual(2);
  });

  it("pours its lava falls glowing, streaked as the falls", () => {
    const geometry = propModel("lavafall");
    const color = geometry?.getAttribute("color");
    let glowing = 0;
    for (let i = 0; i < (color?.count ?? 0); i++) {
      glowing += (color?.getX(i) ?? 0) >= 2 ? 1 : 0;
    }
    expect(glowing / (color?.count ?? 1)).toBeGreaterThan(0.6);
    expect((geometry?.getAttribute("position").count ?? 0) / 3).toBeLessThan(
      160
    );
    const materials = new PropMaterials();
    const lava = materials.mesh("lavafall", 4)?.material as MeshBasicMaterial;
    expect(materials.mesh("waterfall", 4)?.material).toBe(lava);
    materials.dispose();
  });

  it("keeps the foreman's line short, in French", () => {
    expect(LAVA_PROP.foreman.line.length).toBeLessThan(120);
    expect(LAVA_PROP.foreman.line).toContain("fonderie");
  });
});
