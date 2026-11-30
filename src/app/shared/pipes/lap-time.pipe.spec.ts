import { LapTimePipe } from "./lap-time.pipe";

describe("LapTimePipe", () => {
  const pipe = new LapTimePipe();

  it("formats ms as m:ss.cc", () => {
    expect(pipe.transform(0)).toBe("0:00.00");
    expect(pipe.transform(9870)).toBe("0:09.87");
    expect(pipe.transform(83_456)).toBe("1:23.45");
  });
});
