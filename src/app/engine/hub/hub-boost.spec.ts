import { Scene } from "three";
import { BoostPad, HubBoostPads, onBoostPad } from "./hub-boost";

describe("hub boost pads", () => {
  // (a pad going south-east, 45 degrees)
  const pad: BoostPad = [1000, 2000, 45, 10, 12];

  it("covers its turned rectangle", () => {
    expect(onBoostPad(pad, 1000, 2000)).toBe(true);
    // (along its way, 17 px: inside its 20 px)
    expect(onBoostPad(pad, 1000 + 12, 2000 + 12)).toBe(true);
    // (across it, 17 px: outside its 14 px)
    expect(onBoostPad(pad, 1000 + 12, 2000 - 12)).toBe(false);
  });

  it("boosts once as the kart drives onto it, not in the air", () => {
    const scene = new Scene();
    const pads = new HubBoostPads(scene, [pad]);
    expect(scene.children.length).toBe(1);
    const kart = { x: 900, y: 2000, airborne: false };
    const at = (x: number, y: number, airborne = false) =>
      pads.tick(Object.assign(kart, { x, y, airborne }));
    expect(at(900, 2000)).toBeNull();
    expect(at(1000, 2000)).toBe(pad);
    expect(at(1005, 2005)).toBeNull();
    // (another kart on the same pad: boosted too)
    expect(pads.tick({ x: 1000, y: 2000, airborne: false })).toBe(pad);
    expect(at(900, 2000)).toBeNull();
    expect(at(1000, 2000, true)).toBeNull();
    pads.dispose();
    expect(scene.children.length).toBe(0);
  });

  it("on a deck in the air, only boosts the karts at its height", () => {
    const pads = new HubBoostPads(new Scene(), [[0, 0, 0, 1500, 1500]], true);
    expect(pads.tick({ x: 0, y: 0, airborne: false, h: 40 })).toBeNull();
    expect(pads.tick({ x: 0, y: 0, airborne: false, h: 1500 })).not.toBeNull();
    pads.dispose();
  });
});
