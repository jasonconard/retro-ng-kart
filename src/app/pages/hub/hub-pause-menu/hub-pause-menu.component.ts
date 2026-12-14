import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  OnDestroy,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from "@angular/core";
import { DriverService } from "../../../engine/services/driver.service";
import { Driver } from "../../../engine/models/driver";
import { MenuStateService } from "../../../menu/menu-state.service";
import {
  DIFFICULTIES,
  GaragePart,
  LIVERIES,
  STATS,
  TYRES,
} from "../../../menu/catalog";
import { IconComponent } from "../../../menu/ui/icon.component";
import { StatBarsComponent } from "../../../menu/ui/stat-bars.component";
import { DriverCellComponent } from "../../driver-choice/driver-cell/driver-cell.component";
import {
  Settings,
  SettingsService,
} from "../../../shared/services/settings.service";
import { FullscreenService } from "../../../shared/services/fullscreen.service";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { ROWS, SettingRow } from "../../settings/settings-rows";
import { KeyCapComponent } from "../../../shared/pad-key/pad-key.component";
import { PadHelpComponent } from "../../../shared/pad-key/pad-help.component";
import { CarnetService } from "../../../engine/hub/carnet/carnet.service";
import {
  CarnetFreshComponent,
  CarnetTallyComponent,
} from "../hub-carnet/carnet-fresh.component";

export type PauseView = "main" | "driver" | "cc" | "settings" | "quit";
export type PauseTab = "driver" | "livery" | "gadget" | "tyres";

interface PauseItem {
  id: Exclude<PauseView, "main">;
  icon: string;
  label: string;
}

export interface PauseOption {
  id: string;
  name: string;
  sub: string;
  icon: string;
  locked: boolean;
  selected: boolean;
  /** A livery: its swatch's colors */
  colors?: [string, string];
  driver?: Driver;
}

/** The main screen's lines (Reprendre first) */
export const PAUSE_ITEMS: PauseItem[] = [
  { id: "driver", icon: "user-round", label: "Pilote et accessoires" },
  { id: "cc", icon: "gauge", label: "Cylindrée" },
  { id: "settings", icon: "settings", label: "Paramètres" },
  { id: "quit", icon: "house", label: "Retour au titre" },
];

export const PAUSE_TABS: { id: PauseTab; label: string }[] = [
  { id: "driver", label: "Pilote" },
  { id: "livery", label: "Livrée" },
  { id: "gadget", label: "Gadget" },
  { id: "tyres", label: "Pneus" },
];

/** The settings of the pause: the same lines (and storage) as the Paramètres page */
const SETTING_KEYS: SettingRow["key"][] = [
  "masterVolume",
  "musicVolume",
  "effectsVolume",
  "fullscreen",
  "hubProfile",
  "showMinimap",
  "showSpeedometer",
  "showFps",
  "gamepadRumble",
  "gamepadSwapAB",
];
const ALL_ROWS = [...ROWS.sound, ...ROWS.display, ...ROWS.controls];
export const PAUSE_SETTINGS: SettingRow[] = SETTING_KEYS.map((key) =>
  ALL_ROWS.find((row) => row.key === key)!
);

/** What a cylinder class tells */
const CC_TEXT: Record<string, string> = {
  cc50: "Pour découvrir les circuits",
  cc100: "L'équilibre",
  cc150: "Rapide et nerveux",
  cc200: "Réflexes exigés",
};

/** "+1 Maniab. · −1 Vitesse" */
function deltaText(part: GaragePart): string {
  return STATS.filter(({ key }) => part.deltas[key])
    .map(({ key, short }) => {
      const value = part.deltas[key] ?? 0;
      return `${value > 0 ? "+" : "−"}${Math.abs(value)} ${short}`;
    })
    .join(" · ");
}

/** Can the page go full screen here (not on an iPhone) */
function fullscreenAvailable(): boolean {
  const doc = document as Document & { webkitFullscreenEnabled?: boolean };
  return !!(doc.fullscreenEnabled || doc.webkitFullscreenEnabled);
}

