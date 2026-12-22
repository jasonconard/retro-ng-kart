import { TestBed } from "@angular/core/testing";
import { HelpPanelComponent } from "./help-panel.component";
import { HELP_ITEMS } from "../../../shared/help/help-items";
import { HELP_TIPS } from "../../../shared/help/help-tips";
import { SettingsService } from "../../../shared/services/settings.service";
import { AudioService } from "../../../engine/services/audio.service";

describe("HelpPanelComponent", () => {
  let element: HTMLElement;
  let panel: HelpPanelComponent;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: { setVolumes: vi.fn() } }],
    });
    TestBed.inject(SettingsService).update({ language: "fr" });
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

  it("en anglais, aucune fiche ni libellé en français", () => {
    TestBed.inject(SettingsService).update({ language: "en" });
    TestBed.tick();
    // (accents, French quotes, French little words)
    const french =
      /[«»àâçèéêëîïôùûœ]|\b(le|la|les|des|une|tu|ton|ta|toi|et|ou|objet|astuces?)\b/i;
    const text = () => {
      TestBed.tick();
      return element.textContent ?? "";
    };
    const labels = () =>
      [...element.querySelectorAll("[aria-label]")]
        .map((e) => e.getAttribute("aria-label"))
        .join(" ");
    expect(text()).toContain("Items");
    expect(text()).not.toMatch(french);
    panel.open(0);
    for (let i = 0; i < HELP_ITEMS.length; i++) {
      expect(text()).not.toMatch(french);
      expect(labels()).not.toMatch(french);
      panel.step(1);
    }
    panel.close();
    panel.selectTab("tips");
    expect(text()).not.toMatch(french);
    panel.open(0);
    for (let i = 0; i < HELP_TIPS.length; i++) {
      expect(text()).not.toMatch(french);
      expect(labels()).not.toMatch(french);
      panel.step(1);
    }
  });
});
