import { TestBed } from "@angular/core/testing";
import { AudioService } from "../../engine/services/audio.service";
import {
  DEFAULT_SETTINGS,
  SettingsService,
  volumeGain,
} from "./settings.service";

describe("SettingsService", () => {
  let setVolumes: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    setVolumes = vi.fn();
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: { setVolumes } }],
    });
  });

  it("starts with the defaults and applies the volumes", () => {
    const service = TestBed.inject(SettingsService);
    TestBed.tick();
    expect(service.value).toEqual(DEFAULT_SETTINGS);
    expect(setVolumes).toHaveBeenLastCalledWith(
      1,
      volumeGain(DEFAULT_SETTINGS.musicVolume),
      volumeGain(DEFAULT_SETTINGS.effectsVolume)
    );
  });

  it("keeps a change, mutes all the sounds", () => {
    const service = TestBed.inject(SettingsService);
    service.update({ muted: true, musicVolume: 4 });
    TestBed.tick();
    expect(setVolumes).toHaveBeenLastCalledWith(0, 0.5, 1);
    expect(
      JSON.parse(localStorage.getItem("retro-ng-kart.settings.v1") ?? "{}")
    ).toEqual(expect.objectContaining({ muted: true, musicVolume: 4 }));
  });

  it("resets only the keys asked", () => {
    const service = TestBed.inject(SettingsService);
    service.update({ musicVolume: 2, fpsDisplay: "perf" });
    service.reset(["musicVolume"]);
    expect(service.value.musicVolume).toBe(DEFAULT_SETTINGS.musicVolume);
    expect(service.value.fpsDisplay).toBe("perf");
  });

  it("ignores the wrong values of a save", () => {
    const clean = SettingsService.clean({
      masterVolume: 42,
      quality: "ultra",
      weather: "light",
      fpsDisplay: "yes",
      stickSensitivity: 0,
    });
    expect(clean.masterVolume).toBe(10);
    expect(clean.quality).toBe(DEFAULT_SETTINGS.quality);
    expect(clean.weather).toBe("light");
    expect(clean.fpsDisplay).toBe(DEFAULT_SETTINGS.fpsDisplay);
    expect(clean.stickSensitivity).toBe(1);
  });

  it("moves the old FPS switch to the counter's levels (on: the frames alone)", () => {
    expect(DEFAULT_SETTINGS.fpsDisplay).toBe("none");
    expect(SettingsService.clean({ showFps: true }).fpsDisplay).toBe("fps");
    expect(SettingsService.clean({ showFps: false }).fpsDisplay).toBe("none");
    expect(
      SettingsService.clean({ showFps: true, fpsDisplay: "quality" }).fpsDisplay
    ).toBe("quality");
    expect(SettingsService.clean({ fpsDisplay: "perf" }).fpsDisplay).toBe(
      "perf"
    );
  });

  it("keeps the renderer chosen, auto by default", () => {
    expect(DEFAULT_SETTINGS.renderer).toBe("auto");
    expect(SettingsService.clean({ renderer: "webgpu" }).renderer).toBe(
      "webgpu"
    );
    expect(SettingsService.clean({ renderer: "webgl2" }).renderer).toBe(
      "webgl2"
    );
    expect(SettingsService.clean({ renderer: "vulkan" }).renderer).toBe("auto");
  });

  it("moves the old classic WebGL (the old default) to auto", () => {
    expect(SettingsService.clean({ renderer: "webgl" as never }).renderer).toBe(
      "auto"
    );
  });
});
