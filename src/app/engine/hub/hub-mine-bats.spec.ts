import { Vector3 } from "three";
import { CAVE_BAT_SCARE, MineBats, SCARE_REACH } from "./hub-mine-bats";
import { propGround } from "./hub-tunnels";
import {
  CAVE_BAT_HUE,
  CAVE_BATS,
  CAVE_FLIGHT,
  caveBatTrack,
  isCaveBat,
} from "./hub-wildlife";
import { HUB_TIME } from "./hub-wind";
import type { Island, IslandProp } from "./island";

/** A gallery east from x 1000 (floor 100, roof 40) under rock at 200, a colony in it */
function mine(): { island: Island; colony: IslandProp } {
  const colony: IslandProp = {
    type: 1,
    x: 1200,
    y: 500,
    scale: 0.7,
    rotation: 0,
    hue: CAVE_BAT_HUE,
  };
  const outside: IslandProp = { ...colony, x: 1600, hue: 1 };
  const island = {
    info: {
      propTypes: ["rock", "bat"],
      tunnels: [
        {
          a: [1000, 500, 100],
          b: [1400, 500, 100],
          half: 26,
          width: 40,
          open: true,
          roof: 40,
          shut: [false, true],
        },
      ],
    },
    heightAt: () => 200,
    propsNear: (type: number, bits: number) =>
      [colony, outside].filter(
        (p) => p.type === type && ((p.hue ?? 0) & bits) !== 0
      ),
  } as unknown as Island;
  return { island, colony };
}

describe("hub: the mine's bats", () => {
  const slots = CAVE_BAT_SCARE.uCaveBats.value;
  const at = (t: number) => (HUB_TIME.uHubTime.value = t);
  afterEach(() => at(0));

  it("roost on the gallery's floor, out at any hour, the outside's bats not", () => {
    const { island, colony } = mine();
    expect(propGround(island, colony)).toBe(100);
    expect(isCaveBat("bat", CAVE_BAT_HUE)).toBe(true);
    expect(isCaveBat("bat", 1)).toBe(false);
    expect(isCaveBat("owl", CAVE_BAT_HUE)).toBe(false);
    // (hung under the roof: the notebook's mirror on them)
    const out = new Vector3();
    const track = caveBatTrack(CAVE_BAT_HUE, colony.scale);
    for (let k = 0; k < track.members; k++) {
      expect(track.at(k, 0, 0, 0, out)).toBe(true);
      const z = out.z * colony.scale;
      expect(z).toBeGreaterThan(CAVE_BATS[0].roof - 2);
      expect(z).toBeLessThan(CAVE_BATS[0].roof);
    }
  });

  it("take off as the kart comes under them, fly while it stays, come back after", () => {
    const { island } = mine();
    const bats = new MineBats(island);
    at(100);
    // (far in the gallery: hung)
    bats.update(0.016, 1100, 500, 100, true);
    expect(slots.every((s) => s.w === 0)).toBe(true);
    // (within reach, under the roof: off, the moment told to the shader, at its foot)
    bats.update(0.016, 1200 - SCARE_REACH + 5, 500, 100, true);
    expect(slots[0].toArray()).toEqual([1200, -500, 100, 1]);
    // (the kart stays: the cloud kept flying, its clock held a second back)
    at(103);
    bats.update(0.016, 1200, 500, 100, true);
    expect(slots[0].z).toBeCloseTo(102);
    // (gone: back to the roost after the flight)
    at(103 + CAVE_FLIGHT - 1.5);
    bats.update(0.016, 1050, 500, 100, true);
    expect(slots[0].w).toBe(1);
    at(103 + CAVE_FLIGHT + 0.1);
    bats.update(0.016, 1050, 500, 100, false);
    expect(slots.every((s) => s.w === 0)).toBe(true);
    expect(bats.scared).toEqual([]);
    bats.dispose();
  });

  it("are left alone by a kart on the rock over them, or far from the mine", () => {
    const { island } = mine();
    const bats = new MineBats(island);
    at(50);
    bats.update(0.016, 1200, 500, 200, true);
    expect(bats.scared).toEqual([]);
    bats.update(0.016, 1200, 500, 100, false);
    expect(bats.scared).toEqual([]);
    expect(slots.every((s) => s.w === 0)).toBe(true);
  });

  it("wraps with the hub's clock", () => {
    const { island } = mine();
    const bats = new MineBats(island);
    at(3599);
    bats.update(0.016, 1200, 500, 100, true);
    expect(bats.scared.length).toBe(1);
    at(2);
    bats.update(0.016, 1100, 500, 100, true);
    expect(bats.scared.length).toBe(1);
    at(3599 + CAVE_FLIGHT + 0.2 - 3600);
    bats.update(0.016, 1100, 500, 100, true);
    expect(bats.scared).toEqual([]);
    bats.dispose();
  });
});
