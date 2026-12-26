import { isNativeApp } from "../native";
import { Injectable, effect, inject, signal } from "@angular/core";
import { AudioService } from "../../engine/services/audio.service";
import {
  FAR_MODELS_CHOICES,
  FarModels,
  HUB_PROFILES,
  HubProfileChoice,
  VIEW_DISTANCES,
  ViewDistance,
} from "../../engine/hub/hub-profile";
import { HUB_VIEWS, HubView } from "../../engine/hub/hub-camera";
import {
  RendererChoice,
  rendererChoiceOf,
} from "../../engine/render/renderer-choice";

const STORAGE_KEY = "retro-ng-kart.settings.v1";

/**
 * La version des réglages enregistrés (le champ `version`), pour les migrer une fois
 * (SettingsService.clean) :
 * - 1 (pas de champ) : avant le 2026-12-21 ;
 * - 2 : le style dessiné devient l'affichage par défaut — une sauvegarde plus
 *   ancienne l'allume une fois (son « éteint » était le défaut, pas forcément un
 *   choix : on ne peut pas les distinguer), puis le choix du joueur est respecté.
 */
export const SETTINGS_VERSION = 2;

export type Quality = "low" | "normal" | "high";
export type WeatherLevel = "normal" | "light" | "off";
export type ButtonSize = "small" | "medium" | "large";
export type Language = "fr" | "en";
/** The frame counter's levels: none, the frames, + the quality, + the compiles/hitches (and the log console) */
export type FpsDisplay = "none" | "fps" | "quality" | "perf";
export const FPS_DISPLAYS: FpsDisplay[] = ["none", "fps", "quality", "perf"];
export const LANGUAGES: Language[] = ["fr", "en"];
/**
 * The display's profiles: each sets all the rendering settings at once (auto: the
 * device's island profile, the defaults); custom: one of them changed by hand
 */
export type RenderProfile =
  "auto" | "eco" | "balanced" | "quality" | "ultra" | "custom";
export const RENDER_PROFILES: RenderProfile[] = [
  "auto",
  "eco",
  "balanced",
  "quality",
  "ultra",
  "custom",
];

/** The browser's language when it is one of the game's (else French) */
export function browserLanguage(): Language {
  const lang = (typeof navigator !== "undefined" && navigator.language) || "fr";
  return lang.toLowerCase().startsWith("en") ? "en" : "fr";
}

/** La musique de l'île : un jazz par zone, ou quelques notes selon la conduite */
export type MusicStyle = "jazz" | "discrete";
export const MUSIC_STYLES: readonly MusicStyle[] = ["jazz", "discrete"];

