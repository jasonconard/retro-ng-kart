import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  inject,
  signal,
} from "@angular/core";
import { PadHelpComponent } from "../../shared/pad-key/pad-help.component";
import { Router } from "@angular/router";
import { MenuScreenComponent } from "../../menu/ui/menu-screen.component";
import { IconComponent } from "../../menu/ui/icon.component";
import {
  RENDERER_USED_LABELS,
  rendererUsed,
} from "../../engine/render/renderer-choice";
import {
  DEFAULT_SETTINGS,
  Settings,
  SettingsService,
} from "../../shared/services/settings.service";
import { FullscreenService } from "../../shared/services/fullscreen.service";
import { MenuMusicService } from "../../shared/services/menu-music.service";
import { AudioService } from "../../engine/services/audio.service";
import { SoundKey } from "../../engine/models/sound";
import { VehicleStoreService } from "../../menu/vehicle-store.service";
import { ShopStoreService } from "../../menu/shop-store.service";
import { ProgressService } from "../../menu/progress.service";
import { CupProgressService } from "../../menu/cup-progress.service";
import { CarnetService } from "../../engine/hub/carnet/carnet.service";
import {
  COMBAT_GADGETS,
  CUPS,
  DIFFICULTIES,
  KART_GADGETS,
  TYRES,
  WORLDS,
} from "../../menu/catalog";
import { RELEASE_NOTES } from "../../shared/release-notes";
import { AppUpdateService } from "../../shared/services/app-update.service";
import { version } from "../../../../package.json";
import { ResetTarget, SaveService } from "../../shared/services/save.service";
import {
  KEY_MAP,
  ROWS,
  SECTIONS,
  SectionId,
  SettingRow,
} from "./settings-rows";
import {
  EN_CHOICES,
  EN_GROUPS,
  EN_KEY_ACTIONS,
  EN_ROWS,
  EN_SECTIONS,
  EN_SUBS,
} from "./settings-rows-en";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../shared/i18n/i18n.service";

/** A settings' line in English (its name, subtitle, group, choices) */
function englishRow(row: SettingRow): SettingRow {
  return {
    ...row,
    name: EN_ROWS[row.key] ?? row.name,
    sub: EN_SUBS[row.key] ?? row.sub,
    group: row.group && (EN_GROUPS[row.group] ?? row.group),
    options: row.options?.map((option) => ({
      ...option,
      label: EN_CHOICES[option.label] ?? option.label,
    })),
  };
}

const MUSIC_PREVIEW = "assets/m4a/pixel-speedster.m4a";
/** The effects' test: the drift's sound, this long (ms) */
const EFFECTS_TEST = 900;
/** The old worlds' challenges: 9 × 3 stars each (their progress kept in the save) */
const STARS_PER_WORLD = 27;

