import { TestBed } from "@angular/core/testing";
import { Component } from "@angular/core";
import { padGlyph } from "./pad-key.component";
import {
  KeyHint,
  MenuScreenComponent,
} from "../../menu/ui/menu-screen.component";
import { GamepadService } from "../../engine/services/gamepad.service";
import { AudioService } from "../../engine/services/audio.service";
import { GameService } from "../../engine/services/game.service";
import { Racer } from "../../engine/models/racer";
import { Driver } from "../../engine/models/driver";

@Component({
  imports: [MenuScreenComponent],
  template: `<app-menu-screen
    title="Test"
    [keys]="keys" />`,
})
class HostComponent {
  keys: KeyHint[] = [
    { key: "← ↑ → ↓", label: "Choisir" },
    { key: "M", label: "Couper le son" },
    { key: "↵", label: "Valider" },
    { key: "Échap", label: "Retour" },
  ];
}

describe("the pad's hints", () => {
  it("gives each menu key its pad button", () => {
    expect(padGlyph("↵")).toBe("A");
    expect(padGlyph("Échap")).toBe("B");
    expect(padGlyph("↑ ↓")).toBe("cross");
    expect(padGlyph("Tab")).toBe("LB RB");
    expect(padGlyph("C")).toBe("Y");
    expect(padGlyph("M")).toBeNull();
  });

  it("shows the pad's buttons in the menus' bar while a pad is played with", async () => {
    TestBed.configureTestingModule({
      imports: [HostComponent],
      // (the keys' names read in the game's language: the settings, without sound)
      providers: [{ provide: AudioService, useValue: { setVolumes: vi.fn() } }],
    });
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelectorAll(".key-hint kbd").length).toBe(4);
    expect(element.querySelector("app-pad-button")).toBeNull();

    TestBed.inject(GamepadService).active.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(element.querySelectorAll(".key-hint kbd").length).toBe(0);
    // (M has no button: its hint hidden)
    expect(element.querySelectorAll(".key-hint").length).toBe(3);
    expect(element.querySelector(".pad-A")?.textContent).toBe("A");
    expect(element.querySelector(".pad-B")?.textContent).toBe("B");
    expect(element.querySelector(".pad-cross")).not.toBeNull();
  });
});

describe("the race's pause", () => {
  it("moves the karts' running clocks on by the time paused", () => {
    const racer = new Racer({
      driver: { stats: { traction: 1 } } as Driver,
      rotation: 0,
    });
    racer.turboUntil = 1500;
    racer.spinUntil = 500; // (over before the pause)
    racer.jumpStart = 900;
    racer.fallStart = -1;
    GameService.shiftClocks(racer, 1000, 3000);
    expect(racer.turboUntil).toBe(4500);
    expect(racer.spinUntil).toBe(500);
    expect(racer.jumpStart).toBe(3900);
    expect(racer.fallStart).toBe(-1);
  });
});
