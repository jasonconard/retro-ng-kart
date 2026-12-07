import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  inject,
  signal,
} from "@angular/core";
import { Router } from "@angular/router";
import { MenuScreenComponent } from "../../menu/ui/menu-screen.component";
import { IconComponent } from "../../menu/ui/icon.component";
import {
  DEFAULT_SETTINGS,
  Settings,
  SettingsService,
} from "../../shared/services/settings.service";
import { FullscreenService } from "../../shared/services/fullscreen.service";
import { MenuMusicService } from "../../shared/services/menu-music.service";
import { AudioService } from "../../engine/services/audio.service";
import { SoundKey } from "../../engine/models/sound";
import { ProgressService } from "../../menu/progress.service";
import { CupProgressService } from "../../menu/cup-progress.service";
import {
  COMBAT_GADGETS,
  CUPS,
  DIFFICULTIES,
  KART_GADGETS,
  LIVERIES,
  TYRES,
  WORLDS,
} from "../../menu/catalog";
import { STARS_PER_WORLD } from "../worlds/worlds.component";
import { RELEASE_NOTES } from "../../shared/release-notes";
import { version } from "../../../../package.json";

export type SectionId = "sound" | "display" | "controls" | "data";

interface Section {
  id: SectionId;
  name: string;
  icon: string;
  sub: string;
}

/** A setting's line: what it changes, how */
export interface SettingRow {
  key: keyof Settings | "fullscreen";
  kind: "volume" | "toggle" | "choice" | "level";
  icon: string;
  name: string;
  sub?: string;
  /** Choices: their values and labels */
  options?: { value: string; label: string }[];
  /** The main one (the master volume): highlighted */
  main?: boolean;
  /** Group's title above it */
  group?: string;
}

export const SECTIONS: Section[] = [
  {
    id: "sound",
    name: "Son",
    icon: "volume-2",
    sub: "Volumes, musique, effets",
  },
  {
    id: "display",
    name: "Affichage",
    icon: "monitor",
    sub: "Image, confort",
  },
  {
    id: "controls",
    name: "Commandes",
    icon: "gamepad-2",
    sub: "Clavier, tactile",
  },
  {
    id: "data",
    name: "Données",
    icon: "database",
    sub: "Progression, sauvegarde",
  },
];

