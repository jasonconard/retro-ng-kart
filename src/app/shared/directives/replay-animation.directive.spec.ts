import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ReplayAnimationDirective } from "./replay-animation.directive";

@Component({
  imports: [ReplayAnimationDirective],
  template: `<span [kartReplayAnimation]="key()">{{ key() }}</span>`,
})
class HostComponent {
  key = signal(3);
}

describe("ReplayAnimationDirective", () => {
  it("replays the animation when the key changes, keeping the element", async () => {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const span: HTMLElement = fixture.nativeElement.querySelector("span");
    // (each replay: the style read while the animation is taken off)
    const during: string[] = [];
    vi.spyOn(span, "offsetWidth", "get").mockImplementation(() => {
      during.push(span.style.animationName);
      return 0;
    });

    // The first value plays as the element appears: nothing to replay
    expect(during).toEqual([]);

    fixture.componentInstance.key.set(2);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector("span")).toBe(span);
    expect(during).toEqual(["none"]);
    expect(span.style.animationName).toBe("");

    fixture.componentInstance.key.set(2);
    await fixture.whenStable();
    expect(during).toEqual(["none"]);
  });
});
