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
    expect(pads.tick({ x: 900, y: 2000, airborne: false })).toBeNull();
    expect(pads.tick({ x: 1000, y: 2000, airborne: false })).toBe(pad);
    expect(pads.tick({ x: 1005, y: 2005, airborne: false })).toBeNull();
    expect(pads.tick({ x: 900, y: 2000, airborne: false })).toBeNull();
    expect(pads.tick({ x: 1000, y: 2000, airborne: true })).toBeNull();
    pads.dispose();
    expect(scene.children.length).toBe(0);
  });
});