/**
 * The island's pause menu, over the frozen game: resume, the driver and the garage's
 * parts, the cylinder class (the island's kart and the races started there), a few
 * settings (the Paramètres page's ones), back to the title (confirmed). The keys come from the hub's
 * page (onKey): arrows move, Enter chooses, Escape goes back (or resumes).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hub-pause-menu",
  templateUrl: "./hub-pause-menu.component.html",
  styleUrls: ["./hub-pause-menu.component.scss"],
  imports: [
    IconComponent,
    StatBarsComponent,
    DriverCellComponent,
    KeyCapComponent,
    PadHelpComponent,
    CarnetFreshComponent,
    CarnetTallyComponent,
  ],
})
export class HubPauseMenuComponent implements OnDestroy {
  readonly state = inject(MenuStateService);
  private driverService = inject(DriverService);
  private settingsService = inject(SettingsService);
  private fullscreen = inject(FullscreenService);
  private sfx = inject(MenuSfxService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private injector = inject(Injector);

  /** Where the kart waits ("Île n°1 · Prairie · 09:00") */
  readonly place = input("");
  /** The line to focus at first (back from the notebook) */
  readonly from = input<"carnet" | "multi" | null>(null);
  /**
   * A race is run on the island (hub-race.ts): « Retour à l'île » gives it up
   * (`leaveRace`), the island as before
   */
  readonly racing = input(false);
  /** A race run together: it goes on for the others meanwhile */
  readonly together = input(false);
  readonly leaveRace = output<void>();
  readonly resumed = output<void>();
  readonly quit = output<void>();
  /** The island's notebook opened (shown by the hub's page) */
  readonly carnet = output<void>();
  /** « Jouer à plusieurs » opened (shown by the hub's page) */
  readonly multi = output<void>();
  /** An online party's state on its line ("En ligne · 2"), null: none */
  readonly online = input<string | null>(null);
  readonly book = inject(CarnetService);

  readonly items = PAUSE_ITEMS;
  readonly tabs = PAUSE_TABS;
  readonly difficulties = DIFFICULTIES;
  readonly ccText = CC_TEXT;
  readonly settingRows = PAUSE_SETTINGS;
  readonly notches = Array.from({ length: 10 }, (_, i) => i);
  readonly canFullscreen = fullscreenAvailable();

  readonly view = signal<PauseView>("main");
  /** The screen left by Escape (its line focused again) */
  private cameFrom: PauseView | "carnet" | "multi" | null = null;
  private shown = false;
  readonly tab = signal<PauseTab>("driver");
  readonly settings = this.settingsService.settings;
  readonly prepared = this.state.preparedDriver;

  readonly viewTitle = computed(() => {
    const view = this.view();
    return this.items.find((item) => item.id === view)?.label ?? "Pause";
  });
  readonly viewIndex = computed(
    () => this.items.findIndex((item) => item.id === this.view()) + 3
  );

  /** The value shown on a main line */
  readonly values = computed<Partial<Record<PauseView, string>>>(() => ({
    driver: this.state.driver().name,
    cc: this.state.difficulty().label,
  }));

  readonly options = computed<PauseOption[]>(() => {
    switch (this.tab()) {
      case "driver": {
        const current = this.state.driver().id;
        return this.driverService.drivers().map((driver) => ({
          id: driver.id,
          name: driver.name,
          sub: "",
          icon: "user-round",
          locked: false,
          selected: driver.id === current,
          driver,
        }));
      }
      case "livery": {
        const current = this.state.livery().id;
        return LIVERIES.map((livery) => {
          const locked = this.state.isLocked(livery);
          return {
            id: livery.id,
            name: livery.name,
            sub: locked ? (livery.unlock ?? "") : "Repeint ton kart",
            icon: locked ? "lock" : "brush",
            locked,
            selected: livery.id === current,
            colors: livery.colors ?? [this.state.driver().mainColor, "#C9C2B0"],
          };
        });
      }
      case "gadget":
        return this.parts(this.state.gadgets(), this.state.gadget().id);
      default:
        return this.parts(TYRES, this.state.tyres().id);
    }
  });

  constructor() {
    this.sfx.setOverlay(true);
    // Each screen: the keyboard's focus on its first choice (or the line it came from)
    effect(() => {
      const view = this.view();
      untracked(() => this.afterRender(() => this.focusOn(view)));
    });
  }

  ngOnDestroy() {
    this.sfx.setOverlay(false);
  }

  // ---- Navigation ----

  open(view: PauseView) {
    this.view.set(view);
  }

  resume() {
    this.resumed.emit();
  }

  /** Escape: a screen back, from the main one back to the game */
  back() {
    if (this.view() === "main") {
      this.resume();
    } else {
      this.cameFrom = this.view();
      this.view.set("main");
    }
  }

  confirmQuit() {
    this.quit.emit();
  }

  /** A key (from the hub's page while the menu is open) */
  onKey(event: KeyboardEvent) {
    switch (event.key) {
      case "Escape":
        event.preventDefault();
        this.back();
        return;
      case "ArrowDown":
      case "ArrowUp":
        event.preventDefault();
        this.moveFocus(event.key === "ArrowDown" ? 1 : -1);
        return;
      case "ArrowLeft":
      case "ArrowRight": {
        const step = event.key === "ArrowRight" ? 1 : -1;
        const row = this.focusedRow();
        event.preventDefault();
        if (this.view() === "settings" && row) {
          this.adjust(row, step);
        } else if (this.view() === "driver" && !this.inGrid()) {
          this.cycleTab(step);
        } else {
          this.moveFocus(step);
        }
        return;
      }
    }
  }

  private cycleTab(step: number) {
    const index = this.tabs.findIndex((tab) => tab.id === this.tab());
    const next =
      this.tabs[(index + step + this.tabs.length) % this.tabs.length];
    this.tab.set(next.id);
    this.element<HTMLElement>(`[data-tab="${next.id}"]`)?.focus();
  }

  private afterRender(fn: () => void) {
    afterNextRender(fn, { injector: this.injector });
  }

  /** The focus to the next / previous choice of the screen */
  private moveFocus(step: number) {
    const targets = this.navTargets();
    if (targets.length === 0) {
      return;
    }
    const index = targets.indexOf(document.activeElement as HTMLElement);
    const next =
      index < 0
        ? targets[step > 0 ? 0 : targets.length - 1]
        : targets[(index + step + targets.length) % targets.length];
    next.focus();
  }

  private navTargets(): HTMLElement[] {
    return [
      ...this.host.nativeElement.querySelectorAll<HTMLElement>("[data-nav]"),
    ].filter((el) => !(el as HTMLButtonElement).disabled);
  }

  /** The screen just shown: the focus on its chosen line (or the one it came from) */
  private focusOn(view: PauseView) {
    // (the first screen, back from the notebook: its line)
    const from = this.cameFrom ?? (this.shown ? null : this.from());
    this.cameFrom = null;
    this.shown = true;
    const target =
      (view === "main" && from
        ? this.element<HTMLElement>(`[data-item="${from}"]`)
        : null) ??
      this.element<HTMLElement>("[data-nav].selected:not(:disabled)") ??
      this.navTargets()[0];
    target?.focus();
  }

  private inGrid(): boolean {
    return !!(document.activeElement as HTMLElement | null)?.closest?.(
      ".options"
    );
  }

  /** The settings line holding the focus */
  private focusedRow(): SettingRow | null {
    const key = (document.activeElement as HTMLElement | null)
      ?.closest?.("[data-row]")
      ?.getAttribute("data-row");
    return this.settingRows.find((row) => row.key === key) ?? null;
  }

  private element<T extends Element>(selector: string): T | null {
    return this.host.nativeElement.querySelector<T>(selector);
  }

  // ---- The driver and the parts ----

  selectTab(tab: PauseTab) {
    this.tab.set(tab);
  }

  choose(option: PauseOption) {
    if (option.locked) {
      return;
    }
    switch (this.tab()) {
      case "driver":
        if (option.driver) {
          this.state.selectDriver(option.driver);
        }
        break;
      case "livery":
        this.state.setLoadout({ livery: option.id });
        break;
      case "gadget":
        this.state.setLoadout({ gadget: option.id });
        break;
      default:
        this.state.setLoadout({ tyres: option.id });
    }
  }

  private parts(parts: GaragePart[], selectedId: string): PauseOption[] {
    return parts.map((part) => {
      const locked = this.state.isLocked(part);
      const deltas = deltaText(part);
      return {
        id: part.id,
        name: part.name,
        sub: locked ? (part.unlock ?? "") : deltas || part.description,
        icon: locked ? "lock" : part.icon,
        locked,
        selected: part.id === selectedId,
      };
    });
  }

  // ---- The cylinder class ----

  chooseDifficulty(id: string) {
    this.state.difficultyId.set(id);
  }

  // ---- The settings (as on the Paramètres page) ----

  isOn(row: SettingRow): boolean {
    if (row.key === "fullscreen") {
      return this.fullscreen.enabled();
    }
    return !!this.settings()[row.key];
  }

  valueOf(row: SettingRow): number | string {
    return row.key === "fullscreen"
      ? ""
      : (this.settings()[row.key] as number | string);
  }

  /** A line changed: a volume by a step, a toggle, a choice to the next one */
  adjust(row: SettingRow, delta: number) {
    if (row.key === "fullscreen") {
      if (this.canFullscreen) {
        this.fullscreen.set(delta === 0 ? !this.isOn(row) : delta > 0);
      }
      return;
    }
    const value = this.settings()[row.key];
    switch (row.kind) {
      case "volume":
      case "level":
        this.set(row.key, Math.min(10, Math.max(0, (value as number) + delta)));
        break;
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
    if (row.key !== "fullscreen") {
      this.set(row.key, level);
    }
  }

  chooseValue(row: SettingRow, value: string) {
    if (row.key !== "fullscreen") {
      this.set(row.key, value);
    }
  }

  private set(key: keyof Settings, value: unknown) {
    this.settingsService.update({ [key]: value } as Partial<Settings>);
  }
}
