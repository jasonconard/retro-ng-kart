import { TestBed } from "@angular/core/testing";
import { AppVisibilityService } from "./app-visibility.service";
import { AudioService } from "../../engine/services/audio.service";

/** The app sent behind (as a phone or another tab does) */
function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", {
    value: state,
    configurable: true,
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

describe("AppVisibilityService", () => {
  let audio: {
    suspend: ReturnType<typeof vi.fn>;
    resume: ReturnType<typeof vi.fn>;
  };
  let service: AppVisibilityService;

  beforeEach(() => {
    audio = {
      suspend: vi.fn(() => Promise.resolve()),
      resume: vi.fn(() => Promise.resolve(true)),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: audio }],
    });
    service = TestBed.inject(AppVisibilityService);
  });

  afterEach(() => {
    setVisibility("visible");
    TestBed.resetTestingModule();
  });

  it("suspends every sound when hidden, resumes it when shown", async () => {
    const told: boolean[] = [];
    service.hidden$.subscribe((h) => told.push(h));

    setVisibility("hidden");
    expect(service.hidden()).toBe(true);
    expect(audio.suspend).toHaveBeenCalledTimes(1);
    expect(audio.resume).not.toHaveBeenCalled();

    setVisibility("visible");
    expect(service.hidden()).toBe(false);
    expect(audio.resume).toHaveBeenCalledTimes(1);
    expect(told).toEqual([true, false]);
  });

  it("tells a change once (pagehide after visibilitychange)", () => {
    const told: boolean[] = [];
    service.hidden$.subscribe((h) => told.push(h));
    setVisibility("hidden");
    window.dispatchEvent(new Event("pagehide"));
    expect(told).toEqual([true]);
    expect(audio.suspend).toHaveBeenCalledTimes(1);
  });

  it("hides on pagehide, shows again on pageshow", () => {
    window.dispatchEvent(new Event("pagehide"));
    expect(service.hidden()).toBe(true);
    window.dispatchEvent(new Event("pageshow"));
    expect(service.hidden()).toBe(false);
  });

  it("refused by the browser: resumes the sound at the next touch", async () => {
    audio.resume.mockResolvedValueOnce(false);
    setVisibility("hidden");
    setVisibility("visible");
    await Promise.resolve();
    await Promise.resolve();
    expect(audio.resume).toHaveBeenCalledTimes(1);

    document.dispatchEvent(new Event("pointerdown"));
    expect(audio.resume).toHaveBeenCalledTimes(2);
    await Promise.resolve();
    await Promise.resolve();
    // (running now: no more tries)
    document.dispatchEvent(new Event("pointerdown"));
    expect(audio.resume).toHaveBeenCalledTimes(2);
  });
});
