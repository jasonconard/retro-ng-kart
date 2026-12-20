import { Group } from "three";
import { Puffs } from "./fx";

describe("Puffs", () => {
  it("puts each puff on its group's layer (hidden with it while it waits for its shaders)", () => {
    const group = new Group();
    const puffs = new Puffs(group);
    group.layers.set(31);
    puffs.puff(0, "fire", [0, 0, 0], [0, 0, 0], 1, 0, 100);
    expect(group.children.at(-1)?.layers.mask).toBe((1 << 31) >>> 0);
    group.layers.set(0);
    puffs.puff(0, "smoke", [0, 0, 0], [0, 0, 0], 1, 0, 100);
    expect(group.children.at(-1)?.layers.mask).toBe(1);
    puffs.dispose();
  });
});
