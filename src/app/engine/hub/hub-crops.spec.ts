import { Group, Vector3, Vector4 } from "three";
import {
  CROP_TALL_TRIANGLES,
  HubCrops,
  cropKeep,
  sunflowerFacing,
} from "./hub-crops";
import { sunDirection } from "./time-of-day";
import { GrassIsland } from "./hub-grass";
import { IslandField, IslandInfo } from "./island";

/** A flat meadow with a few fields (no decal loaded: none painted) */
function fakeIsland(fields: IslandField[]): GrassIsland {
  const info = {
    cell: 16,
    region: 128,
    biomes: [{ id: "meadow", name: "", color: [143, 196, 94], ground: 1 }],
    roads: [],
    fields,
  } as unknown as IslandInfo;
  return {
    info,
    width: 20_000,
    height: 20_000,
    heightAt: () => 50,
    attrAt: () => 0,
    solidAt: () => false,
    floorAt: () => false,
    pointLoaded: () => true,
    ensureRegion: () => Promise.resolve(null),
  };
}

const plot = (crop: string, x: number): IslandField => [
  crop,
  x,
  1000,
  1,
  0,
  0,
  1,
  0,
  200,
  0,
  160,
  11,
  8,
];

describe("hub crops", () => {
  it("thins the far tufts as the grass", () => {
    expect(cropKeep(0)).toBe(1);
    expect(cropKeep(1)).toBeCloseTo(0.4);
    expect(cropKeep(0.7)).toBeLessThan(1);
  });

  it("turns the sunflowers toward the sun, bowed at night", () => {
    const at = (hour: number) =>
      sunflowerFacing(sunDirection(hour, new Vector3()), new Vector4());
    // (the morning: east, raised; noon: south and higher; the evening: west)
    const morning = at(8);
    expect(morning.x).toBeGreaterThan(0.6);
    expect(morning.z).toBeGreaterThan(0);
    expect(morning.w).toBe(0);
    const noon = at(13);
    expect(noon.y).toBeLessThan(-0.6);
    expect(noon.z).toBeGreaterThan(morning.z);
    expect(noon.z).toBeLessThan(0.6);
    const evening = at(17.5);
    expect(evening.x).toBeLessThan(-0.6);
    expect(evening.w).toBe(0);
    // (the night: bowed to the ground, turning back east before the dawn)
    const night = at(1);
    expect(night.w).toBe(1);
    expect(night.z).toBeLessThan(-0.8);
    expect(at(4.5).x).toBeGreaterThan(night.x);
    for (const hour of [1, 8, 13, 17.5]) {
      const f = at(hour);
      expect(Math.hypot(f.x, f.y, f.z)).toBeCloseTo(1);
    }
  });

  it("keeps a tall tuft's triangles low (its cobs included)", () => {
    expect(CROP_TALL_TRIANGLES).toBe(42);
    const tall = new HubCrops(fakeIsland([]), new Group(), {
      radius: 400,
      density: 1,
      tall: true,
    });
    expect(tall.mesh.geometry.index!.count / 3).toBe(CROP_TALL_TRIANGLES);
    tall.dispose();
  });

  it("grows nothing where no decal is painted, nor on a crop without relief", () => {
    const crops = new HubCrops(
      fakeIsland([plot("ploughed", 1000), plot("wheat", 2000)]),
      new Group(),
      { radius: 400, density: 1 }
    );
    // (the ploughed plot: no relief; the wheat's decal not loaded: none painted)
    expect(crops.buildField(0)!.length).toBe(0);
    expect(crops.buildField(1)!.length).toBe(0);
    crops.update(2100, 1080, 1, 0);
    expect(crops.stats.instances).toBe(0);
    expect(crops.mesh.visible).toBe(false);
    crops.dispose();
  });

  it("grows the tall crops in their own mesh, the others in the low one", () => {
    const fields = [plot("maize", 1000), plot("wheat", 2000)];
    const low = new HubCrops(fakeIsland(fields), new Group(), {
      radius: 3000,
      density: 1,
    });
    const tall = new HubCrops(fakeIsland(fields), new Group(), {
      radius: 3000,
      density: 1,
      tall: true,
    });
    // (both plots in range: each mesh only its own crop's)
    low.update(1100, 1080, 1, 0);
    tall.update(1100, 1080, 1, 0);
    expect(low.stats.fields + low.stats.pending).toBe(1);
    expect(tall.stats.fields + tall.stats.pending).toBe(1);
    expect(tall.mesh.name).toBe("hub-crops-tall");
    low.dispose();
    tall.dispose();
  });

  it("does nothing on an island without fields", () => {
    const crops = new HubCrops(fakeIsland([]), new Group(), {
      radius: 400,
      density: 1,
    });
    crops.update(1000, 1000);
    expect(crops.stats.fields).toBe(0);
    crops.dispose();
  });
});
