import { TestBed } from "@angular/core/testing";
import { OptionsPanelComponent } from "./options-panel.component";
import { SettingsService } from "../../../shared/services/settings.service";
import { AudioService } from "../../../engine/services/audio.service";
import { SaveService } from "../../../shared/services/save.service";

describe("OptionsPanelComponent", () => {
  let element: HTMLElement;
  let panel: OptionsPanelComponent;
  let settings: SettingsService;
  const saves = { exportSave: vi.fn(), importSave: vi.fn(), reset: vi.fn() };

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [OptionsPanelComponent],
      providers: [
        { provide: AudioService, useValue: { setVolumes: vi.fn() } },
        { provide: SaveService, useValue: saves },
      ],
    }).compileComponents();
    settings = TestBed.inject(SettingsService);
    settings.update({ language: "fr" });
    const fixture = TestBed.createComponent(OptionsPanelComponent);
    element = fixture.nativeElement;
    panel = fixture.componentInstance;
    await fixture.whenStable();
  });

  const key = (k: string) =>
    panel.onKey(new KeyboardEvent("keydown", { key: k }));

  it("changes the language from Général, the page in English at once", async () => {
    expect(element.querySelector(".title")?.textContent).toContain("Général");
    key("ArrowRight");
    expect(settings.settings().language).toBe("en");
    TestBed.tick();
    expect(element.querySelector(".title")?.textContent).toContain("General");
  });

  it("moves through the sections and changes a volume", () => {
    panel.selectSection("sound");
    const before = settings.settings().masterVolume;
    key("ArrowLeft");
    expect(settings.settings().masterVolume).toBe(Math.max(0, before - 1));
    key("Escape");
    expect(panel.focus()).toBe(-1);
    key("ArrowDown");
    expect(panel.section()).toBe("display");
    key("ArrowUp");
    expect(panel.section()).toBe("sound");
    key("ArrowRight");
    expect(panel.focus()).toBe(0);
    // (a switch: ← back to the column)
    panel.selectSection("display");
    const toggle = panel.rows().findIndex((row) => row.kind === "toggle");
    panel.focus.set(toggle);
    key("ArrowLeft");
    expect(panel.focus()).toBe(-1);
    // (the column: Escape left to the pause, to close it)
    expect(key("Escape")).toBe(false);
  });

  it("asks before going back to the title, and before erasing", () => {
    const quit = vi.fn();
    panel.quit.subscribe(quit);
    panel.focus.set(panel.rows().length);
    key("Enter");
    expect(panel.confirming()).toBe("quit");
    key("Escape");
    expect(quit).not.toHaveBeenCalled();
    panel.confirming.set("quit");
    key("Enter");
    expect(quit).toHaveBeenCalledTimes(1);
    panel.confirming.set("all");
    panel.confirm();
    expect(saves.reset).toHaveBeenCalledWith("all");
  });
});