/** The player's settings, kept in the browser */
export interface Settings {
  /** The game's texts (Roam Riders and its slogan stay in English) */
  language: Language;
  /** Volumes, 0 to 10 */
  masterVolume: number;
  musicVolume: number;
  musicStyle: MusicStyle;
  effectsVolume: number;
  /** The ambience's volume (nature, weather, animals, 0 to 10) */
  ambienceVolume: number;
  muted: boolean;
  quality: Quality;
  /**
   * The renderer of the races, the garage and the island (auto: WebGPU where the
   * browser has it, else WebGL 2; the island built again when it changes)
   */
  renderer: RendererChoice;
  /**
   * The edges smoothed (MSAA, 4 samples: cheap on Apple's GPUs, dearer elsewhere;
   * the island built again, a race's renderer made again, when it changes)
   */
  antialias: boolean;
  /**
   * The island's resolution at most: its profile's (as it starts), or the screen's own,
   * reached while the frames keep up (hub-profile.ts AdaptiveResolution)
   */
  maxSharpness: "profile" | "screen";
  /**
   * The island's resolution lowered when the frames are late (on), only under 45 or
   * 30 a second (a compromise: the sharpness kept while they hold), or never (off: the
   * profile's, each change a hitch and a flash on an iPad)
   */
  adaptiveResolution: "on" | "45" | "30" | "off";
  /**
   * Frames drawn per second at most, the island's and the races' (auto: the island's
   * profile's, 60 on the phones and tablets; none in the races; max: as the screen
   * refreshes)
   */
  maxFps: "auto" | "30" | "60" | "120" | "max";
  /** The 3D in low resolution, scaled up (Nintendo 64 style) */
  retroPixels: boolean;
  /**
   * The frame counter (by the view and pause buttons): none, the frames per second,
   * + the quality now, + the compiles and hitches with the log console
   */
  fpsDisplay: FpsDisplay;
  /** The mini-map in a corner (the track, the arena, the karts) */
  showMinimap: boolean;
  /** The island's mini-map: north up, or turning with the kart (its way up) */
  minimapTurn: "north" | "kart";
  /** The speedometer in the bottom right corner (the island, the races) */
  showSpeedometer: boolean;
  /**
   * The pilots' tags over the karts (avatar + name, races and arenas): all, only the
   * far ones (their avatar), none
   */
  pilotLabels: "all" | "far" | "none";
  /** An itinerary's arrows on the ground (hub/challenges/hub-route-arrows.ts) */
  routeArrows: boolean;
  cameraShake: boolean;
  /** The menus' motion (the pause's cascades, slides, stats gliding): off, all still */
  menuMotion: boolean;
  /** The view widens and the camera pulls back during a boost */
  speedEffect: boolean;
  /** Speed lines on the screen's edges during a boost */
  speedLines: boolean;
  /**
   * A radial blur on the screen's sides during a boost (the Ultra profile's; off
   * anyway when the system asks for reduced motion: render/motion-blur.ts)
   */
  motionBlur: boolean;
  /**
   * The image rippling over the lava (the Quality and Ultra profiles'; off anyway on
   * a phone's profile and when the system asks for reduced motion: render/heat-haze.ts)
   */
  heatHaze: boolean;
  /**
   * Le style dessiné de l'île (hub-style.ts) : ombrage en aplats, ombres colorées,
   * palettes, sol, eau ; allumé par défaut (coupé : le style classique) ; basculé à
   * chaud, sans rien recompiler
   */
  drawStyle: boolean;
  /**
   * Ses contours (étape 3e : render/outline.ts), sous le style dessiné : « profile »
   * ceux du profil de l'île (coupés sur téléphone et tablette : la passe en plus),
   * « on » / « off » forcés ; hors des profils d'affichage (le changer ne rend pas le
   * profil personnalisé) ; basculés à chaud, sans rien recompiler
   */
  drawOutlines: "profile" | "on" | "off";
  /**
   * Les ombres au sol des décors (hub-shadows.ts) : « profile » celles du profil de
   * l'île (coupées sur téléphone et tablette, au soleil sur ordinateur),
   * sinon forcées : aucune, une tache sous chaque objet, ou allongées selon le soleil ;
   * hors des profils d'affichage ; basculées à chaud, sans rien recompiler
   */
  groundShadows: "profile" | "off" | "contact" | "sun";
  weather: WeatherLevel;
  /** The rain's drops hitting the ground on the island (profile: its default) */
  rainImpacts: "profile" | "on" | "off";
  /**
   * The display's profile, setting the rendering ones below at once (RENDER_PRESETS);
   * custom when one of them is changed by hand
   */
  renderProfile: RenderProfile;
  /** The island's performance profile (auto: the device's) */
  hubProfile: HubProfileChoice;
  /** How far the island is drawn (profile: its profile's; else another profile's) */
  viewDistance: ViewDistance;
  /** Where the props start being drawn in their poorer models (profile: its own) */
  farModels: FarModels;
  /** The island's view (V): chase, close, the pilot's, cinema */
  hubView: HubView;
  /** Touch screens: the stick's side, the kart going on its own, the buttons */
  stickSide: "left" | "right";
  autoAccelerate: boolean;
  buttonSize: ButtonSize;
  /** 1 to 10 */
  stickSensitivity: number;
  /** A game pad's rumble (hits, objects, boosts), where the browser has it */
  gamepadRumble: boolean;
  /** A pad's A and B swapped (pads labelled the Nintendo way) */
  gamepadSwapAB: boolean;
  /** La version des réglages enregistrés (SETTINGS_VERSION : leurs migrations) */
  version: number;
}

export const DEFAULT_SETTINGS: Settings = {
  language: browserLanguage(),
  masterVolume: 10,
  musicVolume: 8,
  musicStyle: "jazz",
  effectsVolume: 8,
  ambienceVolume: 8,
  muted: false,
  quality: "normal",
  renderer: "auto",
  antialias: true,
  maxSharpness: "profile",
  adaptiveResolution: "on",
  maxFps: "auto",
  retroPixels: false,
  fpsDisplay: "none",
  showMinimap: true,
  minimapTurn: "north",
  showSpeedometer: true,
  pilotLabels: "all",
  routeArrows: true,
  cameraShake: true,
  menuMotion: true,
  speedEffect: true,
  speedLines: true,
  motionBlur: false,
  heatHaze: false,
  drawStyle: true,
  drawOutlines: "profile",
  groundShadows: "profile",
  weather: "normal",
  rainImpacts: "profile",
  renderProfile: "auto",
  hubProfile: "auto",
  viewDistance: "profile",
  farModels: "profile",
  hubView: "chase",
  stickSide: "left",
  autoAccelerate: false,
  buttonSize: "medium",
  stickSensitivity: 6,
  gamepadRumble: true,
  gamepadSwapAB: false,
  version: SETTINGS_VERSION,
};

