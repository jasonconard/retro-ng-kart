import { describe, expect, it } from "vitest";
import { FloatList } from "./float-list";

describe("FloatList", () => {
  it("grows past its capacity, keeps its numbers", () => {
    const list = new FloatList(2);
    list.push(1, 2, 3);
    list.pushXyz([4, 5, 6]);
    list.pushXyz([0, 7, 8, 9], 1);
    list.pushAll([10, 11]);
    list.push(12, 13, 14, 15, 16, 17, 18, 19, 20);
    expect([...list.copy()]).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
    ]);
  });

  it("is emptied for the next build, its buffer kept", () => {
    const list = new FloatList(4);
    list.push(1, 2, 3, 4, 5);
    const buffer = list.array;
    list.clear();
    list.push(9);
    expect(list.array).toBe(buffer);
    expect([...list.copy()]).toEqual([9]);
  });

  it("gives each facet its last vertex's value", () => {
    const list = new FloatList();
    list.push(1, 2, 3, 4, 5, 6);
    expect([...list.flatFacets().copy()]).toEqual([3, 3, 3, 6, 6, 6]);
  });
});
