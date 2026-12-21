import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { version } from "../../../../../package.json";
import { ChallengeService } from "../../../engine/hub/challenges/challenge.service";
import { CarnetService } from "../../../engine/hub/carnet/carnet.service";
import { IconComponent } from "../../../menu/ui/icon.component";
import { HelpPanelComponent } from "./help-panel.component";
import { ROWS, SettingRow } from "../../settings/settings-rows";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../../shared/i18n/i18n.service";
import { AppUpdateService } from "../../../shared/services/app-update.service";
import { FullscreenService } from "../../../shared/services/fullscreen.service";
import {
  ResetTarget,
  SaveService,
} from "../../../shared/services/save.service";
import {
  Settings,
  SettingsService,
} from "../../../shared/services/settings.service";
import { StaggerDirective } from "../../../shared/motion/stagger.directive";

export type OptionsSection =
  "general" | "sound" | "display" | "controls" | "data" | "help";

export const OPTIONS_SECTIONS: {
  id: OptionsSection;
  icon: string;
  name: TextKey;
  sub: TextKey;
}[] = [
  {
    id: "general",
    icon: "settings",
    name: "options.general",
    sub: "options.generalSub",
  },
  {
    id: "sound",
    icon: "volume-2",
    name: "options.sound",
    sub: "options.soundSub",
  },
  {
    id: "display",
    icon: "monitor",
    name: "options.display",
    sub: "options.displaySub",
  },
  {
    id: "controls",
    icon: "gamepad-2",
    name: "options.controls",
    sub: "options.controlsSub",
  },
  {
    id: "data",
    icon: "database",
    name: "options.data",
    sub: "options.dataSub",
  },
  {
    id: "help",
    icon: "circle-help",
    name: "options.help",
    sub: "options.helpSub",
  },
];

/** The settings' lines in English (their name, their choices) */
const EN_ROWS: Partial<Record<SettingRow["key"], string>> = {
  language: "Language",
  fullscreen: "Full screen",
  masterVolume: "Master volume",
  musicVolume: "Music",
  effectsVolume: "Sound effects",
  ambienceVolume: "Ambience",
  muted: "Mute",
  quality: "Render quality",
  renderer: "Renderer",
  antialias: "Antialiasing",
  maxSharpness: "Max sharpness",
  adaptiveResolution: "Adaptive resolution",
  maxFps: "Max frame rate",
  renderProfile: "Performance profile",
  hubProfile: "Island details",
  viewDistance: "View distance",
  farModels: "Simplified models",
  retroPixels: "Retro pixels",
  fpsDisplay: "FPS display",
  showMinimap: "Minimap",
  minimapTurn: "Minimap orientation",
  showSpeedometer: "Speedometer",
  pilotLabels: "Pilot names",
  cameraShake: "Camera shake",
  motionBlur: "Motion blur",
  heatHaze: "Heat haze",
  drawStyle: "Drawn style",
  drawOutlines: "Drawn style outlines",
  groundShadows: "Ground shadows",
  menuMotion: "Menu animations",
  speedEffect: "Speed effect",
  speedLines: "Speed lines",
  weather: "Weather",
  rainImpacts: "Rain impacts",
  stickSide: "Stick side",
  autoAccelerate: "Auto accelerate",
  buttonSize: "Buttons",
  stickSensitivity: "Sensitivity",
  gamepadRumble: "Gamepad rumble",
  gamepadSwapAB: "Swap A and B",
};
const EN_CHOICES: Record<string, string> = {
  Tous: "All",
  "Loin seulement": "Far only",
  Basse: "Low",
  Normale: "Normal",
  Haute: "High",
  Aucun: "None",
  "+ Qualité": "+ Quality",
  "WebGL 2 (secours)": "WebGL 2 (fallback)",
  Mobile: "Phone",
  Tablette: "Tablet",
  Légère: "Light",
  Coupée: "Off",
  Économie: "Saver",
  Équilibré: "Balanced",
  Qualité: "Quality",
  Personnalisé: "Custom",
  Profil: "Profile",
  Courte: "Short",
  Moyenne: "Medium",
  Longue: "Long",
  Maximale: "Max",
  Tôt: "Early",
  Loin: "Far",
  "À gauche": "Left",
  "À droite": "Right",
  Petits: "Small",
  Moyens: "Medium",
  Grands: "Large",
  "Nord en haut": "North up",
  "Tourne avec le kart": "Turns with the kart",
  Contact: "Contact",
  Soleil: "Sun",
};

