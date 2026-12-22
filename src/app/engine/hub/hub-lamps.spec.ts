import { HUB_LIGHT, HUB_LOCAL_LIGHTS } from "./hub-light";
import {
  HubLamps,
  LAMP_REACH,
  SHAFT_MOON,
  galleryGroups,
  mineGalleries,
  underBox,
} from "./hub-lamps";
import { GORGE_MINE } from "./hub-props";
import type { IslandTunnel } from "./hub-tunnels";
import type { Island, IslandProp } from "./island";

/** A trunk east from its mouth at (1000, 500), a lantern every 60 px along it */
const TRUNK: IslandTunnel = {
  a: [1000, 500, 100],
  b: [1600, 500, 100],
  half: 26,
  width: 40,
  open: true,
  roof: 40,
  shut: [false, true],
};

function mineIsland(more: IslandProp[] = []): Island {
  const lanterns: IslandProp[] = Array.from({ length: 10 }, (_, k) => ({
    type: 1,
    x: 1030 + k * 60,
    y: 500,
    scale: 1.5,
    // (its front west: toward the mouth)
    rotation: Math.PI / 2,
    hue: GORGE_MINE.bits.seg | GORGE_MINE.bits.lamp,
  }));
  const props = [...lanterns, ...more];
  return {
    info: { tunnels: [TRUNK], propTypes: ["pine", "gorgemine"] },
    heightAt: () => 220,
    propsNear: (type: number, bits: number, x: number, y: number, r: number) =>
      props.filter(
        (p) =>
          p.type === type &&
          ((p.hue ?? 0) & bits) !== 0 &&
          Math.abs(p.x - x) <= r &&
          Math.abs(p.y - y) <= r
      ),
  } as unknown as Island;
}

/** Frames of `dt` s with the kart at (x, y), ground h */
function run(lamps: HubLamps, x: number, y: number, h: number, seconds = 2) {
  for (let t = 0; t < seconds; t += 0.05) {
    lamps.update(0.05, x, y, h);
  }
}

