import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ABILITIES } from "../../../engine/hub/progression/abilities";
import { AudioService } from "../../../engine/services/audio.service";
import { GamepadService } from "../../../engine/services/gamepad.service";
import { SettingsService } from "../../../shared/services/settings.service";
import { LoanCardComponent } from "./loan-card.component";

describe("LoanCardComponent", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AudioService, useValue: { setVolumes: vi.fn() } },
        { provide: GamepadService, useValue: { active: signal(false) } },
      ],
    });
    TestBed.inject(SettingsService).update({ language: "fr" });
  });

  const page = (power: string) => {
    const fixture = TestBed.createComponent(LoanCardComponent);
    fixture.componentRef.setInput("power", power);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it("dit le nom et le geste de chaque capacité", () => {
    for (const { id, name } of ABILITIES) {
      const card = page(id);
      expect(card.querySelector(".name")?.textContent).toBe(name);
      expect(card.querySelector(".how")?.textContent?.trim()).toBeTruthy();
    }
  });

  it("montre la touche qui sert, aucune quand la course fait tout", () => {
    expect(page("planeur").querySelector("app-key-cap")).not.toBeNull();
    expect(page("amphibie").querySelector("app-key-cap")).toBeNull();
    expect(page("rapetisser").querySelector("app-key-cap")).toBeNull();
    expect(page("rapetisser").textContent).toContain("Rien à presser");
  });
});
