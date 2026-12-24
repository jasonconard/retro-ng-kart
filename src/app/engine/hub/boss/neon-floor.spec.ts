import { FLOOR_RADIUS, tileShape } from "./neon-floor";
import { tileAt, TILES } from "./neon-stage";

describe("la piste dessinée de DJ Néon", () => {
  it("chaque dalle dessinée est celle de la règle, et la piste est pleine", () => {
    let area = 0;
    for (let k = 0; k < TILES.length; k++) {
      const shape = tileShape(k);
      expect(shape.length).toBeGreaterThanOrEqual(4);
      const mx = shape.reduce((sum, [x]) => sum + x, 0) / shape.length;
      const my = shape.reduce((sum, [, y]) => sum + y, 0) / shape.length;
      for (const [n, [x, y]] of shape.entries()) {
        expect(Math.hypot(x, y)).toBeLessThan(FLOOR_RADIUS + 1);
        // (un rien en dedans de chaque coin : la même dalle)
        expect(tileAt(x + (mx - x) * 0.02, y + (my - y) * 0.02)).toBe(k);
        const [nx, ny] = shape[(n + 1) % shape.length];
        area += Math.abs((x - mx) * (ny - my) - (nx - mx) * (y - my)) / 2;
      }
    }
    // (les dalles font tout le rond, moins la platine et les joints)
    const whole = Math.PI * FLOOR_RADIUS ** 2 - 80 * 80;
    expect(area / whole).toBeGreaterThan(0.9);
    expect(area / whole).toBeLessThan(1);
  });
});
