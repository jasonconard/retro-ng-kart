import { WILDLIFE } from "./hub-wildlife";
import { Matrix4, MeshBasicMaterial, Vector3 } from "three";
import { LAMP, LAMP_IDS } from "./hub-light";
import {
  DRAGON_BONE,
  GORGE_HOUSE,
  GORGE_MINE,
  GORGE_PROP,
  GORGE_STEAM,
  GORGE_WORKS,
  HAND,
  HARBOUR_BOX,
  HARBOUR_CRANE,
  HARBOUR_SHIP,
  harbourCranePoint,
  harbourShipPoint,
  HEL_BRIDGE,
  LOOSE_VARIANTS,
  MARS_BASE,
  NIGHT_LIT,
  NINJA_FACE,
  OPEN_SITE,
  PropMaterials,
  propModel,
  PropPlacer,
  SIGNPOST_KM,
  SIGNPOST_SITE,
  SPLIT_VARIANTS,
  STEAM_KINDS,
  variantSlot,
  variantSlots,
  VIKING_PROP,
  VIKING_VILLAGE,
} from "./hub-props";
import {
  FLOOR_PROPS,
  HUB_PROP_SCALE,
  LIFT_ZERO,
  LONGSHIP_HULL,
  propSlope,
  propVariant,
  SLOPE_CODES,
  SLOPE_ZERO,
  SLOPED_PROPS,
  SOLID_PROPS,
  SOLID_VARIANTS,
} from "./island";
import type { SolidBox } from "./island";

describe("hub props: the windmill's sails", () => {
  const geometry = propModel("windmill");
  const position = geometry?.getAttribute("position");
  const spin = geometry?.getAttribute("hubSpin");

  it("marks the hub and the sails (and only them) as spinning", () => {
    expect(position).toBeTruthy();
    expect(spin).toBeTruthy();
    let spinning = 0;
    for (let i = 0; i < (spin?.count ?? 0); i++) {
      const marked = spin?.getX(i) === 1;
      spinning += marked ? 1 : 0;
      // (the spinning part in front of the tower, the tower behind)
      if (marked) {
        expect(position?.getY(i)).toBeGreaterThanOrEqual(6);
      } else {
        expect(position?.getY(i)).toBeLessThan(9);
      }
    }
    expect(spinning).toBeGreaterThan(0);
    expect(spinning).toBeLessThan(spin?.count ?? 0);
  });

  it("turns the sails clear of the tower and the ground at any angle", () => {
    for (let i = 0; i < (spin?.count ?? 0); i++) {
      if (spin?.getX(i) !== 1) {
        continue;
      }
      const x = position?.getX(i) ?? 0;
      const y = position?.getY(i) ?? 0;
      const arm = Math.hypot(x, (position?.getZ(i) ?? 0) - 30);
      // (the lowest the vertex goes: well above the ground, a kart passes under)
      expect(30 - arm).toBeGreaterThan(12);
      // (off the axis: in front of the tower, at most 8.4 wide above its foot)
      if (arm > 1.5) {
        expect(y).toBeGreaterThan(8.4);
      }
    }
  });

  it("has no spinning part on the other props", () => {
    expect(propModel("oak")?.getAttribute("hubSpin")).toBeUndefined();
  });
});

describe("hub props: the desert's oases, statues and camps", () => {
  // (their solids' half extents, island.ts SOLID_PROPS)
  const solids: Record<string, [number, number]> = {
    caravanserai: [35, 35],
    colossus: [16, 20],
    colossushead: [28, 18],
    tent: [11, 7],
  };

  it("builds each model standing within its solid's footprint", () => {
    for (const [type, [hx, hy]] of Object.entries(solids)) {
      const geometry = propModel(type);
      expect(geometry, type).toBeTruthy();
      geometry?.computeBoundingBox();
      const box = geometry?.boundingBox;
      // (the sand drifted around a statue may spill a little beyond, a tent's
      // awning and rug stand out in front)
      const margin = type.startsWith("colossus") ? 6 : 1;
      const front = type === "tent" ? 6 : 0;
      expect(box?.max.x, type).toBeLessThanOrEqual(hx + margin);
      expect(box?.min.x, type).toBeGreaterThanOrEqual(-hx - margin);
      expect(box?.max.y, type).toBeLessThanOrEqual(hy + margin + front);
      expect(box?.min.y, type).toBeGreaterThanOrEqual(-hy - margin);
      expect(box?.max.z, type).toBeGreaterThan(10);
    }
  });

  it("lights the guardian's eyes and stone (bright: red + 2)", () => {
    const color = propModel("colossus")?.getAttribute("color");
    let bright = 0;
    for (let i = 0; i < (color?.count ?? 0); i++) {
      bright += (color?.getX(i) ?? 0) > 1.5 ? 1 : 0;
    }
    expect(bright).toBeGreaterThan(0);
  });

  it("opens the caravanserai's gate: nothing in its passage but the floor", () => {
    const geometry = propModel("caravanserai");
    const position = geometry?.getAttribute("position");
    expect(geometry?.index).toBeNull();
    let floor = 0;
    for (let i = 0; i + 2 < (position?.count ?? 0); i += 3) {
      const [xs, ys, zs] = [0, 1, 2].map((axis) =>
        [i, i + 1, i + 2].map((v) => position?.getComponent(v, axis) ?? 0)
      );
      const cx = (xs[0] + xs[1] + xs[2]) / 3;
      const cy = (ys[0] + ys[1] + ys[2]) / 3;
      const top = Math.max(...zs);
      // (the passage between the wings, from the courtyard (y 20) out through the
      // gate (y 32), 12 wide, open under its lintel)
      if (Math.abs(cx) < 5.5 && cy > 20.5 && cy < 31.5) {
        if (top <= 0.5) {
          floor++;
        } else {
          expect(Math.min(...zs), `${cx}, ${cy}`).toBeGreaterThanOrEqual(10);
        }
      }
    }
    expect(floor).toBeGreaterThan(0);
  });
});

describe("hub props: the farms", () => {
  // (their solids' half extents, island.ts SOLID_PROPS)
  const solids: Record<string, [number, number]> = {
    haystack: [7, 9.5],
    livestock: [2.6, 6],
  };

  it("builds the haystack and the animal within their solids' footprint", () => {
    for (const [type, [hx, hy]] of Object.entries(solids)) {
      const geometry = propModel(type);
      expect(geometry, type).toBeTruthy();
      geometry?.computeBoundingBox();
      const box = geometry?.boundingBox;
      expect(box?.max.x, type).toBeLessThanOrEqual(hx + 0.5);
      expect(box?.min.x, type).toBeGreaterThanOrEqual(-hx - 0.5);
      expect(box?.max.y, type).toBeLessThanOrEqual(hy + 2.5);
      expect(box?.min.y, type).toBeGreaterThanOrEqual(-hy - 0.5);
    }
  });

  it("keeps the garden's rows low and 16 long", () => {
    const geometry = propModel("croprow");
    geometry?.computeBoundingBox();
    const box = geometry?.boundingBox;
    expect(box?.max.z).toBeLessThan(4);
    expect((box?.max.x ?? 0) - (box?.min.x ?? 0)).toBeLessThanOrEqual(16.5);
  });
});

describe("hub props: the coast's lighthouses, fishing huts, piers and wrecks", () => {
  it("builds each model", () => {
    for (const type of ["lighthouse", "fishhut", "pier", "wreck"]) {
      const geometry = propModel(type);
      expect(geometry, type).toBeTruthy();
      geometry?.computeBoundingBox();
      expect(geometry?.boundingBox?.max.z, type).toBeGreaterThan(4);
    }
  });

  it("keeps the hut and the lighthouse within their solids", () => {
    // (island.ts SOLID_PROPS: the lighthouse a radius 9.5; the hut 10 × 9, its nets'
    // rack and its boat beside it, its ladder in front)
    const tower = propModel("lighthouse");
    const position = tower?.getAttribute("position");
    const spin = tower?.getAttribute("hubSpin");
    for (let i = 0; i < (position?.count ?? 0); i++) {
      if (spin?.getX(i) !== 1) {
        expect(
          Math.hypot(position?.getX(i) ?? 0, position?.getY(i) ?? 0)
        ).toBeLessThanOrEqual(9.6);
      }
    }
    const hut = propModel("fishhut");
    hut?.computeBoundingBox();
    expect(hut?.boundingBox?.min.y).toBeGreaterThanOrEqual(-9);
    expect(hut?.boundingBox?.max.y).toBeLessThanOrEqual(13);
  });

  it("marks the lighthouse's beam (and only it) as turning, from the lantern", () => {
    const geometry = propModel("lighthouse");
    const position = geometry?.getAttribute("position");
    const spin = geometry?.getAttribute("hubSpin");
    const color = geometry?.getAttribute("color");
    let beam = 0;
    for (let i = 0; i < (spin?.count ?? 0); i++) {
      if (spin?.getX(i) === 1) {
        beam++;
        // (bright: red + 2; high up, from the lantern's height)
        expect(color?.getX(i)).toBeGreaterThan(1.5);
        expect(position?.getZ(i)).toBeGreaterThan(44);
      }
    }
    expect(beam).toBeGreaterThan(0);
    expect(beam).toBeLessThan(spin?.count ?? 0);
  });

  it("leaves the pier's deck low over the water, its piles down into it", () => {
    const geometry = propModel("pier");
    geometry?.computeBoundingBox();
    const box = geometry?.boundingBox;
    expect(box?.min.z).toBeLessThan(-10);
    expect(box?.max.z).toBeLessThan(6);
    // (20 long: the segments end to end)
    expect((box?.max.y ?? 0) - (box?.min.y ?? 0)).toBeLessThanOrEqual(20.5);
  });
});

describe("hub props: the red canyon", () => {
  it("stands the arch on its two legs (SOLID_PROPS [6, 5, 25]), clear under its span", () => {
    const position = propModel("stonearch")?.getAttribute("position");
    expect(position).toBeTruthy();
    let top = 0;
    for (let i = 0; i < (position?.count ?? 0); i++) {
      const x = position?.getX(i) ?? 0;
      const z = position?.getZ(i) ?? 0;
      top = Math.max(top, z);
      // (near the ground: only the legs and the rubble at their feet)
      if (z < 18) {
        expect(Math.abs(Math.abs(x) - 25)).toBeLessThanOrEqual(10);
      }
      // (a kart passes under: nothing low between the legs)
      if (Math.abs(x) < 12) {
        expect(z).toBeGreaterThan(36);
      }
    }
    expect(top).toBeGreaterThan(50);
  });

  it("builds the fairy chimney within its foot, its caprock on top", () => {
    const geometry = propModel("hoodoo");
    geometry?.computeBoundingBox();
    const box = geometry?.boundingBox;
    expect(box?.max.z).toBeGreaterThan(30);
    expect(Math.max(box?.max.x ?? 0, -(box?.min.x ?? 0))).toBeLessThan(10);
  });
});

describe("hub props: the wildlife", () => {
  // (members per model, whether some of their vertices beat: wings, legs)
  const creatures: Record<string, [number, boolean]> = {
    birds: [5, true],
    butterflies: [4, true],
    fish: [2, false],
    crabs: [1, true],
    wisps: [5, false],
    // (the animals in their biomes, hub-wildlife.ts)
    squirrel: [1, true],
    monkey: [2, true],
    crocodile: [1, true],
    scorpion: [1, true],
    reindeer: [3, true],
    fox: [1, true],
    owl: [1, true],
    frog: [1, true],
    flamingo: [3, true],
    turtle: [1, true],
    lizard: [1, true],
    ibex: [1, true],
    hare: [1, true],
    parrot: [1, true],
    bat: [4, true],
    penguin: [3, true],
    // (Gorge rouage's: a pair and their burrow, a dipper and its stone, a falcon)
    marmot: [3, true],
    dipper: [2, true],
    falcon: [1, true],
    // (the south-west's Mars: a little robot, a jerboa)
    marsbot: [1, true],
    jerboa: [1, true],
    // (the north mountain's: a pair of yaks, a pair of wolves, an eagle)
    yak: [2, true],
    wolf: [2, true],
    eagle: [1, true],
    // (the north-west heights' hot springs: three macaques round a pool)
    macaque: [3, true],
    // (the open lands' guinguette lake: a mallard and her two ducklings)
    duck: [3, true],
    // (the poorest biomes': a flock of three pigeons, a fire salamander, a giant
    // snail)
    pigeon: [3, true],
    salamander: [1, true],
    snail: [1, true],
    // (the mushroom forest's walking treant)
    treant: [1, true],
  };

  it("marks every creature's vertex with its member and wing", () => {
    for (const [type, [count, beats]] of Object.entries(creatures)) {
      const geometry = propModel(type);
      expect(geometry, type).toBeTruthy();
      const marks = geometry?.getAttribute("hubFauna");
      expect(marks?.count, type).toBe(geometry?.getAttribute("position").count);
      let most = 0;
      let wings = 0;
      for (let i = 0; i < (marks?.count ?? 0); i++) {
        most = Math.max(most, marks?.getX(i) ?? 0);
        wings += marks?.getY(i) ?? 0;
      }
      expect(most + 1, type).toBe(count);
      expect(wings > 0, type).toBe(beats);
    }
  });

  it("keeps the animals' models light (a few hundred triangles each)", () => {
    let total = 0;
    // (the big animals made round for the drawn style, 3f: ~250 a beast, as the farm
    // animals, times the beasts of their herd)
    const round: Record<string, number> = {
      yak: 2,
      wolf: 2,
      reindeer: 3,
      macaque: 3,
      penguin: 3,
      flamingo: 3,
      marmot: 2,
    };
    for (const type of Object.keys(WILDLIFE)) {
      const triangles = propModel(type)!.getAttribute("position").count / 3;
      // (the treant, six karts high: more, still well under 1 500)
      expect(triangles, type).toBeLessThanOrEqual(
        type === "treant" ? 900 : round[type] ? 285 * round[type] : 420
      );
      total += triangles;
    }
    expect(Object.keys(WILDLIFE).length).toBe(38);
    // (the bamboo grove's red panda, its three cranes: light, legs in the body)
    const tris = (type: string) =>
      propModel(type)!.getAttribute("position").count / 3;
    expect(tris("redpanda")).toBeLessThanOrEqual(250);
    expect(tris("crane")).toBeLessThanOrEqual(400);
    // (the tundra's musk oxen, a pair, and its three ptarmigans: legs in the body)
    expect(tris("muskox")).toBeLessThanOrEqual(500);
    expect(tris("ptarmigan")).toBeLessThanOrEqual(250);
    // (the basalt coast's three puffins and its seal: legs and flippers in the body)
    expect(tris("puffin")).toBeLessThanOrEqual(300);
    expect(tris("seal")).toBeLessThanOrEqual(250);
    // (les piliers de grès : deux rhinopithèques dorés, un goral : pattes dans le corps)
    expect(tris("goldmonkey")).toBeLessThanOrEqual(300);
    expect(tris("goral")).toBeLessThanOrEqual(250);
    // (29 species: the Mars creatures, the north mountain's yaks, wolves and eagle,
    // the north-west heights' macaques, the open lands' ducks and the poorest biomes'
    // pigeons, salamander and snail the last ones, ~170 and ~280 for their three;
    // 3 879 before the last three, ~270 for them: a flock of three pigeons, 111;
    // then the mushroom forest's treant, 478; the big animals made round, 3f: +1 700;
    // the bamboo grove's red panda and its three cranes, ~410; the tundra's pair of
    // musk oxen and its three ptarmigans, ~520; the basalt coast's three puffins and
    // its seal, ~400; the sandstone pillars' pair of golden monkeys and its goral,
    // ~400; the small animals made round, 3f (3e passe): ibex, fox, hare, squirrel,
    // lizard, frog, jerboa, scorpion, turtle, snail, salamander, crocodile and red
    // panda, ~1 300 more, each still under 250)
    expect(total).toBeLessThan(9400);
  });
});

describe("hub props: the indoor races' buildings", () => {
  // (their solids' half extents, island.ts SOLID_PROPS: the launch base's two pads
  // together)
  const solids: Record<string, [number, number]> = {
    factory: [48, 30],
    toxiclab: [46, 26],
    launchbase: [44, 20],
    galapalace: [50, 26],
  };

  it("builds each standing within its solid, big", () => {
    for (const [type, [hx, hy]] of Object.entries(solids)) {
      const geometry = propModel(type);
      expect(geometry, type).toBeTruthy();
      geometry?.computeBoundingBox();
      const box = geometry?.boundingBox;
      // (the palace's searchlights reach out at night: its fixed part below)
      if (type !== "galapalace") {
        expect(box?.max.x, type).toBeLessThanOrEqual(hx + 1);
        expect(box?.min.x, type).toBeGreaterThanOrEqual(-hx - 1);
        expect(box?.max.y, type).toBeLessThanOrEqual(hy + 1);
        expect(box?.min.y, type).toBeGreaterThanOrEqual(-hy - 1);
      }
      expect(box?.max.z, type).toBeGreaterThan(30);
    }
  });

  it("keeps the palace within its solid (its carpet out in front), its beams up", () => {
    const geometry = propModel("galapalace");
    const position = geometry?.getAttribute("position");
    const spin = geometry?.getAttribute("hubSpin");
    expect(spin).toBeTruthy();
    for (let i = 0; i < (position?.count ?? 0); i++) {
      if (spin?.getX(i) === 1) {
        // (the beams rise from the drum on the dome)
        expect(position?.getZ(i) ?? 0).toBeGreaterThanOrEqual(48);
        continue;
      }
      expect(Math.abs(position?.getX(i) ?? 0)).toBeLessThanOrEqual(51);
      expect(position?.getY(i) ?? 0).toBeLessThanOrEqual(45);
      expect(position?.getY(i) ?? 0).toBeGreaterThanOrEqual(-27);
    }
  });

  it("lights their windows at night (bright: red + 2)", () => {
    for (const type of Object.keys(solids)) {
      const color = propModel(type)?.getAttribute("color");
      let bright = 0;
      for (let i = 0; i < (color?.count ?? 0); i++) {
        bright += (color?.getX(i) ?? 0) > 1.5 ? 1 : 0;
      }
      expect(bright, type).toBeGreaterThan(20);
    }
  });
});

describe("hub props: the glowing swamp", () => {
  it("stands the swamp tree on its roots, its crown high and wide", () => {
    const geometry = propModel("swamptree");
    const position = geometry?.getAttribute("position");
    expect(position).toBeTruthy();
    let top = 0;
    let low = Infinity;
    let wide = 0;
    for (let i = 0; i < (position?.count ?? 0); i++) {
      const z = position?.getZ(i) ?? 0;
      const r = Math.hypot(position?.getX(i) ?? 0, position?.getY(i) ?? 0);
      top = Math.max(top, z);
      low = Math.min(low, z);
      wide = Math.max(wide, r);
    }
    expect(top).toBeGreaterThan(25);
    expect(low).toBeLessThan(0);
    expect(wide).toBeLessThan(18);
  });

  it("lights the reeds' heads (bright: red + 2), their stems not", () => {
    const geometry = propModel("glowreed");
    const color = geometry?.getAttribute("color");
    expect(color).toBeTruthy();
    let bright = 0;
    let dull = 0;
    for (let i = 0; i < (color?.count ?? 0); i++) {
      if ((color?.getX(i) ?? 0) > 1.5) {
        bright++;
      } else {
        dull++;
      }
    }
    expect(bright).toBeGreaterThan(0);
    expect(dull).toBeGreaterThan(0);
  });
});

describe("hub props: Lava Works' valley of forges", () => {
  // (their solids, island.ts SOLID_PROPS: the forge's half extents, the crucible's
  // radius)
  it("builds the forge within its solid, its chimneys tall, glowing", () => {
    const geometry = propModel("forge");
    geometry?.computeBoundingBox();
    const box = geometry?.boundingBox;
    expect(box?.max.x).toBeLessThanOrEqual(34 + 1);
    expect(box?.min.x).toBeGreaterThanOrEqual(-34 - 1);
    expect(box?.max.y).toBeLessThanOrEqual(23 + 1);
    expect(box?.min.y).toBeGreaterThanOrEqual(-23 - 1);
    expect(box?.max.z).toBeGreaterThan(60);
    const color = geometry?.getAttribute("color");
    let bright = 0;
    for (let i = 0; i < (color?.count ?? 0); i++) {
      bright += (color?.getX(i) ?? 0) > 1.5 ? 1 : 0;
    }
    expect(bright).toBeGreaterThan(20);
  });

  it("keeps the crucible within its radius, its molten metal glowing", () => {
    const geometry = propModel("crucible");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    let bright = 0;
    for (let i = 0; i < (position?.count ?? 0); i++) {
      expect(
        Math.hypot(position?.getX(i) ?? 0, position?.getY(i) ?? 0)
      ).toBeLessThanOrEqual(10.5);
      bright += (color?.getX(i) ?? 0) > 1.5 ? 1 : 0;
    }
    expect(bright).toBeGreaterThan(10);
  });

  it("draws the wagon as a part shown on the rails without bit 1", () => {
    const geometry = propModel("minecart");
    const part = geometry?.getAttribute("hubPart");
    expect(part).toBeTruthy();
    let wagon = 0;
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) === 1) {
        expect(part.getY(i)).toBe(0);
        wagon++;
      }
    }
    expect(wagon).toBeGreaterThan(0);
  });

  it("stops the kart at the forge's walls and furnace, standing within them", () => {
    expect(SOLID_PROPS["forge"]).toEqual([32, 22]);
    const position = propModel("forge")?.getAttribute("position");
    for (let i = 0; i < (position?.count ?? 0); i++) {
      const z = position?.getZ(i) ?? 0;
      // (the stone slab round its foot, 1.5 high, and the furnace's hood overhead
      // stand out a little)
      if (z <= 1.5) {
        continue;
      }
      expect(Math.abs(position?.getX(i) ?? 0)).toBeLessThanOrEqual(32);
      expect(Math.abs(position?.getY(i) ?? 0)).toBeLessThanOrEqual(
        z > 16 ? 23.5 : 22 + 0.5
      );
    }
  });

  it("stops the kart at the crucible's vat", () => {
    expect(SOLID_PROPS["crucible"]).toBe(10);
    const position = propModel("crucible")?.getAttribute("position");
    for (let i = 0; i < (position?.count ?? 0); i++) {
      expect(
        Math.hypot(position?.getX(i) ?? 0, position?.getY(i) ?? 0)
      ).toBeLessThanOrEqual(10 + 0.5);
    }
  });

  it("stops the kart at the wagon's tub, never at the rails alone", () => {
    expect(SOLID_PROPS["minecart"]).toEqual([4.2, 5]);
    expect(SOLID_VARIANTS["minecart"]?.[1]).toBe(0);
    const geometry = propModel("minecart");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== 1) {
        continue;
      }
      expect(Math.abs(position?.getX(i) ?? 0)).toBeLessThanOrEqual(4.2);
      expect(Math.abs(position?.getY(i) ?? 0)).toBeLessThanOrEqual(5 + 0.1);
    }
  });
});

