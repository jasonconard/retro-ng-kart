import { Scene } from "three";
import { PreludeGate } from "./prelude-gate";

describe("prelude-gate: the tunnel's door's bars", () => {
  it("stops the kart at its bars while shut, not beyond; open, nothing", () => {
    const gate = new PreludeGate(new Scene(), 1000, 2000, 16);
    // (the bars 10 px before the mouth, toward +y: the kart coming from the basin)
    expect(gate.blocks(1000, 2030)).toBe(false);
    expect(gate.blocks(1000, 2018)).toBe(true);
    expect(gate.blocks(1025, 2010)).toBe(true);
    // (inside the gallery, past the bars: no invisible wall)
    expect(gate.blocks(1000, 1980)).toBe(false);
    gate.shut = false;
    expect(gate.blocks(1000, 2010)).toBe(false);
    gate.dispose();
  });
});
