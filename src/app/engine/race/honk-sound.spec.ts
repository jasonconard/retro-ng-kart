import { Racer } from "../models/racer";
import { HONK_GAP, Honker } from "./honk-sound";

describe("Honker: another kart bumping the player", () => {
  const player = {} as Racer;
  const other = {} as Racer;
  const third = {} as Racer;

  it("honks on a hard bump of the player, not between two others, not too often", () => {
    const honker = new Honker();
    expect(honker.bumped(player, other, third, 2, 1000)).toBe(false);
    // (a light touch: no honk)
    expect(honker.bumped(player, other, player, 0.1, 1000)).toBe(false);
    expect(honker.bumped(player, other, player, 2, 1000)).toBe(true);
    expect(honker.bumped(player, player, other, 2, 1000 + HONK_GAP / 2)).toBe(
      false
    );
    expect(honker.bumped(player, player, other, 2, 1000 + HONK_GAP)).toBe(true);
  });
});