describe("hub props: Dédale Ninja's hidden village", () => {
  // (their solids, island.ts SOLID_PROPS and SOLID_VARIANTS)
  it("keeps the watchtower's stilts and ladder within its solid, its lantern lit", () => {
    const geometry = propModel("watchtower");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    let top = 0;
    let bright = 0;
    for (let i = 0; i < (position?.count ?? 0); i++) {
      const z = position?.getZ(i) ?? 0;
      top = Math.max(top, z);
      // (below the platform: the stilts, their feet, the ladder)
      if (z < 25) {
        expect(Math.abs(position?.getX(i) ?? 0)).toBeLessThanOrEqual(7.4);
        expect(Math.abs(position?.getY(i) ?? 0)).toBeLessThanOrEqual(8.4);
      }
      bright += (color?.getX(i) ?? 0) > 1.5 ? 1 : 0;
    }
    expect(top).toBeGreaterThan(40);
    expect(bright).toBeGreaterThan(10);
  });

  it("draws the dummy, the target and the footbridge as parts, one bit each", () => {
    const geometry = propModel("ninjaprop");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    expect(part).toBeTruthy();
    const bits = new Set<number>();
    for (let i = 0; i < (part?.count ?? 0); i++) {
      const bit = part?.getX(i) ?? 0;
      bits.add(bit);
      expect(part?.getY(i)).toBe(1);
      const x = Math.abs(position?.getX(i) ?? 0);
      const y = Math.abs(position?.getY(i) ?? 0);
      // (each within its own solid: the bridge's deck and rails, the target's frame)
      switch (bit) {
        case 4: {
          expect(x).toBeLessThanOrEqual(15.6);
          expect(y).toBeLessThanOrEqual(33);
          // (its deck's crown at z 0, the kart's floor: only the rails and posts
          // over it)
          expect(position?.getZ(i) ?? 0).toBeLessThanOrEqual(7.5);

          break;
        }
        case 2: {
          expect(x).toBeLessThanOrEqual(4.2);

          break;
        }
        case 1: {
          expect(Math.hypot(x, y)).toBeLessThanOrEqual(3.6);

          break;
        }
        // No default
      }
    }
    expect([...bits].sort((a, b) => a - b)).toEqual([1, 2, 4]);
  });
});

describe("hub props: the woods' variety", () => {
  it("draws its five variants as parts, the fallen trunk and stump low", () => {
    const geometry = propModel("woodland");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    expect(part).toBeTruthy();
    const bits = new Set<number>();
    let top = 0;
    for (let i = 0; i < (part?.count ?? 0); i++) {
      const bit = part?.getX(i) ?? 0;
      bits.add(bit);
      const x = Math.abs(position?.getX(i) ?? 0);
      const z = position?.getZ(i) ?? 0;
      if (bit === 8) {
        expect(x).toBeLessThanOrEqual(14.5);
        expect(z).toBeLessThan(10);
      }
      if (bit === 16) {
        expect(z).toBeLessThan(6);
      }
      top = Math.max(top, z);
    }
    expect(top).toBeGreaterThan(25);
    expect([...bits].sort((a, b) => a - b)).toEqual([1, 2, 4, 8, 16]);
  });
});

describe("hub props: the mist at the falls' foot", () => {
  it("builds low sheets and sprays around the foot, translucent, drawn apart", () => {
    const geometry = propModel("mist");
    expect(geometry).toBeTruthy();
    geometry?.computeBoundingBox();
    const box = geometry?.boundingBox;
    expect(box?.max.x).toBeLessThan(18);
    expect(box?.min.x).toBeGreaterThan(-18);
    expect(box?.max.z).toBeLessThan(16);
    expect(box?.min.z).toBeGreaterThan(-1);
    const materials = new PropMaterials();
    const mist = materials.mesh("mist", 4)?.material as MeshBasicMaterial;
    expect(mist.transparent).toBe(true);
    expect(mist.depthWrite).toBe(false);
    expect(mist.opacity).toBeLessThan(0.5);
    // (the foam stays as it was: opaque, the props' shared material)
    const foam = materials.mesh("foam", 4)?.material as MeshBasicMaterial;
    expect(foam.transparent).toBe(false);
    expect(foam).toBe(materials.base);
    materials.dispose();
  });
});

describe("hub props: the high falls' veil (one jet)", () => {
  it("falls all but straight from its tongue on the lip to its foot, as tools/hub/waterfalls.py reads it", () => {
    const geometry = propModel("plungefall");
    expect(geometry).toBeTruthy();
    geometry?.computeBoundingBox();
    const box = geometry!.boundingBox!;
    // (waterfalls.py PLUNGE_WIDTH 12, PLUNGE_HEIGHT 20, PLUNGE_THROW 1.6, PLUNGE_LIP 8)
    expect(box.max.x - box.min.x).toBeCloseTo(12, 5);
    expect(box.min.z).toBeCloseTo(0, 5);
    expect(box.max.z).toBeGreaterThanOrEqual(20);
    expect(box.max.z).toBeLessThan(20.5);
    expect(box.min.y).toBeCloseTo(-9.6, 5);
    expect(box.max.y).toBeLessThan(0.5);
    // (its sheet: never further out of its foot than its throw, but its tongue)
    const position = geometry!.getAttribute("position");
    for (let i = 0; i < position.count; i++) {
      if (position.getZ(i) < 19.9) {
        expect(position.getY(i)).toBeGreaterThan(-1.61);
      }
    }
    // (the low falls' own material: their streaks, one shader for both)
    const materials = new PropMaterials();
    expect(materials.mesh("plungefall", 4)?.material).toBe(
      materials.mesh("waterfall", 4)?.material
    );
    // (the low fall's veil as it was: 24 wide, 20 high, its lip 10 behind its foot)
    const low = propModel("waterfall");
    low?.computeBoundingBox();
    expect(low!.boundingBox!.max.x - low!.boundingBox!.min.x).toBeCloseTo(
      24,
      5
    );
    expect(low!.boundingBox!.min.y).toBeCloseTo(-10, 5);
    materials.dispose();
  });
});

describe("hub props: the big solids' footings", () => {
  it("carries their base down under the ground (footings.py PLINTHS)", () => {
    for (const type of [
      "house",
      "house2",
      "ruinwall",
      "ruinfallen",
      "watchtower",
      "forge",
      "crucible",
      "lighthouse",
      "fishhut",
      "chalet",
      "hoodoo",
    ]) {
      const geometry = propModel(type);
      geometry?.computeBoundingBox();
      expect(geometry?.boundingBox?.min.z, type).toBeLessThanOrEqual(-35);
    }
  });
});

describe("hub props: the countryside's water mills and ruined castle", () => {
  it("turns the mill's wheel (and only it) in front of the house, over its race", () => {
    const geometry = propModel("watermill");
    const position = geometry?.getAttribute("position");
    const spin = geometry?.getAttribute("hubSpin");
    expect(spin).toBeTruthy();
    let wheel = 0;
    for (let i = 0; i < (spin?.count ?? 0); i++) {
      const x = position?.getX(i) ?? 0;
      const y = position?.getY(i) ?? 0;
      const z = position?.getZ(i) ?? 0;
      // (within the solids: the house, the race and its wheel, WATERMILL_WALLS)
      expect(Math.abs(x)).toBeLessThanOrEqual(17.6);
      expect(y).toBeGreaterThanOrEqual(-10.3);
      expect(y).toBeLessThanOrEqual(16.6);
      if (spin?.getX(i) === 1) {
        wheel++;
        // (in front of the house's wall, round its axle at 8, dipping into the race)
        expect(y).toBeGreaterThanOrEqual(8);
        expect(y).toBeLessThanOrEqual(14);
        expect(Math.hypot(x, z - 8)).toBeLessThanOrEqual(9.7);
      }
    }
    expect(wheel).toBeGreaterThan(0);
    expect(wheel).toBeLessThan(spin?.count ?? 0);
    geometry?.computeBoundingBox();
    expect(geometry?.boundingBox?.max.z).toBeGreaterThan(25);
  });

  it("draws the castle's walls, keep and fallen blocks as parts, one bit each", () => {
    const geometry = propModel("castle");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    expect(part).toBeTruthy();
    const bits = new Set<number>();
    const top: Record<number, number> = {};
    const reach: Record<number, number> = { 1: 48, 2: 13.6, 4: 5.2, 8: 8.7 };
    for (let i = 0; i < (part?.count ?? 0); i++) {
      const bit = part?.getX(i) ?? 0;
      bits.add(bit);
      expect(part?.getY(i)).toBe(1);
      const x = position?.getX(i) ?? 0;
      const y = position?.getY(i) ?? 0;
      const z = position?.getZ(i) ?? 0;
      top[bit] = Math.max(top[bit] ?? 0, z);
      // (each within its own solid, SOLID_VARIANTS: the walls' towers, the keep's
      // buttresses, the blocks' radius)
      expect(Math.max(Math.abs(x), Math.abs(y)), `${bit}`).toBeLessThanOrEqual(
        reach[bit] ?? 0
      );
      // (the breach: nothing in it but its low rubble)
      if (bit === 1 && Math.abs(x) < 7.5 && Math.abs(y - 40) < 2) {
        expect(z).toBeLessThan(2);
      }
    }
    expect([...bits].sort((a, b) => a - b)).toEqual([1, 2, 4, 8]);
    expect(top[1]).toBeGreaterThan(24);
    expect(top[2]).toBeGreaterThan(40);
    expect(top[4]).toBeLessThan(5);
    expect(top[8]).toBeGreaterThan(45);
  });
});

describe("hub props: the hills' stone watchtowers and sakura temple", () => {
  it("draws the watchtower (the castle's variant 8) tall, its signal fire bright on top, a slit lit at night, its footing underground", () => {
    const geometry = propModel("castle");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    let fire = 0;
    let lit = 0;
    let low = 0;
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== 8) {
        continue;
      }
      const z = position?.getZ(i) ?? 0;
      const red = color?.getX(i) ?? 0;
      low = Math.min(low, z);
      // (bright: red + 2; a window lit at night: above LAMP - 0.5)
      if (red > 1.5 && red < LAMP - 0.5) {
        fire++;
        expect(z).toBeGreaterThan(36);
      } else if (red > LAMP - 0.5) {
        lit++;
        expect(Math.floor((red - LAMP) / 2)).toBeLessThan(LAMP_IDS);
      }
    }
    expect(fire).toBeGreaterThan(20);
    expect(lit).toBeGreaterThan(0);
    // (carried down under the ground: footings.py PLINTHS)
    expect(low).toBeLessThanOrEqual(-35);
    // (it stops the kart, its footing's radius)
    expect(SOLID_VARIANTS["castle"][8]).toBe(8.6);
  });

  it("draws the temple's steps (dojowall 8) within their floor, rising toward -y, the kart climbing them", () => {
    const geometry = propModel("dojowall");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    let n = 0;
    let topBack = -Infinity;
    let topFront = -Infinity;
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== 8) {
        continue;
      }
      n++;
      const x = position?.getX(i) ?? 0;
      const y = position?.getY(i) ?? 0;
      const z = position?.getZ(i) ?? 0;
      // (within their floor, island.ts FLOOR_PROPS: no grass on them)
      expect(Math.abs(x)).toBeLessThanOrEqual(6.21);
      expect(Math.abs(y)).toBeLessThanOrEqual(12.1);
      // (never far above their ramp: from +3 at their top (y -12) to -3 at their foot)
      expect(z).toBeLessThanOrEqual(-y / 4 + 2);
      if (y < -10) {
        topBack = Math.max(topBack, z);
      } else if (y > 10) {
        topFront = Math.max(topFront, z);
      }
    }
    expect(n).toBeGreaterThan(0);
    expect(topBack).toBeGreaterThan(topFront + 4);
    expect(SOLID_VARIANTS["dojowall"][8]).toBe(0);
    expect(FLOOR_PROPS["dojowall"][8]).toEqual([6.2, 12]);
  });
});

describe("hub props: Forêt Potage's soup kitchen", () => {
  it("draws the pot, the carrot, the broccoli and the heap as parts, one bit each", () => {
    const geometry = propModel("soupprop");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    expect(part).toBeTruthy();
    const bits = new Set<number>();
    const top: Record<number, number> = {};
    let fire = 0;
    for (let i = 0; i < (part?.count ?? 0); i++) {
      const bit = part?.getX(i) ?? 0;
      bits.add(bit);
      expect(part?.getY(i)).toBe(1);
      const r = Math.hypot(position?.getX(i) ?? 0, position?.getY(i) ?? 0);
      const z = position?.getZ(i) ?? 0;
      top[bit] = Math.max(top[bit] ?? 0, z);
      // (each within its own solid, SOLID_VARIANTS: the hearth's stones, the carrot's
      // root, the broccoli's stalk, the heap low on the ground)
      switch (bit) {
        case 1: {
          expect(r).toBeLessThanOrEqual(23.5);
          // (the fire under the pot, glowing at night)
          if (z < 12) {
            fire += (color?.getX(i) ?? 0) > 1.5 ? 1 : 0;
          }
          break;
        }
        case 2: {
          if (z > 3 && z < 6) {
            expect(r).toBeLessThanOrEqual(5.2);
          }
          break;
        }
        case 4: {
          if (z < 12) {
            expect(r).toBeLessThanOrEqual(4.2);
          }
          break;
        }
        case 8: {
          expect(r).toBeLessThanOrEqual(7);
          break;
        }
        // No default
      }
    }
    expect([...bits].sort((a, b) => a - b)).toEqual([1, 2, 4, 8]);
    expect(fire).toBeGreaterThan(10);
    expect(top[1]).toBeGreaterThan(50);
    expect(top[2]).toBeGreaterThan(24);
    expect(top[4]).toBeGreaterThan(35);
    expect(top[8]).toBeLessThan(5);
    expect(SOLID_VARIANTS["soupprop"][1]).toBe(SOLID_PROPS["soupprop"]);
  });
});

describe("hub props: Forêt Potage's circuit's pieces", () => {
  function piece(bit: number) {
    const geometry = propModel("potageprop");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    const box = { x: 0, y: 0, top: 0, count: 0, bright: 0, low: 0 };
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== bit) {
        continue;
      }
      const [x, y, z] = [
        position?.getX(i) ?? 0,
        position?.getY(i) ?? 0,
        position?.getZ(i) ?? 0,
      ];
      box.x = Math.max(box.x, Math.abs(x));
      box.y = Math.max(box.y, Math.abs(y));
      box.top = Math.max(box.top, z);
      box.count++;
      box.bright += (color?.getX(i) ?? 0) > 1.5 ? 1 : 0;
      // (how far its low parts reach from its foot)
      if (z < 6) {
        box.low = Math.max(box.low, Math.hypot(x, y));
      }
    }
    return box;
  }

  it("draws its seven pieces as parts, one bit each", () => {
    const part = propModel("potageprop")?.getAttribute("hubPart");
    const seen = new Set<number>();
    for (let i = 0; i < (part?.count ?? 0); i++) {
      seen.add(part?.getX(i) ?? 0);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([1, 2, 4, 8, 16, 32, 64]);
  });

  it("lights the leek lamp's bell and the gourd lantern, nothing else", () => {
    expect(piece(1).bright).toBeGreaterThan(10);
    expect(piece(64).bright).toBeGreaterThan(10);
    for (const bit of [2, 4, 8, 16, 32]) {
      expect(piece(bit).bright, `${bit}`).toBe(0);
    }
    // (the lamp tall over the kart, its bell out over its front)
    expect(piece(1).top).toBeGreaterThan(38);
    expect(piece(1).y).toBeGreaterThan(14);
    expect(piece(2).top).toBeGreaterThan(28);
    expect(piece(64).top).toBeGreaterThan(18);
  });

  it("keeps its low pieces within their solids, its walls low but seen", () => {
    const solids = SOLID_VARIANTS["potageprop"];
    expect(piece(1).low).toBeLessThanOrEqual((solids[1] as number) + 1.2);
    expect(piece(2).low).toBeLessThanOrEqual((solids[2] as number) + 1.2);
    // (the pumpkins driven through)
    expect(solids[8]).toBe(0);
    for (const bit of [16, 32]) {
      const [hx, hy] = solids[bit] as readonly [number, number];
      const wall = piece(bit);
      expect(wall.x).toBeLessThanOrEqual(hx + 0.4);
      expect(wall.y).toBeLessThanOrEqual(hy + 0.01);
      // (16 to 20 px high on the island: seen from far, the kart's driver over it)
      expect(wall.top * HUB_PROP_SCALE).toBeGreaterThanOrEqual(16);
      expect(wall.top * HUB_PROP_SCALE).toBeLessThanOrEqual(20);
    }
    expect(SOLID_PROPS["potageprop"]).toEqual(solids[16]);
  });

  it("stays light enough to draw on a phone", () => {
    // (every piece in each instance, ~250 on the circuit; ~2 230 vertices today)
    const count = propModel("potageprop")?.getAttribute("position").count ?? 0;
    expect(count).toBeLessThan(2400);
  });
});

