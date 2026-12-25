import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { statTrends } from "../../pages/workshop/garage-board.component";
import { PAUSE_TABS } from "../../pages/hub/hub-pause/hub-pause.component";
import { tabEnterClass } from "./pause-tabs";
import {
  STAGGER_MAX,
  StaggerDirective,
  staggerIndex,
} from "./stagger.directive";

@Component({
  imports: [StaggerDirective],
  template: `@for (n of items; track n) {
    <i
      [appStagger]="$index"
      [staggerKind]="$index ? 'rise' : 'pop'"></i>
  }`,
})
class ListComponent {
  items = Array.from({ length: 12 }, (_, i) => i);
}

describe("menu motion", () => {
  it("caps a list item's index at 8 (the rest arrive together)", () => {
    expect(STAGGER_MAX).toBe(8);
    expect(staggerIndex(0)).toBe(0);
    expect(staggerIndex(5)).toBe(5);
    expect(staggerIndex(8)).toBe(8);
    expect(staggerIndex(30)).toBe(8);
    expect(staggerIndex(-2)).toBe(0);
  });

  it("sets each item's capped index and its class", () => {
    const fixture = TestBed.createComponent(ListComponent);
    fixture.detectChanges();
    const items = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll("i"),
    ];
    expect(items.map((i) => i.style.getPropertyValue("--i"))).toEqual([
      "0",
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "8",
      "8",
      "8",
    ]);
    expect(items[0].classList.contains("mm-pop")).toBe(true);
    expect(items[3].classList.contains("mm-rise")).toBe(true);
  });

  it("brings a tab's content from the side of the tab chosen", () => {
    const order = PAUSE_TABS.map((t) => t.id);
    expect(tabEnterClass(order, undefined, "map")).toBe("mm-content-in");
    expect(tabEnterClass(order, "map", "progression")).toBe("mm-from-right");
    expect(tabEnterClass(order, "options", "map")).toBe("mm-from-left");
    expect(tabEnterClass(order, "garage", "progression")).toBe("mm-from-left");
    expect(tabEnterClass(order, "progression", "options")).toBe(
      "mm-from-right"
    );
  });

  it("tells the garage's stats that went up or down", () => {
    expect(statTrends(undefined, { speed: 4 })).toEqual({ speed: undefined });
    const first = statTrends({ speed: 4, grip: 3 }, { speed: 5, grip: 3 });
    expect(first).toEqual({
      speed: { down: false, stamp: 1 },
      grip: undefined,
    });
    const second = statTrends(
      { speed: 5, grip: 3 },
      { speed: 5, grip: 2 },
      first
    );
    expect(second).toEqual({
      speed: { down: false, stamp: 1 },
      grip: { down: true, stamp: 1 },
    });
  });
});
