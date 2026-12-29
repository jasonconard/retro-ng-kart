import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ABILITIES } from "../../../engine/hub/progression/abilities";
import { AudioService } from "../../../engine/services/audio.service";
import { GamepadService } from "../../../engine/services/gamepad.service";
import { SettingsService } from "../../../shared/services/settings.service";
import { POWER_CARD_TIME, PowerCardComponent } from "./power-card.component";

describe("PowerCardComponent", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [
        { provide: AudioService, useValue: { setVolumes: vi.fn() } },
        { provide: GamepadService, useValue: { active: signal(false) } },
      ],
    });
    TestBed.inject(SettingsService).update({ language: "fr" });
  });
  afterEach(() => vi.useRealTimers());

  const open = (power: string) => {
    const fixture = TestBed.createComponent(PowerCardComponent);
    fixture.componentRef.setInput("power", power);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fixture.detectChanges();
    return { fixture, closed, page: fixture.nativeElement as HTMLElement };
  };
  const enter = () => new KeyboardEvent("keydown", { key: "Enter" });

  it("dessine chaque pouvoir, avec son nom et son geste", () => {
    for (const { id, name } of ABILITIES) {
      const { page, fixture } = open(id);
      expect(page.querySelector(".name")?.textContent).toBe(name);
      expect(page.querySelector(".how")?.textContent?.trim()).toBeTruthy();
      // (son décor avant le kart)
      expect(
        page
          .querySelector(".scene")
          ?.firstElementChild?.classList.contains("place")
      ).toBe(false);
      fixture.destroy();
    }
  });

  it("se ferme seule au bout de cinq secondes", () => {
    const { closed } = open("vol");
    vi.advanceTimersByTime(POWER_CARD_TIME - 10);
    expect(closed).not.toHaveBeenCalled();
    vi.advanceTimersByTime(20);
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it("se passe, mais pas d'un appui qui traînait", () => {
    const { closed, fixture } = open("rapetisser");
    fixture.componentInstance.onKey(enter());
    expect(closed).not.toHaveBeenCalled();
    vi.advanceTimersByTime(600);
    fixture.componentInstance.onKey(enter());
    expect(closed).toHaveBeenCalledTimes(1);
  });
});
