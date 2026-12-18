import { TestBed } from "@angular/core/testing";
import { SETTLE_DELAYS, ViewportFixService } from "./viewport-fix.service";

describe("ViewportFixService", () => {
  afterEach(() => vi.useRealTimers());

  it("puts the page back at the top and sends resize again after a turn", () => {
    vi.useFakeTimers();
    const service = TestBed.inject(ViewportFixService);
    const scroll = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => undefined);
    let resizes = 0;
    const count = () => resizes++;
    window.addEventListener("resize", count);
    window.dispatchEvent(new Event("orientationchange"));
    vi.advanceTimersByTime(SETTLE_DELAYS.at(-1) + 10);
    window.removeEventListener("resize", count);
    expect(scroll).toHaveBeenCalledWith(0, 0);
    expect(resizes).toBe(SETTLE_DELAYS.length);
    expect(service).toBeTruthy();
  });

  it("a second turn restarts the timers instead of adding more", () => {
    vi.useFakeTimers();
    const service = TestBed.inject(ViewportFixService);
    vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    let resizes = 0;
    const count = () => resizes++;
    window.addEventListener("resize", count);
    service.settle();
    service.settle();
    vi.advanceTimersByTime(2000);
    window.removeEventListener("resize", count);
    expect(resizes).toBe(SETTLE_DELAYS.length);
  });
});
