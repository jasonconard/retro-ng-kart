import { Mesh, Vector3 } from "three";
import { HubWindWisps, WISP_WIND, wispCount } from "./hub-wind-wisps";

describe("HubWindWisps: the wind's white wisps", () => {
  const camera = new Vector3(1000, 2000, 120);
  const run = (wisps: HubWindWisps, wind: number, seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 30) {
      wisps.update(1 / 30, wind, 0.5, camera, 40);
    }
  };

  it("a few by the profile, none with the weather off", () => {
    expect(wispCount(0)).toBe(0);
    expect(wispCount(0.3)).toBe(2);
    expect(wispCount(1)).toBe(5);
  });

  it("shows with the wind, never without", () => {
    const calm = new HubWindWisps(4);
    run(calm, WISP_WIND / 2, 20);
    expect(calm.active).toBe(0);
    const windy = new HubWindWisps(4);
    run(windy, 0.8, 6);
    expect(windy.active).toBeGreaterThan(0);
    expect(windy.active).toBeLessThanOrEqual(4);
    // (laid around the camera, in the sky)
    const mesh = windy.group.children.find((child) => child.visible) as Mesh;
    expect(mesh.geometry.getAttribute("position").getZ(0)).toBeGreaterThan(40);
  });

  it("fades away once the wind drops", () => {
    const wisps = new HubWindWisps(3);
    run(wisps, 0.9, 5);
    run(wisps, 0, 6);
    expect(wisps.active).toBe(0);
    expect(wisps.group.children.every((child) => !child.visible)).toBe(true);
    wisps.dispose();
  });
});
