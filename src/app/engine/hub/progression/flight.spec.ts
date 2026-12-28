import { DOUBLE_TAP, FLIGHT_CEILING, Flight } from "./flight";

const IDLE = { held: false, sink: false, may: true, h: 50, ground: 0 };

function tap(flight: Flight, more = {}) {
  const event = flight.tick({ ...IDLE, ...more, held: true });
  flight.tick({ ...IDLE, ...more });
  return event;
}

/** Tant de pas : sa hauteur à la fin */
function hold(flight: Flight, ticks: number, h: number, more = {}): number {
  for (let k = 0; k < ticks; k++) {
    flight.tick({ ...IDLE, ...more, h });
    h += flight.vz;
  }
  return h;
}

describe("le vol", () => {
  it("deux appuis rapides sortent les hélices, deux autres les rangent", () => {
    const flight = new Flight();
    expect(tap(flight)).toBeNull();
    expect(tap(flight)).toBe("off");
    // (un troisième tout de suite : pas un second double)
    expect(tap(flight)).toBeNull();
    expect(flight.on).toBe(true);
    hold(flight, DOUBLE_TAP + 5, 50);
    tap(flight);
    expect(tap(flight)).toBe("stowed");
    expect(flight.on).toBe(false);
  });

  it("deux appuis trop écartés : deux petits sauts", () => {
    const flight = new Flight();
    tap(flight);
    hold(flight, DOUBLE_TAP + 5, 50);
    expect(tap(flight)).toBeNull();
    expect(flight.on).toBe(false);
  });

  it("tout lâché, il garde sa hauteur ; gardé, il monte ; freiné, il descend", () => {
    const flight = new Flight();
    tap(flight);
    tap(flight);
    const still = hold(flight, 200, 50);
    expect(Math.abs(hold(flight, 300, still) - still)).toBeLessThan(0.01);
    expect(hold(flight, 60, still, { held: true })).toBeGreaterThan(still + 30);
    expect(hold(flight, 60, 200, { sink: true })).toBeLessThan(175);
  });

  it("il ne passe jamais le plafond", () => {
    const flight = new Flight();
    tap(flight);
    tap(flight);
    const top = hold(flight, 4000, 50, { held: true });
    expect(top).toBeLessThanOrEqual(FLIGHT_CEILING);
    expect(top).toBeGreaterThan(FLIGHT_CEILING - 20);
  });

  it("descendu jusqu'au sol, il se pose ; sans le droit, il range tout", () => {
    const flight = new Flight();
    tap(flight);
    tap(flight);
    expect(flight.tick({ ...IDLE, sink: true, h: 0.3 })).toBe("landed");
    tap(flight);
    tap(flight);
    expect(flight.tick({ ...IDLE, may: false })).toBe("stowed");
    expect(flight.on).toBe(false);
  });
});