describe("hub props: Valhalla's hall of the fallen", () => {
  /** A variant's vertices: their reach, top, lowest point, glowing ones */
  function variant(type: string, bit: number) {
    const geometry = propModel(type);
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    const box = { x: 0, y: 0, z: 0, low: 0, count: 0, bright: 0 };
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== bit) {
        continue;
      }
      expect(part.getY(i)).toBe(1);
      box.x = Math.max(box.x, Math.abs(position?.getX(i) ?? 0));
      box.y = Math.max(box.y, Math.abs(position?.getY(i) ?? 0));
      box.z = Math.max(box.z, position?.getZ(i) ?? 0);
      box.low = Math.min(box.low, position?.getZ(i) ?? 0);
      box.count++;
      box.bright += (color?.getX(i) ?? 0) > 1.5 ? 1 : 0;
    }
    return box;
  }

  it("builds the great hall within its solid, tall, its plinth under the ground", () => {
    expect(SOLID_VARIANTS["longhall"][1]).toEqual([17, 37]);
    const hall = variant("longhall", 1);
    expect(hall.count).toBeGreaterThan(0);
    expect(hall.x).toBeLessThanOrEqual(17);
    expect(hall.y).toBeLessThanOrEqual(37);
    expect(hall.z).toBeGreaterThan(36);
    expect(hall.low).toBeLessThanOrEqual(-35);
    // (its open doors and the slits under its eaves: the fire inside)
    expect(hall.bright).toBeGreaterThan(20);
  });

  it("builds the longship on its rollers within its room, its sail high", () => {
    // (its solid its hull's boxes, island.ts LONGSHIP_HULL, within half 10 x 34)
    expect(SOLID_VARIANTS["longhall"][2]).toBe(LONGSHIP_HULL);
    for (const [x, y, hx, hy] of LONGSHIP_HULL) {
      expect(Math.abs(x) + hx).toBeLessThanOrEqual(10);
      expect(Math.abs(y) + hy).toBeLessThanOrEqual(34);
    }
    const ship = variant("longhall", 2);
    expect(ship.x).toBeLessThanOrEqual(10);
    expect(ship.y).toBeLessThanOrEqual(34);
    expect(ship.z).toBeGreaterThan(28);
    expect(ship.low).toBeGreaterThan(-1);
  });

  it("draws its six small pieces as parts within their solids, fires and runes lit", () => {
    const geometry = propModel("nordprop");
    const part = geometry?.getAttribute("hubPart");
    const bits = new Set<number>();
    for (let i = 0; i < (part?.count ?? 0); i++) {
      bits.add(part?.getX(i) ?? 0);
    }
    expect([...bits].sort((a, b) => a - b)).toEqual([1, 2, 4, 8, 16, 32]);
    const rune = variant("nordprop", 1);
    expect(rune.x).toBeLessThanOrEqual(3);
    expect(rune.y).toBeLessThanOrEqual(2);
    expect(rune.z).toBeGreaterThan(11);
    expect(rune.bright).toBeGreaterThan(30);
    const brazier = variant("nordprop", 2);
    expect(brazier.x).toBeLessThanOrEqual(2.4);
    expect(brazier.y).toBeLessThanOrEqual(2.4);
    expect(brazier.bright).toBeGreaterThan(20);
    const rack = variant("nordprop", 4);
    expect(rack.x).toBeLessThanOrEqual(7);
    expect(rack.y).toBeLessThanOrEqual(2);
    const stakes = variant("nordprop", 8);
    expect(stakes.x).toBeLessThanOrEqual(12);
    expect(stakes.y).toBeLessThanOrEqual(1.8);
    expect(stakes.z).toBeGreaterThan(11);
    const gate = variant("nordprop", 16);
    expect(gate.z).toBeGreaterThan(22);
    expect(gate.bright).toBeGreaterThan(0);
    const ghost = variant("nordprop", 32);
    expect(ghost.z).toBeGreaterThan(22);
    expect(ghost.bright).toBeGreaterThan(0);
  });

  it("leaves the gate's way open: nothing between its posts under the lintel", () => {
    const geometry = propModel("nordprop");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== 16) {
        continue;
      }
      // (the lintel at 18, its shield hanging a little lower)
      if (Math.abs(position?.getX(i) ?? 0) < 9) {
        expect(position?.getZ(i) ?? 0).toBeGreaterThanOrEqual(16);
      }
    }
    // (its two posts stop the kart, 11 out on either side)
    expect(SOLID_VARIANTS["nordprop"][16]).toEqual([1.8, 1.8, 11]);
    expect(SOLID_PROPS["nordprop"]).toEqual([1.8, 1.8, 11]);
  });

  it("draws its crater's nine pieces as parts within their solids, runes and fires lit", () => {
    const geometry = propModel("valhallaprop");
    const part = geometry?.getAttribute("hubPart");
    const bits = new Set<number>();
    for (let i = 0; i < (part?.count ?? 0); i++) {
      bits.add(part?.getX(i) ?? 0);
    }
    expect([...bits].sort((a, b) => a - b)).toEqual([
      1, 2, 4, 8, 16, 32, 64, 128, 256,
    ]);
    // (one model for the nine: light enough for a phone)
    expect(geometry?.getAttribute("position").count ?? 0).toBeLessThan(5200);
    const solids = SOLID_VARIANTS["valhallaprop"];
    const wall = variant("valhallaprop", 1);
    expect(solids[1]).toEqual([8, 1.9]);
    expect(wall.x).toBeLessThanOrEqual(8);
    expect(wall.y).toBeLessThanOrEqual(1.9);
    // (low: the kart's camera sees over it; its runes glowing)
    expect(wall.z).toBeLessThan(8);
    expect(wall.bright).toBeGreaterThan(40);
    const bare = variant("valhallaprop", 2);
    expect(bare.x).toBeLessThanOrEqual(8);
    expect(bare.bright).toBe(0);
    const brazier = variant("valhallaprop", 4);
    expect(brazier.x).toBeLessThanOrEqual(solids[4] as number);
    expect(brazier.y).toBeLessThanOrEqual(solids[4] as number);
    expect(brazier.bright).toBeGreaterThan(20);
    const post = variant("valhallaprop", 8);
    expect(post.x).toBeLessThanOrEqual(solids[8] as number);
    expect(post.z).toBeGreaterThan(16);
    const banner = variant("valhallaprop", 16);
    expect(banner.z).toBeGreaterThan(22);
    const tree = variant("valhallaprop", 32);
    expect(tree.z).toBeGreaterThan(18);
    // (a spirit: all glowing, floating over the ground, driven through)
    const spirit = variant("valhallaprop", 64);
    expect(spirit.bright).toBe(spirit.count);
    expect(solids[64]).toBe(0);
    expect(SOLID_PROPS["valhallaprop"]).toEqual(solids[1]);
    // (a span of its wooden bridges: planks as wide as the track, two low railings
    // that stop the kart, posts far down into the lake)
    const span = variant("valhallaprop", 128);
    expect(span.x).toBeCloseTo(HEL_BRIDGE.length / 2, 5);
    expect(span.y).toBeGreaterThanOrEqual(HEL_BRIDGE.rail);
    expect(span.y).toBeLessThanOrEqual(HEL_BRIDGE.half);
    expect(span.z).toBeLessThan(7);
    expect(solids[128]).toEqual([
      [0, HEL_BRIDGE.rail, HEL_BRIDGE.length / 2, 0.9],
      [0, -HEL_BRIDGE.rail, HEL_BRIDGE.length / 2, 0.9],
    ]);
    // (a portal's rock footing: all of it under the floor (nothing on the deck nor
    // in the mouth), down into the lake under the high portals (134 px: 90 units),
    // as wide as the portal's block (50 either side), uneven; it stops nothing)
    const foot = variant("valhallaprop", 256);
    expect(foot.z).toBe(0);
    expect(foot.low).toBeLessThanOrEqual(-90);
    expect(foot.x).toBeGreaterThanOrEqual(50);
    expect(foot.count).toBeLessThan(1400);
    expect(solids[256]).toBe(0);
  });

  it("draws the tunnels in two looks: the pass's masonry, the underworld's gate", () => {
    for (const type of ["tunnel", "tunnelsection"]) {
      const part = propModel(type)?.getAttribute("hubPart");
      const looks = new Set<string>();
      for (let i = 0; i < (part?.count ?? 0); i++) {
        if (part?.getX(i) === 2) {
          looks.add(`2:${part.getY(i)}`);
        }
      }
      // (bit 2 off: the pass's, as before; on: Valhalla's crater's)
      expect([...looks].sort(), type).toEqual(["2:0", "2:1"]);
    }
    // (a section's green lights: its bit 4)
    const lights = propModel("tunnelsection")?.getAttribute("hubPart");
    let green = 0;
    for (let i = 0; i < (lights?.count ?? 0); i++) {
      green += lights?.getX(i) === 4 ? 1 : 0;
    }
    expect(green).toBeGreaterThan(0);
  });

  it("draws Gorge rouage's tunnel: a gear round the west mouth, setts on its floor", () => {
    /** A part's vertices (its bit on): their reach, their top and lowest point */
    const partOf = (type: string, bit: number) => {
      const geometry = propModel(type);
      const part = geometry?.getAttribute("hubPart");
      const position = geometry?.getAttribute("position");
      const box = { x: 0, y0: 99, y1: -99, z: 0, low: 99, count: 0 };
      for (let i = 0; i < (part?.count ?? 0); i++) {
        if (part?.getX(i) !== bit) {
          continue;
        }
        expect(part.getY(i)).toBe(1);
        box.x = Math.max(box.x, Math.abs(position?.getX(i) ?? 0));
        box.y0 = Math.min(box.y0, position?.getY(i) ?? 0);
        box.y1 = Math.max(box.y1, position?.getY(i) ?? 0);
        box.z = Math.max(box.z, position?.getZ(i) ?? 0);
        box.low = Math.min(box.low, position?.getZ(i) ?? 0);
        box.count++;
      }
      return box;
    };
    // The gear (bit 16): a crown round the mouth (27 wide, 28 high), standing on
    // the ground, over the headwall's top (40), flat against it, within its wings
    const gear = partOf("tunnel", 16);
    expect(gear.count).toBeGreaterThan(300);
    expect(gear.count).toBeLessThan(3000);
    expect(gear.x).toBeGreaterThan(36);
    expect(gear.x).toBeLessThan(50);
    expect(gear.z).toBeGreaterThan(48);
    expect(gear.z).toBeLessThan(56);
    expect(gear.low).toBeGreaterThan(-6);
    expect(gear.y0).toBeGreaterThan(-2);
    expect(gear.y1).toBeLessThan(8);
    // Its setts (bit 8): a thin cover on the apron and on a section's floor, between
    // the kerbs, nothing in the kart's way
    for (const type of ["tunnel", "tunnelsection"]) {
      const setts = partOf(type, 8);
      expect(setts.count, type).toBeGreaterThan(0);
      expect(setts.x).toBeLessThan(22);
      expect(setts.z).toBeLessThan(0.3);
      expect(setts.low).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("hub props: Frost Peak's high-altitude station", () => {
  /** A variant's vertices: their reach, top, lowest point, glowing ones */
  function variant(type: string, bit: number) {
    const geometry = propModel(type);
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    const box = { x: 0, y: 0, z: 0, low: 0, count: 0, bright: 0 };
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== bit) {
        continue;
      }
      expect(part.getY(i)).toBe(1);
      box.x = Math.max(box.x, Math.abs(position?.getX(i) ?? 0));
      box.y = Math.max(box.y, Math.abs(position?.getY(i) ?? 0));
      box.z = Math.max(box.z, position?.getZ(i) ?? 0);
      box.low = Math.min(box.low, position?.getZ(i) ?? 0);
      box.count++;
      box.bright += (color?.getX(i) ?? 0) > 1.5 ? 1 : 0;
    }
    return box;
  }

  it("builds the observatory within its solid, its dome high, its windows lit", () => {
    expect(SOLID_VARIANTS["frostpeak"][1]).toEqual([17, 17]);
    expect(SOLID_PROPS["frostpeak"]).toEqual([17, 17]);
    const station = variant("frostpeak", 1);
    expect(station.count).toBeGreaterThan(0);
    expect(station.x).toBeLessThanOrEqual(17);
    expect(station.y).toBeLessThanOrEqual(17);
    expect(station.z).toBeGreaterThan(32);
    expect(station.low).toBeLessThanOrEqual(-35);
    expect(station.bright).toBeGreaterThan(30);
  });

  it("builds the weather mast within its solid, tall, its red light on", () => {
    expect(SOLID_VARIANTS["frostpeak"][2]).toBe(3.8);
    const mast = variant("frostpeak", 2);
    expect(mast.x).toBeLessThanOrEqual(3.8);
    expect(mast.y).toBeLessThanOrEqual(3.8);
    expect(mast.z).toBeGreaterThan(50);
    expect(mast.low).toBeLessThanOrEqual(-35);
    expect(mast.bright).toBeGreaterThan(0);
  });

  it("draws its five small pieces as parts within their solids, the lanterns lit", () => {
    const geometry = propModel("frostprop");
    const part = geometry?.getAttribute("hubPart");
    const bits = new Set<number>();
    for (let i = 0; i < (part?.count ?? 0); i++) {
      bits.add(part?.getX(i) ?? 0);
    }
    expect([...bits].sort((a, b) => a - b)).toEqual([1, 2, 4, 8, 16]);
    const drift = variant("frostprop", 1);
    expect(drift.x).toBeLessThanOrEqual(12);
    expect(drift.y).toBeLessThanOrEqual(8);
    expect(drift.z).toBeLessThan(4.5);
    expect(SOLID_VARIANTS["frostprop"][1]).toBe(0);
    const pole = variant("frostprop", 2);
    expect(pole.z).toBeGreaterThan(8);
    expect(pole.x).toBeLessThanOrEqual(0.5);
    const lantern = variant("frostprop", 4);
    expect(lantern.y).toBeLessThanOrEqual(4);
    expect(lantern.bright).toBeGreaterThan(10);
    const pennants = variant("frostprop", 8);
    expect(pennants.x).toBeLessThanOrEqual(12.6);
    expect(pennants.z).toBeGreaterThan(13);
    const shelter = variant("frostprop", 16);
    expect(shelter.x).toBeLessThanOrEqual(2.6);
    expect(shelter.y).toBeLessThanOrEqual(2.1);
  });

  it("strings the pennants high: nothing between the poles low enough to hit the kart", () => {
    const geometry = propModel("frostprop");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== 8) {
        continue;
      }
      if (Math.abs(position?.getX(i) ?? 0) < 11) {
        expect(position?.getZ(i) ?? 0).toBeGreaterThanOrEqual(8.5);
      }
    }
    // (its two poles stop the kart, 12 out on either side)
    expect(SOLID_VARIANTS["frostprop"][8]).toEqual([0.6, 0.6, 12]);
    expect(SOLID_PROPS["frostprop"]).toEqual([0.6, 0.6, 12]);
  });
});

describe("hub props: Neon Harbour's container port", () => {
  /** A variant's vertices: their reach, top, lowest point, glowing ones */
  function variant(type: string, bit: number) {
    const geometry = propModel(type);
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    const box = { x: 0, y0: 0, y1: 0, z: 0, low: 0, count: 0, bright: 0 };
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== bit) {
        continue;
      }
      expect(part.getY(i)).toBe(1);
      const y = position?.getY(i) ?? 0;
      box.x = Math.max(box.x, Math.abs(position?.getX(i) ?? 0));
      box.y0 = Math.min(box.y0, y);
      box.y1 = Math.max(box.y1, y);
      box.z = Math.max(box.z, position?.getZ(i) ?? 0);
      box.low = Math.min(box.low, position?.getZ(i) ?? 0);
      box.count++;
      box.bright += (color?.getX(i) ?? 0) > 1.5 ? 1 : 0;
    }
    return box;
  }

  /** The bits drawn as parts of a type */
  function bits(type: string) {
    const part = propModel(type)?.getAttribute("hubPart");
    const out = new Set<number>();
    for (let i = 0; i < (part?.count ?? 0); i++) {
      out.add(part?.getX(i) ?? 0);
    }
    return [...out].sort((a, b) => a - b);
  }

  it("draws the crane, the ship and the warehouse as parts, one bit each", () => {
    expect(bits("portcrane")).toEqual([1, 2, 4]);
    expect(SOLID_PROPS["portcrane"]).toEqual([10.5, 50]);
  });

  it("stands the crane on four legs the kart drives between, its boom out over +y", () => {
    const legs = SOLID_VARIANTS[
      "portcrane"
    ][1] as readonly (readonly number[])[];
    expect(legs.length).toBe(4);
    for (const [x, y, hx, hy] of legs) {
      expect(Math.abs(x)).toBe(11);
      expect(Math.abs(y)).toBe(8);
      // (room between the legs along x and along y)
      expect(Math.abs(x) - hx).toBeGreaterThan(8);
      expect(Math.abs(y) - hy).toBeGreaterThan(4);
    }
    const crane = variant("portcrane", 1);
    expect(crane.x).toBeLessThanOrEqual(13);
    expect(crane.y1).toBeGreaterThan(55);
    expect(crane.y0).toBeGreaterThanOrEqual(-21);
    expect(crane.z).toBeGreaterThan(45);
    // (its legs carried down under the ground: footings.py PLINTHS)
    expect(crane.low).toBeLessThanOrEqual(-35);
    expect(crane.bright).toBeGreaterThan(10);
    // (nothing between its legs low enough to stop a kart, but the sills on its sides)
    const geometry = propModel("portcrane");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== 1) {
        continue;
      }
      const [x, y, z] = [
        position?.getX(i) ?? 0,
        position?.getY(i) ?? 0,
        position?.getZ(i) ?? 0,
      ];
      if (Math.abs(x) < 9 && Math.abs(y) < 5.4 && z > 0.5) {
        expect(z).toBeGreaterThan(14);
      }
    }
  });

  it("floats the ship within its solid, its hull down into the water", () => {
    const ship = variant("portcrane", 2);
    expect(ship.x).toBeLessThanOrEqual(10.5);
    expect(ship.y0).toBeGreaterThanOrEqual(-50);
    expect(ship.y1).toBeLessThanOrEqual(50);
    expect(ship.low).toBeLessThan(-3);
    expect(ship.z).toBeGreaterThan(25);
    expect(ship.bright).toBeGreaterThan(20);
  });

  it("builds the warehouse within its solid, its base under the ground, its sign lit", () => {
    const warehouse = variant("portcrane", 4);
    expect(warehouse.x).toBeLessThanOrEqual(21);
    expect(-warehouse.y0).toBeLessThanOrEqual(14);
    expect(warehouse.y1).toBeLessThanOrEqual(14);
    expect(warehouse.low).toBeLessThanOrEqual(-35);
    expect(warehouse.bright).toBeGreaterThan(30);
  });

  it("draws its ten small pieces as parts within their solids, lights lit", () => {
    expect(bits("portprop")).toEqual([1, 2, 4, 8, 16, 32, 64, 128, 256, 512]);
    const solids = SOLID_VARIANTS["portprop"];
    for (const bit of [1, 2, 4, 256]) {
      const [hx, hy] = solids[bit] as readonly number[];
      const piece = variant("portprop", bit);
      expect(piece.x, `${bit}`).toBeLessThanOrEqual(hx + 0.05);
      expect(Math.max(-piece.y0, piece.y1), `${bit}`).toBeLessThanOrEqual(
        hy + 0.05
      );
    }
    expect(variant("portprop", 1).z).toBeGreaterThan(15);
    expect(variant("portprop", 8).x).toBeLessThanOrEqual(1.4);
    const light = variant("portprop", 16);
    expect(light.z).toBeGreaterThan(19);
    expect(light.bright).toBeGreaterThan(10);
    for (const buoy of [64, 128]) {
      expect(variant("portprop", buoy).x).toBeLessThanOrEqual(1.8);
      expect(variant("portprop", buoy).bright).toBeGreaterThan(0);
    }
    expect(variant("portprop", 256).bright).toBeGreaterThan(0);
  });

  it("lays the quay's sections flat (the kart drives on them), their face down", () => {
    expect(SOLID_VARIANTS["portprop"][512]).toBe(0);
    const quay = variant("portprop", 512);
    expect(quay.x).toBeLessThanOrEqual(12);
    expect(quay.z).toBeLessThan(1);
    expect(quay.low).toBeLessThanOrEqual(-10);
  });
});

describe("hub props: Circuit Tina's practice ring", () => {
  /** A variant's vertices: their reach, top, lowest point, glowing ones */
  function variant(type: string, bit: number) {
    const geometry = propModel(type);
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    const box = { x: 0, y: 0, z: 0, low: 0, count: 0, bright: 0 };
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== bit) {
        continue;
      }
      expect(part.getY(i)).toBe(1);
      box.x = Math.max(box.x, Math.abs(position?.getX(i) ?? 0));
      box.y = Math.max(box.y, Math.abs(position?.getY(i) ?? 0));
      box.z = Math.max(box.z, position?.getZ(i) ?? 0);
      box.low = Math.min(box.low, position?.getZ(i) ?? 0);
      box.count++;
      box.bright += (color?.getX(i) ?? 0) > 1.5 ? 1 : 0;
    }
    return box;
  }

  /** The bits drawn as parts of a type */
  function bits(type: string) {
    const part = propModel(type)?.getAttribute("hubPart");
    const out = new Set<number>();
    for (let i = 0; i < (part?.count ?? 0); i++) {
      out.add(part?.getX(i) ?? 0);
    }
    return [...out].sort((a, b) => a - b);
  }

  it("draws the grandstand, tower, pits and gantry as parts within their solids", () => {
    expect(bits("tinastand")).toEqual([1, 2, 4, 8]);
    expect(SOLID_PROPS["tinastand"]).toEqual([38, 13]);
    const solids = SOLID_VARIANTS["tinastand"];
    for (const bit of [1, 2, 4]) {
      const [hx, hy] = solids[bit] as readonly number[];
      const piece = variant("tinastand", bit);
      expect(piece.x, `${bit}`).toBeLessThanOrEqual(hx + 0.6);
      expect(piece.y, `${bit}`).toBeLessThanOrEqual(hy + 0.6);
      // (their plinth carried down under the ground: footings.py PLINTHS)
      expect(piece.low, `${bit}`).toBeLessThanOrEqual(-35);
      expect(piece.bright, `${bit}`).toBeGreaterThan(10);
    }
    // (the tower stands high over the venue: a landmark)
    expect(variant("tinastand", 2).z).toBeGreaterThan(65);
    expect(variant("tinastand", 1).z).toBeGreaterThan(20);
  });

  it("spans the gantry over the track: nothing low between its two legs", () => {
    const legs = SOLID_VARIANTS[
      "tinastand"
    ][8] as readonly (readonly number[])[];
    expect(legs.length).toBe(2);
    const geometry = propModel("tinastand");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== 8) {
        continue;
      }
      if (Math.abs(position?.getX(i) ?? 0) < 17.5) {
        expect(position?.getZ(i) ?? 0).toBeGreaterThan(12);
      }
    }
    // (wider than the track's sections, kerbs included)
    for (const [x, , hx] of legs) {
      expect(Math.abs(x) - hx).toBeGreaterThan(17);
    }
    expect(variant("tinastand", 8).bright).toBeGreaterThan(20);
  });

  it("draws its six small pieces as parts, the track flat, the lights lit", () => {
    expect(bits("tinaprop")).toEqual([1, 2, 4, 8, 16, 32]);
    expect(SOLID_VARIANTS["tinaprop"][1]).toBe(0);
    const track = variant("tinaprop", 1);
    expect(track.x).toBeLessThanOrEqual(12);
    expect(track.y).toBeLessThanOrEqual(17);
    expect(track.z).toBeLessThan(1);
    expect(track.low).toBeLessThanOrEqual(-5);
    const solids = SOLID_VARIANTS["tinaprop"];
    for (const bit of [2, 16, 32]) {
      const [hx, hy] = solids[bit] as readonly number[];
      const piece = variant("tinaprop", bit);
      expect(piece.x, `${bit}`).toBeLessThanOrEqual(hx + 0.05);
      expect(piece.y, `${bit}`).toBeLessThanOrEqual(hy + 0.05);
    }
    expect(variant("tinaprop", 4).z).toBeGreaterThan(14);
    const light = variant("tinaprop", 8);
    expect(light.z).toBeGreaterThan(28);
    expect(light.bright).toBeGreaterThan(10);
    expect(variant("tinaprop", 16).bright).toBeGreaterThan(0);
  });
});

describe("hub props: the inhabited buildings' windows lit at night", () => {
  const lamps = (type: string) => {
    const color = propModel(type)?.getAttribute("color");
    const ids = new Set<number>();
    let count = 0;
    for (let i = 0; i < (color?.count ?? 0); i++) {
      const red = color?.getX(i) ?? 0;
      if (red > LAMP - 0.5) {
        count++;
        const id = Math.floor((red - LAMP) / 2);
        ids.add(id);
        // (its day color kept under the mark: a pane, not a glow)
        expect(red - LAMP - 2 * id).toBeLessThanOrEqual(1);
        expect(id).toBeLessThan(LAMP_IDS);
      }
    }
    return { count, ids: ids.size };
  };

  it("gives the houses, farms, mills, towers and chalets windows lit at night", () => {
    for (const type of [
      "house",
      "house2",
      "cottage",
      "barn",
      "shop",
      "block",
      "block2",
      "watermill",
      "windmill",
      "tower2",
      "warehouse",
      "chalet",
      "lighthouse",
    ]) {
      const { count, ids } = lamps(type);
      // (whole panes: 2 triangles each; several windows told apart)
      expect(count, type).toBeGreaterThanOrEqual(6);
      expect(count % 6, type).toBe(0);
      expect(ids, type).toBeGreaterThan(1);
    }
  });

  it("lights the fishing hut's window and the caravanserai's arched ones", () => {
    expect(lamps("fishhut").count).toBe(6);
    // (an arched window: 3 triangles; twelve of them, told apart)
    const { count, ids } = lamps("caravanserai");
    expect(count).toBe(12 * 9);
    expect(ids).toBe(12);
  });

  it("leaves the other props without windows lit at night", () => {
    expect(lamps("oak").count).toBe(0);
    expect(lamps("colossus").count).toBe(0);
  });
});

