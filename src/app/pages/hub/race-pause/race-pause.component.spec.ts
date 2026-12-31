import { TestBed } from "@angular/core/testing";
import { SettingsService } from "../../../shared/services/settings.service";
import { RacePauseComponent } from "./race-pause.component";
import { AudioService } from "../../../engine/services/audio.service";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { arenaPauseInfo } from "./pause-info";

describe("RacePauseComponent", () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [RacePauseComponent],
      providers: [
        {
          provide: AudioService,
          useValue: { setSound: () => undefined, setVolumes: vi.fn() },
        },
        {
          provide: MenuSfxService,
          useValue: { setOverlay: vi.fn(), play: vi.fn() },
        },
      ],
    }).compileComponents();
  });

  const create = async (together: boolean) => {
    TestBed.inject(SettingsService).update({ language: "fr" });
    const fixture = TestBed.createComponent(RacePauseComponent);
    fixture.componentRef.setInput("together", together);
    fixture.componentRef.setInput(
      "info",
      arenaPauseInfo(
        "battle",
        "Cratère",
        {
          game: "battle",
          hearts: 4,
          maxHearts: 5,
          left: 5,
          rivals: [],
          lastOut: null,
          hitsGiven: 0,
        },
        134,
        true
      )
    );
    await fixture.whenStable();
    return fixture;
  };

  it("resumes, restarts or gives up from the keys", async () => {
    const fixture = await create(false);
    const pause = fixture.componentInstance;
    const restart = vi.fn();
    pause.restart.subscribe(restart);
    expect(pause.actions().map((a) => a.id)).toEqual([
      "resume",
      "restart",
      "options",
      "giveUp",
    ]);
    pause.onKey(new KeyboardEvent("keydown", { key: "ArrowDown" }));
    pause.onKey(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(restart).toHaveBeenCalledTimes(1);
  });

  it("shows the arena's game, its place, its pills and its rules", async () => {
    const fixture = await create(false);
    const text = (fixture.nativeElement as HTMLElement).textContent ?? "";
    expect(text).toContain("Arène en pause · Bataille");
    expect(text).toContain("Cratère");
    expect(text).toContain("2:14 restantes");
    expect(text).toContain("5 en lice");
    expect(text).toContain("4 cœurs");
    expect(text).toContain("Rappel · Bataille");
    expect(text).toContain("Chaque objet reçu coûte un cœur");
    expect(text).toContain("La partie ne compte pas.");
  });

  it("has no restart together, and its options go back with Escape", async () => {
    const fixture = await create(true);
    const pause = fixture.componentInstance;
    expect(pause.actions().map((a) => a.id)).not.toContain("restart");
    pause.run("options");
    await fixture.whenStable();
    expect(
      fixture.nativeElement.querySelector("app-options-panel")
    ).not.toBeNull();
    // (from the lines: Escape back to the sections, again: out of the options)
    pause.onKey(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(pause.optionsOpen()).toBe(true);
    pause.onKey(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(pause.optionsOpen()).toBe(false);
  });
});
