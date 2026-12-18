import { TestBed } from "@angular/core/testing";
import { HelpPanelComponent } from "./help-panel.component";
import { HELP_ITEMS } from "../../../shared/help/help-items";
import { HELP_TIPS } from "../../../shared/help/help-tips";

describe("HelpPanelComponent", () => {
  let element: HTMLElement;
  let panel: HelpPanelComponent;

  beforeEach(async () => {
    const fixture = TestBed.createComponent(HelpPanelComponent);
    fixture.componentRef.setInput("active", true);
    element = fixture.nativeElement;
    panel = fixture.componentInstance;
    await fixture.whenStable();
  });

  const key = (k: string) =>
    panel.onKey(new KeyboardEvent("keydown", { key: k }));
  const title = () => {
    TestBed.tick();
    return element.querySelector(".titles h3")?.textContent?.trim();
  };

  it("lists the 19 objects and filters them by kind", () => {
    expect(element.querySelectorAll(".item")).toHaveLength(19);
    panel.selectFilter("trap");
    TestBed.tick();
    expect(element.querySelectorAll(".item")).toHaveLength(2);
  });

  it("opens a card and goes to the previous / next one", () => {
    key("ArrowRight");
    key("Enter");
    expect(title()).toBe(HELP_ITEMS[1].name);
    key("ArrowRight");
    expect(title()).toBe(HELP_ITEMS[2].name);
    key("ArrowLeft");
    key("ArrowLeft");
    expect(title()).toBe(HELP_ITEMS[0].name);
    // (before the first: the last)
    key("ArrowLeft");
    expect(title()).toBe(HELP_ITEMS[18].name);
    expect(element.querySelector(".counter")?.textContent).toContain("19 / 19");
    expect(key("Escape")).toBe(true);
    TestBed.tick();
    expect(element.querySelector(".grid")).toBeTruthy();
  });

  it("switches to the tips with F, opens one, leaves ← to the column", () => {
    key("f");
    TestBed.tick();
    expect(element.querySelectorAll(".tip-row:not(.soon)")).toHaveLength(
      HELP_TIPS.length
    );
    expect(element.textContent).toContain("Plus d'astuces à venir");
    key("ArrowDown");
    key("Enter");
    expect(title()).toBe(HELP_TIPS[1].title);
    key("Escape");
    expect(key("ArrowLeft")).toBe(false);
  });
});