describe("hub props: Toit Néon's tower and its neon block", () => {
  /** A variant's vertices: their reach, top, lowest point, glowing ones */
  function variant(type: string, bit: number) {
    const geometry = propModel(type);
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    const box = { x: 0, y: 0, z: 0, low: 0, count: 0, bright: 0 };
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== bit) {
        continue;
      }
      expect(part.getY(i)).toBe(1);
      box.x = Math.max(box.x, Math.abs(position?.getX(i) ?? 0));
      box.y = Math.max(box.y, Math.abs(position?.getY(i) ?? 0));
      box.z = Math.max(box.z, position?.getZ(i) ?? 0);
      box.low = Math.min(box.low, position?.getZ(i) ?? 0);
      box.count++;
      box.bright += (color?.getX(i) ?? 0) > 1.5 ? 1 : 0;
    }
    return box;
  }

  /** The bits drawn as parts of a type */
  function bits(type: string) {
    const part = propModel(type)?.getAttribute("hubPart");
    const out = new Set<number>();
    for (let i = 0; i < (part?.count ?? 0); i++) {
      out.add(part?.getX(i) ?? 0);
    }
    return [...out].sort((a, b) => a - b);
  }

  it("draws the tower and the block as parts within their solids, lit at night", () => {
    expect(bits("rooftower")).toEqual([1, 2]);
    expect(SOLID_PROPS["rooftower"]).toEqual([25, 22]);
    const solids = SOLID_VARIANTS["rooftower"];
    for (const bit of [1, 2]) {
      const [hx, hy] = solids[bit] as readonly number[];
      const piece = variant("rooftower", bit);
      expect(piece.x, `${bit}`).toBeLessThanOrEqual(hx + 0.15);
      expect(piece.y, `${bit}`).toBeLessThanOrEqual(hy + 0.15);
      // (their plinth carried down under the ground: footings.py PLINTHS)
      expect(piece.low, `${bit}`).toBeLessThanOrEqual(-35);
      expect(piece.bright, `${bit}`).toBeGreaterThan(100);
    }
    // (the tower and its rooftop arena stand over the city's towers: a landmark)
    expect(variant("rooftower", 1).z).toBeGreaterThan(115);
    expect(variant("rooftower", 2).z).toBeGreaterThan(55);
  });

  it("draws its six small pieces as parts within their solids, the neon lit", () => {
    expect(bits("roofprop")).toEqual([1, 2, 4, 8, 16, 32]);
    const solids = SOLID_VARIANTS["roofprop"];
    for (const bit of [1, 2, 4, 8, 16]) {
      const [hx, hy] = solids[bit] as readonly number[];
      const piece = variant("roofprop", bit);
      expect(piece.x, `${bit}`).toBeLessThanOrEqual(hx + 0.05);
      expect(piece.y, `${bit}`).toBeLessThanOrEqual(hy + 0.05);
    }
    for (const bit of [1, 2, 4, 8, 32]) {
      expect(variant("roofprop", bit).bright, `${bit}`).toBeGreaterThan(0);
    }
    expect(variant("roofprop", 32).z).toBeGreaterThan(14);
    expect(variant("roofprop", 1).z).toBeGreaterThan(10);
  });

  it("draws its building's façades from the deck's edge down, within their solids", () => {
    expect(bits("roofshell")).toEqual([1, 2, 4, 8, 16]);
    const solids = SOLID_VARIANTS["roofshell"];
    for (const bit of [1, 2, 4, 8]) {
      const [[cx, cy, hx, hy]] = solids[bit] as readonly SolidBox[];
      const piece = variant("roofshell", bit);
      expect(piece.x, `${bit}`).toBeLessThanOrEqual(Math.abs(cx) + hx + 0.5);
      expect(piece.y, `${bit}`).toBeLessThanOrEqual(cy + hy + 0.5);
      // (its top at the deck's edge, a kerb on it; its face down under the ground,
      // the deck 26 to 77 px over it)
      expect(piece.z, `${bit}`).toBeLessThan(2);
      expect(piece.low * HUB_PROP_SCALE, `${bit}`).toBeLessThan(-80);
      // (the neon along it, the floors' lights)
      expect(piece.bright, `${bit}`).toBeGreaterThan(0);
    }
    // (the sections side by side: 32 px long at scale 100)
    const [[, , half]] = solids[1] as readonly SolidBox[];
    expect(2 * half * HUB_PROP_SCALE).toBeCloseTo(32);
    const [[, , halfOfHalf]] = solids[8] as readonly SolidBox[];
    expect(2 * halfOfHalf * HUB_PROP_SCALE).toBeCloseTo(16);
  });

  it("draws its ramp's walls leaning with it, a parapet over it, within their solids", () => {
    const [[cx, cy, hx, hy]] = SOLID_VARIANTS[
      "roofshell"
    ][16] as readonly SolidBox[];
    const wall = variant("roofshell", 16);
    // (along y, 32 px long; from its parapet 37 px from the ramp's centreline out to
    // its face at 77.5, its origin 34 px from it)
    expect(cy).toBe(0);
    expect(2 * hy * HUB_PROP_SCALE).toBeCloseTo(32);
    // (its floors' plates on its face, out of it by two skins: hub-props.ts ROOF_SKIN)
    expect(wall.x).toBeLessThanOrEqual(cx + hx + 0.35);
    expect(wall.y).toBeLessThanOrEqual(hy + 0.05);
    expect(34 + (cx - hx) * HUB_PROP_SCALE).toBeCloseTo(37);
    expect(34 + (cx + hx) * HUB_PROP_SCALE).toBeCloseTo(77.5);
    // (its parapet over the ramp, its face down under the ground, the neon on it)
    expect(wall.z * HUB_PROP_SCALE).toBeGreaterThan(5);
    expect(wall.low * HUB_PROP_SCALE).toBeLessThan(-80);
    expect(wall.bright).toBeGreaterThan(0);
    // (sheared with the ramp: its grade in its hue over the variants' span)
    expect(SLOPED_PROPS["roofshell"]).toBe(32);
    const hue = 16 + 32 * (SLOPE_ZERO + 18 + SLOPE_CODES * LIFT_ZERO);
    expect(propSlope(hue, 32)).toEqual([0.18, 0]);
    expect(propVariant(hue, 32)).toBe(16);
    expect(propSlope(2, 32)).toEqual([0, 0]);
  });

  it("draws its stairwell, water tower and radio masts within their solids", () => {
    expect(bits("roofgear")).toEqual([1, 2, 4]);
    const solids = SOLID_VARIANTS["roofgear"];
    const [hx, hy] = solids[1] as readonly number[];
    expect(variant("roofgear", 1).x).toBeLessThanOrEqual(hx + 0.05);
    expect(variant("roofgear", 1).y).toBeLessThanOrEqual(hy + 0.05);
    // (the kart drives between the water tower's four legs, under its tank)
    expect((solids[2] as readonly SolidBox[]).length).toBe(4);
    expect(variant("roofgear", 2).z).toBeGreaterThan(15);
    expect(variant("roofgear", 4).z).toBeGreaterThan(30);
    for (const bit of [1, 2, 4]) {
      expect(variant("roofgear", bit).bright, `${bit}`).toBeGreaterThan(0);
    }
  });
});

describe("hub props: Station orbitale's space centre", () => {
  /** A variant's vertices (`move`: its parts moved so, or any): reach, top, glowing */
  function variant(type: string, bit: number, move?: number) {
    const geometry = propModel(type);
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    const box = { x: 0, y: 0, z: 0, low: 0, count: 0, bright: 0 };
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (
        part?.getX(i) !== bit ||
        (move !== undefined && part.getZ(i) !== move)
      ) {
        continue;
      }
      expect(part.getY(i)).toBe(1);
      box.x = Math.max(box.x, Math.abs(position?.getX(i) ?? 0));
      box.y = Math.max(box.y, Math.abs(position?.getY(i) ?? 0));
      box.z = Math.max(box.z, position?.getZ(i) ?? 0);
      box.low = Math.min(box.low, position?.getZ(i) ?? 0);
      box.count++;
      box.bright += (color?.getX(i) ?? 0) > 1.5 ? 1 : 0;
    }
    return box;
  }

  it("draws its six pieces as parts within their solids", () => {
    const part = propModel("orbitpad")?.getAttribute("hubPart");
    const bits = new Set<number>();
    for (let i = 0; i < (part?.count ?? 0); i++) {
      bits.add(part?.getX(i) ?? 0);
    }
    expect([...bits].sort((a, b) => a - b)).toEqual([1, 2, 4, 8, 16, 32]);
    expect(SOLID_PROPS["orbitpad"]).toEqual([30, 30]);
    const solids = SOLID_VARIANTS["orbitpad"];
    for (const bit of [1, 2, 4, 8, 32]) {
      const [hx, hy] = solids[bit] as readonly number[];
      const piece = variant("orbitpad", bit);
      expect(piece.x, `${bit}`).toBeLessThanOrEqual(hx + 0.05);
      expect(piece.y, `${bit}`).toBeLessThanOrEqual(hy + 0.05);
    }
    // (the pad, the control centre, the bunker: their plinth carried down under the
    // ground, footings.py PLINTHS)
    for (const bit of [1, 2, 8]) {
      expect(variant("orbitpad", bit).low, `${bit}`).toBeLessThanOrEqual(-35);
    }
    // (the rocket and its tower stand over the desert: a landmark)
    expect(variant("orbitpad", 1).z).toBeGreaterThan(140);
    expect(variant("orbitpad", 2).bright).toBeGreaterThan(100);
    expect(variant("orbitpad", 16).z).toBeGreaterThan(14);
    // (the fence: low, the kart's driver seeing over it)
    expect(variant("orbitpad", 32).z).toBeLessThan(6);
  });

  it("blinks the red lights of the pad, the control centre and the beacons", () => {
    for (const bit of [1, 2, 16]) {
      const light = variant("orbitpad", bit, 3);
      expect(light.count, `${bit}`).toBeGreaterThan(0);
      expect(light.bright, `${bit}`).toBe(light.count);
    }
    expect(variant("orbitpad", 4, 3).count).toBe(0);
    expect(variant("orbitpad", 8, 3).count).toBe(0);
  });

  it("turns the dish antennas' heads above their pedestal", () => {
    const geometry = propModel("orbitdish");
    const position = geometry?.getAttribute("position");
    const spin = geometry?.getAttribute("hubSpin");
    let spinning = 0;
    for (let i = 0; i < (spin?.count ?? 0); i++) {
      const x = position?.getX(i) ?? 0;
      const y = position?.getY(i) ?? 0;
      const z = position?.getZ(i) ?? 0;
      if (spin?.getX(i) === 1) {
        spinning++;
        // (clear of the pedestal's top at any angle)
        expect(z).toBeGreaterThanOrEqual(15);
      } else {
        // (the pedestal within its solid)
        expect(Math.hypot(x, y)).toBeLessThanOrEqual(6.05);
      }
    }
    expect(spinning).toBeGreaterThan(0);
    expect(spinning).toBeLessThan(spin?.count ?? 0);
  });
});

describe("hub props: Visite Urbaine's sightseeing quarter", () => {
  /** A variant's vertices: reach, top, lowest, glowing, lit at night (lamp()) */
  function variant(type: string, bit: number) {
    const geometry = propModel(type);
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    const box = { x: 0, y: 0, r: 0, z: 0, low: 0, bright: 0, lamps: 0 };
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== bit) {
        continue;
      }
      expect(part.getY(i)).toBe(1);
      expect(part.getZ(i)).toBe(0);
      const x = position?.getX(i) ?? 0;
      const y = position?.getY(i) ?? 0;
      box.x = Math.max(box.x, Math.abs(x));
      box.y = Math.max(box.y, Math.abs(y));
      box.r = Math.max(box.r, Math.hypot(x, y));
      box.z = Math.max(box.z, position?.getZ(i) ?? 0);
      box.low = Math.min(box.low, position?.getZ(i) ?? 0);
      const red = color?.getX(i) ?? 0;
      box.lamps += red > LAMP - 0.5 ? 1 : 0;
      box.bright += red > 1.5 && red < LAMP - 0.5 ? 1 : 0;
    }
    return box;
  }

  /** Every variant listed within its footprint (half x, half y) */
  function withinSolids(type: string, reach: Record<number, number[]>) {
    for (const [bit, [hx, hy]] of Object.entries(reach)) {
      const piece = variant(type, Number(bit));
      expect(piece.x, `${type} ${bit}`).toBeLessThanOrEqual(hx + 0.05);
      expect(piece.y, `${type} ${bit}`).toBeLessThanOrEqual(hy + 0.05);
    }
  }

  it("draws its big pieces as parts within their solids", () => {
    expect(SOLID_PROPS["tourplace"]).toEqual([16, 4.6]);
    const solids = SOLID_VARIANTS["tourplace"];
    expect(solids[1]).toEqual([8, 8]);
    expect(solids[8]).toEqual([16, 4.6]);
    expect(solids[16]).toBe(0);
    withinSolids("tourplace", { 1: [8, 8], 8: [16, 4.6], 16: [29.5, 29.5] });
    // (the fountain's basin and the bandstand: round)
    expect(variant("tourplace", 2).r).toBeLessThanOrEqual(10.05);
    expect(variant("tourplace", 4).r).toBeLessThanOrEqual(9.55);
    // (the clock tower stands over the city, its plinth carried down under the
    // ground: footings.py PLINTHS)
    const tower = variant("tourplace", 1);
    expect(tower.z).toBeGreaterThan(100);
    expect(tower.low).toBeLessThanOrEqual(-35);
    // (the paving flat on the ground, its edges carried into it)
    const paving = variant("tourplace", 16);
    expect(paving.z).toBeLessThan(0.6);
    expect(paving.low).toBeLessThan(-3);
  });

  it("lights its windows, clocks, bus and boards at night, its bulbs glowing", () => {
    expect(variant("tourplace", 1).lamps).toBeGreaterThan(40);
    expect(variant("tourplace", 4).lamps).toBeGreaterThan(0);
    expect(variant("tourplace", 4).bright).toBeGreaterThan(100);
    expect(variant("tourplace", 8).lamps).toBeGreaterThan(40);
    expect(variant("tourplace", 8).bright).toBeGreaterThan(0);
    expect(variant("tourplace", 2).bright).toBeGreaterThan(0);
    expect(variant("tourprop", 1).lamps).toBeGreaterThan(0);
    expect(variant("tourprop", 8).bright).toBeGreaterThan(50);
    const paving = variant("tourplace", 16);
    expect(paving.lamps + paving.bright).toBe(0);
  });

  it("draws its small pieces as parts within their solids", () => {
    expect(SOLID_PROPS["tourprop"]).toEqual([3.4, 0.8]);
    expect(SOLID_VARIANTS["tourprop"][8]).toEqual([0.6, 0.6, 10]);
    withinSolids("tourprop", { 1: [3.4, 0.8], 8: [10.6, 0.6] });
    // (the café tables' parasols: the urban_tour.py spacing)
    for (const bit of [2, 4]) {
      expect(variant("tourprop", bit).r, `${bit}`).toBeLessThanOrEqual(3.6);
      expect(variant("tourprop", bit).z, `${bit}`).toBeGreaterThan(7);
    }
  });
});

describe("hub props: the crossroads' signposts", () => {
  const geometry = propModel("signpost");
  const part = geometry?.getAttribute("hubPart");
  const position = geometry?.getAttribute("position");
  const label = geometry?.getAttribute("hubLabel");

  it("draws its post within its solid, its arrows stopping nothing", () => {
    expect(SOLID_PROPS["signpost"]).toBeUndefined();
    expect(SOLID_VARIANTS["signpost"]).toEqual({ 1: 1.2, 32: 0.8 });
    // (the wooden post, the city's metal one)
    for (const [bit, solid] of [
      [1, 1.2],
      [32, 0.8],
    ]) {
      let top = 0;
      for (let i = 0; i < (part?.count ?? 0); i++) {
        const z = position?.getZ(i) ?? 0;
        if (part?.getX(i) !== bit || z < 1.2) {
          continue;
        }
        // (its shaft and cap, its clamps; the stones or the concrete at its foot
        // let the kart brush by)
        const x = position?.getX(i) ?? 0;
        const y = position?.getY(i) ?? 0;
        expect(Math.hypot(x, y), `${bit}`).toBeLessThanOrEqual(solid + 0.2);
        top = Math.max(top, z);
      }
      expect(top, `${bit}`).toBeGreaterThan(25);
    }
  });

  it("puts a glowing lantern on its post's top, none on its arrows", () => {
    const color = geometry?.getAttribute("color");
    let lantern = 0;
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if ((color?.getX(i) ?? 0) <= 1.5) {
        continue;
      }
      expect(part?.getX(i)).toBe(1);
      expect(position?.getZ(i)).toBeGreaterThan(26);
      lantern++;
    }
    expect(lantern).toBeGreaterThan(0);
  });

  it("points its 4 arrows (4 plates in the city) along +y, one above the other, over a kart", () => {
    const arrows = new Map<
      number,
      { low: number; high: number; tip: number }
    >();
    for (let i = 0; i < (part?.count ?? 0); i++) {
      const bit = part?.getX(i) ?? 0;
      expect([1, 2, 4, 8, 16, 32, 64, 128, 256, 512]).toContain(bit);
      if (bit === 1 || bit === 32) {
        continue;
      }
      const arrow = arrows.get(bit) ?? { low: 99, high: 0, tip: 0 };
      arrow.low = Math.min(arrow.low, position?.getZ(i) ?? 0);
      arrow.high = Math.max(arrow.high, position?.getZ(i) ?? 0);
      arrow.tip = Math.max(arrow.tip, position?.getY(i) ?? 0);
      // (from the post's side, never behind it)
      expect(position?.getY(i)).toBeGreaterThan(0.8);
      expect(Math.abs(position?.getX(i) ?? 0)).toBeLessThan(0.35);
      arrows.set(bit, arrow);
    }
    expect([...arrows.keys()].sort((a, b) => a - b)).toEqual([
      2, 4, 8, 16, 64, 128, 256, 512,
    ]);
    for (const bits of [
      [2, 4, 8, 16],
      [64, 128, 256, 512],
    ]) {
      let below = Infinity;
      for (const bit of bits) {
        const arrow = arrows.get(bit);
        expect(arrow?.tip, `${bit}`).toBeGreaterThan(17);
        // (each under the one before, apart)
        expect(arrow?.high, `${bit}`).toBeLessThan(below);
        below = arrow?.low ?? 0;
      }
      // (the lowest well above the ground: drawn 1.5 times bigger)
      expect(below).toBeGreaterThan(7);
    }
  });

  it("marks its arrows' faces for the site's name, readable from both sides", () => {
    expect(label).toBeTruthy();
    // (over the variants' bits, the site's index, then the distance in km)
    expect(SIGNPOST_SITE).toBe(1024);
    expect(SIGNPOST_KM).toBe(SIGNPOST_SITE * 64);
    let named = 0;
    for (let i = 0; i < (label?.count ?? 0); i++) {
      const u = label?.getX(i) ?? -1;
      const v = label?.getY(i) ?? -1;
      if (u < 0) {
        expect(v).toBe(-1);
        continue;
      }
      named++;
      // (on an arrow's faces only, within the atlas' row)
      expect([1, 32]).not.toContain(part?.getX(i));
      expect(Math.abs(Math.abs(position?.getX(i) ?? 0) - 0.3)).toBeLessThan(
        1e-4
      );
      expect(u).toBeLessThanOrEqual(1 + 1e-6);
      expect(v).toBeGreaterThanOrEqual(-1e-6);
      expect(v).toBeLessThanOrEqual(1 + 1e-6);
      // (the tip at the row's end; the text from the post on the front (+x), from
      // the tip on the back: left to right seen from either side)
      const y = position?.getY(i) ?? 0;
      if (y > 18.5) {
        expect(u).toBeCloseTo(1, 5);
      } else if (y < 1) {
        const text = (15.4 - 0.9) / (18.6 - 0.9);
        expect(u).toBeCloseTo((position?.getX(i) ?? 0) > 0 ? 0 : text, 5);
      }
    }
    // (4 arrows and 4 plates, 2 faces each: a quad and a tip)
    expect(named).toBe(8 * 2 * 9);
  });

  it("draws them in their own material (the names' atlas)", () => {
    const materials = new PropMaterials();
    const signpost = materials.mesh("signpost", 4);
    const tour = materials.mesh("tourprop", 4);
    expect(signpost?.material).toBeTruthy();
    expect(signpost?.material).not.toBe(tour?.material);
    expect(signpost?.material).not.toBe(materials.base);
    expect(signpost?.geometry.getAttribute("hubHue")).toBeTruthy();
    materials.dispose();
  });
});