/**
 * The settings: sound (volumes, music, effects), display, controls (keyboard and
 * touch), data (progress, save, reset). Opened from the title screen.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-settings",
  templateUrl: "./settings.component.html",
  styleUrls: ["./settings.component.scss"],
  imports: [
    MenuScreenComponent,
    IconComponent,
    PadHelpComponent,
    TranslatePipe,
  ],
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
  private carnet = inject(CarnetService);
  private shop = inject(ShopStoreService);
  private vehicles = inject(VehicleStoreService);
  private saves = inject(SaveService);
  private menuMusic = inject(MenuMusicService);

  /** The version running, and what changed in it */
  readonly version = version;
  readonly news = RELEASE_NOTES.find((note) => note.version === version);
  /** A new version: downloading, ready (a restart switches to it) */
  readonly update = inject(AppUpdateService);
  /** A check asked here found nothing new */
  readonly checkedNothing = signal(false);
  private readonly i18n = inject(I18nService);
  private readonly english = computed(() => this.i18n.language() === "en");
  /** The sections, in the game's language */
  readonly sections = computed(() =>
    this.english()
      ? SECTIONS.map((s) => ({ ...s, ...EN_SECTIONS[s.id] }))
      : SECTIONS
  );
  /** The keyboard's keys, in the game's language */
  readonly keyMap = computed(() =>
    this.english()
      ? KEY_MAP.map((line) => ({
          action: EN_KEY_ACTIONS[line.action] ?? line.action,
          keys: line.keys.map((key) => EN_KEY_ACTIONS[key] ?? key),
        }))
      : KEY_MAP
  );
  readonly notches = Array.from({ length: 10 }, (_, i) => i);
  readonly settings = this.settingsService.settings;
  readonly section = signal<SectionId>("sound");
  readonly sectionInfo = computed(
    () =>
      this.sections().find((s) => s.id === this.section()) ?? this.sections()[0]
  );
  /** The detailed rendering settings shown (« Personnaliser ») */
  readonly expanded = signal(false);
  readonly rows = computed(() => {
    const rows = ROWS[this.section()].filter(
      (row) => !row.detail || this.expanded()
    );
    return this.english() ? rows.map(englishRow) : rows;
  });
  /** The renderer really drawing the last race or showroom (WebGPU may fall back) */
  readonly engineUsed = computed(() => {
    const used = rendererUsed();
    return used ? RENDERER_USED_LABELS[used] : null;
  });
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
    const locked = [...KART_GADGETS, ...COMBAT_GADGETS, ...TYRES].filter(
      (part) => part.unlock
    );
    return {
      value: locked.filter(
        (part) =>
          (part.price && this.shop.has(part.id)) ||
          (part.feat && this.vehicles.has(part.id)) ||
          (part.unlockKey && this.progress.isUnlocked(part.unlockKey))
      ).length,
      total: locked.length,
    };
  });

  /** The three progress cards (Données) */
  readonly statCards = computed(() => [
    {
      icon: "star",
      name: "set.statChallenges" as TextKey,
      unit: "set.statStars" as TextKey,
      gold: true,
      data: this.stars(),
    },
    {
      icon: "trophy",
      name: "set.statCups" as TextKey,
      unit: "set.statWins" as TextKey,
      gold: false,
      data: this.cupWins(),
    },
    {
      icon: "wrench",
      name: "set.statGarage" as TextKey,
      unit: "set.statParts" as TextKey,
      gold: false,
      data: this.parts(),
    },
  ]);

  readonly keys = computed(() => {
    const t = (key: TextKey) => this.i18n.t(key);
    // (the key « Échap » keeps its name: the key cap draws it, « Esc » in English)
    return this.section() === "data"
      ? [
          { key: "Tab", label: t("set.hint.section") },
          { key: "Échap", label: t("set.hint.back") },
        ]
      : [
          { key: "↑ ↓", label: t("set.hint.choose") },
          { key: "← →", label: t("set.hint.adjust") },
          { key: "Tab", label: t("set.hint.section") },
          { key: "M", label: t("set.hint.mute") },
          { key: "Échap", label: t("set.hint.back") },
        ];
  });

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
    if (row.key === "details") {
      return this.expanded();
    }
    if (row.key === "fullscreen") {
      return this.fullscreen.enabled();
    }
    return !!this.settings()[row.key];
  }

  /** A volume's or a level's value, a choice's value */
  valueOf(row: SettingRow): number | string {
    if (row.key === "fullscreen" || row.key === "details") {
      return "";
    }
    return this.settings()[row.key] as number | string;
  }

  /** Changes a line: a volume or a level by a step, a toggle, a choice */
  adjust(row: SettingRow, delta: number) {
    if (row.key === "details") {
      this.expanded.set(delta === 0 ? !this.expanded() : delta > 0);
      return;
    }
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
    if (row.key !== "fullscreen" && row.key !== "details") {
      this.set(row.key, Math.max(row.kind === "level" ? 1 : 0, level));
    }
  }

  choose(row: SettingRow, value: string) {
    if (row.key !== "fullscreen" && row.key !== "details") {
      this.set(row.key, value);
    }
    // (custom chosen: its settings shown)
    if (row.key === "renderProfile" && value === "custom") {
      this.expanded.set(true);
    }
  }

  private set(key: keyof Settings, value: unknown) {
    this.settingsService.update({ [key]: value } as Partial<Settings>);
  }

  /** Le test de performances : le profil conseillé, à valider */
  bench() {
    void this.router.navigate(["/performances"], {
      queryParams: { de: "parametres" },
    });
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
    this.saves.exportSave();
    this.notice.set(this.i18n.t("set.exported"));
  }

  /** A save file chosen: the progress and the settings replaced */
  async importSave(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) {
      return;
    }
    this.notice.set(
      (await this.saves.importSave(file))
        ? this.i18n.t("set.imported")
        : this.i18n.t("set.notASave")
    );
  }

  /** Looks for a new version now (its download then shown) */
  async checkUpdate() {
    this.checkedNothing.set(false);
    const found = await this.update.checkNow();
    this.checkedNothing.set(!found && this.update.state() === "idle");
  }

  confirmReset() {
    const target = this.confirming();
    if (target) {
      this.saves.reset(target);
    }
    this.confirming.set(null);
    this.notice.set(this.i18n.t("set.resetDone"));
  }

  readonly resetLabels: Record<ResetTarget, TextKey> = {
    challenges: "set.resetWhat.challenges",
    cups: "set.resetWhat.cups",
    all: "set.resetWhat.all",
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
        if (row?.kind === "toggle" || row?.kind === "expand") {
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
