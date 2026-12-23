import { FACTORY_HALL, HallCull } from "./hub-hall-cull";

describe("HallCull", () => {
  const cull = new HallCull(true);

  it("dehors ou au-dessus du toit : rien de caché", () => {
    cull.update(6000, 15_800, 100);
    expect(cull.hider).toBeNull();
    cull.update(6900, 15_500, FACTORY_HALL.top + 40);
    expect(cull.hider).toBeNull();
  });

  it("dedans : le dehors caché, la halle et ses murs gardés", () => {
    cull.update(6900, 15_500, 120);
    const hider = cull.hider!;
    // (un arbre au nord, un autre à l'est)
    expect(hider.within(6900, 14_800, 20)).toBe(true);
    expect(hider.holds(6900, 14_800, 20, 200)).toBe(true);
    expect(hider.holds(8200, 15_500, 20, 200)).toBe(true);
    // (un robot, un pan de mur)
    expect(hider.within(6600, 15_400, 40)).toBe(false);
    expect(hider.within(FACTORY_HALL.x0, 15_300, 30)).toBe(false);
  });

  it("ce que la porte laisse voir reste dessiné", () => {
    cull.update(6900, 15_800, 100);
    const hider = cull.hider!;
    expect(hider.holds(5700, 15_800, 20, 200)).toBe(false);
    expect(hider.holds(5920, 16_200, 20, 200)).toBe(false);
    expect(hider.holds(5700, 14_600, 20, 200)).toBe(true);
    // (près de la porte : tout)
    cull.update(6300, 15_800, 100);
    expect(cull.hider).toBeNull();
  });

  it("une autre île : rien de caché", () => {
    const other = new HallCull(false);
    other.update(6900, 15_500, 100);
    expect(other.hider).toBeNull();
  });

  it("garde le même objet : rien n'est placé de nouveau à chaque image", () => {
    cull.update(6900, 15_500, 100);
    const before = cull.hider;
    cull.update(6905, 15_500, 100);
    expect(cull.hider).toBe(before);
  });
});