describe("hub props: the half tunnels cut in the cliffs", () => {
  const geometry = propModel("cliffgallery");
  const part = geometry?.getAttribute("hubPart");
  const position = geometry?.getAttribute("position");
  const color = geometry?.getAttribute("color");
  /** Each vertex of the variant `bit`: x, y, z, its red */
  function vertices(bit: number) {
    const out: [number, number, number, number][] = [];
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) === bit) {
        out.push([
          position?.getX(i) ?? 0,
          position?.getY(i) ?? 0,
          position?.getZ(i) ?? 0,
          color?.getX(i) ?? 0,
        ]);
      }
    }
    return out;
  }

  it("draws its vault, lantern, pillar and two heads as parts", () => {
    const bits = new Set<number>();
    for (let i = 0; i < (part?.count ?? 0); i++) {
      bits.add(part?.getX(i) ?? 0);
    }
    expect([...bits].sort((a, b) => a - b)).toEqual([1, 2, 4, 8, 16]);
  });

  it("leaves the road clear under it: the kart and its camera pass", () => {
    // (the road's half width, 26 px drawn x1.5; the kart and the camera, 8 px up,
    // well under 12 units)
    for (const bit of [1, 2, 4, 8, 16]) {
      for (const [x, , z] of vertices(bit)) {
        if (Math.abs(x) < 17.4 && z > 0.6) {
          expect(z).toBeGreaterThan(12);
        }
      }
    }
  });

  it("stands its rock uphill and its arcade downhill, within their walls", () => {
    // (its rock: from its cut face back to its foot in the slope, the whole of it)
    expect(SOLID_PROPS["cliffgallery"]).toEqual([
      [-34.75, 0, 13.25, 12],
      [22.2, 0, 1.8, 12],
    ]);
    expect(SOLID_VARIANTS["cliffgallery"][1]).toEqual([[-34.75, 0, 13.25, 12]]);
    expect(SOLID_VARIANTS["cliffgallery"][9]).toEqual([[-34.75, 0, 13.25, 12]]);
    expect(SOLID_VARIANTS["cliffgallery"][2]).toEqual([[22.2, 0, 1.8, 12]]);
    for (const [x, y, z] of vertices(1)) {
      expect(Math.abs(y)).toBeLessThanOrEqual(12.1);
      // (low down, only its back wall (the gutter at its foot lower))
      if (z < 6 && z > 0.6) {
        expect(x).toBeLessThanOrEqual(-21.3);
      }
    }
    for (const [x, y, z] of vertices(2)) {
      expect(Math.abs(y)).toBeLessThanOrEqual(12.1);
      expect(x).toBeGreaterThan(19.5);
      if (z < 6) {
        expect(Math.abs(x - 22.2)).toBeLessThanOrEqual(2.5);
      }
    }
  });

  it("lights its lanterns at night, its heads facing either way", () => {
    expect(vertices(8).some(([, , , red]) => red > 1.5)).toBe(true);
    expect(vertices(1).some(([, , , red]) => red > 1.5)).toBe(false);
    for (const [bit, dir] of [
      [4, 1],
      [16, -1],
    ]) {
      const head = vertices(bit);
      expect(head.some(([, , , red]) => red > 1.5)).toBe(true);
      // (its pier inside the vault, its face at the opening)
      const pier = head.filter(([x, , z]) => x > 19 && z < 6);
      expect(pier.length).toBeGreaterThan(0);
      for (const [, y] of pier) {
        expect(y * dir).toBeLessThanOrEqual(1.5);
      }
    }
  });

  it("turns real arches between its pillars, up to their crown at mid-bay", () => {
    // (the soffit's joints: rising from the springing to the crown, ever flatter)
    const soffit = vertices(2)
      .filter(([x, y, z]) => x > 20 && x < 24.5 && y > 2 && z > 13 && z < 21)
      .map(([, y, z]) => [Math.round(y * 10) / 10, Math.round(z * 10) / 10]);
    const joints = [...new Map(soffit.map(([y, z]) => [y, z])).entries()].sort(
      ([a], [b]) => a - b
    );
    expect(joints.length).toBeGreaterThanOrEqual(4);
    const crown = Math.max(...joints.map(([, z]) => z));
    const springing = Math.min(...joints.map(([, z]) => z));
    expect(crown - springing).toBeGreaterThan(6);
    // (and the heads their half arch into the first bay)
    for (const [bit, dir] of [
      [4, 1],
      [16, -1],
    ]) {
      expect(
        vertices(bit).some(
          ([x, y, z]) => x > 20 && x < 24.5 && y * dir < -6 && z > 16 && z < 22
        )
      ).toBe(true);
    }
  });

  it("leans with its road and sits on its smoothed profile (its hue)", () => {
    // (a pillar on a 25 % grade along its +y, lifted 1.2 px: hue 2 + 32 × code)
    const code = SLOPE_ZERO + 25 + SLOPE_CODES * (LIFT_ZERO + 12);
    const hue = 2 + SLOPED_PROPS["cliffgallery"] * code;
    expect(propSlope(hue, SLOPED_PROPS["cliffgallery"])).toEqual([0.25, 1.2]);
    expect(propVariant(hue, SLOPED_PROPS["cliffgallery"])).toBe(2);
    expect(propSlope(2, SLOPED_PROPS["cliffgallery"])).toEqual([0, 0]);
    // (the signposts' hue, their site over their bits, untouched)
    expect(propVariant(5 * SIGNPOST_SITE + 1, 0)).toBe(5 * SIGNPOST_SITE + 1);
    const materials = new PropMaterials();
    const mesh = materials.mesh("cliffgallery", 2);
    expect(mesh).toBeTruthy();
    if (!mesh) {
      return;
    }
    const prop = { type: 0, x: 100, y: 200, scale: 1.5, rotation: 0, hue };
    new PropPlacer().set(mesh, 0, prop, 50, 0, undefined);
    const matrix = new Matrix4();
    mesh.getMatrixAt(0, matrix);
    const at = (y: number) => new Vector3(0, y, 0).applyMatrix4(matrix);
    // (its centre on the ground, lifted; 10 units along +y: 15 px on, 3.75 px up)
    expect(at(0).z).toBeCloseTo(50 - 0.5 + 1.2, 5);
    expect(at(10).z - at(0).z).toBeCloseTo(0.25 * 15, 5);
    expect(at(10).y - at(0).y).toBeCloseTo(15, 5);
    // (grown for more props: still sloped, lifted)
    const grown = materials.resize(mesh, 8);
    new PropPlacer().set(grown, 0, prop, 50, 0, undefined);
    grown.getMatrixAt(0, matrix);
    expect(at(0).z).toBeCloseTo(50 - 0.5 + 1.2, 5);
    expect(at(10).z - at(0).z).toBeCloseTo(0.25 * 15, 5);
    materials.dispose();
  });

  it("lifts the chairlift's spans up to their cables, far over the ground", () => {
    // (Frost Peak's: its lift over LIFT_ZERO's range, frost_run.py)
    const code = SLOPE_ZERO + 5 + SLOPE_CODES * (LIFT_ZERO + 460);
    expect(propSlope(16 + 32 * code, SLOPED_PROPS["frostvault"])).toEqual([
      0.05, 46,
    ]);
    expect(propVariant(16 + 32 * code, SLOPED_PROPS["frostvault"])).toBe(16);
  });
});

describe("hub props: the gala's French garden", () => {
  /** A variant's vertices: reach (round), top, glowing */
  function variant(bit: number) {
    const geometry = propModel("galaprop");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    const box = { r: 0, z: 0, bright: 0, count: 0 };
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== bit) {
        continue;
      }
      const x = position?.getX(i) ?? 0;
      const y = position?.getY(i) ?? 0;
      box.count++;
      box.r = Math.max(box.r, Math.hypot(x, y));
      box.z = Math.max(box.z, position?.getZ(i) ?? 0);
      const red = color?.getX(i) ?? 0;
      box.bright += red > 1.5 && red < LAMP - 0.5 ? 1 : 0;
    }
    return box;
  }

  it("draws its six pieces as parts within their reach (gala_gardens.py REACH)", () => {
    expect(SOLID_PROPS["galaprop"]).toBe(8.5);
    expect(SOLID_VARIANTS["galaprop"]).toEqual({
      1: [2, 2],
      2: 1.4,
      4: [1.7, 1.7],
      8: 0.7,
      16: 8.5,
      32: [1.3, 1.3],
    });
    const reach: Record<number, number> = {
      1: 2.85,
      2: 2.7,
      4: 3.4,
      8: 0.9,
      16: 8.6,
      32: 1.9,
    };
    for (const [bit, r] of Object.entries(reach)) {
      const piece = variant(Number(bit));
      expect(piece.count, bit).toBeGreaterThan(0);
      expect(piece.r, bit).toBeLessThanOrEqual(r);
    }
    // (the statue and the yew stand out over the hedges; the pool stays low)
    expect(variant(1).z).toBeGreaterThan(13);
    expect(variant(2).z).toBeGreaterThan(13);
    expect(variant(16).z).toBeLessThan(10);
  });

  it("lights its lanterns (gold, as the circuit's), nothing else glowing", () => {
    expect(variant(8).bright).toBeGreaterThan(0);
    for (const bit of [1, 2, 4, 16, 32]) {
      expect(variant(bit).bright, `${bit}`).toBe(0);
    }
  });
});

describe("hub props: the breakwater at the foot of the quays", () => {
  it("heaps its blocks from under the water's surface to about the quay's top", () => {
    const geometry = propModel("breakwater");
    const position = geometry?.getAttribute("position");
    expect(position?.count ?? 0).toBeGreaterThan(0);
    let low = Infinity;
    let high = -Infinity;
    let reach = 0;
    for (let i = 0; i < (position?.count ?? 0); i++) {
      const z = position?.getZ(i) ?? 0;
      low = Math.min(low, z);
      high = Math.max(high, z);
      reach = Math.max(
        reach,
        Math.hypot(position?.getX(i) ?? 0, position?.getY(i) ?? 0)
      );
    }
    // (going under the surface: never seen ending on it; its top about a 5 px wall's,
    // the props drawn HUB_PROP_SCALE times bigger)
    expect(low).toBeLessThan(-1.5);
    expect(high * HUB_PROP_SCALE).toBeLessThanOrEqual(5.5);
    expect(high).toBeGreaterThan(2);
    // (within its solid, a little beyond: the blocks' rough edges)
    expect(SOLID_PROPS["breakwater"]).toBe(5);
    expect(reach).toBeLessThan(7);
  });
});

describe("hub props: Frost Peak's run", () => {
  /** A variant's vertices: their reach, top, the lowest within |x| < inner (units) */
  function variant(type: string, bit: number, inner = 0) {
    const geometry = propModel(type);
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const box = { x: 0, y: 0, z: 0, inside: Infinity, count: 0 };
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== bit) {
        continue;
      }
      const x = Math.abs(position?.getX(i) ?? 0);
      const z = position?.getZ(i) ?? 0;
      box.x = Math.max(box.x, x);
      box.y = Math.max(box.y, Math.abs(position?.getY(i) ?? 0));
      box.z = Math.max(box.z, z);
      if (x < inner) {
        box.inside = Math.min(box.inside, z);
      }
      box.count++;
    }
    return box;
  }

  it("draws its tunnels' vault over the road, the kart and its camera under it", () => {
    expect(SLOPED_PROPS["frostvault"]).toBe(32);
    // (between its walls, 40 px either side of the road's centreline: nothing under
    // 20 px, the camera 8 px over the ground)
    const vault = variant("frostvault", 1, 40 / HUB_PROP_SCALE);
    expect(vault.count).toBeGreaterThan(0);
    expect(vault.inside * HUB_PROP_SCALE).toBeGreaterThan(20);
    // (its walls' solids beyond the road, 45 px either side: the road between them
    // free; its rock and snow heaped wider over them)
    const [[cx, , hx]] = SOLID_VARIANTS["frostvault"][1] as readonly SolidBox[];
    expect((Math.abs(cx) - hx) * HUB_PROP_SCALE).toBeGreaterThan(40);
    expect(vault.x).toBeGreaterThan(Math.abs(cx) + hx);
    // (its portal open over the road too)
    const portal = variant("frostvault", 4, 40 / HUB_PROP_SCALE);
    expect(portal.inside * HUB_PROP_SCALE).toBeGreaterThan(20);
  });

  it("draws its finish banner across the road, its posts its only solids", () => {
    const finish = variant("frostrun", 16, 30 / HUB_PROP_SCALE);
    // (its board over the road: the kart and the camera, 8 px up, under it)
    expect(finish.inside * HUB_PROP_SCALE).toBeGreaterThan(16);
    const [[px, , phx]] = SOLID_VARIANTS["frostrun"][16] as readonly SolidBox[];
    expect(finish.x).toBeLessThanOrEqual(Math.abs(px) + phx + 0.5);
    for (const bit of [1, 2, 4, 8]) {
      expect(variant("frostrun", bit).count, `${bit}`).toBeGreaterThan(0);
    }
  });
});

describe("hub props: Dédale Ninja's castle", () => {
  /** A variant's vertices (units, a px each: laid at 100 / 1.5 %): their reach along
   * x and y, top, the lowest within |x| < inner */
  function variant(type: string, bit: number, inner = 0) {
    const geometry = propModel(type);
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const box = { x: 0, y: 0, z: 0, inside: Infinity, count: 0 };
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== bit) {
        continue;
      }
      const x = Math.abs(position?.getX(i) ?? 0);
      const z = position?.getZ(i) ?? 0;
      box.x = Math.max(box.x, x);
      box.y = Math.max(box.y, Math.abs(position?.getY(i) ?? 0));
      box.z = Math.max(box.z, z);
      if (x < inner) {
        box.inside = Math.min(box.inside, z);
      }
      box.count++;
    }
    return box;
  }

  it("draws each piece as a part, one bit each", () => {
    for (const bit of [1, 2, 4, 8, 16, 32, 64, 128, 256]) {
      expect(
        variant("castlewall", bit).count,
        `castlewall ${bit}`
      ).toBeGreaterThan(0);
    }
    for (const bit of [1, 2, 4, 8, 16, 32, 64]) {
      expect(
        variant("castlekeep", bit).count,
        `castlekeep ${bit}`
      ).toBeGreaterThan(0);
    }
    expect(SLOPED_PROPS["castlewall"]).toBe(512);
  });

  it("draws its covered galleries' ceiling over the road, its walls beyond it", () => {
    // (the road 30 px either side of the centreline at least: nothing under 20 px,
    // the camera 8 px over the ground)
    const gallery = variant("castlewall", 8, 30);
    expect(gallery.inside).toBeGreaterThan(20);
    // (its lantern hung from the ceiling, high over the kart)
    const lantern = variant("castlewall", 16, Infinity);
    expect(lantern.inside).toBeGreaterThan(14);
    for (const key of [8, 24]) {
      const walls = SOLID_VARIANTS["castlewall"][key] as readonly SolidBox[];
      for (const [cx, , hx] of walls) {
        expect(Math.abs(cx) - hx).toBeGreaterThan(30);
      }
    }
    // (its portal and gates open over the road too, their posts their solids)
    const portal = variant("castlekeep", 32, 30);
    expect(portal.inside).toBeGreaterThan(20);
    for (const key of [2, 32]) {
      const posts = SOLID_VARIANTS["castlekeep"][key] as readonly SolidBox[];
      expect(posts.length).toBe(2);
      for (const [cx, , hx] of posts) {
        expect(Math.abs(cx) - hx).toBeGreaterThan(30);
      }
    }
  });

  it("stops the kart at the faces, the base's edge and the parapets", () => {
    for (const key of [1, 33, 65, 97, 2, 4, 128]) {
      expect(SOLID_VARIANTS["castlewall"][key], `${key}`).toBeDefined();
    }
    // (a face along a floor's lip: on the bank, nothing to stop on the road)
    expect(SOLID_VARIANTS["castlewall"][256]).toBe(0);
  });

  it("draws the keep tall within its platform, and poorer afar", () => {
    const keep = variant("castlekeep", 1);
    // (over the floors' roofs from the court: ~190 px over the summit)
    expect(keep.z).toBeGreaterThan(160);
    expect(keep.x).toBeLessThan(60);
    expect(keep.y).toBeLessThan(60);
    const far = propModel("castlekeep", true);
    const near = propModel("castlekeep");
    expect(far).not.toBeNull();
    expect(far?.getAttribute("position").count ?? 0).toBeLessThan(
      (near?.getAttribute("position").count ?? 0) / 4
    );
  });
  it("draws the floors' faces over the upper floor, the turrets on their foot", () => {
    // (the wall and its roof standing over the upper floor, 36 up)
    expect(variant("castlewall", 1).z).toBeGreaterThan(NINJA_FACE.rise + 10);
    const turret = variant("castlekeep", 64);
    const [hx, hy] = SOLID_VARIANTS["castlekeep"][64] as readonly [
      number,
      number,
    ];
    expect(turret.z).toBeGreaterThan(50);
    // (its walls within its foot; only its eaves out past it)
    expect(variant("castlekeep", 64, hx).count).toBeGreaterThan(0);
    expect(hx).toBe(hy);
  });

  it("draws a face along a floor's lip with nothing over the upper floor", () => {
    const geometry = propModel("castlewall");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    let back = 0;
    let front = -Infinity;
    let top = 0;
    let foot = Infinity;
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) === 256) {
        back = Math.min(back, position?.getY(i) ?? 0);
        front = Math.max(front, position?.getY(i) ?? 0);
        top = Math.max(top, position?.getZ(i) ?? 0);
        foot = Math.min(foot, position?.getZ(i) ?? 0);
      }
    }
    // (a skirt on the bank between the two rows: off the lower floor, its foot in
    // the bank's slope)
    expect(front).toBeLessThan(0);
    expect(foot).toBeGreaterThan(0);
    expect(foot).toBeLessThan((NINJA_FACE.rise * -front) / NINJA_FACE.back);
    // (its top boarded back to the upper floor's row of points, no further: the
    // road's ribbon inside that row; under a px over the upper floor)
    expect(back).toBe(-NINJA_FACE.back);
    expect(top - NINJA_FACE.rise).toBeLessThan(1);
    expect(top).toBeGreaterThan(NINJA_FACE.rise);
  });

  it("draws its white walls pale even turned from the sun (over 1, under the glow)", () => {
    const geometry = propModel("castlewall");
    const color = geometry?.getAttribute("color");
    let top = 0;
    for (let i = 0; i < (color?.count ?? 0); i++) {
      const r = color?.getX(i) ?? 0;
      if (r < 1.5) {
        top = Math.max(top, r);
      }
    }
    expect(top).toBeGreaterThan(1.1);
    expect(top).toBeLessThan(1.5);
  });
});

describe("hub props: Toit Néon's immense tower at night", () => {
  /** Its body's vertices (near or afar), by motion: lit at night, glowing */
  function body(far: boolean, move: number) {
    const geometry = propModel("roofspire", far);
    const part = geometry?.getAttribute("hubPart");
    const color = geometry?.getAttribute("color");
    const out = { count: 0, lamps: 0, bright: 0 };
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== 1 || part.getZ(i) !== move) {
        continue;
      }
      out.count++;
      const red = color?.getX(i) ?? 0;
      out.lamps += red > LAMP - 0.5 ? 1 : 0;
      out.bright += red > 1.5 && red < LAMP - 0.5 ? 1 : 0;
    }
    return out;
  }

  it("lights its windows at night, its neon glowing, near and afar", () => {
    for (const far of [false, true]) {
      const lit = body(far, 0);
      expect(lit.lamps, `${far}`).toBeGreaterThan(400);
      expect(lit.bright, `${far}`).toBeGreaterThan(100);
    }
  });

  it("blinks the red lights on its corners, near and afar", () => {
    for (const far of [false, true]) {
      const red = body(far, 3);
      expect(red.count, `${far}`).toBeGreaterThan(0);
      expect(red.bright, `${far}`).toBe(red.count);
    }
  });
});

describe("hub props: Neon Harbour's circuit pieces", () => {
  /** Per variant bit of a type: its reach along x, its top, its lowest */
  function extents(type: string) {
    const geometry = propModel(type);
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const out: Record<number, { x: number; z: number; low: number }> = {};
    for (let i = 0; i < (part?.count ?? 0); i++) {
      const bit = part?.getX(i) ?? 0;
      expect(part?.getY(i)).toBe(1);
      const e = (out[bit] ??= { x: 0, z: 0, low: 0 });
      e.x = Math.max(e.x, Math.abs(position?.getX(i) ?? 0));
      e.z = Math.max(e.z, position?.getZ(i) ?? 0);
      e.low = Math.min(e.low, position?.getZ(i) ?? 0);
    }
    return out;
  }
  const bits = (e: Record<number, unknown>) =>
    Object.keys(e)
      .map(Number)
      .sort((a, b) => a - b);

  it("draws its race's containers at their length, the road between their walls", () => {
    const e = extents("harbourtunnel");
    expect(bits(e)).toEqual([1, 2, 4, 8]);
    const walls = SOLID_VARIANTS["harbourtunnel"];
    for (const [bit, length] of [
      [1, 180],
      [2, 160],
      [4, 170],
      [8, 160],
    ]) {
      expect(e[bit].x).toBeLessThanOrEqual(length / 2 + 1);
      expect(e[bit].x).toBeGreaterThan(length / 2 - 1);
      const boxes = walls[bit] as readonly SolidBox[];
      expect(boxes.map((box) => Math.abs(box[1]))).toEqual([68, 68]);
      expect(e[bit].z).toBeGreaterThan(26);
    }
    // (at the map's size: a model unit a map px at scale 100 / 1.5)
    expect(HUB_PROP_SCALE).toBe(1.5);
  });

  it("draws its race's bridge, gantry, booth and anchor in variants", () => {
    const e = extents("harbourkit");
    expect(bits(e)).toEqual([16, 32, 64, 128]);
    // (the bridge's deck at the prop's foot, its arch over it, its piers into the
    // water under it)
    expect(e[16].x).toBeGreaterThan(110);
    expect(e[16].z).toBeGreaterThan(30);
    expect(e[16].low).toBeLessThan(-17);
    // (the gantry's feet on its two points, its sign 30 up)
    expect(e[32].x).toBeGreaterThan(110);
    expect(e[32].z).toBeGreaterThan(28);
    expect(e[128].z).toBeGreaterThan(45);
  });

  it("stays light enough to draw on a phone", () => {
    for (const type of ["harbourkit", "harbourtunnel"]) {
      const count = propModel(type)?.getAttribute("position").count ?? 0;
      expect(count, type).toBeLessThan(30_000);
    }
  });
});

