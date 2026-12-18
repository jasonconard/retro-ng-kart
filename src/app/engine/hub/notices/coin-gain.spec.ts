import {
  COIN_COUNTED,
  COIN_END,
  COIN_IN,
  COIN_OUT,
  addGain,
  coinFrame,
  coinText,
} from "./coin-gain";

describe("Les pièces gagnées", () => {
  it("goes through its steps: in, the count, arrived, out (3,4 s)", () => {
    expect(coinFrame(0, 1240, 50)).toEqual({ phase: "in", total: 1240 });
    expect(coinFrame(COIN_IN + 1, 1240, 50).phase).toBe("count");
    expect(coinFrame(COIN_COUNTED, 1240, 50)).toEqual({
      phase: "arrived",
      total: 1290,
    });
    expect(coinFrame(COIN_OUT, 1240, 50).phase).toBe("out");
    expect(coinFrame(COIN_END, 1240, 50).phase).toBe("done");
    expect(COIN_END).toBe(3400);
  });

  it("counts up coin by coin, never beyond", () => {
    let last = 1240;
    for (let t = COIN_IN; t <= COIN_COUNTED; t += 50) {
      const { total } = coinFrame(t, 1240, 50);
      expect(total).toBeGreaterThanOrEqual(last);
      expect(total).toBeLessThanOrEqual(1290);
      last = total;
    }
    expect(coinFrame(1000, 1240, 50).total).toBeGreaterThan(1240);
  });

  it("adds a second gain to the same « + », the count going on", () => {
    const first = addGain(null, 1290, 50, 0);
    expect(first).toEqual({ from: 1240, gain: 50, plus: 50, at: 0 });
    const second = addGain(first, 1390, 100, 2000);
    expect(second.plus).toBe(150);
    expect(second.from + second.gain).toBe(1390);
    expect(coinFrame(2000 - second.at, second.from, second.gain).total).toBe(
      1290
    );
    // (after its line is gone: a new one)
    expect(addGain(first, 1390, 100, 5000).plus).toBe(100);
  });

  it("writes the total the French way", () => {
    expect(coinText(1268).replace(/\s/g, " ")).toBe("1 268");
  });
});