/** The lines of each section (the data section has its own panel) */
export const ROWS: Record<SectionId, SettingRow[]> = {
  sound: [
    {
      key: "masterVolume",
      kind: "volume",
      icon: "volume-2",
      name: "Volume général",
      sub: "Tout le jeu",
      main: true,
    },
    {
      key: "musicVolume",
      kind: "volume",
      icon: "music",
      name: "Musique",
      sub: "Menus et circuits",
    },
    {
      key: "effectsVolume",
      kind: "volume",
      icon: "zap",
      name: "Effets sonores",
      sub: "Moteur, dérapages, objets",
    },
    { key: "muted", kind: "toggle", icon: "volume-x", name: "Couper le son" },
  ],
  display: [
    {
      key: "fullscreen",
      kind: "toggle",
      icon: "maximize",
      name: "Plein écran",
      sub: "Le jeu occupe tout l'écran",
      group: "Image",
    },
    {
      key: "quality",
      kind: "choice",
      icon: "gauge",
      name: "Qualité du rendu",
      sub: "Basse : plus fluide sur les téléphones et les vieux PC",
      options: [
        { value: "low", label: "Basse" },
        { value: "normal", label: "Normale" },
        { value: "high", label: "Haute" },
      ],
    },
    {
      key: "hubProfile",
      kind: "choice",
      icon: "mountain",
      name: "Profil de l'île",
      sub: "Distance de vue, détails, résolution du mode Île",
      options: [
        { value: "auto", label: "Auto" },
        { value: "phone", label: "Mobile" },
        { value: "tablet", label: "Tablette" },
        { value: "desktop", label: "PC" },
        { value: "ultra", label: "Ultra" },
      ],
    },
    {
      key: "retroPixels",
      kind: "toggle",
      icon: "grid-2x2",
      name: "Pixels rétro",
      sub: "La 3D en basse résolution, agrandie, comme sur N64",
    },
    {
      key: "showFps",
      kind: "toggle",
      icon: "activity",
      name: "Images par seconde",
      sub: "Affichées dans un coin pendant la course",
    },
    {
      key: "showMinimap",
      kind: "toggle",
      icon: "map",
      name: "Mini-map",
      sub: "Le tracé, ou toute l'arène, et les karts",
      group: "Confort",
    },
    {
      key: "cameraShake",
      kind: "toggle",
      icon: "vibrate",
      name: "Tremblements de caméra",
      sub: "Volcan, météorites, explosions proches",
    },
    {
      key: "speedEffect",
      kind: "toggle",
      icon: "wind",
      name: "Effet de vitesse",
      sub: "La vue s'élargit pendant un turbo",
    },
    {
      key: "weather",
      kind: "choice",
      icon: "cloud-rain",
      name: "Météo",
      sub: "La pluie de Retro City coûte cher sur mobile",
      options: [
        { value: "normal", label: "Normale" },
        { value: "light", label: "Légère" },
        { value: "off", label: "Coupée" },
      ],
    },
  ],
  controls: [
    {
      key: "stickSide",
      kind: "choice",
      icon: "joystick",
      name: "Côté du stick",
      sub: "Pour les gauchers",
      options: [
        { value: "left", label: "À gauche" },
        { value: "right", label: "À droite" },
      ],
    },
    {
      key: "autoAccelerate",
      kind: "toggle",
      icon: "gauge",
      name: "Accélération automatique",
      sub: "Le kart avance tout seul ; sinon, en tenant le stick",
    },
    {
      key: "buttonSize",
      kind: "choice",
      icon: "circle-dot",
      name: "Boutons",
      sub: "Leur taille à l'écran",
      options: [
        { value: "small", label: "Petits" },
        { value: "medium", label: "Moyens" },
        { value: "large", label: "Grands" },
      ],
    },
    {
      key: "stickSensitivity",
      kind: "level",
      icon: "move",
      name: "Sensibilité",
      sub: "Du stick",
    },
  ],
  data: [],
};

/** The keyboard's keys (the controls section) */
export const KEY_MAP: { action: string; keys: string[] }[] = [
  { action: "Avancer", keys: ["↑", "Z"] },
  { action: "Freiner, reculer", keys: ["↓", "S"] },
  { action: "Tourner", keys: ["←", "→", "Q", "D"] },
  { action: "Sauter, déraper", keys: ["Espace"] },
  { action: "Utiliser l'objet", keys: ["F"] },
  { action: "Poser derrière", keys: ["↓", "+", "F"] },
  { action: "Regarder derrière", keys: ["R"] },
  { action: "Pause, retour", keys: ["Échap"] },
];

const MUSIC_PREVIEW = "assets/m4a/pixel-speedster.m4a";
const SAVE_APP = "retro-ng-kart";
const SAVE_VERSION = 1;
/** The effects' test: the drift's sound, this long (ms) */
const EFFECTS_TEST = 900;

type ResetTarget = "challenges" | "cups" | "all";