describe("hub props: Neon Harbour's ship, cranes and stacks", () => {
  /** A model's extents: [min, max] on x, y, z */
  function extents(type: string) {
    const position = propModel(type)?.getAttribute("position");
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < (position?.count ?? 0); i++) {
      const p = [
        position?.getX(i) ?? 0,
        position?.getY(i) ?? 0,
        position?.getZ(i) ?? 0,
      ];
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], p[k]);
        hi[k] = Math.max(hi[k], p[k]);
      }
    }
    return { lo, hi };
  }

  it("draws a container ship at a real one's scale, its race's model", () => {
    const { lo, hi } = extents("harbourship");
    // (its hull ~1 560 x 270 at the map's size, far longer than a stack of
    // containers (128), its deck high over the quay, its bridge over 200 up)
    expect(hi[0] - lo[0]).toBeGreaterThan(HARBOUR_SHIP.length - 10);
    expect(hi[0] - lo[0]).toBeLessThan(HARBOUR_SHIP.length + 10);
    expect(hi[1]).toBeLessThanOrEqual(HARBOUR_SHIP.beam + 0.5);
    expect(lo[1]).toBeGreaterThanOrEqual(-HARBOUR_SHIP.beam - 0.5);
    expect(hi[2]).toBeGreaterThan(200);
    expect(HARBOUR_SHIP.length).toBeGreaterThan(10 * HARBOUR_BOX.length);
  });

  it("keeps its cranes' legs on the painted rails, their boom over the ship", () => {
    // (the legs' middles at ±30 across, the race's rails)
    expect(harbourCranePoint([30, 35, 10])[0]).toBe(30);
    expect(harbourCranePoint([-30, -35, 10])[0]).toBe(-30);
    const { lo, hi } = extents("harbourcrane");
    // (its rails no longer than the painted ones)
    expect(hi[1]).toBeLessThanOrEqual(HARBOUR_CRANE.rails + 0.01);
    expect(lo[1]).toBeGreaterThanOrEqual(-HARBOUR_CRANE.rails - 0.01);
    // (its boom out past the ship's far side: the quay's edge ~64 px from the crane's
    // middle, the ship 22 px off it; over its highest containers)
    expect(hi[0]).toBeGreaterThan(64 + 22 + 2 * HARBOUR_SHIP.beam);
    expect(harbourCranePoint([0, 0, 60])[2]).toBeGreaterThan(
      HARBOUR_SHIP.scale * (24 + 4 * 10 + 9.6)
    );
    const legs = SOLID_PROPS["harbourcrane"] as readonly SolidBox[];
    expect(legs.map((leg) => Math.abs(leg[0]))).toEqual([30, 30, 30, 30]);
  });

  it("raises its ship's bridge over its highest containers", () => {
    const { scale, deck, aft } = HARBOUR_SHIP;
    const stacks = scale * (deck + 4 * 10 + 9.6);
    // (the bridge's floor, 40 over the deck in the race's model, a tier over them)
    expect(
      harbourShipPoint([-222 * scale, 0, (deck + 40) * scale])[2]
    ).toBeGreaterThan(stacks + 25);
    // (its hull and its containers as the race's)
    expect(harbourShipPoint([-250 * scale, 40, 10])).toEqual([
      -250 * scale,
      40,
      10,
    ]);
    expect(harbourShipPoint([(aft + 10) * scale, 0, 200])[2]).toBe(200);
  });

  it("hangs a real container from its cranes, over the quay, not over the ship", () => {
    const position = propModel("harbourcrane")?.getAttribute("position");
    const { x, z } = HARBOUR_CRANE.load;
    const boom = harbourCranePoint([0, 0, 60])[2];
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    let overShip = 0;
    for (let i = 0; i < (position?.count ?? 0); i++) {
      const p = [
        position?.getX(i) ?? 0,
        position?.getY(i) ?? 0,
        position?.getZ(i) ?? 0,
      ];
      // (nothing under the boom beyond the quay's edge, ~64 px out)
      if (p[0] > 64 && p[2] > 1 && p[2] < boom - 10) {
        overShip++;
      }
      if (
        Math.abs(p[0] - x) < 30 &&
        Math.abs(p[1]) < HARBOUR_BOX.length / 2 + 1 &&
        p[2] >= z - 0.01 &&
        p[2] <= z + HARBOUR_BOX.height + 0.01
      ) {
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], p[k]);
          hi[k] = Math.max(hi[k], p[k]);
        }
      }
    }
    expect(overShip).toBe(0);
    // (the stacks' size, its long side along the quay; its ribs a hair out)
    expect(hi[1] - lo[1]).toBeCloseTo(HARBOUR_BOX.length, 0);
    expect(hi[0] - lo[0]).toBeCloseTo(HARBOUR_BOX.width + 0.5, 1);
    expect(hi[2] - lo[2]).toBeCloseTo(HARBOUR_BOX.height, 1);
    // (clear of the landside legs, at -30 ± 2.5)
    expect(x + HARBOUR_BOX.width / 2).toBeLessThan(-HARBOUR_CRANE.gauge - 3);
  });

  it("draws its stacks in its race's textures, one atlas, one material", () => {
    const geometry = propModel("harbourbox");
    const uv = geometry?.getAttribute("uv");
    const part = geometry?.getAttribute("hubPart");
    expect(uv?.count).toBe(geometry?.getAttribute("position").count);
    const bits = new Set<number>();
    for (let i = 0; i < (uv?.count ?? 0); i++) {
      bits.add(part?.getX(i) ?? 0);
      for (const v of [uv?.getX(i) ?? -1, uv?.getY(i) ?? -1]) {
        expect(v).toBeGreaterThan(0);
        expect(v).toBeLessThan(1);
      }
    }
    expect([...bits].sort((a, b) => a - b)).toEqual([1, 2, 4, 8]);
    const { lo, hi } = extents("harbourbox");
    expect([hi[0] - lo[0], hi[1] - lo[1], hi[2]]).toEqual([
      HARBOUR_BOX.length,
      HARBOUR_BOX.width,
      HARBOUR_BOX.height,
    ]);
    const materials = new PropMaterials();
    const a = materials.mesh("harbourbox", 4);
    const b = materials.mesh("harbourbox", 4);
    expect(a?.material).toBe(b?.material);
    expect((a?.material as MeshBasicMaterial).map).toBeTruthy();
    materials.dispose();
  });

  it("stays light enough to draw on a phone", () => {
    for (const type of ["harbourship", "harbourcrane", "harbourbox"]) {
      const count = propModel(type)?.getAttribute("position").count ?? 0;
      expect(count, type).toBeLessThan(20_000);
    }
  });
});

describe("hub props: the dragon's skeleton", () => {
  /** A variant's vertices (x, y, z: model units) */
  function vertices(bit: number): [number, number, number][] {
    const geometry = propModel("dragonbone");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const out: [number, number, number][] = [];
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) === bit && position) {
        out.push([position.getX(i), position.getY(i), position.getZ(i)]);
      }
    }
    return out;
  }
  const bits = DRAGON_BONE.bits;

  it("draws its eight pieces as parts, one bit each, leaning with the ground", () => {
    const part = propModel("dragonbone")?.getAttribute("hubPart");
    const seen = new Set<number>();
    for (let i = 0; i < (part?.count ?? 0); i++) {
      seen.add(part?.getX(i) ?? 0);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([
      1, 2, 4, 8, 16, 32, 64, 128,
    ]);
    expect(SLOPED_PROPS["dragonbone"]).toBe(256);
  });

  it("arches its ribs high over the passage, the kart and its camera under them", () => {
    // (at its scale 67 a model unit ~1 px: nothing under 40 px within 52 of its
    // middle, the ribs' feet beyond it)
    const ribs = vertices(bits.rib);
    expect(ribs.length).toBeGreaterThan(0);
    for (const [, y, z] of ribs) {
      if (Math.abs(y) < 52) {
        expect(z).toBeGreaterThan(40);
      }
    }
    const feet = SOLID_VARIANTS["dragonbone"][bits.rib] as readonly SolidBox[];
    for (const [, y, , hy] of feet) {
      expect(Math.abs(y) - hy).toBeGreaterThan(52);
    }
    expect(Math.max(...ribs.map(([, , z]) => z))).toBeGreaterThan(100);
  });

  it("stops the kart at the skull, the ribs' feet and the legs only", () => {
    const solids = SOLID_VARIANTS["dragonbone"];
    for (const bit of [
      bits.spine,
      bits.pelvis,
      bits.tail,
      bits.tailTip,
      bits.wing,
    ]) {
      expect(solids[bit]).toBe(0);
    }
    // (the skull's low parts within its boxes, narrowing to the snout; its horns over
    // the kart behind it)
    const boxes = solids[bits.skull] as readonly SolidBox[];
    for (const [x, y, z] of vertices(bits.skull)) {
      if (z < 10) {
        expect(
          boxes.some(
            ([cx, cy, hx, hy]) =>
              Math.abs(x - cx) <= hx + 1.5 && Math.abs(y - cy) <= hy + 1.5
          ),
          `${x}, ${y}, ${z}`
        ).toBe(true);
      }
    }
    // (the leg's foot on the ground; the kart drives under its thigh and its knee)
    for (const [cx, cy, hx, hy] of solids[bits.leg] as readonly SolidBox[]) {
      expect(cy - hy).toBeGreaterThan(50);
      expect(Math.abs(cx) + hx).toBeLessThan(20);
    }
  });

  it("stays light enough to draw on a phone", () => {
    const count = propModel("dragonbone")?.getAttribute("position").count ?? 0;
    // (~3 600 vertices for its eight pieces)
    expect(count).toBeLessThan(5000);
  });

  it("draws each piece in a mesh of its own, its own vertices only", () => {
    const all = propModel("dragonbone")?.getAttribute("position").count ?? 0;
    let sum = 0;
    for (const bit of Object.values(bits)) {
      const geometry = propModel("dragonbone", false, bit);
      const part = geometry?.getAttribute("hubPart");
      expect(part?.count ?? 0, `${bit}`).toBeGreaterThan(0);
      for (let i = 0; i < (part?.count ?? 0); i++) {
        expect(part?.getX(i)).toBe(bit);
      }
      sum += part?.count ?? 0;
    }
    // (together, the whole skeleton's model once: ~3 600 for its 22 pieces, not
    // 22 × 3 600)
    expect(sum).toBe(all);
    expect(SPLIT_VARIANTS["dragonbone"]).toEqual(Object.values(bits));
  });

  it("puts each piece in its variant's mesh, its slope bits aside", () => {
    const types = ["tree", "dragonbone", "rock"];
    const slots = variantSlots(types, 6);
    const span = SLOPED_PROPS["dragonbone"];
    const piece = { type: 1, hue: bits.wing + span * 4321 };
    expect(variantSlot(slots, piece, "dragonbone", 1)).toBe(6 + 6);
    // (afar, in its poorer model's slot; another type, in its own)
    expect(variantSlot(slots, piece, "dragonbone", 4)).toBe(4);
    expect(variantSlot(slots, { type: 0, hue: 2 }, "tree", 0)).toBe(0);
  });
});

describe("hub props: Skjaldvik, the Viking village", () => {
  /** A variant's vertices (x, y, z: model units) and their red (glowing above 1.5) */
  function vertices(
    type: string,
    bit: number
  ): [number, number, number, number][] {
    const geometry = propModel(type);
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    const out: [number, number, number, number][] = [];
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) === bit && position && color) {
        out.push([
          position.getX(i),
          position.getY(i),
          position.getZ(i),
          color.getX(i),
        ]);
      }
    }
    return out;
  }

  it("draws its buildings and its small pieces as parts, one bit each", () => {
    for (const [type, bits] of [
      ["vikingvillage", VIKING_VILLAGE.bits],
      ["vikingprop", VIKING_PROP.bits],
    ] as const) {
      const part = propModel(type)?.getAttribute("hubPart");
      const seen = new Set<number>();
      for (let i = 0; i < (part?.count ?? 0); i++) {
        seen.add(part?.getX(i) ?? 0);
      }
      expect(
        [...seen].sort((a, b) => a - b),
        type
      ).toEqual(Object.values(bits).sort((a, b) => a - b));
    }
  });

  it("keeps the low parts of its buildings within their solids", () => {
    const { bits } = VIKING_VILLAGE;
    for (const bit of [bits.house, bits.hall]) {
      const [hx, hy] = SOLID_VARIANTS["vikingvillage"][bit] as readonly [
        number,
        number,
      ];
      for (const [x, y, z] of vertices("vikingvillage", bit)) {
        // (under the eaves: the roof and its dragons reach out over the kart)
        if (z < 5) {
          expect(Math.abs(x)).toBeLessThanOrEqual(hx + 0.01);
          expect(Math.abs(y)).toBeLessThanOrEqual(hy + 0.01);
        }
      }
    }
    // (the gate: the kart drives between its two posts; its pier stops nothing)
    for (const [x, , z] of vertices("vikingvillage", bits.gate)) {
      if (z < 12) {
        expect(Math.abs(x)).toBeGreaterThan(9);
      }
    }
    const posts = SOLID_VARIANTS["vikingvillage"][
      bits.gate
    ] as readonly SolidBox[];
    expect(posts.length).toBe(2);
    expect(SOLID_VARIANTS["vikingvillage"][bits.pier]).toBe(0);
  });

  it("floats its drakkar, its keel under the water", () => {
    const ship = vertices("vikingvillage", VIKING_VILLAGE.bits.drakkar);
    expect(Math.min(...ship.map(([, , z]) => z))).toBeLessThan(-2);
    expect(Math.max(...ship.map(([, , z]) => z))).toBeGreaterThan(20);
  });

  it("glows at its fires, not on its runestones (painted, not magic)", () => {
    const bits = VIKING_PROP.bits;
    for (const bit of [bits.campfire, bits.brazier]) {
      expect(vertices("vikingprop", bit).some(([, , , red]) => red > 1.5)).toBe(
        true
      );
    }
    expect(
      vertices("vikingprop", bits.runestone).some(([, , , red]) => red > 1.5)
    ).toBe(false);
  });

  it("stays light enough to draw on a phone", () => {
    // (every piece in each instance: ~9 buildings and ~40 small pieces near; ~9 700
    // and ~2 800 vertices today)
    const village =
      propModel("vikingvillage")?.getAttribute("position").count ?? 0;
    const small = propModel("vikingprop")?.getAttribute("position").count ?? 0;
    expect(village).toBeLessThan(10_000);
    expect(small).toBeLessThan(3200);
  });
});

describe("hub props: Gorge rouage's machinery, stands and paddock", () => {
  function variant(type: string, bit: number) {
    // (a piece drawn in its own mesh: its model's)
    const own = SPLIT_VARIANTS[type]?.includes(bit) ? bit : undefined;
    const geometry = propModel(type, false, own);
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    const turn = geometry?.getAttribute("hubTurn");
    const box = { x: 0, y: 0, z: 0, count: 0, bright: 0, turning: 0 };
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== bit) {
        continue;
      }
      expect(part.getY(i)).toBe(1);
      box.x = Math.max(box.x, Math.abs(position?.getX(i) ?? 0));
      box.y = Math.max(box.y, Math.abs(position?.getY(i) ?? 0));
      box.z = Math.max(box.z, position?.getZ(i) ?? 0);
      box.count++;
      box.bright += (color?.getX(i) ?? 0) > 1.5 ? 1 : 0;
      box.turning += (turn?.getZ(i) ?? 0) === 0 ? 0 : 1;
    }
    return box;
  }

  it("draws the six big pieces in one model, their wheels, blades and gears turning", () => {
    const geometry = propModel("gorgeworks");
    const part = geometry?.getAttribute("hubPart");
    const bits = new Set<number>();
    for (let i = 0; i < (part?.count ?? 0); i++) {
      bits.add(part?.getX(i) ?? 0);
    }
    // (the tower and the airship in their own meshes: LOOSE_VARIANTS)
    expect([...bits].sort((a, b) => a - b)).toEqual([
      1, 2, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096,
    ]);
    // (one draw call for the ~40 of them near: light enough for a phone)
    expect(geometry?.getAttribute("position").count ?? 0).toBeLessThan(8800);
    expect(geometry?.getAttribute("hubTurn")).toBeDefined();
    const { bits: bit, wheel, head, propeller } = GORGE_WORKS;
    // The paddle wheel: turning round its axle; its frames stand still
    const paddles = variant("gorgeworks", bit.wheel);
    expect(paddles.turning).toBeGreaterThan(200);
    expect(paddles.turning).toBeLessThan(paddles.count);
    expect(paddles.x).toBeGreaterThan(wheel.radius);
    expect(paddles.x).toBeLessThanOrEqual(wheel.radius + 2);
    expect(paddles.z).toBeGreaterThan(wheel.z + wheel.radius);
    expect(paddles.z).toBeLessThanOrEqual(wheel.z + wheel.radius + 2);
    // (its head frame: the cap the shortcut's planks lie on, nothing turning)
    const frame = variant("gorgeworks", bit.head);
    expect(frame.z).toBeGreaterThan(head + 12);
    expect(frame.bright).toBeGreaterThan(0);
    expect(frame.turning).toBe(0);
    const blades = variant("gorgeworks", bit.propeller);
    expect(blades.turning).toBeGreaterThan(40);
    expect(blades.z).toBeGreaterThan(propeller.z + propeller.radius - 5);
    const tower = variant("gorgeworks", bit.tower);
    expect(tower.z).toBeGreaterThan(60);
    // (its clock's hands and dials, nothing else)
    expect(tower.turning).toBeGreaterThan(0);
    expect(tower.bright).toBeGreaterThan(0);
    const stand = variant("gorgeworks", bit.stand);
    expect(stand.turning).toBe(0);
    expect(stand.x).toBeLessThanOrEqual(27);
    // The turning parts: on the hub's clock (a turn a divisor of its wrap: no
    // jump) or by the wind (the propeller: over 50)
    const turn = geometry?.getAttribute("hubTurn");
    const speeds = new Set<number>();
    for (let i = 0; i < (turn?.count ?? 0); i++) {
      speeds.add(turn?.getZ(i) ?? 0);
    }
    for (const speed of speeds) {
      if (speed !== 0 && speed < 50) {
        const turns = (3600 * Math.abs(speed)) / (Math.PI * 2);
        expect(turns).toBeCloseTo(Math.round(turns), 2);
      }
    }
    expect([...speeds].some((speed) => speed > 100)).toBe(true);
  });

  it("turns its clock's hands on the island's hour, its four dials lit at night", () => {
    const { clock, bits } = GORGE_WORKS;
    const geometry = propModel("gorgeworks", false, bits.tower);
    const position = geometry?.getAttribute("position");
    const turn = geometry?.getAttribute("hubTurn");
    const hands = new Map<number, number>();
    let dial = 0;
    for (let i = 0; i < (turn?.count ?? 0); i++) {
      const mode = turn?.getZ(i) ?? 0;
      if (mode === NIGHT_LIT) {
        dial++;
        // (on one of its four faces)
        const out = Math.max(
          Math.abs(position?.getX(i) ?? 0),
          Math.abs(position?.getY(i) ?? 0)
        );
        expect(out).toBeGreaterThan(clock.half);
        expect(out).toBeLessThan(clock.half + 0.2);
      }
      if (mode >= HAND) {
        hands.set(mode, Math.max(hands.get(mode) ?? 0, position?.getZ(i) ?? 0));
        // (round the axis across its face at the dial's centre)
        expect(turn?.getX(i)).toBe(0);
        expect(turn?.getY(i)).toBeCloseTo(clock.z, 4);
      }
    }
    expect(dial).toBeGreaterThan(0);
    // (an hour's and a minute's hand on each face, at rest at 12: up, the minutes'
    // longer, both within the dial)
    expect([...hands.keys()].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 8 }, (_, k) => HAND + k)
    );
    for (let face = 0; face < 4; face++) {
      const hour = (hands.get(HAND + face * 2) ?? 0) - clock.z;
      const minute = (hands.get(HAND + face * 2 + 1) ?? 0) - clock.z;
      expect(hour).toBeGreaterThan(3);
      expect(minute).toBeGreaterThan(hour);
      expect(minute).toBeLessThan(clock.radius);
    }
    // (its stack's mouth over its roof, the steam's)
    expect(clock.stack).toBeGreaterThan(clock.top + 9);
  });

  it("flies its airship round its loop in its own mesh, its propellers turning", () => {
    const { bits, airship } = GORGE_WORKS;
    const ship = propModel("gorgeworks", false, bits.airship);
    const part = ship?.getAttribute("hubPart");
    const turn = ship?.getAttribute("hubTurn");
    // (all of it the airship's, ~2 200 vertices)
    for (let i = 0; i < (part?.count ?? 0); i++) {
      expect(part?.getX(i)).toBe(bits.airship);
    }
    expect(part?.count ?? 0).toBeLessThan(2600);
    const modes = new Set<number>();
    for (let i = 0; i < (turn?.count ?? 0); i++) {
      modes.add(turn?.getZ(i) ?? 0);
    }
    // (its three propellers, whole turns in the hub's clock's wrap; its portholes)
    const has = (mode: number) =>
      [...modes].some((m) => Math.abs(m - mode) < 1e-4);
    expect(has(airship.spin)).toBe(true);
    expect(has(-airship.spin)).toBe(true);
    expect(has(NIGHT_LIT)).toBe(true);
    expect((3600 * airship.spin) / (Math.PI * 2)).toBeCloseTo(3600, 6);
    for (const period of [airship.period, airship.sway[1], airship.pitch[1]]) {
      expect(3600 / period).toBe(Math.round(3600 / period));
    }
    // (left out of the other pieces' model; its sphere round its whole loop)
    expect(LOOSE_VARIANTS["gorgeworks"][bits.airship]).not.toBeNull();
    const materials = new PropMaterials();
    const mesh = materials.mesh("gorgeworks", 1, false, bits.airship);
    const sphere = mesh?.geometry.boundingSphere;
    expect(sphere?.center.z).toBe(airship.z);
    expect(sphere?.radius ?? 0).toBeGreaterThan(
      Math.max(airship.a, airship.b) + 37.5
    );
    materials.dispose();
    // (it stops nothing)
    expect(SOLID_VARIANTS["gorgeworks"][bits.airship]).toBe(0);
  });

  it("meshes its three gears: touching on their pitch circles, turning opposite ways", () => {
    const [a, b, c] = GORGE_WORKS.gears;
    for (const [one, two] of [
      [a, b],
      [b, c],
    ]) {
      expect(Math.hypot(two.x - one.x, two.z - one.z)).toBeCloseTo(
        one.r + two.r,
        1
      );
      // (the same speed where they touch, opposite ways; the same pitch)
      expect(one.r / one.turn).toBeCloseTo(-two.r / two.turn, 6);
      expect(one.teeth / one.r).toBeCloseTo(two.teeth / two.r, 6);
    }
  });

  it("keeps each piece within its solid, the wheel under the planks within their width", () => {
    const solids = SOLID_VARIANTS["gorgeworks"];
    const { bits } = GORGE_WORKS;
    expect(solids[bits.wheel]).toEqual([18, 7.6]);
    // (a solid has no height: under the shortcut's planks, 40 px wide, it must not
    // reach past them, or a kart leaving them by their side stops in the air)
    const under = solids[bits.wheel | bits.head] as [number, number];
    expect(under[0] * HUB_PROP_SCALE).toBeLessThanOrEqual(20.5);
    expect(solids[bits.tower]).toBe(9.6);
    const stand = variant("gorgeworks", bits.stand);
    const [wide, deep] = solids[bits.stand] as [number, number];
    expect(stand.x).toBeLessThanOrEqual(wide + 1);
    expect(stand.y).toBeLessThanOrEqual(deep + 0.2);
    expect(SOLID_PROPS["gorgeworks"]).toEqual(solids[bits.stand]);
  });

  it("draws the seven small pieces in one model, the lanterns glowing", () => {
    const geometry = propModel("gorgeprop");
    const part = geometry?.getAttribute("hubPart");
    const bits = new Set<number>();
    for (let i = 0; i < (part?.count ?? 0); i++) {
      bits.add(part?.getX(i) ?? 0);
    }
    expect([...bits].sort((a, b) => a - b)).toEqual([
      1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096,
    ]);
    // (one draw call for the ~65 of them near)
    expect(geometry?.getAttribute("position").count ?? 0).toBeLessThan(4600);
    // (its gauges' needles, its engine's flywheel and crosshead moving)
    expect(geometry?.getAttribute("hubTurn")).toBeDefined();
    const solids = SOLID_VARIANTS["gorgeprop"];
    const pipe = variant("gorgeprop", GORGE_PROP.bits.pipe);
    expect(pipe.x).toBeCloseTo(GORGE_PROP.pipe / 2, 5);
    expect(solids[GORGE_PROP.bits.pipe]).toEqual([GORGE_PROP.pipe / 2, 2.6]);
    expect(pipe.y).toBeLessThanOrEqual(2.7);
    const lantern = variant("gorgeprop", GORGE_PROP.bits.lantern);
    expect(lantern.bright).toBeGreaterThan(20);
    expect(lantern.z).toBeGreaterThan(10);
    const tent = variant("gorgeprop", GORGE_PROP.bits.tent);
    expect(tent.bright).toBeGreaterThan(0);
    // (the tent: its four posts and its workbench stop the kart, not its roof)
    expect((solids[GORGE_PROP.bits.tent] as SolidBox[]).length).toBe(5);
    const riser = variant("gorgeprop", GORGE_PROP.bits.riser);
    expect(riser.z).toBeGreaterThan(30);
    // (a bend's chevron board: over a kart, between its two posts, its solids)
    const board = variant("gorgeprop", GORGE_PROP.bits.chevrons);
    expect(board.count).toBeGreaterThan(40);
    expect(board.count).toBeLessThan(400);
    expect(board.z).toBeGreaterThan(12);
    expect(board.x).toBeLessThanOrEqual(GORGE_PROP.chevrons.half + 1.1);
    expect(board.y).toBeLessThan(1.2);
    expect(board.bright).toBe(0);
    expect(
      (solids[GORGE_PROP.bits.chevrons] as SolidBox[]).map((box) => box[0])
    ).toEqual([-GORGE_PROP.chevrons.half, GORGE_PROP.chevrons.half]);
    expect(SOLID_PROPS["gorgeprop"]).toEqual(solids[GORGE_PROP.bits.pipe]);
  });

  it("draws the machinery with its own material, shared by its meshes", () => {
    const materials = new PropMaterials();
    const works = materials.mesh("gorgeworks", 4);
    const again = materials.mesh("gorgeworks", 4);
    const small = materials.mesh("gorgeprop", 4);
    expect(works?.material).toBe(again?.material);
    // (the small pieces move too: the same material, a draw call each type)
    expect(works?.material).toBe(small?.material);
    expect(works?.geometry.getAttribute("hubHue")).toBeDefined();
    materials.dispose();
  });
});

