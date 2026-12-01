import { TestBed } from "@angular/core/testing";
import { CupProgressService } from "./cup-progress.service";

describe("CupProgressService", () => {
  let cups: CupProgressService;

  beforeEach(() => {
    localStorage.clear();
    cups = TestBed.inject(CupProgressService);
  });

  it("keeps the best place by cup and engine class", () => {
    const result = { points: 40, driverId: "loki", at: 1 };
    expect(cups.record("neon", "cc100", { ...result, place: 3 })).toBe(true);
    expect(cups.record("neon", "cc100", { ...result, place: 4 })).toBe(false);
    expect(cups.record("neon", "cc100", { ...result, place: 1 })).toBe(true);
    expect(cups.best("neon", "cc100")?.place).toBe(1);
    expect(cups.best("neon", "cc150")).toBeNull();
  });

  it("is saved in the browser", () => {
    cups.record("neon", "cc50", { place: 2, points: 30, driverId: "x", at: 1 });
    TestBed.resetTestingModule();
    expect(TestBed.inject(CupProgressService).best("neon", "cc50")?.place).toBe(
      2
    );
  });
});