/** The rendering settings a display profile sets */
export const RENDER_KEYS = [
  "hubProfile",
  "quality",
  "antialias",
  "maxSharpness",
  "adaptiveResolution",
  "maxFps",
  "viewDistance",
  "farModels",
  "weather",
  "rainImpacts",
  "retroPixels",
  "speedEffect",
  "speedLines",
  "motionBlur",
  "heatHaze",
] as const satisfies readonly (keyof Settings)[];
export type RenderSettings = Pick<Settings, (typeof RENDER_KEYS)[number]>;

/** Each display profile's rendering settings (auto: the defaults) */
export const RENDER_PRESETS: Record<
  Exclude<RenderProfile, "custom">,
  RenderSettings
> = {
  auto: {
    hubProfile: "auto",
    quality: "normal",
    antialias: true,
    maxSharpness: "profile",
    adaptiveResolution: "on",
    maxFps: "auto",
    viewDistance: "profile",
    farModels: "profile",
    weather: "normal",
    rainImpacts: "profile",
    retroPixels: false,
    speedEffect: true,
    speedLines: true,
    motionBlur: false,
    heatHaze: false,
  },
  eco: {
    hubProfile: "phone",
    quality: "low",
    antialias: false,
    maxSharpness: "profile",
    adaptiveResolution: "on",
    maxFps: "30",
    viewDistance: "short",
    farModels: "near",
    weather: "light",
    rainImpacts: "off",
    retroPixels: false,
    speedEffect: true,
    speedLines: false,
    motionBlur: false,
    heatHaze: false,
  },
  balanced: {
    hubProfile: "tablet",
    quality: "normal",
    antialias: true,
    maxSharpness: "profile",
    adaptiveResolution: "on",
    maxFps: "60",
    viewDistance: "medium",
    farModels: "normal",
    weather: "normal",
    rainImpacts: "profile",
    retroPixels: false,
    speedEffect: true,
    speedLines: true,
    motionBlur: false,
    heatHaze: false,
  },
  quality: {
    hubProfile: "desktop",
    quality: "high",
    antialias: true,
    maxSharpness: "profile",
    adaptiveResolution: "45",
    maxFps: "auto",
    viewDistance: "long",
    farModels: "normal",
    weather: "normal",
    rainImpacts: "on",
    retroPixels: false,
    speedEffect: true,
    speedLines: true,
    motionBlur: false,
    heatHaze: true,
  },
  ultra: {
    hubProfile: "ultra",
    quality: "high",
    antialias: true,
    maxSharpness: "screen",
    adaptiveResolution: "30",
    maxFps: "max",
    viewDistance: "max",
    farModels: "far",
    weather: "normal",
    rainImpacts: "on",
    retroPixels: false,
    speedEffect: true,
    speedLines: true,
    motionBlur: true,
    heatHaze: true,
  },
};

/**
 * The settings with a change: a display profile chosen writes its rendering settings,
 * a rendering setting changed by hand makes it custom
 */
export function withChange(
  settings: Settings,
  change: Partial<Settings>
): Settings {
  const next = { ...settings, ...change };
  const profile = change.renderProfile;
  if (profile && profile !== "custom") {
    return { ...next, ...RENDER_PRESETS[profile] };
  }
  if (
    !profile &&
    RENDER_KEYS.some((key) => key in change && change[key] !== settings[key])
  ) {
    next.renderProfile = "custom";
  }
  return next;
}

/** The rendering settings are those of this display profile */
export function matchesPreset(
  settings: Settings,
  profile: Exclude<RenderProfile, "custom">
): boolean {
  const preset = RENDER_PRESETS[profile];
  return RENDER_KEYS.every((key) => settings[key] === preset[key]);
}

/**
 * The frames per second at most (0: as the screen refreshes) from the display's option,
 * `auto` its own (the island's profile's, the races' none; none in the Android app:
 * the phone's game mode is there for that)
 */
