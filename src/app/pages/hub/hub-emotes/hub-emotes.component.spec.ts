import { ComponentFixture, TestBed } from "@angular/core/testing";
import { HubEmotesComponent } from "./hub-emotes.component";
import { MultiService } from "../../../engine/multi/multi.service";
import { EMOTES } from "../../../engine/multi/emotes";
import { SettingsService } from "../../../shared/services/settings.service";
import { AudioService } from "../../../engine/services/audio.service";

function key(code: string, key = code): KeyboardEvent {
  return new KeyboardEvent("keydown", { code, key, cancelable: true });
}

describe("HubEmotesComponent", () => {
  let fixture: ComponentFixture<HubEmotesComponent>;
  let wheel: HubEmotesComponent;
  let element: HTMLElement;
  let sent: string[];

  beforeEach(async () => {
    sent = [];
    TestBed.configureTestingModule({
      providers: [
        { provide: AudioService, useValue: { setVolumes: vi.fn() } },
        {
          provide: MultiService,
          useValue: {
            sendEmote: (id: string) => {
              sent.push(id);
              return true;
            },
          },
        },
      ],
    });
    // (the emotes' names checked in French)
    TestBed.inject(SettingsService).update({ language: "fr" });
    fixture = TestBed.createComponent(HubEmotesComponent);
    fixture.componentRef.setInput("keys", true);
    wheel = fixture.componentInstance;
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it("opens with T, shows the six emotes with their keys, closes with Escape", async () => {
    expect(wheel.onKey(key("KeyT", "t"))).toBe(true);
    await fixture.whenStable();
    const buttons = element.querySelectorAll("[data-emote]");
    expect(buttons.length).toBe(EMOTES.length);
    expect(buttons[0].textContent).toContain("1");
    expect(buttons[0].textContent).toContain("Salut");
    expect(wheel.onKey(key("Escape"))).toBe(true);
    await fixture.whenStable();
    expect(element.querySelector("[data-emote]")).toBeNull();
    // (closed: Escape is the page's)
    expect(wheel.onKey(key("Escape"))).toBe(false);
  });

  it("sends with 1 to 6, the wheel open or not, then waits a moment", async () => {
    expect(wheel.onKey(key("Digit2", "2"))).toBe(true);
    expect(sent).toEqual(["gg"]);
    wheel.toggle();
    await fixture.whenStable();
    const button =
      element.querySelector<HTMLButtonElement>("[data-emote=fire]");
    expect(button?.disabled).toBe(true);
    wheel.onKey(key("Digit6", "6"));
    expect(sent).toEqual(["gg", "race"]);
    expect(wheel.open()).toBe(false);
  });

  it("leaves the other keys to the page", () => {
    expect(wheel.onKey(key("KeyM", "m"))).toBe(false);
    expect(wheel.onKey(key("Enter"))).toBe(false);
    expect(wheel.onKey(key("Digit0", "0"))).toBe(false);
  });
});
