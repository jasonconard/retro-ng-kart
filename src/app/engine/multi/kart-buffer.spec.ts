import { KartBuffer, KartSample } from "./kart-buffer";
import { EXTRAPOLATE_MAX, INTERP_DELAY } from "./multi-config";
import { KartState } from "./multi-protocol";

function state(t: number, x: number, rotation = 0, flags = 0): KartState {
  return [t, x, 0, 0, rotation, 1, 0, flags];
}

function sample(buffer: KartBuffer, now: number): KartSample {
  const out = {} as KartSample;
  expect(buffer.sample(now, out)).toBe(true);
  return out;
}

describe("KartBuffer", () => {
  it("draws nothing before a state comes", () => {
    expect(new KartBuffer().sample(0, {} as KartSample)).toBe(false);
  });

  it("interpolates between two states, a little in the past", () => {
    const buffer = new KartBuffer();
    // (the sender's clock 5000 ms behind ours, 20 ms on the way)
    buffer.push(state(0, 0), 5020);
    buffer.push(state(100, 10), 5120);
    // (at 5120 + INTERP_DELAY - 50: halfway in the sender's time)
    const half = sample(buffer, 5020 + INTERP_DELAY + 50);
    expect(half.x).toBeCloseTo(5);
  });

  it("turns the short way round", () => {
    const buffer = new KartBuffer();
    buffer.push(state(0, 0, 350), 0);
    buffer.push(state(100, 0, 10), 100);
    expect(sample(buffer, INTERP_DELAY + 50).rotation).toBeCloseTo(0);
  });

  it("carries a kart on past its last state, a short while", () => {
    const buffer = new KartBuffer();
    buffer.push(state(0, 0), 0);
    buffer.push(state(100, 10), 100);
    // (50 ms past the last state)
    expect(sample(buffer, 100 + INTERP_DELAY + 50).x).toBeCloseTo(15);
    // (stopped after EXTRAPOLATE_MAX)
    expect(sample(buffer, 100 + INTERP_DELAY + 5000).x).toBeCloseTo(
      10 + EXTRAPOLATE_MAX / 10
    );
  });

  it("puts a kart moved elsewhere there at once, not flying across the map", () => {
    const buffer = new KartBuffer();
    buffer.push(state(0, 0), 0);
    buffer.push(state(66, 400), 66);
    expect(sample(buffer, INTERP_DELAY + 40).x).toBe(0);
    expect(sample(buffer, INTERP_DELAY + 66).x).toBe(400);
    expect(sample(buffer, INTERP_DELAY + 160).x).toBe(400);
  });

  it("drops late states, follows a sender started again", () => {
    const buffer = new KartBuffer();
    buffer.push(state(100, 10), 100);
    buffer.push(state(50, 99), 110);
    expect(sample(buffer, 1000).x).toBe(10);
    buffer.push(state(100_000, 0), 200);
    buffer.push(state(10, 42), 300);
    expect(sample(buffer, 5000).x).toBe(42);
  });

  it("keeps the fastest message's gap as the clocks' offset", () => {
    const buffer = new KartBuffer();
    buffer.push(state(0, 0), 1000);
    // (this one was slow on the way: the offset stays near 1000)
    buffer.push(state(100, 10), 1300);
    buffer.push(state(200, 20), 1200);
    expect(buffer.lastHeard()).toBeGreaterThanOrEqual(1200);
    expect(buffer.lastHeard()).toBeLessThan(1210);
  });
});