describe("hub props: Gorge rouage's enriched decor", () => {
  /** The vertices of a type's model shown by `variant` (PART_VERTEX's rule), its
   * parts only */
  function shown(type: string, variant: number): number[] {
    const part = propModel(type)?.getAttribute("hubPart");
    const out: number[] = [];
    for (let i = 0; i < (part?.count ?? 0); i++) {
      const mask = part?.getX(i) ?? 0;
      const want = part?.getY(i) ?? 0;
      const bit = mask > 0 ? Math.floor(variant / mask) % 2 : want;
      if (bit === want && mask > 0) {
        out.push(i);
      }
    }
    return out;
  }

  function extent(type: string, variant: number) {
    const position = propModel(type)?.getAttribute("position");
    const box = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 };
    for (const i of shown(type, variant)) {
      const x = position?.getX(i) ?? 0;
      const y = position?.getY(i) ?? 0;
      const z = position?.getZ(i) ?? 0;
      box.x0 = Math.min(box.x0, x);
      box.x1 = Math.max(box.x1, x);
      box.y0 = Math.min(box.y0, y);
      box.y1 = Math.max(box.y1, y);
      box.z0 = Math.min(box.z0, z);
      box.z1 = Math.max(box.z1, z);
    }
    return box;
  }

  it("meshes the great gear's train: on their pitch circles, the same pitch, opposite ways", () => {
    const [big, pinion, idler] = GORGE_WORKS.train;
    for (const small of [pinion, idler]) {
      expect(Math.hypot(small.x - big.x, small.z - big.z)).toBeCloseTo(
        big.r + small.r,
        1
      );
      expect(big.r / big.turn).toBeCloseTo(-small.r / small.turn, 6);
      expect(big.teeth / big.r).toBeCloseTo(small.teeth / small.r, 6);
    }
  });

  it("moves its parts on the hub's clock with no jump at its wrap", () => {
    for (const type of ["gorgeworks", "gorgeprop"]) {
      const turn = propModel(type)?.getAttribute("hubTurn");
      const modes = new Set<number>();
      for (let i = 0; i < (turn?.count ?? 0); i++) {
        modes.add(turn?.getZ(i) ?? 0);
      }
      for (const mode of modes) {
        // (a clock's hands and dials: by the island's hour, not the hub's clock)
        if (mode === 0 || (mode > 50 && mode < 200) || mode >= NIGHT_LIT) {
          continue;
        }
        // (a turn, a swing or a slide: ω, whole periods in the wrap)
        const w = mode > 200 ? mode - Math.floor(mode / 100) * 100 : mode;
        const periods = (3600 * Math.abs(w)) / (Math.PI * 2);
        // (an offset ω in single precision: a hundredth of a turn at most)
        expect(periods).toBeCloseTo(Math.round(periods), 1);
      }
      // (the beam engine's beam and the gauges' needles swing, its rods and the
      // horizontal engine's crosshead slide)
      expect([...modes].some((mode) => mode > 200 && mode < 300)).toBe(true);
      expect([...modes].some((mode) => mode > 300)).toBe(true);
    }
  });

  it("hangs its gears and pipes over the kart, against the rock, with no solid", () => {
    const { bits } = GORGE_WORKS;
    const solids = SOLID_VARIANTS["gorgeworks"];
    for (const variant of [
      bits.cliff,
      bits.cliff | bits.pinion,
      bits.cliff | bits.idler,
      bits.cliff | bits.pinion | bits.idler,
    ]) {
      expect(solids[variant]).toBe(0);
      const box = extent("gorgeworks", variant);
      // (over a kart at 100 %: 14 px of headroom, drawn 1.5 times)
      expect(box.z0 * HUB_PROP_SCALE).toBeGreaterThan(16);
      expect(box.y1).toBeLessThanOrEqual(3.6);
    }
    expect(SOLID_VARIANTS["gorgeprop"][GORGE_PROP.bits.wallpipe]).toBe(0);
    const pipe = extent("gorgeprop", GORGE_PROP.bits.wallpipe);
    expect(pipe.z0 * HUB_PROP_SCALE).toBeGreaterThan(26);
    expect(pipe.x1).toBeCloseTo(GORGE_PROP.wallpipe.length / 2, 1);
  });

  it("raises the gantry's pipes high over the track, its towers off it within their solids", () => {
    const { under } = GORGE_WORKS.gantry;
    const position = propModel("gorgeworks")?.getAttribute("position");
    let lowest = 1e9;
    let inner = 1e9;
    for (const i of shown("gorgeworks", GORGE_WORKS.bits.gantry)) {
      const x = Math.abs(position?.getX(i) ?? 0);
      const z = position?.getZ(i) ?? 0;
      // (over the road: the track's half, 52 px; its lanterns hang off it)
      if (x * HUB_PROP_SCALE < 56) {
        lowest = Math.min(lowest, z);
      } else if (z < 10) {
        inner = Math.min(inner, x);
      }
    }
    expect(lowest).toBeGreaterThanOrEqual(under - 0.01);
    // (68 px over the road at 100 %; the track's half, 52 px, clear of the towers)
    expect(under * HUB_PROP_SCALE).toBeGreaterThan(60);
    expect(inner * HUB_PROP_SCALE).toBeGreaterThan(52 + 10);
    const towers = SOLID_VARIANTS["gorgeworks"][
      GORGE_WORKS.bits.gantry
    ] as SolidBox[];
    expect(towers.length).toBe(2);
    for (const [x, , hx] of towers) {
      expect(Math.abs(x) - hx).toBeLessThanOrEqual(inner + 0.01);
    }
  });

  it("stops the kart at its pieces on the ground as drawn", () => {
    const works = SOLID_VARIANTS["gorgeworks"];
    const small = SOLID_VARIANTS["gorgeprop"];
    const { bits } = GORGE_WORKS;
    const engine = extent("gorgeworks", bits.engine);
    const [, , ex, ey] = (works[bits.engine] as SolidBox[])[0];
    expect(engine.x1).toBeLessThanOrEqual(ex + 0.5);
    expect(engine.y1 - engine.y0).toBeLessThanOrEqual(2 * ey + 0.5);
    expect(works[bits.stack]).toBeGreaterThanOrEqual(
      extent("gorgeworks", bits.stack).x1 - 0.1
    );
    for (const bit of [GORGE_PROP.bits.boiler, GORGE_PROP.bits.piston]) {
      const box = extent("gorgeprop", bit);
      const [cx, cy, hx, hy] = (small[bit] as SolidBox[])[0];
      expect(box.x0).toBeGreaterThanOrEqual(cx - hx - 0.5);
      expect(box.x1).toBeLessThanOrEqual(cx + hx + 0.5);
      expect(box.y1).toBeLessThanOrEqual(cy + hy + 0.6);
    }
    expect(small[GORGE_PROP.bits.vent]).toBe(2.4);
  });

  it("puffs its steam from its mouths, translucent, in its own material", () => {
    const geometry = propModel("gorgesteam");
    const puff = geometry?.getAttribute("hubPuff");
    expect(puff).toBeDefined();
    const part = geometry?.getAttribute("hubPart");
    const bits = new Set<number>();
    for (let i = 0; i < (part?.count ?? 0); i++) {
      bits.add(part?.getX(i) ?? 0);
      // (every vertex a puff's: its kind + 1 and its phase)
      expect(puff?.getW(i) ?? 0).toBeGreaterThan(0.5);
    }
    // (the hot springs' and Lava Works' in their own meshes, not in the gorge's:
    // LOOSE_VARIANTS)
    const springs: number[] = [
      GORGE_STEAM.bits.pool,
      GORGE_STEAM.bits.terrace,
      GORGE_STEAM.bits.lavastack,
      GORGE_STEAM.bits.lavapair,
      GORGE_STEAM.bits.furnace,
      GORGE_STEAM.bits.sparks,
    ];
    expect([...bits].sort((a, b) => a - b)).toEqual(
      Object.values(GORGE_STEAM.bits)
        .filter((bit) => !springs.includes(bit))
        .sort((a, b) => a - b)
    );
    for (const bit of springs) {
      const own = propModel("gorgesteam", false, bit);
      const count = own?.getAttribute("position").count ?? 0;
      expect(count).toBeGreaterThan(0);
      expect(count).toBeLessThan(600);
      expect(own?.getAttribute("hubPuff")?.getW(0) ?? 0).toBeGreaterThan(0.5);
    }
    // (a stack's plume from its mouth)
    const stack = extent("gorgesteam", GORGE_STEAM.bits.stack);
    expect((stack.z0 + stack.z1) / 2).toBeCloseTo(GORGE_WORKS.stackTop + 1, 0);
    expect(geometry?.getAttribute("position").count ?? 0).toBeLessThan(2400);
    for (const kind of STEAM_KINDS) {
      for (const period of [kind.life, kind.cycle]) {
        if (period > 0) {
          expect(3600 / period).toBeCloseTo(Math.round(3600 / period), 6);
        }
      }
    }
    const materials = new PropMaterials();
    const steam = materials.mesh("gorgesteam", 4);
    const material = steam?.material as MeshBasicMaterial;
    expect(material.transparent).toBe(true);
    expect(material.depthWrite).toBe(false);
    expect(materials.mesh("gorgesteam", 4)?.material).toBe(material);
    expect(SOLID_PROPS["gorgesteam"]).toBeUndefined();
    materials.dispose();
  });
});

describe("hub props: Gorge rouage's places", () => {
  /** A piece's vertices (its bit): their extent, how many glow or light at night */
  function piece(bit: number) {
    const geometry = propModel("gorgehouse");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    const box = { x: 0, y: 0, z: 0, count: 0, bright: 0, lit: 0 };
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== bit) {
        continue;
      }
      box.x = Math.max(box.x, Math.abs(position?.getX(i) ?? 0));
      box.y = Math.max(box.y, Math.abs(position?.getY(i) ?? 0));
      box.z = Math.max(box.z, position?.getZ(i) ?? 0);
      box.count++;
      const red = color?.getX(i) ?? 0;
      box.bright += red > 1.5 && red < LAMP - 0.5 ? 1 : 0;
      box.lit += red > LAMP - 0.5 ? 1 : 0;
    }
    return box;
  }

  it("draws the eleven pieces in one light model, each with its solid", () => {
    const geometry = propModel("gorgehouse");
    expect(geometry).toBeTruthy();
    // (one draw call for the ~50 pieces)
    expect(geometry?.getAttribute("position").count ?? 0).toBeLessThan(6000);
    const solids = SOLID_VARIANTS["gorgehouse"];
    for (const bit of Object.values(GORGE_HOUSE.bits)) {
      expect(piece(bit).count, String(bit)).toBeGreaterThan(0);
      expect(solids[bit], String(bit)).toBeDefined();
    }
    // (a tower-house: tall, within its footprint)
    const tower = piece(GORGE_HOUSE.bits.tower);
    expect(tower.z).toBeGreaterThan(GORGE_HOUSE.tower.roof);
    expect(tower.x).toBeLessThanOrEqual(8.7);
    // (the foundry within its hall's box)
    const foundry = piece(GORGE_HOUSE.bits.foundry);
    const [hx, hy] = SOLID_PROPS["gorgehouse"] as [number, number];
    expect(foundry.x).toBeLessThanOrEqual(hx + 0.6);
    expect(foundry.y).toBeLessThanOrEqual(hy + 0.6);
  });

  it("glows its lanterns, lights its houses' windows at night", () => {
    expect(piece(GORGE_HOUSE.bits.lantern).bright).toBeGreaterThan(0);
    expect(piece(GORGE_HOUSE.bits.tower).lit).toBeGreaterThan(50);
    expect(piece(GORGE_HOUSE.bits.cottage).lit).toBeGreaterThan(10);
    expect(piece(GORGE_HOUSE.bits.foundry).lit).toBe(0);
  });
});

