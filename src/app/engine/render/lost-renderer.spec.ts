import {
  LOST_AGAIN,
  leaveReturn,
  noteLost,
  takeLostReturn,
} from "./lost-renderer";

describe("the renderer lost", () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("too much at the third in a row, the page reloaded or not", () => {
    expect(noteLost(1000)).toBe(false);
    leaveReturn({ x: 1 });
    takeLostReturn();
    expect(noteLost(2000)).toBe(false);
    leaveReturn({ x: 1 });
    takeLostReturn();
    expect(noteLost(3000)).toBe(true);
    // (long after: counted anew)
    expect(noteLost(3000 + LOST_AGAIN)).toBe(false);
  });

  it("the place given back once", () => {
    expect(takeLostReturn()).toBeNull();
    noteLost();
    expect(takeLostReturn()).toBeNull();
    expect(leaveReturn({ x: 12, y: 30 })).toBe(true);
    expect(takeLostReturn()).toEqual({ at: { x: 12, y: 30 } });
    expect(takeLostReturn()).toBeNull();
  });

  it("no storage: the page not to be reloaded", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("plein");
    });
    expect(leaveReturn(null)).toBe(false);
  });
});