describe("hub lamps: the mine's lanterns' real lights", () => {
  afterEach(() => {
    HUB_LIGHT.uLocalOn.value.set(0, 1, 0, 0);
  });

  it("boxes the galleries, past their shut ends, not past the mouth", () => {
    const [x0, y0, x1, y1] = underBox([TRUNK]);
    expect(x0).toBe(1000);
    expect(x1).toBeGreaterThan(1600);
    expect(y0).toBeLessThan(500 - 40);
    expect(y1).toBeGreaterThan(500 + 40);
  });

  it("keeps a far roofed tunnel (the pirates' cave) out of the mine's box", () => {
    const branch: IslandTunnel = {
      ...TRUNK,
      a: [1300, 500, TRUNK.a[2]],
      b: [1300, 700, TRUNK.a[2]],
    };
    const cave: IslandTunnel = {
      ...TRUNK,
      a: [5000, -9000, 10],
      b: [5000, -8800, 10],
    };
    const mine = mineGalleries([TRUNK, cave, branch]);
    expect(mine).toEqual([TRUNK, branch]);
    const [, y0] = underBox(mine);
    expect(y0).toBeGreaterThan(0);
  });

  it("groups the galleries joined end to end, the largest first (the prelude's tunnel, the mine)", () => {
    const branch: IslandTunnel = {
      ...TRUNK,
      a: [1300, 500, TRUNK.a[2]],
      b: [1300, 700, TRUNK.a[2]],
    };
    const tube = (y: number): IslandTunnel => ({
      ...TRUNK,
      a: [9000, y, 0],
      b: [9000, y + 48, 0],
    });
    const tunnel = [tube(0), tube(48), tube(96)];
    const groups = galleryGroups([TRUNK, ...tunnel, branch]);
    expect(groups).toEqual([tunnel, [TRUNK, branch]]);
  });

  it("lights the mine's lanterns besides a longer tunnel of galleries far away", () => {
    const tube = (y: number): IslandTunnel => ({
      ...TRUNK,
      a: [9000, y, 0],
      b: [9000, y + 48, 0],
      shut: [true, true],
    });
    const island = mineIsland();
    const second: IslandTunnel = {
      ...TRUNK,
      a: [1300, 500, TRUNK.a[2]],
      b: [1300, 700, TRUNK.a[2]],
    };
    island.info.tunnels = [TRUNK, second, tube(0), tube(48), tube(96)];
    const lamps = new HubLamps(island, 4);
    run(lamps, 1300, 500, 100);
    expect(lamps.level).toBe(1);
    expect(lamps.lights().length).toBe(4);
  });

  it("lights the lanterns nearest the kart in the mine, a fixed count in the shaders", () => {
    const lamps = new HubLamps(mineIsland(), 4);
    expect(HUB_LIGHT.uLocalLights.value.length).toBe(HUB_LOCAL_LIGHTS);
    run(lamps, 1300, 500, 100);
    const lights = lamps.lights();
    expect(lights.length).toBe(4);
    expect(lamps.level).toBe(1);
    // (on the lanterns, hung on the gallery's wall over the floor; near the kart)
    for (const light of lights) {
      expect(light.w).toBeCloseTo(1);
      expect(light.z).toBeGreaterThan(115);
      expect(light.z).toBeLessThan(130);
      expect(Math.abs(-light.y - 500)).toBeLessThan(33);
      expect(Math.abs(light.x - 1300)).toBeLessThan(LAMP_REACH);
    }
    expect(HUB_LIGHT.uLocalOn.value.x).toBe(4);
    expect(HUB_LIGHT.uLocalOn.value.w).toBe(1);
  });

  it("passes them from lantern to lantern as the kart drives, fading", () => {
    const lamps = new HubLamps(mineIsland(), 3);
    run(lamps, 1100, 500, 100);
    const before = lamps.lights().map((l) => Math.round(l.x));
    // (a step on: the farthest behind fades out, the next ahead fades in)
    lamps.update(0.05, 1200, 500, 100);
    lamps.update(0.05, 1200, 500, 100);
    const fading = lamps.lights();
    expect(fading.some((l) => l.w > 0 && l.w < 1)).toBe(true);
    run(lamps, 1200, 500, 100);
    const after = lamps.lights().map((l) => Math.round(l.x));
    expect(after).not.toEqual(before);
    expect(after.every((x) => Math.abs(x - 1200) < LAMP_REACH)).toBe(true);
  });

  it("lets the daylight down the air shaft by day, a faint glow by moonlight", () => {
    const { shaft, end } = GORGE_MINE.bits;
    const lamps = new HubLamps(
      mineIsland([
        {
          type: 1,
          x: 1250,
          y: 500,
          scale: 1.5,
          rotation: Math.PI / 2,
          hue: shaft | end,
        },
      ]),
      6
    );
    const sun = HUB_LIGHT.uSunColor.value.clone();
    const night = HUB_LIGHT.uNight.value;
    try {
      HUB_LIGHT.uSunColor.value.setRGB(0.62, 0.6, 0.54);
      HUB_LIGHT.uNight.value = 0;
      run(lamps, 1260, 500, 100);
      const day = lamps.lights().find((l) => l.day);
      expect(day).toBeTruthy();
      expect(day?.w).toBeGreaterThan(0.9);
      // (under the hole, over the floor: a cold light, negative in the shaders)
      expect(Math.abs((day?.x ?? 0) - 1250)).toBeLessThan(5);
      expect(day?.z).toBeGreaterThan(120);
      const slots = HUB_LIGHT.uLocalLights.value.slice(
        0,
        HUB_LIGHT.uLocalOn.value.x
      );
      expect(slots.some((v) => v.w < 0)).toBe(true);
      expect(lamps.ray.visible).toBe(true);
      expect(lamps.ray.material.uniforms["uStrength"].value).toBeGreaterThan(
        0.9
      );
      expect(lamps.ray.position.x).toBe(1250);
      // (at night: the moon's faint glow only)
      HUB_LIGHT.uSunColor.value.setRGB(0, 0, 0);
      HUB_LIGHT.uNight.value = 1;
      run(lamps, 1260, 500, 100);
      const moon = lamps.lights().find((l) => l.day);
      expect(moon?.w ?? 0).toBeLessThanOrEqual(SHAFT_MOON + 1e-6);
      expect(
        lamps.ray.material.uniforms["uStrength"].value
      ).toBeLessThanOrEqual(SHAFT_MOON + 1e-6);
      // (away: no ray)
      run(lamps, 3000, 500, 100);
      expect(lamps.ray.visible).toBe(false);
    } finally {
      HUB_LIGHT.uSunColor.value.copy(sun);
      HUB_LIGHT.uNight.value = night;
      lamps.dispose();
    }
  });

  it("is off away from the mine and on the rock over it", () => {
    const lamps = new HubLamps(mineIsland(), 6);
    run(lamps, 1300, 500, 220);
    expect(lamps.level).toBe(0);
    expect(HUB_LIGHT.uLocalOn.value.x).toBe(0);
    run(lamps, 3000, 500, 100);
    expect(lamps.level).toBe(0);
    expect(HUB_LIGHT.uLocalOn.value.w).toBe(0);
  });
});
