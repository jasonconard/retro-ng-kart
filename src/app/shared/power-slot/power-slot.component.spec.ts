import { TestBed } from "@angular/core/testing";
import { AudioService } from "../../engine/services/audio.service";
import { POWERS, ROLL_TIME, powerIcon } from "../../engine/models/power";
import {
  PowerSlotComponent,
  REEL_STEPS,
  reelStrip,
} from "./power-slot.component";

describe("the object's roulette", () => {
  it("scrolls random objects, never the same twice in a row, onto the one drawn", () => {
    const strip = reelStrip("lightning");
    expect(strip).toHaveLength(REEL_STEPS + 1);
    expect(strip.at(-1)).toBe("lightning");
    for (let i = 1; i < REEL_STEPS; i++) {
      expect(strip[i]).not.toBe(strip[i - 1]);
    }
    // (not drawn yet, a guest waiting for the host: it stops on one of its own)
    expect(reelStrip(null).at(-1)).toBeTruthy();
  });

  it("turns while drawn (its length the engine's), then shows the object and its name", async () => {
    // (the key's name read in the game's language: the settings, without sound)
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: { setVolumes: vi.fn() } }],
    });
    const fixture = TestBed.createComponent(PowerSlotComponent);
    fixture.componentRef.setInput("power", "carrot");
    fixture.componentRef.setInput("uses", 1);
    fixture.componentRef.setInput("rolling", true);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const reel = el.querySelector<HTMLElement>(".reel");
    expect(reel?.style.getPropertyValue("--roll")).toBe(`${ROLL_TIME}ms`);
    const icons = [...el.querySelectorAll<HTMLImageElement>(".strip img")];
    expect(icons).toHaveLength(REEL_STEPS + 1);
    expect(icons.at(-1)?.getAttribute("src")).toBe(POWERS.carrot.icon);
    // (nothing told of the object while it turns)
    expect(el.querySelector(".name")).toBeNull();

    fixture.componentRef.setInput("rolling", false);
    fixture.detectChanges();
    expect(el.querySelector(".reel")).toBeNull();
    expect(el.querySelector(".icon")?.getAttribute("src")).toBe(
      POWERS.carrot.icon
    );
    expect(el.querySelector(".name")?.textContent).toContain(
      POWERS.carrot.name
    );
  });

  it("a guest's roulette: the object drawn by the host lands on its last icon", () => {
    const fixture = TestBed.createComponent(PowerSlotComponent);
    fixture.componentRef.setInput("rolling", true);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const first = [...el.querySelectorAll("img")].map((i) => i.src);
    fixture.componentRef.setInput("power", "shuriken");
    fixture.detectChanges();
    const now = [...el.querySelectorAll<HTMLImageElement>(".strip img")];
    // (the same objects scroll past, only where it stops changes)
    expect(now.slice(0, -1).map((i) => i.src)).toEqual(first.slice(0, -1));
    expect(now.at(-1)?.getAttribute("src")).toBe(POWERS.shuriken.icon);
  });

  it("tells an object kept in hand (Hat Trick's talent), once more at each", () => {
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: { setVolumes: vi.fn() } }],
    });
    const fixture = TestBed.createComponent(PowerSlotComponent);
    fixture.componentRef.setInput("power", "carrot");
    fixture.componentRef.setInput("uses", 1);
    fixture.componentRef.setInput("rolling", false);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector(".kept")).toBeNull();
    fixture.componentRef.setInput("kept", 1);
    fixture.detectChanges();
    const first = el.querySelector(".kept");
    expect(first?.textContent).toContain("!");
    // (un autre : un élément neuf, son animation repart)
    fixture.componentRef.setInput("kept", 2);
    fixture.detectChanges();
    expect(el.querySelectorAll(".kept")).toHaveLength(1);
    expect(el.querySelector(".kept")).not.toBe(first);
  });

  it("its icon shows as many objects as are left, told in figures past what it can show", () => {
    expect([3, 2, 1].map((n) => powerIcon("tripleStar", n))).toEqual(
      ["-3", "-2", ""].map((n) => `assets/img/powers/shooting-star${n}.png`)
    );
    expect(powerIcon("tripleMissile", 1)).toBe(POWERS.missile.icon);
    const fixture = TestBed.createComponent(PowerSlotComponent);
    fixture.componentRef.setInput("power", "shuriken");
    fixture.componentRef.setInput("uses", 2);
    fixture.componentRef.setInput("keyHint", false);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector("img")?.src).toContain("shuriken-2.png");
    expect(el.querySelector(".uses")).toBeNull();
    // (a boss's rockets)
    fixture.componentRef.setInput("power", "missile");
    fixture.componentRef.setInput("uses", 5);
    fixture.detectChanges();
    expect(el.querySelector(".uses")?.textContent).toContain("5");
  });
});