/**
 * The settings: sound (volumes, music, effects), display, controls (keyboard and
 * touch), data (progress, save, reset). Opened from the title screen.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-settings",
  templateUrl: "./settings.component.html",
  styleUrls: ["./settings.component.scss"],
  imports: [MenuScreenComponent, IconComponent],
  host: {
    "(document:keydown)": "onKeydown($event)",
  },
})
export class SettingsComponent implements OnDestroy {
  private router = inject(Router);
  private settingsService = inject(SettingsService);
  private fullscreen = inject(FullscreenService);
  private audio = inject(AudioService);
  private progress = inject(ProgressService);
  private cups = inject(CupProgressService);
  private menuMusic = inject(MenuMusicService);

  /** The version running, and what changed in it */
  readonly version = version;
  readonly news = RELEASE_NOTES.find((note) => note.version === version);
  readonly sections = SECTIONS;
  readonly keyMap = KEY_MAP;
  readonly notches = Array.from({ length: 10 }, (_, i) => i);
  readonly settings = this.settingsService.settings;
  readonly section = signal<SectionId>("sound");
  readonly sectionInfo = computed(
    () => SECTIONS.find((s) => s.id === this.section()) ?? SECTIONS[0]
  );
  readonly rows = computed(() => ROWS[this.section()]);
  /** The line chosen with the keyboard */
  readonly focus = signal(0);
  readonly musicPlaying = signal(false);
  /** A reset asked, waiting for its confirmation */
  readonly confirming = signal<ResetTarget | null>(null);
  /** What the last import or reset did */
  readonly notice = signal<string | null>(null);

  readonly stars = computed(() => ({
    value: this.progress.totalStars(),
    total: WORLDS.length * STARS_PER_WORLD,
  }));
  readonly cupWins = computed(() => ({
    value: this.cups.wins(),
    total: CUPS.length * DIFFICULTIES.length,
  }));
  /** Garage parts to unlock (the ones with a condition), unlocked */
  readonly parts = computed(() => {
    // (the progress read: recomputed when it changes)
    this.progress.totalStars();
    const locked = [
      ...LIVERIES,
      ...KART_GADGETS,
      ...COMBAT_GADGETS,
      ...TYRES,
    ].filter((part) => part.unlock);
    return {
      value: locked.filter(
        (part) => part.unlockKey && this.progress.isUnlocked(part.unlockKey)
      ).length,
      total: locked.length,
    };
  });

  readonly keys = computed(() =>
    this.section() === "data"
      ? [
          { key: "Tab", label: "Rubrique" },
          { key: "Échap", label: "Retour" },
        ]
      : [
          { key: "↑ ↓", label: "Choisir" },
          { key: "← →", label: "Régler" },
          { key: "Tab", label: "Rubrique" },
          { key: "M", label: "Couper le son" },
          { key: "Échap", label: "Retour" },
        ]
  );

  ngOnDestroy(): void {
    this.stopMusic();
    this.audio.stopSound(SoundKey.drift);
  }

  selectSection(id: SectionId) {
    this.section.set(id);
    this.focus.set(0);
    this.notice.set(null);
  }

  // ---- The settings ----

  /** A toggle's state (the full screen: the page's own) */
  isOn(row: SettingRow): boolean {
    if (row.key === "fullscreen") {
      return this.fullscreen.enabled();
    }
    return !!this.settings()[row.key];
  }

  /** A volume's or a level's value, a choice's value */
  valueOf(row: SettingRow): number | string {
    if (row.key === "fullscreen") {
      return "";
    }
    return this.settings()[row.key] as number | string;
  }

  /** Changes a line: a volume or a level by a step, a toggle, a choice */
  adjust(row: SettingRow, delta: number) {
    if (row.key === "fullscreen") {
      this.fullscreen.set(delta === 0 ? !this.isOn(row) : delta > 0);
      return;
    }
    const value = this.settings()[row.key];
    switch (row.kind) {
      case "volume":
      case "level": {
        const min = row.kind === "level" ? 1 : 0;
        this.set(
          row.key,
          Math.min(10, Math.max(min, (value as number) + delta))
        );
        break;
      }
      case "toggle": {
        this.set(row.key, delta === 0 ? !value : delta > 0);
        break;
      }
      case "choice": {
        const options = row.options ?? [];
        const index = options.findIndex((option) => option.value === value);
        const next =
          options[Math.min(options.length - 1, Math.max(0, index + delta))];
        if (next) {
          this.set(row.key, next.value);
        }
        break;
      }
    }
  }

  /** A volume or a level set by clicking a notch */
  setLevel(row: SettingRow, level: number) {
    if (row.key !== "fullscreen") {
      this.set(row.key, Math.max(row.kind === "level" ? 1 : 0, level));
    }
  }

  choose(row: SettingRow, value: string) {
    if (row.key !== "fullscreen") {
      this.set(row.key, value);
    }
  }

  private set(key: keyof Settings, value: unknown) {
    this.settingsService.update({ [key]: value } as Partial<Settings>);
  }

  /** The section's settings back to their default values */
  defaults() {
    const keys = ROWS[this.section()]
      .map((row) => row.key)
      .filter((key): key is keyof Settings => key in DEFAULT_SETTINGS);
    this.settingsService.reset(keys);
  }

  // ---- Listening ----

  toggleMusic() {
    if (this.musicPlaying()) {
      this.stopMusic();
      return;
    }
    // (the race music alone, the menu one back after)
    this.menuMusic.pause(true);
    this.audio.setSound(SoundKey.stageMusic, {
      url: MUSIC_PREVIEW,
      volume: 0.5,
      loop: true,
    });
    this.audio.playSound(SoundKey.stageMusic);
    this.musicPlaying.set(true);
  }

  private stopMusic() {
    if (this.musicPlaying()) {
      this.audio.stopSound(SoundKey.stageMusic);
      this.musicPlaying.set(false);
      this.menuMusic.pause(false);
    }
  }

  /** A drift's screech, a moment */
  testEffects() {
    this.audio.playSound(SoundKey.drift);
    setTimeout(() => this.audio.stopSound(SoundKey.drift), EFFECTS_TEST);
  }

  // ---- Data ----

  /** The progress and the settings in a file */
  exportSave() {
    const save = {
      app: SAVE_APP,
      version: SAVE_VERSION,
      at: new Date().toISOString(),
      progress: this.progress.snapshot(),
      cups: this.cups.snapshot(),
      settings: this.settings(),
    };
    const blob = new Blob([JSON.stringify(save, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `retro-ng-kart-sauvegarde-${save.at.slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.notice.set("Sauvegarde exportée.");
  }

  /** A save file chosen: the progress and the settings replaced */
  async importSave(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) {
      return;
    }
    try {
      const save = JSON.parse(await file.text());
      if (save?.app !== SAVE_APP) {
        throw new Error("not a save");
      }
      this.progress.import(save.progress);
      this.cups.import(save.cups);
      if (save.settings) {
        this.settingsService.import(save.settings);
      }
      this.notice.set("Sauvegarde chargée.");
    } catch {
      this.notice.set("Ce fichier n'est pas une sauvegarde Retro NG Kart.");
    }
  }

  confirmReset() {
    const target = this.confirming();
    if (target === "challenges" || target === "all") {
      this.progress.reset();
    }
    if (target === "cups" || target === "all") {
      this.cups.reset();
    }
    this.confirming.set(null);
    this.notice.set("Progression réinitialisée.");
  }

  readonly resetLabels: Record<ResetTarget, string> = {
    challenges: "les étoiles et les temps des défis",
    cups: "les résultats des coupes",
    all: "toute la progression (défis et coupes)",
  };

  // ---- Navigation ----

  back() {
    if (this.confirming()) {
      this.confirming.set(null);
      return;
    }
    this.router.navigate(["/"]);
  }

  onKeydown(event: KeyboardEvent) {
    if (this.confirming()) {
      if (event.key === "Escape") {
        this.confirming.set(null);
      } else if (event.key === "Enter") {
        event.preventDefault();
        this.confirmReset();
      }
      return;
    }
    const rows = this.rows();
    const row = rows[this.focus()];
    switch (event.key) {
      case "Tab": {
        event.preventDefault();
        const index = SECTIONS.findIndex((s) => s.id === this.section());
        const step = event.shiftKey ? -1 : 1;
        this.selectSection(
          SECTIONS[(index + step + SECTIONS.length) % SECTIONS.length].id
        );
        break;
      }
      case "ArrowDown":
      case "ArrowUp": {
        event.preventDefault();
        if (rows.length > 0) {
          const step = event.key === "ArrowDown" ? 1 : -1;
          this.focus.set((this.focus() + step + rows.length) % rows.length);
        }
        break;
      }
      case "ArrowLeft":
      case "ArrowRight": {
        event.preventDefault();
        if (row) {
          this.adjust(row, event.key === "ArrowRight" ? 1 : -1);
        }
        break;
      }
      case "Enter": {
        if (row?.kind === "toggle") {
          event.preventDefault();
          this.adjust(row, 0);
        }
        break;
      }
      case "Escape": {
        this.back();
        break;
      }
      default: {
        if (event.key.toLowerCase() === "m") {
          this.set("muted", !this.settings().muted);
        }
      }
    }
  }
}
