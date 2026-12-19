import { ComponentFixture, TestBed } from "@angular/core/testing";
import { HeartsArcComponent } from "./hearts-arc.component";
import { HEART_BURST_TIME } from "./hearts-arc";

describe("HeartsArcComponent: the shared hearts' arc", () => {
  let fixture: ComponentFixture<HeartsArcComponent>;
  let element: HTMLElement;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ imports: [HeartsArcComponent] });
    fixture = TestBed.createComponent(HeartsArcComponent);
    element = fixture.nativeElement;
  });

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
  });

  function show(hp: number, max: number) {
    fixture.componentRef.setInput("hp", hp);
    fixture.componentRef.setInput("max", max);
    fixture.detectChanges();
  }

  function hearts(): string[] {
    return [...element.querySelectorAll(".heart")].map((heart) =>
      heart.className.replace("heart ", "")
    );
  }

  it("draws `max` hearts on the arc, `hp` full, its host the arc's anchor", () => {
    show(2, 3);
    expect(hearts()).toEqual(["full", "full", "empty"]);
    expect(element.classList).toContain("hearts-slot");
    expect(element.getAttribute("role")).toBe("img");
    expect(element.getAttribute("aria-label")).toBe("Tes cœurs : 2 sur 3");
    const middle = element.querySelectorAll<HTMLElement>(".heart")[1];
    expect(middle.style.transform).toContain("rotate(0deg)");
  });

  it("bursts a lost heart a moment, then empties it; the last one beats", () => {
    show(3, 3);
    show(2, 3);
    expect(hearts()).toEqual(["full", "full", "burst"]);
    expect(element.querySelectorAll(".heart-flash").length).toBe(1);
    vi.advanceTimersByTime(HEART_BURST_TIME + 10);
    fixture.detectChanges();
    expect(hearts()).toEqual(["full", "full", "empty"]);
    show(1, 3);
    vi.advanceTimersByTime(HEART_BURST_TIME + 10);
    fixture.detectChanges();
    expect(hearts()).toEqual(["beat", "empty", "empty"]);
  });

  it("bursts the last heart on a knock-out", () => {
    show(1, 3);
    show(0, 3);
    expect(hearts()).toEqual(["burst", "empty", "empty"]);
  });
});
