import { Group, Scene } from "three";
import type { BossArena } from "./boss-catalog";
import { BossMarkers } from "./boss-markers";

const ARENA: BossArena = {
  id: "colosse",
  name: "Le Colosse de givre",
  zone: "toundra",
  x: 1000,
  y: 2000,
  radius: 300,
  direction: 0,
};

describe("BossMarkers : un boss debout dans son arène", () => {
  const markers = () => {
    const made = new BossMarkers(new Scene(), [ARENA], () => 0);
    const model = new Group();
    made.stand({ model, radius: 30 }, ARENA, 10);
    return { made, holder: model.parent! };
  };

  it("se tourne vers le kart, sautille de près, disparaît pendant le combat", () => {
    const { made, holder } = markers();
    let high = 0;
    for (let now = 0; now < 6000; now += 50) {
      // (à l'est, tout près)
      made.render(now, false, 1100, 2000);
      high = Math.max(high, holder.position.z);
    }
    expect(holder.visible).toBe(true);
    // (son devant, -y du monde, tourné vers l'est : +x)
    expect(holder.rotation.z).toBeCloseTo(Math.PI / 2, 2);
    expect(high).toBeGreaterThan(14);
    made.render(6050, true, 1100, 2000);
    expect(holder.visible).toBe(false);
    made.render(6100, false, 9000, 2000);
    expect(holder.visible).toBe(false);
  });

  it("ne se laisse pas traverser", () => {
    const { made } = markers();
    expect(made.push(1100, 2000)).toBeNull();
    const out = made.push(1010, 2000);
    expect(out?.x).toBeCloseTo(1030);
    expect(out?.y).toBeCloseTo(2000);
    expect(made.push(1000, 2000)).not.toBeNull();
  });
});
