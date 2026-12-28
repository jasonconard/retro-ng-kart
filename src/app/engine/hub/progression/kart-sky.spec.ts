import type { Racer } from "../../models/racer";
import { missingPower } from "./allowed";
import { KartSky, SkyInput } from "./kart-sky";
import { CHARGE_AFTER, CHARGE_TIME } from "./super-jump";

const INPUT: SkyInput = {
  held: false,
  sink: false,
  steer: 0,
  mayJump: true,
  mayFly: true,
  ground: 0,
  low: -Infinity,
};
const kart = () =>
  ({ h: 0, vz: 0, airborne: false, airTicks: 0, glideVz: null }) as Racer;

describe("le super saut et le vol sur le kart", () => {
  it("chargé puis lâché, il décolle, même s'il vise en tournant", () => {
    const sky = new KartSky();
    const racer = kart();
    for (let k = 0; k < CHARGE_AFTER + CHARGE_TIME; k++) {
      sky.tick(racer, { ...INPUT, held: true });
    }
    sky.tick(racer, INPUT);
    expect(racer.airborne).toBe(true);
    expect(racer.vz).toBeGreaterThan(1);
    const other = new KartSky();
    const low = kart();
    for (let k = 0; k < CHARGE_AFTER + CHARGE_TIME; k++) {
      other.tick(low, { ...INPUT, held: true, steer: k > 40 ? 1 : 0 });
    }
    expect(low.airborne).toBe(false);
    other.tick(low, { ...INPUT, steer: 1 });
    expect(low.vz).toBeCloseTo(racer.vz, 5);
  });

  it("deux appuis : il vole ; rangé, la chute de toujours", () => {
    const sky = new KartSky();
    const racer = kart();
    const press = () => {
      sky.tick(racer, { ...INPUT, held: true });
      return sky.tick(racer, INPUT);
    };
    press();
    press();
    expect(sky.flying).toBe(true);
    expect(racer.glideVz).not.toBeNull();
    // (sous un toit, une course qui part : tout se range)
    expect(sky.tick(racer, { ...INPUT, mayFly: false }).flight).toBe("stowed");
    expect(racer.glideVz).toBeNull();
  });

  it("au-dessus d'une halle, il ne descend pas dans son toit", () => {
    const sky = new KartSky();
    const racer = { ...kart(), h: 100 } as Racer;
    sky.tick(racer, { ...INPUT, held: true });
    sky.tick(racer, INPUT);
    sky.tick(racer, { ...INPUT, held: true });
    for (let k = 0; k < 200; k++) {
      sky.tick(racer, { ...INPUT, sink: true, low: 130 });
      racer.h += sky.flight.vz;
    }
    expect(racer.h).toBeGreaterThan(125);
  });
});

describe("les pouvoirs par défi", () => {
  const table = { haut: ["super-saut", "vol"] } as const;
  const has =
    (...ids: string[]) =>
    (id: string) =>
      ids.includes(id);

  it("un défi dit le pouvoir qui lui manque, les autres n'en demandent aucun", () => {
    const high = { id: "haut", kind: "jump" };
    expect(missingPower(high, has(), table)).toBe("super-saut");
    expect(missingPower(high, has("super-saut"), table)).toBe("vol");
    expect(missingPower(high, has("super-saut", "vol"), table)).toBeNull();
    expect(missingPower({ id: "x", kind: "climb" }, has())).toBe("grimpeur");
    expect(missingPower({ id: "x", kind: "race" }, has())).toBeNull();
  });
});