export function fpsCap(choice: Settings["maxFps"], auto: number): number {
  if (choice === "auto") {
    return isNativeApp() ? 0 : auto;
  }
  return choice === "max" ? 0 : Number(choice);
}

/**
 * The least time between two frames drawn at most `fps` a second (ms): a tenth of it
 * spared (2 ms at least), the screen's frames coming a little early or late
 */
export function frameInterval(fps: number): number {
  const interval = 1000 / fps;
  return interval - Math.max(2, interval / 10);
}

/** A volume (0..10) as a gain: 8 plays the sounds as they were made */
export const volumeGain = (volume: number) => volume / 8;

/** Renderer pixel ratio by quality, at most (the screen's own one) */
export const QUALITY_PIXEL_RATIO: Record<Quality, number> = {
  low: 0.75,
  normal: 1.5,
  high: 2,
};
/** Retro pixels: the 3D drawn this many lines high, scaled up */
export const RETRO_LINES = 270;
/** Share of the drops falling with light rain */
export const LIGHT_RAIN = 0.35;
/** Touch buttons' scale by size */
export const BUTTON_SCALE: Record<ButtonSize, number> = {
  small: 0.8,
  medium: 1,
  large: 1.25,
};

/**
 * The settings (sound, display, controls): applied at once (the sound) or at the next
 * race (the display), kept in the browser.
 */
@Injectable({ providedIn: "root" })
export class SettingsService {
  private audio = inject(AudioService);

  readonly settings = signal<Settings>(SettingsService.load());

  constructor() {
    effect(() => {
      const s = this.settings();
      this.audio.setVolumes(
        s.muted ? 0 : s.masterVolume / 10,
        volumeGain(s.musicVolume),
        volumeGain(s.effectsVolume),
        volumeGain(s.ambienceVolume)
      );
    });
    // (the menus' motion off: a class on <html> that stills them, see styles/_motion.scss)
    effect(() => {
      document.documentElement.classList.toggle(
        "no-menu-motion",
        !this.settings().menuMotion
      );
    });
  }

  /** The current settings (outside a reactive context) */
  get value(): Settings {
    return this.settings();
  }

  update(change: Partial<Settings>) {
    this.settings.update((settings) => withChange(settings, change));
    this.save();
  }

  /** Back to the default values (all of them, or these ones) */
  reset(keys?: (keyof Settings)[]) {
    if (keys) {
      const change: Partial<Settings> = {};
      for (const key of keys) {
        (change as Record<string, unknown>)[key] = DEFAULT_SETTINGS[key];
      }
      this.settings.update((settings) => {
        const next = { ...settings, ...change };
        // (some rendering settings back alone: the profile follows them)
        if (
          !keys.includes("renderProfile") &&
          keys.some((key) => (RENDER_KEYS as readonly string[]).includes(key))
        ) {
          const kept = settings.renderProfile;
          next.renderProfile = matchesPreset(next, "auto") ? "auto" : "custom";
          if (kept !== "custom" && matchesPreset(next, kept)) {
            next.renderProfile = kept;
          }
        }
        return next;
      });
    } else {
      this.settings.set({ ...DEFAULT_SETTINGS });
    }
    this.save();
  }

  /** Replaces the settings (a save loaded), unknown values ignored */
  import(saved: unknown) {
    this.settings.set(SettingsService.clean(saved));
    this.save();
  }