describe("hub props: Gorge rouage's copper mine", () => {
  /** A piece's vertices (its bit): their extent, how many glow, over the lane */
  function piece(bit: number) {
    const geometry = propModel("gorgemine");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    const box = {
      x: 0,
      y: 0,
      z: 0,
      count: 0,
      bright: 0,
      inLane: 0,
      points: [] as [number, number, number][],
    };
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== bit) {
        continue;
      }
      const x = position?.getX(i) ?? 0;
      const z = position?.getZ(i) ?? 0;
      box.x = Math.max(box.x, Math.abs(x));
      box.y = Math.max(box.y, Math.abs(position?.getY(i) ?? 0));
      box.z = Math.max(box.z, z);
      box.count++;
      box.points.push([x, position?.getY(i) ?? 0, z]);
      box.bright += (color?.getX(i) ?? 0) > 1.5 ? 1 : 0;
      // (over a gallery's lane (gorge_mine.py LANE: 26 px, 17.3 units, a kart 4 px
      // more) up to a kart's camera (14 units, 21 px): nothing but the floor and its
      // rails; the timber sets' braces and caps over it)
      box.inLane += Math.abs(x) < 19 && z > 1.2 && z < 14 ? 1 : 0;
    }
    return box;
  }

  it("draws its pieces in one light model", () => {
    const geometry = propModel("gorgemine");
    expect(geometry).toBeTruthy();
    // (the whole model runs for each of its ~20 pieces)
    expect(geometry?.getAttribute("position").count ?? 0).toBeLessThan(12_500);
    for (const bit of Object.values(GORGE_MINE.bits)) {
      if (bit !== GORGE_MINE.bits.outside) {
        expect(piece(bit).count, String(bit)).toBeGreaterThan(0);
      }
    }
  });

  it("keeps the galleries' lanes clear, within their walls", () => {
    const { bits, wall, room } = GORGE_MINE;
    for (const bit of [
      bits.seg,
      bits.lamp,
      bits.veinLeft,
      bits.veinRight,
      bits.junction,
      bits.arrowFront,
      bits.arrowBack,
      bits.mouth,
    ]) {
      expect(piece(bit).inLane, String(bit)).toBe(0);
    }
    // (the floor a little under the walls)
    expect(piece(bits.seg).x).toBeLessThanOrEqual(wall + 0.5);
    expect(piece(bits.junction).x).toBeLessThanOrEqual(wall + 0.5);
    expect(piece(bits.room).x).toBeLessThanOrEqual(room.wall + 0.1);
    // (the shaft's ray of daylight is light only: in the lane, no wall)
    expect(piece(bits.shaft).z).toBeGreaterThan(GORGE_MINE.roof + 20);
  });

  it("closes its shells up to their openings (GORGE_MINE.ports): no slit at a joint", () => {
    const { wall, roof } = GORGE_MINE;
    for (const [bit, x, y, nx, ny] of GORGE_MINE.ports) {
      const { points } = piece(bit);
      // (the opening's four corners: its walls' edges there, on the floor, under the
      // roof)
      for (const side of [-1, 1]) {
        for (const z of [0, roof]) {
          const cx = x - ny * side * wall;
          const cy = y + nx * side * wall;
          const near = points.some(
            ([px, py, pz]) =>
              Math.abs(px - cx) < 0.05 &&
              Math.abs(py - cy) < 0.05 &&
              Math.abs(pz - z) < 0.05
          );
          expect(near, `${bit} ${cx} ${cy} ${z}`).toBe(true);
        }
      }
    }
  });

  it("curves its switches' rails end to end into the branch", () => {
    const { bits, wall, points } = GORGE_MINE;
    const rails = piece(bits.junction).points.filter(
      ([, , z]) => Math.abs(z - 1) < 0.01
    );
    // (each rail's head: its pieces' corners, two per joint between them)
    expect(rails.length).toBeGreaterThanOrEqual(2 * points * 4);
    // (from the trunk's rails at y = wall to the branch's at x = -wall)
    for (const [ex, ey] of [
      [-3, wall],
      [3, wall],
      [-wall, 3],
      [-wall, -3],
    ]) {
      expect(
        rails.some(([x, y]) => Math.hypot(x - ex, y - ey) < 0.35),
        `${ex} ${ey}`
      ).toBe(true);
    }
    // (on the quarter circles round (-wall, wall), 3 either side of the track's)
    for (const [x, y] of rails) {
      const r = Math.hypot(x + wall, y - wall);
      expect(
        Math.min(Math.abs(r - wall + 3), Math.abs(r - wall - 3))
      ).toBeLessThan(0.31);
    }
  });

  it("lays ground in front of its mouth, over the portal's strip", () => {
    const { bits, apron } = GORGE_MINE;
    const ground = piece(bits.mouth).points.filter(
      ([, y, z]) => y > 0 && z < 0.5
    );
    expect(
      Math.max(...ground.map(([x]) => Math.abs(x)))
    ).toBeGreaterThanOrEqual(apron[0]);
    // (gorge_mine.py STRIP: 12 px out of the face, 1.5 px a unit)
    expect(Math.max(...ground.map(([, y]) => y)) * 1.5).toBeGreaterThan(12);
  });

  it("glows its lanterns only: their light is real, its ore dull", () => {
    const { bits } = GORGE_MINE;
    for (const bit of [bits.lamp, bits.junction, bits.mouth, bits.room]) {
      expect(piece(bit).bright, String(bit)).toBeGreaterThan(0);
    }
    // (no pool of light painted on the floor: nothing glowing low)
    const geometry = propModel("gorgemine");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    let pools = 0;
    for (let i = 0; i < (position?.count ?? 0); i++) {
      pools +=
        (color?.getX(i) ?? 0) > 1.5 && (position?.getZ(i) ?? 0) < 1 ? 1 : 0;
    }
    expect(pools).toBe(0);
    for (const bit of [
      bits.veinLeft,
      bits.veinRight,
      bits.roomVeins,
      bits.ore,
      bits.shaft,
      bits.heapLeft,
      bits.caveIn,
    ]) {
      expect(piece(bit).bright, String(bit)).toBe(0);
    }
  });

  it("hangs its real lights on its glowing lanterns", () => {
    const geometry = propModel("gorgemine");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    for (const [bit, x, y, z] of GORGE_MINE.lanterns) {
      let near = 0;
      for (let i = 0; i < (part?.count ?? 0); i++) {
        if (
          part?.getX(i) === bit &&
          (color?.getX(i) ?? 0) > 1.5 &&
          Math.hypot(
            (position?.getX(i) ?? 0) - x,
            (position?.getY(i) ?? 0) - y,
            (position?.getZ(i) ?? 0) - z - 1
          ) < 2
        ) {
          near++;
        }
      }
      expect(near, `${bit} ${x} ${y}`).toBeGreaterThan(0);
    }
  });

  it("keeps its ore small, set in the walls", () => {
    const { bits, wall } = GORGE_MINE;
    for (const bit of [bits.veinLeft, bits.veinRight]) {
      const ore = piece(bit);
      expect(ore.count, String(bit)).toBeGreaterThan(0);
      // (out of the wall by 3 units (4.5 px) at most)
      expect(
        Math.min(...ore.points.map((p) => Math.abs(p[0])))
      ).toBeGreaterThan(wall - 3);
    }
  });

  it("puts its rubble's high parts off the lanes (GORGE_MINE.rubble)", () => {
    for (const bit of new Set(GORGE_MINE.rubble.map(([b]) => b))) {
      const capsules = GORGE_MINE.rubble.filter(([b]) => b === bit);
      const rubble = piece(bit);
      expect(rubble.count, String(bit)).toBeGreaterThan(0);
      // (over 2 px (1.33 units), up to the kart's camera: within its capsules)
      const out = rubble.points.filter(([x, y, z]) => {
        if (z <= 1.34 || z >= 14) {
          return false;
        }
        return !capsules.some(([, x0, y0, x1, y1, r]) => {
          const dx = x1 - x0;
          const dy = y1 - y0;
          const t =
            dx || dy
              ? Math.min(
                  1,
                  Math.max(
                    0,
                    ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)
                  )
                )
              : 0;
          return Math.hypot(x - x0 - t * dx, y - y0 - t * dy) <= r;
        });
      });
      expect(out.length, `${bit}: ${JSON.stringify(out.slice(0, 3))}`).toBe(0);
    }
  });

  it("draws its wagons at the kart's scale (~7.5 px high), on the rails' gauge", () => {
    const { bits, cart } = GORGE_MINE;
    // (model units, 1.5 px: the rim ~7.7 px, its load ~9 px at most)
    expect(piece(bits.cart).z).toBeLessThanOrEqual(cart.rim + 0.01);
    expect(piece(bits.cart).z * 1.5).toBeLessThan(8);
    expect(piece(bits.ore).z * 1.5).toBeLessThan(9.5);
  });

  it("stops the kart at the wagon outside only", () => {
    const { cart, ore, outside } = GORGE_MINE.bits;
    const solids = SOLID_VARIANTS["gorgemine"];
    expect(Object.keys(solids)).toEqual([String(cart | ore | outside)]);
    // (its tub and rim, a little more)
    const [sx, sy] = solids[cart | ore | outside] as [number, number];
    expect(sx).toBeCloseTo((GORGE_MINE.cart.tub[0] + 0.4) / 2 + 0.2, 1);
    expect(sy).toBeCloseTo((GORGE_MINE.cart.tub[1] + 0.4) / 2 + 0.3, 1);
    expect(SOLID_PROPS["gorgemine"]).toBeUndefined();
  });

  it("moves its life on the hub's clock, out of the kart's way (GORGE_MINE.life)", () => {
    const { bits, life, wall, roof, shaft } = GORGE_MINE;
    const geometry = propModel("gorgemine");
    const part = geometry?.getAttribute("hubPart");
    const mine = geometry?.getAttribute("hubMine");
    const position = geometry?.getAttribute("position");
    expect(mine).toBeTruthy();
    /** A bit's vertices: [x, y, z, motion] */
    const of = (bit: number) => {
      const out: [number, number, number, number][] = [];
      for (let i = 0; i < (part?.count ?? 0); i++) {
        if (part?.getX(i) === bit) {
          out.push([
            position?.getX(i) ?? 0,
            position?.getY(i) ?? 0,
            position?.getZ(i) ?? 0,
            mine?.getX(i) ?? 0,
          ]);
        }
      }
      return out;
    };
    // (the rolling wagon: all of it moving, its wheels turning (2); within its
    // siding's run in the room: its piece the run's middle)
    const wagon = of(bits.rolling);
    expect(wagon.length).toBeGreaterThan(100);
    expect(wagon.every(([, , , m]) => m === 1 || m === 2)).toBe(true);
    expect(wagon.filter(([, , , m]) => m === 2).length).toBeGreaterThan(40);
    const reach = Math.max(...wagon.map(([, y]) => Math.abs(y)));
    expect(reach + life.wagon.travel).toBeLessThan(GORGE_MINE.room.half);
    // (the lift: its cage over a kart's camera (14 units) at its lowest, within the
    // shaft's hole (off its ladder); the cable's foot moving, its head still; the
    // pulley turning)
    const lift = of(bits.lift);
    const cage = lift.filter(([, , , m]) => m === 3);
    expect(Math.min(...cage.map(([, , z]) => z))).toBeGreaterThanOrEqual(15.9);
    expect(Math.min(...cage.map(([x]) => x))).toBeGreaterThan(-shaft.hole);
    expect(Math.max(...cage.map(([x]) => x))).toBeLessThan(shaft.hole - 1.2);
    expect(Math.max(...cage.map(([, y]) => Math.abs(y)))).toBeLessThan(
      shaft.hole
    );
    expect(Math.max(...cage.map(([, , z]) => z)) + life.lift.rise).toBeLessThan(
      life.lift.pulley[1] - life.lift.r
    );
    expect(lift.filter(([, , , m]) => m === 4).length).toBeGreaterThan(20);
    const cable = lift.filter(([, , , m]) => m === 5);
    expect(cable.length).toBeGreaterThan(0);
    expect(Math.max(...cable.map(([, , z]) => z))).toBeLessThan(roof + 10);
    // (the drips: drops under the roof, ripples and puddles on the floor, off the
    // rails' sleepers (4.4 out) and the walls' foot)
    const drips = of(bits.drips);
    const drops = drips.filter(([, , , m]) => m === 6);
    expect(drops.length).toBe(life.drips.length * 24);
    expect(Math.min(...drops.map(([, , z]) => z))).toBeGreaterThan(roof - 2);
    expect(Math.max(...drops.map(([, , z]) => z))).toBeLessThan(roof);
    const floor = drips.filter(([, , , m]) => m === 7 || m === 8);
    expect(Math.min(...floor.map(([x]) => Math.abs(x)))).toBeGreaterThan(4.6);
    expect(Math.max(...floor.map(([x]) => Math.abs(x)))).toBeLessThan(wall - 8);
    expect(Math.max(...floor.map(([, , z]) => z))).toBeLessThan(0.3);
  });

  it("runs its lift's cage clear of its shaft, its beams and its cable (all its course)", () => {
    // The shaft's piece as the island lays it (gorge_mine.py: SHAFT | END | HEAP_L |
    // LIFT): every face standing still (not the cage, its cable's foot, the pulley)
    // must stay out of the box the cage sweeps from its lowest to its highest (its
    // floor, posts, chains and hook), 0.15 units round it (no beam, rung, wall or
    // cable through it, anywhere on its run)
    const { bits, life } = GORGE_MINE;
    const variant = bits.shaft | bits.end | bits.heapLeft | bits.lift;
    const geometry = propModel("gorgemine");
    const part = geometry?.getAttribute("hubPart");
    const mine = geometry?.getAttribute("hubMine");
    const position = geometry?.getAttribute("position");
    const { low, rise, cage, middle } = life.lift;
    const margin = 0.15;
    const lo = [
      middle[0] - cage[0] / 2 - margin,
      middle[1] - cage[1] / 2 - margin,
      low - margin,
    ];
    const hi = [
      middle[0] + cage[0] / 2 + margin,
      middle[1] + cage[1] / 2 + margin,
      low + cage[2] + 1.6 + 0.35 + rise + margin,
    ];
    let moving = 0;
    const through: string[] = [];
    for (let i = 0; i + 2 < (position?.count ?? 0); i += 3) {
      const bit = part?.getX(i) ?? 0;
      if (bit !== 0 && (variant & bit) === 0) {
        continue;
      }
      if ((mine?.getX(i) ?? 0) !== 0) {
        moving++;
        continue;
      }
      let poly: number[][] = [i, i + 1, i + 2].map((j) => [
        position?.getX(j) ?? 0,
        position?.getY(j) ?? 0,
        position?.getZ(j) ?? 0,
      ]);
      // (the triangle clipped by the box's six planes: anything left is in it)
      for (let axis = 0; axis < 3 && poly.length > 0; axis++) {
        for (const [bound, sign] of [
          [lo[axis], 1],
          [hi[axis], -1],
        ]) {
          const inside = (p: number[]) => sign * (p[axis] - bound) > 0;
          const out: number[][] = [];
          poly.forEach((p, k) => {
            const q = poly[(k + 1) % poly.length];
            if (inside(p)) {
              out.push(p);
            }
            if (inside(p) !== inside(q)) {
              const t = (bound - p[axis]) / (q[axis] - p[axis]);
              out.push(p.map((v, a) => v + (q[a] - v) * t));
            }
          });
          poly = out;
        }
      }
      if (poly.length >= 3) {
        through.push(
          `${bit} ${JSON.stringify(poly[0].map((v) => +v.toFixed(2)))}`
        );
      }
    }
    expect(moving).toBeGreaterThan(100);
    expect(through.length, through.slice(0, 6).join("\n")).toBe(0);
  });

  it("keeps gorge_mine.py's life bits (ROLLING, LIFT, DRIPS) as its own", async () => {
    const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
      readFileSync(path: string, encoding: string): string;
    };
    const source = fs.readFileSync("tools/hub/gorge_mine.py", "utf8");
    expect(source).toContain(
      "ROOM_RUBBLE, CAVE_IN, ROLLING, LIFT, DRIPS = (1 << k"
    );
    const { caveIn, rolling, lift, drips } = GORGE_MINE.bits;
    expect([rolling, lift, drips]).toEqual([
      caveIn * 2,
      caveIn * 4,
      caveIn * 8,
    ]);
    // (a variant's number exact in the shaders' floats)
    expect(
      Object.values(GORGE_MINE.bits).reduce((a, b) => a + b, 0)
    ).toBeLessThan(2 ** 24);
  });
  it("lines its mouth as gorge_mine.py checks it against the relief (LINING)", async () => {
    const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
      readFileSync(path: string, encoding: string): string;
    };
    const source = fs.readFileSync("tools/hub/gorge_mine.py", "utf8");
    const { side, top, cheek, out, low, lid } = GORGE_MINE.lining;
    expect(source).toContain(
      `LINING = dict(side=${side.toFixed(1)}, top=${top.toFixed(1)}, ` +
        `cheek=(${cheek[0]}, ${cheek[1].toFixed(1)}), out=${out}, ` +
        `low=${low.toFixed(1)}, lid=${lid.toFixed(1)})`
    );
    expect(source).toContain(
      `APRON = (${GORGE_MINE.apron[0].toFixed(1)}, ${GORGE_MINE.apron[1].toFixed(1)})`
    );
    // (the cheeks and the lid drawn: rock out to the cheeks' outer side in front of
    // the face, up to the lid behind it)
    const mouth = propModel("gorgemine");
    const position = mouth?.getAttribute("position");
    const part = mouth?.getAttribute("hubPart");
    let cheeks = 0;
    let lidPoints = 0;
    for (let i = 0; i < (position?.count ?? 0); i++) {
      if (part?.getX(i) !== GORGE_MINE.bits.mouth) {
        continue;
      }
      const x = Math.abs(position?.getX(i) ?? 0);
      const y = position?.getY(i) ?? 0;
      const z = position?.getZ(i) ?? 0;
      cheeks +=
        Math.abs(x - cheek[1]) < 0.01 && Math.abs(y - out) < 0.01 ? 1 : 0;
      lidPoints += Math.abs(y + lid) < 0.01 && Math.abs(z - top) < 0.01 ? 1 : 0;
    }
    expect(cheeks).toBeGreaterThanOrEqual(4);
    expect(lidPoints).toBeGreaterThanOrEqual(2);
  });

  it("never lays two faces flush over each other, posed as on the island (no flicker)", async () => {
    // The mine's pieces as the island lays them (its exported regions), each drawing
    // the parts of its variant, turned and scaled as PropPlacer does (map px): no two
    // faces nearly in one plane (MINE_FLUSH) and over each other (more than
    // MINE_OVERLAP px²), where the depth buffer cannot tell which is in front (the
    // beams' tops against the roofs, a floor over another, a rail on a rail)
    const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
      readFileSync(path: string, encoding: string): string;
      readdirSync(path: string): string[];
    };
    const dir = "src/assets/hub/island1";
    const info = JSON.parse(fs.readFileSync(`${dir}/island.json`, "utf8")) as {
      propTypes: string[];
    };
    const kind = info.propTypes.indexOf("gorgemine");
    const pieces: number[][] = [];
    for (const name of fs.readdirSync(dir)) {
      if (name.endsWith(".props.json")) {
        const props = JSON.parse(
          fs.readFileSync(`${dir}/${name}`, "utf8")
        ) as number[][];
        pieces.push(...props.filter((p) => p[0] === kind));
      }
    }
    expect(pieces.length).toBeGreaterThanOrEqual(20);
    const geometry = propModel("gorgemine");
    const position = geometry?.getAttribute("position");
    const part = geometry?.getAttribute("hubPart");
    const tris = mineFlushTriangles(pieces, position, part);
    const flush = flushPairs(tris);
    expect(
      flush.length,
      flush
        .slice(0, 6)
        .map((f) => JSON.stringify(f))
        .join("\n")
    ).toBe(0);
  }, 30_000);
});

/** px: two faces nearer than this to one plane are flush; px²: over each other */
const MINE_FLUSH = 0.15;
const MINE_OVERLAP = 0.02;

interface FlushTriangle {
  p: [Vector3, Vector3, Vector3];
  n: Vector3;
  d: number;
  piece: number;
  bit: number;
}

/** The mine's pieces' triangles, posed (map px, the scene's y up) */
function mineFlushTriangles(
  pieces: number[][],
  position:
    | {
        count: number;
        getX(i: number): number;
        getY(i: number): number;
        getZ(i: number): number;
      }
    | undefined,
  part: { getX(i: number): number } | undefined
): FlushTriangle[] {
  const out: FlushTriangle[] = [];
  if (!position || !part) {
    return out;
  }
  pieces.forEach((p, k) => {
    const variant = p[5] ?? 0;
    const turn = (p[4] * Math.PI) / 180;
    const scale = (1.5 * p[3]) / 100;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const at = (i: number) => {
      const x = position.getX(i);
      const y = position.getY(i);
      return new Vector3(
        p[1] + scale * (x * c - y * s),
        -p[2] + scale * (x * s + y * c),
        scale * position.getZ(i)
      );
    };
    for (let i = 0; i + 2 < position.count; i += 3) {
      const bit = part.getX(i);
      if (bit !== 0 && (variant & bit) === 0) {
        continue;
      }
      const tri: [Vector3, Vector3, Vector3] = [at(i), at(i + 1), at(i + 2)];
      const n = new Vector3()
        .subVectors(tri[1], tri[0])
        .cross(new Vector3().subVectors(tri[2], tri[0]));
      // (a degenerate one: nothing drawn)
      if (n.length() < 1e-4) {
        continue;
      }
      n.normalize();
      // (one way for both sides: its largest part positive)
      const big = [n.x, n.y, n.z].reduce(
        (a, b) => (Math.abs(b) > Math.abs(a) ? b : a),
        0
      );
      if (big < 0) {
        n.negate();
      }
      out.push({ p: tri, n, d: n.dot(tri[0]), piece: k, bit });
    }
  });
  return out;
}

/** The pairs of triangles flush (MINE_FLUSH) and over each other (MINE_OVERLAP) */
function flushPairs(tris: FlushTriangle[]) {
  const groups = new Map<string, FlushTriangle[]>();
  const key = (n: Vector3) =>
    `${Math.round(n.x * 20)},${Math.round(n.y * 20)},${Math.round(n.z * 20)}`;
  for (const t of tris) {
    const k = key(t.n);
    const list = groups.get(k) ?? [];
    list.push(t);
    groups.set(k, list);
  }
  const out: {
    a: [number, number];
    b: [number, number];
    at: number[];
    gap: number;
    area: number;
  }[] = [];
  const seen = new Set<string>();
  for (const [k, list] of groups) {
    const [kx, ky, kz] = k.split(",").map(Number);
    // (the neighbouring directions too: nearly parallel faces across a bin's edge)
    const others: FlushTriangle[] = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const near = groups.get(`${kx + dx},${ky + dy},${kz + dz}`);
          if (near && `${kx + dx},${ky + dy},${kz + dz}` >= k) {
            others.push(...near);
          }
        }
      }
    }
    for (const a of list) {
      for (const b of others) {
        if (a === b || Math.abs(a.n.dot(b.n)) < 0.9994) {
          continue;
        }
        const gap = Math.max(
          ...b.p.map((q) => Math.abs(a.n.dot(q) - a.d)),
          ...a.p.map((q) => Math.abs(b.n.dot(q) - b.d))
        );
        if (gap > MINE_FLUSH) {
          continue;
        }
        const area = overlapArea(a, b);
        if (area <= MINE_OVERLAP) {
          continue;
        }
        const id = [tris.indexOf(a), tris.indexOf(b)].sort().join(" ");
        if (seen.has(id)) {
          continue;
        }
        seen.add(id);
        out.push({
          a: [a.piece, a.bit],
          b: [b.piece, b.bit],
          at: a.p[0].toArray().map((v) => Math.round(v * 10) / 10),
          gap: Math.round(gap * 1000) / 1000,
          area: Math.round(area * 100) / 100,
        });
      }
    }
  }
  return out;
}

/** px²: the area two nearly coplanar triangles share, seen along the first's normal */
function overlapArea(a: FlushTriangle, b: FlushTriangle): number {
  const u = new Vector3().subVectors(a.p[1], a.p[0]).normalize();
  const v = new Vector3().crossVectors(a.n, u);
  const flat = (q: Vector3): [number, number] => [
    u.dot(q) - u.dot(a.p[0]),
    v.dot(q) - v.dot(a.p[0]),
  ];
  let poly = b.p.map(flat);
  const clip = a.p.map(flat);
  // (the first one counter-clockwise)
  const cross = (o: number[], p: number[], q: number[]) =>
    (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  if (cross(clip[0], clip[1], clip[2]) < 0) {
    clip.reverse();
  }
  for (let e = 0; e < 3 && poly.length > 0; e++) {
    const c0 = clip[e];
    const c1 = clip[(e + 1) % 3];
    const next: [number, number][] = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      const sp = cross(c0, c1, p);
      const sq = cross(c0, c1, q);
      if (sp >= 0) {
        next.push(p);
      }
      if (sp >= 0 !== sq >= 0) {
        const t = sp / (sp - sq);
        next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    poly = next;
  }
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    area += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(area) / 2;
}

describe("hub props: the south-west's Mars base", () => {
  /** A piece's vertices (its bit): their extent, how many glow, light at night */
  function piece(bit: number) {
    const geometry = propModel("marsbase");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    const color = geometry?.getAttribute("color");
    const box = { x: 0, y0: 0, y1: 0, z: 0, count: 0, bright: 0, lit: 0 };
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== bit) {
        continue;
      }
      box.x = Math.max(box.x, Math.abs(position?.getX(i) ?? 0));
      box.y0 = Math.min(box.y0, position?.getY(i) ?? 0);
      box.y1 = Math.max(box.y1, position?.getY(i) ?? 0);
      box.z = Math.max(box.z, position?.getZ(i) ?? 0);
      box.count++;
      const red = color?.getX(i) ?? 0;
      box.bright += red > 1.5 && red < LAMP - 0.5 ? 1 : 0;
      box.lit += red > LAMP - 0.5 ? 1 : 0;
    }
    return box;
  }

  it("draws the fourteen pieces in one light model, each with its solid", () => {
    const geometry = propModel("marsbase");
    expect(geometry).toBeTruthy();
    // (the radio tower's lattice the most of it)
    expect(geometry?.getAttribute("position").count ?? 0).toBeLessThan(14_000);
    const solids = SOLID_VARIANTS["marsbase"];
    for (const bit of Object.values(MARS_BASE.bits)) {
      expect(piece(bit).count, String(bit)).toBeGreaterThan(0);
      expect(solids[bit], String(bit)).toBeDefined();
    }
    // (a dome within its round wall and its airlock; the pad a floor, no solid)
    const dome = piece(MARS_BASE.bits.dome);
    expect(dome.x).toBeLessThanOrEqual(MARS_BASE.dome.radius + 0.5);
    expect(dome.y1).toBeLessThanOrEqual(18);
    expect(solids[MARS_BASE.bits.pad]).toBe(0);
    expect(FLOOR_PROPS["marsbase"][MARS_BASE.bits.pad]).toBeGreaterThan(0);
    expect(piece(MARS_BASE.bits.pad).z).toBeLessThan(1.5);
    // (the tall ones: the dish over its tower, the rocket)
    expect(piece(MARS_BASE.bits.dish).z).toBeGreaterThan(45);
    expect(piece(MARS_BASE.bits.rocket).z).toBeGreaterThan(
      MARS_BASE.rocket.top
    );
    // (the command dome twice a dome's height, within its wall and its airlock;
    // the radio tower over everything, its beacon on top)
    const hub = piece(MARS_BASE.bits.hub);
    expect(hub.z).toBeGreaterThan(MARS_BASE.dome.height * 2);
    expect(hub.x).toBeLessThanOrEqual(MARS_BASE.hub.radius + 0.7);
    expect(hub.y1).toBeLessThanOrEqual(29.5);
    expect(piece(MARS_BASE.bits.tower).z).toBeGreaterThan(
      MARS_BASE.tower.top + 6
    );
    expect(piece(MARS_BASE.bits.tower).lit).toBeGreaterThan(0);
    expect(piece(MARS_BASE.bits.hub).lit).toBeGreaterThan(0);
  });

  it("lights its windows at night, glows its lights and the meteorite", () => {
    expect(piece(MARS_BASE.bits.dome).lit).toBeGreaterThan(20);
    expect(piece(MARS_BASE.bits.greenhouse).lit).toBeGreaterThan(50);
    expect(piece(MARS_BASE.bits.meteor).bright).toBeGreaterThan(10);
    expect(piece(MARS_BASE.bits.mast).bright).toBeGreaterThan(0);
    expect(
      piece(MARS_BASE.bits.rover).lit + piece(MARS_BASE.bits.rover).bright
    ).toBe(0);
  });
});

describe("hub props: the open lands' places", () => {
  it("blinks the volcano observatory's mast's beacon at night, on its top", () => {
    const geometry = propModel("opensite");
    const part = geometry?.getAttribute("hubPart");
    const position = geometry?.getAttribute("position");
    let mast = 0;
    let beacon = 0;
    let top = 0;
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== OPEN_SITE.bits.mast) {
        continue;
      }
      if (part.getZ(i) === 3) {
        beacon++;
        expect(position?.getZ(i) ?? 0).toBeGreaterThan(29);
      } else {
        mast++;
        top = Math.max(top, position?.getZ(i) ?? 0);
      }
    }
    expect(mast).toBeGreaterThan(0);
    expect(beacon).toBeGreaterThan(0);
    // (the beacon over the lattice's top, nothing else blinking)
    expect(top).toBeLessThan(31);
    for (let i = 0; i < (part?.count ?? 0); i++) {
      if (part?.getX(i) !== OPEN_SITE.bits.mast) {
        expect(part?.getZ(i)).toBe(0);
      }
    }
  });
});
