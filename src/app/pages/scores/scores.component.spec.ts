import { AudioService } from "../../engine/services/audio.service";
import { TestBed } from "@angular/core/testing";
import { signal } from "@angular/core";
import { Subject } from "rxjs";
import { ControlsService } from "../../engine/services/controls.service";
import { GamepadService } from "../../engine/services/gamepad.service";
import { ScoresComponent } from "./scores.component";
import { RaceResult } from "../../engine/models/raceResult";
import { GameMode } from "../../engine/models/rules";

const RESULT: RaceResult = {
  mode: GameMode.race,
  position: 1,
  raceTime: 151_840,
  lapTimes: [50_000, 49_620, 52_220],
  points: 0,
  itemNb: 0,
  standings: Array.from({ length: 8 }, (_, i) => ({
    position: i + 1,
    name: i === 0 ? "Loki" : `Pilote ${i}`,
    driverId: i === 0 ? "loki" : "tooney",
    isPlayer: i === 0,
    time: 151_840 + i * 1000,
  })),
};

describe("ScoresComponent", () => {
  async function create() {
    await TestBed.configureTestingModule({
      imports: [ScoresComponent],
      providers: [
        { provide: AudioService, useValue: { setVolumes: vi.fn() } },
        { provide: ControlsService, useValue: { isTouchDevice: false } },
        {
          provide: GamepadService,
          useValue: { active: signal(false), pressed$: new Subject() },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ScoresComponent);
    fixture.componentRef.setInput("result", RESULT);
    fixture.componentRef.setInput("course", "Circuit du phare");
    fixture.componentRef.setInput("coins", 80);
    await fixture.whenStable();
    return fixture;
  }

  it("shows the standings, a touch skips to the end, then « Continuer » after 0.4 s", async () => {
    vi.useFakeTimers({ toFake: ["performance"] });
    try {
      const fixture = await create();
      const host = fixture.nativeElement as HTMLElement;
      const scores = fixture.componentInstance;
      const continued = vi.fn();
      scores.continued.subscribe(continued);
      expect(host.querySelectorAll(".row").length).toBe(8);
      expect(host.querySelector(".row.me .name")?.textContent).toContain(
        "Loki (toi)"
      );
      expect(host.querySelector(".title")?.textContent).toContain("VICTOIRE");
      expect(scores.step()).toBe(1);
      // (a button during the appearance: a skip only)
      (host.querySelector(".btn.gold") as HTMLButtonElement).click();
      await fixture.whenStable();
      expect(scores.step()).toBe(5);
      expect(host.classList.contains("skipped")).toBe(true);
      expect(continued).not.toHaveBeenCalled();
      expect(host.querySelector(".reward b")?.textContent).toBe("+80");
      vi.advanceTimersByTime(400);
      (host.querySelector(".btn.gold") as HTMLButtonElement).click();
      expect(continued).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("la flèche gauche tient « Rejouer », Entrée le prend", async () => {
    vi.useFakeTimers({ toFake: ["performance"] });
    try {
      const fixture = await create();
      const scores = fixture.componentInstance;
      const retry = vi.fn();
      const continued = vi.fn();
      scores.retry.subscribe(retry);
      scores.continued.subscribe(continued);
      scores.skip();
      vi.advanceTimersByTime(400);
      const press = (key: string) =>
        document.dispatchEvent(new KeyboardEvent("keydown", { key }));
      press("ArrowLeft");
      await fixture.whenStable();
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(".btn.held")
          ?.textContent
      ).toContain("Rejouer");
      press("Enter");
      expect(retry).toHaveBeenCalledTimes(1);
      expect(continued).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
