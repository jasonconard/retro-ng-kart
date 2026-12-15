import { TestBed } from "@angular/core/testing";
import { RacePauseComponent } from "./race-pause.component";
import { AudioService } from "../../../engine/services/audio.service";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";

describe("RacePauseComponent", () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [RacePauseComponent],
      providers: [
        { provide: AudioService, useValue: { setVolumes: vi.fn() } },
        {
          provide: MenuSfxService,
          useValue: { setOverlay: vi.fn(), play: vi.fn() },
        },
      ],
    }).compileComponents();
  });

  const create = async (together: boolean) => {
    const fixture = TestBed.createComponent(RacePauseComponent);
    fixture.componentRef.setInput("together", together);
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
      "giveUp",
      "options",
    ]);
    pause.onKey(new KeyboardEvent("keydown", { key: "ArrowDown" }));
    pause.onKey(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(restart).toHaveBeenCalledTimes(1);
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
