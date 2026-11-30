import { Quaternion } from "three";
import { Glows } from "./glows";

describe("Glows", () => {
  it("collects the glows to draw at once", () => {
    const glows = new Glows();
    expect(glows.count).toBe(0);
    glows.add(10, -20, 38, 12, "#ffd8ec");
    glows.add(30, -40, 24, 9, "#ff9ccf");
    expect(glows.count).toBe(2);
  });

  it("does nothing before being built", () => {
    const glows = new Glows();
    glows.add(0, 0, 0, 1, "#ffffff");
    expect(() => glows.update(new Quaternion())).not.toThrow();
  });
});