  private save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings()));
    } catch {
      // (private browsing: kept for the session)
    }
  }

  private static load(): Settings {
    try {
      const saved: unknown = JSON.parse(
        localStorage.getItem(STORAGE_KEY) ?? "null"
      );
      const settings = SettingsService.clean(saved);
      // (une sauvegarde migrée : réécrite une fois, à la nouvelle version)
      if (
        saved &&
        typeof saved === "object" &&
        (saved as Record<string, unknown>)["version"] !== settings.version
      ) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      }
      return settings;
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  /** The defaults, with the saved values of the right type */
  static clean(saved: unknown): Settings {
    const result: Settings = { ...DEFAULT_SETTINGS };
    if (!saved || typeof saved !== "object") {
      return result;
    }
    const values = saved as Record<string, unknown>;
    for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
      const value = values[key];
      if (typeof value === typeof DEFAULT_SETTINGS[key]) {
        (result as unknown as Record<string, unknown>)[key] = value;
      }
    }
    for (const key of [
      "masterVolume",
      "musicVolume",
      "effectsVolume",
      "ambienceVolume",
    ] as const) {
      result[key] = Math.min(10, Math.max(0, Math.round(result[key])));
    }
    result.stickSensitivity = Math.min(
      10,
      Math.max(1, Math.round(result.stickSensitivity))
    );
    if (!FPS_DISPLAYS.includes(result.fpsDisplay)) {
      result.fpsDisplay = DEFAULT_SETTINGS.fpsDisplay;
    }
    // (the old on/off counter: on is the frames alone)
    if (values["fpsDisplay"] === undefined && values["showFps"] === true) {
      result.fpsDisplay = "fps";
    }
    if (!MUSIC_STYLES.includes(result.musicStyle)) {
      result.musicStyle = DEFAULT_SETTINGS.musicStyle;
    }
    if (!LANGUAGES.includes(result.language)) {
      result.language = DEFAULT_SETTINGS.language;
    }
    if (!(result.quality in QUALITY_PIXEL_RATIO)) {
      result.quality = DEFAULT_SETTINGS.quality;
    }
    if (result.hubProfile !== "auto" && !(result.hubProfile in HUB_PROFILES)) {
      result.hubProfile = DEFAULT_SETTINGS.hubProfile;
    }
    if (result.minimapTurn !== "north" && result.minimapTurn !== "kart") {
      result.minimapTurn = DEFAULT_SETTINGS.minimapTurn;
    }
    if (!HUB_VIEWS.includes(result.hubView)) {
      result.hubView = DEFAULT_SETTINGS.hubView;
    }
    // (the old classic WebGL, "webgl", was the default rather than a choice: auto)
    result.renderer = rendererChoiceOf(result.renderer);
    if (!["normal", "light", "off"].includes(result.weather)) {
      result.weather = DEFAULT_SETTINGS.weather;
    }
    // (les contours : un booléen sur la branche de l'étape 3e, avant le profil ;
    // allumé = celui du profil)
    if ((values["drawOutlines"] as unknown) === false) {
      result.drawOutlines = "off";
    } else if (!["profile", "on", "off"].includes(result.drawOutlines)) {
      result.drawOutlines = DEFAULT_SETTINGS.drawOutlines;
    }
    if (!["profile", "off", "contact", "sun"].includes(result.groundShadows)) {
      result.groundShadows = DEFAULT_SETTINGS.groundShadows;
    }
    if (!["profile", "on", "off"].includes(result.rainImpacts)) {
      result.rainImpacts = DEFAULT_SETTINGS.rainImpacts;
    }
    if (!VIEW_DISTANCES.includes(result.viewDistance)) {
      result.viewDistance = DEFAULT_SETTINGS.viewDistance;
    }
    if (!FAR_MODELS_CHOICES.includes(result.farModels)) {
      result.farModels = DEFAULT_SETTINGS.farModels;
    }
    // (before the display profiles: auto if the rendering settings were all left as
    // they come, custom else, the player's values kept)
    if (
      values["renderProfile"] === undefined ||
      !RENDER_PROFILES.includes(result.renderProfile)
    ) {
      result.renderProfile = matchesPreset(result, "auto") ? "auto" : "custom";
    }
    // (saved before the motion blur: its profile's, custom the default)
    if (typeof values["motionBlur"] !== "boolean") {
      const profile = result.renderProfile;
      result.motionBlur =
        profile === "custom"
          ? DEFAULT_SETTINGS.motionBlur
          : RENDER_PRESETS[profile].motionBlur;
    }
    // (saved before the heat haze: its profile's, custom the default)
    if (typeof values["heatHaze"] !== "boolean") {
      const profile = result.renderProfile;
      result.heatHaze =
        profile === "custom"
          ? DEFAULT_SETTINGS.heatHaze
          : RENDER_PRESETS[profile].heatHaze;
    }
    if (!["left", "right"].includes(result.stickSide)) {
      result.stickSide = DEFAULT_SETTINGS.stickSide;
    }
    if (!(result.buttonSize in BUTTON_SCALE)) {
      result.buttonSize = DEFAULT_SETTINGS.buttonSize;
    }
    // (les migrations, d'une version à la suivante ; pas de champ : la 1)
    const version =
      typeof values["version"] === "number" ? values["version"] : 1;
    if (version < 2) {
      // (le style dessiné par défaut : allumé une fois, même enregistré éteint)
      result.drawStyle = true;
    }
    result.version = Math.max(version, SETTINGS_VERSION);
    return result;
  }
}