const byKey = (key: SettingRow["key"]) =>
  Object.values(ROWS)
    .flat()
    .find((row) => row.key === key)!;

/** The lines of each section (Données: its own panel) */
const SECTION_ROWS: Record<OptionsSection, SettingRow[]> = {
  general: [byKey("language"), byKey("fullscreen")],
  sound: ROWS.sound,
  // (the detailed settings all shown, no « Personnaliser » here)
  display: ROWS.display.filter(
    (row) =>
      row.key !== "language" &&
      row.key !== "fullscreen" &&
      row.kind !== "expand"
  ),
  controls: ROWS.controls,
  data: [],
  help: [],
};

/** Can the page go full screen here (not on an iPhone) */
function fullscreenAvailable(): boolean {
  const doc = document as Document & { webkitFullscreenEnabled?: boolean };
  return !!(doc.fullscreenEnabled || doc.webkitFullscreenEnabled);
}

/**
 * The pause's Options tab: its five sections (Général with the language and the way
 * back to the title, Son, Affichage with the renderer, Commandes, Données with the save),
 * the same settings and storage as the Paramètres page; Aide: the objects and the
 * game tips (HelpPanelComponent, its own keys). Keys: ↑ ↓ a line, ← → change
 * it, Enter a toggle; above the first line, ← → change the section.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-options-panel",
  templateUrl: "./options-panel.component.html",
  styleUrls: ["./options-panel.component.scss"],
  imports: [IconComponent, TranslatePipe, HelpPanelComponent, StaggerDirective],
})
export class OptionsPanelComponent {
  private readonly settingsService = inject(SettingsService);
  private readonly fullscreen = inject(FullscreenService);
  private readonly saves = inject(SaveService);
  private readonly i18n = inject(I18nService);
  readonly update = inject(AppUpdateService);
  readonly carnet = inject(CarnetService);

  /** « Retour au titre » confirmed */
  readonly quit = output<void>();

  readonly sections = OPTIONS_SECTIONS;
  readonly section = signal<OptionsSection>("general");
  /** -1: the sections' list, else a line of the section */
  readonly focus = signal(0);
  readonly settings = this.settingsService.settings;
  readonly version = version;
  readonly notches = Array.from({ length: 10 }, (_, i) => i + 1);
  readonly canFullscreen = fullscreenAvailable();
  readonly notice = signal<string | null>(null);
  readonly confirming = signal<ResetTarget | "quit" | null>(null);

  readonly rows = computed(() =>
    SECTION_ROWS[this.section()].filter(
      (row) => row.key !== "fullscreen" || this.canFullscreen
    )
  );
  /** The lines the keys move through (Général: « Retour au titre » last) */
  private readonly lineCount = computed(
    () =>
      this.rows().length +
      (this.section() === "general" || this.section() === "help" ? 1 : 0)
  );
  /** The help (Aide) shown: its keys and hints */
  readonly help = viewChild(HelpPanelComponent);
  readonly islandPercent = inject(ChallengeService).islandPercent;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  constructor() {
    // The line chosen with the keys (or the pad) brought into view in its panel
    effect(() => {
      const focus = this.focus();
      this.section();
      afterNextRender(
        () => {
          const line =
            focus < 0
              ? this.host.nativeElement.querySelector(".section.focus")
              : this.host.nativeElement.querySelector(".rows .focus");
          line?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
        },
        { injector: this.injector }
      );
    });
  }

  rowName(row: SettingRow): string {
    return this.i18n.language() === "en"
      ? (EN_ROWS[row.key] ?? row.name)
      : row.name.replace(" · Language", "");
  }

  choiceLabel(label: string): string {
    return this.i18n.language() === "en" ? (EN_CHOICES[label] ?? label) : label;
  }

  selectSection(id: OptionsSection) {
    this.section.set(id);
    this.focus.set(0);
    this.notice.set(null);
    this.confirming.set(null);
  }

  isOn(row: SettingRow): boolean {
    // (the detailed settings' button: not in the pause, its settings all shown)
    if (row.key === "details") {
      return false;
    }
    if (row.key === "fullscreen") {
      return this.fullscreen.enabled();
    }
    return !!this.settings()[row.key];
  }

  valueOf(row: SettingRow): number | string {
    return row.key === "fullscreen" || row.key === "details"
      ? ""
      : (this.settings()[row.key] as number | string);
  }

  /** A volume or a level by a step, a toggle, a choice */
  adjust(row: SettingRow, delta: number) {
    if (row.key === "details") {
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
      case "toggle":
        this.set(row.key, delta === 0 ? !value : delta > 0);
        break;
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

  setLevel(row: SettingRow, level: number) {
    if (row.key !== "fullscreen" && row.key !== "details") {
      this.set(row.key, Math.max(row.kind === "level" ? 1 : 0, level));
    }
  }

  choose(row: SettingRow, value: string) {
    if (row.key !== "fullscreen" && row.key !== "details") {
      this.set(row.key, value);
    }
  }

  exportSave() {
    this.saves.exportSave();
    this.notice.set(this.i18n.t("options.exported"));
  }

  async importSave(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (file) {
      this.notice.set(
        this.i18n.t(
          (await this.saves.importSave(file))
            ? "options.imported"
            : "options.notASave"
        )
      );
    }
  }

  resetWhat(target: ResetTarget): string {
    return this.i18n.t(
      target === "all"
        ? "options.resetWhat.all"
        : "options.resetWhat.challenges"
    );
  }

  confirm() {
    const target = this.confirming();
    this.confirming.set(null);
    if (target === "quit") {
      this.quit.emit();
    } else if (target) {
      this.saves.reset(target);
      this.notice.set(this.i18n.t("options.resetDone"));
    }
  }

  /** The keys: true when used */
  onKey(event: KeyboardEvent): boolean {
    if (this.confirming()) {
      if (event.key === "Escape") {
        this.confirming.set(null);
        return true;
      }
      if (event.key === "Enter") {
        this.confirm();
        return true;
      }
      return false;
    }
    const focus = this.focus();
    const index = this.sections.findIndex((s) => s.id === this.section());
    // The left column (focus −1): ↑ ↓ the sections, → or Enter into their lines
    if (focus < 0) {
      switch (event.key) {
        case "ArrowUp":
        case "ArrowDown": {
          const next =
            this.sections[index + (event.key === "ArrowDown" ? 1 : -1)];
          if (next) {
            this.selectSection(next.id);
            this.focus.set(-1);
          }
          return true;
        }
        case "ArrowRight":
        case "Enter":
          event.preventDefault();
          this.focus.set(0);
          return true;
      }
      return false;
    }
    // The help: its own keys; what it leaves (←, ↑ at its top, Escape) to the column
    if (this.section() === "help") {
      if (this.help()?.onKey(event)) {
        return true;
      }
      if (["Escape", "ArrowLeft", "ArrowUp"].includes(event.key)) {
        this.focus.set(-1);
        return true;
      }
      return false;
    }
    // The lines: ↑ ↓ between them (above the first: the column), ← → their value,
    // Escape — or ← on a switch, the quit line — back to the column
    const row = this.rows()[focus];
    switch (event.key) {
      case "ArrowUp":
        this.focus.set(focus - 1);
        return true;
      case "ArrowDown":
        this.focus.set(Math.min(this.lineCount() - 1, focus + 1));
        return true;
      case "Escape":
        this.focus.set(-1);
        return true;
      case "ArrowLeft":
      case "ArrowRight": {
        const delta = event.key === "ArrowRight" ? 1 : -1;
        if (!row || (row.kind === "toggle" && delta < 0)) {
          this.focus.set(-1);
        } else {
          this.adjust(row, row.kind === "toggle" ? 0 : delta);
        }
        return true;
      }
      case "Enter": {
        if (row?.kind === "toggle") {
          this.adjust(row, 0);
        } else if (
          this.section() === "general" &&
          focus === this.rows().length
        ) {
          this.confirming.set("quit");
        }
        return true;
      }
    }
    return false;
  }

  private set(key: keyof Settings, value: unknown) {
    this.settingsService.update({ [key]: value } as Partial<Settings>);
  }
}
