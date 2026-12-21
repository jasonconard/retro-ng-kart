import { TestBed } from "@angular/core/testing";
import { AudioService } from "../../engine/services/audio.service";
import {
  DEFAULT_SETTINGS,
  RENDER_KEYS,
  RENDER_PRESETS,
  SETTINGS_VERSION,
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
      volumeGain(DEFAULT_SETTINGS.effectsVolume),
      volumeGain(DEFAULT_SETTINGS.ambienceVolume)
    );
  });

  it("keeps a change, mutes all the sounds", () => {
    const service = TestBed.inject(SettingsService);
    service.update({ muted: true, musicVolume: 4 });
    TestBed.tick();
    expect(setVolumes).toHaveBeenLastCalledWith(
      0,
      0.5,
      1,
      volumeGain(DEFAULT_SETTINGS.ambienceVolume)
    );
    expect(
      JSON.parse(localStorage.getItem("retro-ng-kart.settings.v1") ?? "{}")
    ).toEqual(expect.objectContaining({ muted: true, musicVolume: 4 }));
  });

  it("saves « Animations du menu » and stills the menus with a class on <html>", () => {
    const root = document.documentElement;
    const service = TestBed.inject(SettingsService);
    TestBed.tick();
    expect(service.value.menuMotion).toBe(true);
    expect(root.classList.contains("no-menu-motion")).toBe(false);
    service.update({ menuMotion: false });
    TestBed.tick();
    expect(root.classList.contains("no-menu-motion")).toBe(true);
    expect(
      JSON.parse(localStorage.getItem("retro-ng-kart.settings.v1") ?? "{}")
    ).toEqual(expect.objectContaining({ menuMotion: false }));
    service.update({ menuMotion: true });
    TestBed.tick();
    expect(root.classList.contains("no-menu-motion")).toBe(false);
  });

  it("draws the island in the drawn style by default, saved, outside the display profiles", () => {
    const service = TestBed.inject(SettingsService);
    expect(service.value.drawStyle).toBe(true);
    expect(service.value.version).toBe(SETTINGS_VERSION);
    expect(RENDER_KEYS as readonly string[]).not.toContain("drawStyle");
    const profile = service.value.renderProfile;
    service.update({ drawStyle: false });
    TestBed.tick();
    expect(service.value.renderProfile).toBe(profile);
    expect(
      JSON.parse(localStorage.getItem("retro-ng-kart.settings.v1") ?? "{}")
    ).toEqual(
      expect.objectContaining({ drawStyle: false, version: SETTINGS_VERSION })
    );
    const current = { version: SETTINGS_VERSION };
    expect(
      SettingsService.clean({ ...current, drawStyle: false }).drawStyle
    ).toBe(false);
    expect(
      SettingsService.clean({ ...current, drawStyle: "non" }).drawStyle
    ).toBe(true);
  });

  it("turns the drawn style on once in an older save, then keeps the player's choice", () => {
    // (une sauvegarde d'avant la version 2 : le style y était éteint par défaut)
    localStorage.setItem(
      "retro-ng-kart.settings.v1",
      JSON.stringify({ muted: true, drawStyle: false, drawOutlines: "off" })
    );
    const service = TestBed.inject(SettingsService);
    expect(service.value.drawStyle).toBe(true);
    expect(service.value.muted).toBe(true);
    expect(service.value.drawOutlines).toBe("off");
    expect(service.value.version).toBe(SETTINGS_VERSION);
    // (réécrite aussitôt à la nouvelle version)
    expect(
      JSON.parse(localStorage.getItem("retro-ng-kart.settings.v1") ?? "{}")
    ).toEqual(
      expect.objectContaining({ drawStyle: true, version: SETTINGS_VERSION })
    );
    // (éteint ensuite par le joueur : il le reste aux chargements suivants)
    service.update({ drawStyle: false });
    const saved: unknown = JSON.parse(
      localStorage.getItem("retro-ng-kart.settings.v1") ?? "null"
    );
    expect(SettingsService.clean(saved).drawStyle).toBe(false);
    expect(SettingsService.clean(saved).version).toBe(SETTINGS_VERSION);
    // (une sauvegarde importée d'avant : migrée de même ; d'une version future : gardée)
    expect(SettingsService.clean({ drawStyle: false }).drawStyle).toBe(true);
    expect(
      SettingsService.clean({ drawStyle: false, version: SETTINGS_VERSION + 1 })
    ).toEqual(
      expect.objectContaining({
        drawStyle: false,
        version: SETTINGS_VERSION + 1,
      })
    );
  });

  it("does not rewrite a save already at the current version", () => {
    const saved = JSON.stringify({
      muted: true,
      drawStyle: false,
      version: SETTINGS_VERSION,
    });
    localStorage.setItem("retro-ng-kart.settings.v1", saved);
    const service = TestBed.inject(SettingsService);
    expect(service.value.drawStyle).toBe(false);
    expect(localStorage.getItem("retro-ng-kart.settings.v1")).toBe(saved);
  });

  it("leaves the drawn style's outlines to the island's profile by default, saved, outside the display profiles", () => {
    const service = TestBed.inject(SettingsService);
    expect(service.value.drawOutlines).toBe("profile");
    expect(RENDER_KEYS as readonly string[]).not.toContain("drawOutlines");
    const profile = service.value.renderProfile;
    // (allumés à la main : le profil d'affichage reste le même, pas « personnalisé »)
    service.update({ drawOutlines: "on" });
    TestBed.tick();
    expect(service.value.renderProfile).toBe(profile);
    expect(
      JSON.parse(localStorage.getItem("retro-ng-kart.settings.v1") ?? "{}")
    ).toEqual(expect.objectContaining({ drawOutlines: "on" }));
    expect(SettingsService.clean({ drawOutlines: "off" }).drawOutlines).toBe(
      "off"
    );
    expect(SettingsService.clean({}).drawOutlines).toBe("profile");
    expect(SettingsService.clean({ drawOutlines: "non" }).drawOutlines).toBe(
      "profile"
    );
    // (l'ancien booléen de la branche : éteint reste éteint, allumé suit le profil)
    expect(SettingsService.clean({ drawOutlines: false }).drawOutlines).toBe(
      "off"
    );
    expect(SettingsService.clean({ drawOutlines: true }).drawOutlines).toBe(
      "profile"
    );
  });

  it("gives an older save without the menus' motion its default", () => {
    localStorage.setItem(
      "retro-ng-kart.settings.v1",
      JSON.stringify({ muted: true })
    );
    const service = TestBed.inject(SettingsService);
    expect(service.value.muted).toBe(true);
    expect(service.value.menuMotion).toBe(true);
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

  it("the auto display profile is the defaults' rendering settings", () => {
    for (const key of RENDER_KEYS) {
      expect(RENDER_PRESETS.auto[key]).toBe(DEFAULT_SETTINGS[key]);
    }
  });

  it("a display profile chosen writes all its rendering settings", () => {
    const service = TestBed.inject(SettingsService);
    service.update({ renderProfile: "eco" });
    expect(service.value).toMatchObject(RENDER_PRESETS.eco);
    expect(service.value.viewDistance).toBe("short");
    service.update({ renderProfile: "ultra" });
    expect(service.value).toMatchObject(RENDER_PRESETS.ultra);
    expect(service.value.renderProfile).toBe("ultra");
  });

  it("a rendering setting changed by hand makes the profile custom", () => {
    const service = TestBed.inject(SettingsService);
    service.update({ renderProfile: "quality" });
    service.update({ musicVolume: 3 });
    expect(service.value.renderProfile).toBe("quality");
    service.update({ viewDistance: "max" });
    expect(service.value.renderProfile).toBe("custom");
    expect(service.value.viewDistance).toBe("max");
    // (the others kept: the quality profile's)
    expect(service.value.hubProfile).toBe("desktop");
    service.update({ renderProfile: "balanced" });
    expect(service.value).toMatchObject(RENDER_PRESETS.balanced);
  });

  it("a save from before the profiles: auto if untouched, custom else", () => {
    expect(SettingsService.clean({ musicVolume: 4 }).renderProfile).toBe(
      "auto"
    );
    const old = SettingsService.clean({ hubProfile: "phone", weather: "off" });
    expect(old.renderProfile).toBe("custom");
    expect(old.hubProfile).toBe("phone");
    expect(old.weather).toBe("off");
    expect(
      SettingsService.clean({ renderProfile: "ultra" }).renderProfile
    ).toBe("ultra");
    expect(
      SettingsService.clean({ viewDistance: "far away" }).viewDistance
    ).toBe("profile");
  });

  it("has the motion blur on the Ultra profile only, kept by hand on custom", () => {
    for (const profile of ["auto", "eco", "balanced", "quality"] as const) {
      expect(RENDER_PRESETS[profile].motionBlur).toBe(false);
    }
    expect(RENDER_PRESETS.ultra.motionBlur).toBe(true);
    const service = TestBed.inject(SettingsService);
    service.update({ renderProfile: "ultra" });
    expect(service.value.motionBlur).toBe(true);
    service.update({ motionBlur: false });
    expect(service.value.renderProfile).toBe("custom");
    expect(service.value.motionBlur).toBe(false);
    service.update({ renderProfile: "eco" });
    service.update({ motionBlur: true });
    expect(service.value.renderProfile).toBe("custom");
    expect(service.value.motionBlur).toBe(true);
  });

  it("gives a save from before the motion blur its profile's", () => {
    expect(SettingsService.clean({ renderProfile: "ultra" }).motionBlur).toBe(
      true
    );
    expect(SettingsService.clean({ renderProfile: "quality" }).motionBlur).toBe(
      false
    );
    expect(SettingsService.clean({ renderProfile: "custom" }).motionBlur).toBe(
      false
    );
    expect(SettingsService.clean({}).motionBlur).toBe(false);
    expect(
      SettingsService.clean({ renderProfile: "ultra", motionBlur: false })
        .motionBlur
    ).toBe(false);
  });

  it("has the heat haze on the Quality and Ultra profiles, kept by hand on custom", () => {
    for (const profile of ["auto", "eco", "balanced"] as const) {
      expect(RENDER_PRESETS[profile].heatHaze).toBe(false);
    }
    expect(RENDER_PRESETS.quality.heatHaze).toBe(true);
    expect(RENDER_PRESETS.ultra.heatHaze).toBe(true);
    const service = TestBed.inject(SettingsService);
    service.update({ renderProfile: "quality" });
    expect(service.value.heatHaze).toBe(true);
    service.update({ heatHaze: false });
    expect(service.value.renderProfile).toBe("custom");
    expect(service.value.heatHaze).toBe(false);
  });

  it("gives a save from before the heat haze its profile's", () => {
    expect(SettingsService.clean({ renderProfile: "ultra" }).heatHaze).toBe(
      true
    );
    expect(SettingsService.clean({ renderProfile: "quality" }).heatHaze).toBe(
      true
    );
    expect(SettingsService.clean({ renderProfile: "eco" }).heatHaze).toBe(
      false
    );
    expect(SettingsService.clean({ renderProfile: "custom" }).heatHaze).toBe(
      false
    );
    expect(SettingsService.clean({}).heatHaze).toBe(false);
    expect(
      SettingsService.clean({ renderProfile: "quality", heatHaze: false })
        .heatHaze
    ).toBe(false);
  });
});
