import { TestBed } from "@angular/core/testing";
import { SpeedometerComponent } from "./speedometer.component";
import {
  KMH_PER_SPEED,
  ccLabel,
  dialArc,
  dialScale,
  dialTicks,
  distanceText,
  needleAngle,
  toKmh,
} from "./speedometer";
import { Racer } from "../../engine/models/racer";
import { Difficulty } from "../../engine/models/rules";

describe("speedometer: the numbers", () => {
  it("reads a distance on the map on the same scale (1 px = 1/3 m)", () => {
    expect(distanceText(10_200)).toBe("3,4 km");
    expect(distanceText(1950)).toBe("650 m");
    expect(distanceText(3)).toBe("10 m");
    expect(distanceText(2990)).toBe("1,0 km");
    expect(distanceText(36_000)).toBe("12 km");
  });

  it("converts the speed: 1 px per tick is 72 km/h (1 px = 1/3 m)", () => {
    expect(KMH_PER_SPEED).toBe(72);
    expect(toKmh(1)).toBe(72);
    expect(toKmh(-0.5)).toBe(36);
    expect(toKmh(0)).toBe(0);
  });

  it("names the class from its divider", () => {
    expect(ccLabel(Difficulty.cc50)).toBe("50cc");
    expect(ccLabel(Difficulty.cc200)).toBe("200cc");
    expect(ccLabel(12)).toBe("");
  });

  it("makes the dial a fifth over the top speed, red from 90 % of it", () => {
    expect(dialScale(101)).toEqual({ max: 130, redFrom: (101 * 0.9) / 130 });
    expect(dialScale(189).max).toBe(230);
    expect(dialScale(0).max).toBe(10);
  });

  it("turns the needle from -120° to +120°, pinned past the max", () => {
    expect(needleAngle(0, 200)).toBe(-120);
    expect(needleAngle(100, 200)).toBe(0);
    expect(needleAngle(200, 200)).toBe(120);
    expect(needleAngle(300, 200)).toBe(120);
  });

  it("draws the graduations, the last ones red", () => {
    const ticks = dialTicks(0.75);
    expect(ticks.white.split("M").length - 1).toBe(12);
    expect(ticks.red.split("M").length - 1).toBe(5);
    expect(dialArc(59, 0, 1)).toMatch(/^M.* A59 59 0 1 1 /);
    expect(dialArc(59, 0.5, 0.5)).toBe("");
  });
});

/** A kart as the speedometer reads it */
function kart(speed: number, difficulty: number, bonus = 1): Racer {
  return {
    speed,
    difficulty,
    bonus,
    driver: { stats: { speed: 3 } },
  } as unknown as Racer;
}

describe("SpeedometerComponent", () => {
  let current: Racer | null;

  function create() {
    const fixture = TestBed.createComponent(SpeedometerComponent);
    fixture.componentRef.setInput("kart", () => current);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    current = null;
    TestBed.configureTestingModule({ imports: [SpeedometerComponent] });
  });

  /** The needle's angle (degrees) as written in its style */
  const needle = (el: HTMLElement) =>
    parseFloat(
      /rotate\((-?[\d.]+)deg\)/.exec(
        el.querySelector<SVGGElement>(".needle")!.style.transform
      )?.[1] ?? "NaN"
    );
  const text = (el: HTMLElement, selector: string) =>
    el.querySelector(selector)!.textContent;

  it("rests at 0 without a kart", () => {
    const fixture = create();
    fixture.componentInstance.update(1000);
    expect(needle(fixture.nativeElement)).toBe(-120);
    expect(text(fixture.nativeElement, ".value")).toBe("0");
  });

  it("shows the speed in km/h and the class, the needle on its angle", async () => {
    // 100cc at its top speed: 209.6 / 150 px per tick, 101 km/h on a 130 dial
    current = kart(209.6 / Difficulty.cc100, Difficulty.cc100);
    const fixture = create();
    const component = fixture.componentInstance;
    component.update(0);
    // (eased: there after a while)
    for (let t = 16; t <= 1000; t += 16) {
      component.update(t);
    }
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    expect(text(el, ".value")).toBe("101");
    expect(text(el, ".unit")).toBe("KM/H");
    expect(text(el, ".cc")).toBe("100cc");
    expect(needle(el)).toBeCloseTo(needleAngle(101, 130), 0);
    expect(el.querySelector(".dial")!.classList.contains("boost")).toBe(false);
    expect(el.getAttribute("aria-label")).toBe("Compteur de vitesse, 100cc");
  });

  it("follows a new class at once: a 200cc dial", async () => {
    current = kart(0, Difficulty.cc100);
    const fixture = create();
    fixture.componentInstance.update(0);
    await fixture.whenStable();
    expect(text(fixture.nativeElement, ".cc")).toBe("100cc");
    current = kart(0, Difficulty.cc200);
    fixture.componentInstance.update(16);
    await fixture.whenStable();
    expect(text(fixture.nativeElement, ".cc")).toBe("200cc");
    expect(fixture.componentInstance.scale().max).toBe(230);
  });

  it("turns gold with TURBO during a boost", () => {
    current = kart(3, Difficulty.cc100, 1.5);
    const fixture = create();
    fixture.componentInstance.update(0);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector(".dial")!.classList.contains("boost")).toBe(true);
    expect(text(el, ".unit")).toBe("TURBO");
    current = kart(1, Difficulty.cc100);
    fixture.componentInstance.update(16);
    expect(el.querySelector(".dial")!.classList.contains("boost")).toBe(false);
    expect(text(el, ".unit")).toBe("KM/H");
  });
});
