import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from "@angular/core";
import { Router } from "@angular/router";
import { GameMode } from "../../engine/models/rules";
import {
  GABARIT_LABEL,
  pilotLook,
  portraitUrl,
} from "../../engine/kart3d/kart3d-looks";
import {
  EFFECTS,
  EFFECT_COLORS,
  EffectId,
  GARAGE_TABS,
  GarageTab,
  GaragePart,
  STATS,
  TALENTS,
  TYRES,
  VEHICLES,
  modeInfo,
} from "../../menu/catalog";
import { MenuStateService } from "../../menu/menu-state.service";
import { SettingsService } from "../../shared/services/settings.service";
import { MenuScreenComponent } from "../../menu/ui/menu-screen.component";
import { StatBarsComponent } from "../../menu/ui/stat-bars.component";
import { IconComponent } from "../../menu/ui/icon.component";
import {
  KartShowroomComponent,
  kartSnapshot,
} from "../../menu/ui/kart-showroom.component";

export interface GarageOption {
  id: string;
  name: string;
  icon: string;
  description: string;
  deltas: { label: string; minus: boolean }[];
  locked: boolean;
  selected: boolean;
}

/** "+1 Maniab.", "−1 Vitesse" */
export function deltaLabels(part: GaragePart) {
  return STATS.filter(({ key }) => part.deltas[key]).map(({ key, short }) => {
    const value = part.deltas[key];
    return {
      label: `${value > 0 ? "+" : "−"}${Math.abs(value)} ${short}`,
      minus: value < 0,
    };
  });
}

/** Step 2: vehicle, wheels, accessory, effects and talent, seen in 3D. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-garage",
  templateUrl: "./garage.component.html",
  styleUrls: ["./garage.component.scss"],
  imports: [
    MenuScreenComponent,
    StatBarsComponent,
    IconComponent,
    KartShowroomComponent,
  ],
  host: {
    "(document:keydown)": "onKeydown($event)",
  },
})
export class GarageComponent {
  private router = inject(Router);
  readonly state = inject(MenuStateService);
  private readonly settings = inject(SettingsService);
  private readonly showroom = viewChild(KartShowroomComponent);

  /** Route parameter */
  readonly mode = input<GameMode>(GameMode.race);

  readonly tabs = GARAGE_TABS;
  readonly effects = EFFECTS;
  readonly colors = EFFECT_COLORS;
  readonly tab = signal<GarageTab["id"]>("vehicle");
  readonly info = computed(() => modeInfo(this.mode()));
  readonly driver = this.state.driver;
  readonly portrait = computed(() => portraitUrl(this.driver().id));
  readonly gabarit = computed(
    () => GABARIT_LABEL[pilotLook(this.driver().id).gabarit]
  );
  readonly talent = computed(() => TALENTS[this.driver().id]);
  readonly isArena = computed(() => this.mode() === GameMode.arena);
  readonly keys = [
    { key: "1–5", label: "Onglet" },
    { key: "↑ ↓", label: "Choisir" },
    { key: "Q E", label: "Tourner" },
    { key: "Échap", label: "Changer de pilote" },
  ];

  /** The three vehicles, each with a still picture of the pilot in it */
  readonly previews = signal<Record<string, string>>({});

  readonly gadgetLabel = computed(() =>
    this.isArena() ? "Gadget de combat" : "Accessoire"
  );

  /** The effects switched on, for the tab's line */
  readonly effectsText = computed(() => {
    const on = EFFECTS.filter((e) => this.state.effects()[e.id].on);
    return on.length > 0
      ? on.map((e) => e.name.split(" ")[0]).join(" · ")
      : "Aucun effet";
  });

  /** Value shown under each tab */
  readonly tabValues = computed<Record<GarageTab["id"], string>>(() => ({
    vehicle: this.state.vehicle().name,
    tyres: this.state.tyres().name,
    gadget: this.state.gadget().name,
    custom: this.effectsText(),
    talent: this.talent()?.name ?? "—",
  }));

  readonly tabTitle = computed(() => {
    switch (this.tab()) {
      case "vehicle":
        return "Véhicule";
      case "tyres":
        return "Roues";
      case "gadget":
        return this.gadgetLabel();
      case "custom":
        return "Personnalisation";
      default:
        return "Talent";
    }
  });

  readonly options = computed<GarageOption[]>(() => {
    switch (this.tab()) {
      case "vehicle":
        return this.partOptions(VEHICLES, this.state.vehicle().id);
      case "gadget":
        return this.partOptions(this.state.gadgets(), this.state.gadget().id);
      case "tyres":
        return this.partOptions(TYRES, this.state.tyres().id);
      default:
        return [];
    }
  });

  constructor() {
    effect(() => this.state.mode.set(this.mode()));
    // the previews follow the driver and its parts (each one drawn once, cached;
    // drawn into a render target and read back asynchronously)
    effect(() => {
      const choice = this.settings.value.renderer;
      const looks = VEHICLES.map(
        (v) => [v.id, this.state.lookWith({ vehicle: v.id })] as const
      );
      void Promise.all(
        looks.map(
          async ([id, look]) =>
            [id, await kartSnapshot(look, 240, 200, choice)] as const
        )
      ).then((pairs) => {
        const driver = this.driver().id;
        if (looks[0][1].driver === driver) {
          this.previews.set(Object.fromEntries(pairs));
        }
      });
    });
  }

  choose(option: GarageOption) {
    if (option.locked) {
      return;
    }
    switch (this.tab()) {
      case "vehicle":
        this.state.setLoadout({ vehicle: option.id });
        break;
      case "gadget":
        this.state.setLoadout({ gadget: option.id });
        break;
      case "tyres":
        this.state.setLoadout({ tyres: option.id });
        break;
    }
  }

  toggleEffect(id: EffectId) {
    this.state.setEffect(id, { on: !this.state.effects()[id].on });
  }

  colorEffect(id: EffectId, color: string) {
    this.state.setEffect(id, { on: true, color });
  }

  confirm() {
    // (a cup: its own choice)
    const next: Partial<Record<GameMode, string[]>> = {
      [GameMode.cup]: ["/coupes"],
      [GameMode.hub]: ["/hub"],
    };
    if (this.mode() === GameMode.hub) {
      this.state.rememberPlayer();
    }
    this.router.navigate(next[this.mode()] ?? ["/circuit", this.mode()]);
  }

  back() {
    this.router.navigate(["/pilote", this.mode()]);
  }

  onKeydown(event: KeyboardEvent) {
    const tabIndex = Number(event.key) - 1;
    if (this.tabs[tabIndex]) {
      this.tab.set(this.tabs[tabIndex].id);
      return;
    }
    switch (event.key) {
      case "q":
      case "Q":
        this.showroom()?.turn(-1);
        break;
      case "e":
      case "E":
        this.showroom()?.turn(1);
        break;
      case "ArrowUp":
      case "ArrowDown": {
        event.preventDefault();
        const options = this.options().filter((option) => !option.locked);
        const index = options.findIndex((option) => option.selected);
        const step = event.key === "ArrowUp" ? -1 : 1;
        const next = options[(index + step + options.length) % options.length];
        if (next) {
          this.choose(next);
        }
        break;
      }
      case "ArrowLeft":
      case "ArrowRight": {
        event.preventDefault();
        const index = this.tabs.findIndex((tab) => tab.id === this.tab());
        const step = event.key === "ArrowLeft" ? -1 : 1;
        this.tab.set(
          this.tabs[(index + step + this.tabs.length) % this.tabs.length].id
        );
        break;
      }
      case "Enter":
        event.preventDefault();
        this.confirm();
        break;
      case "Escape":
        this.back();
        break;
      // No default
    }
  }

  private partOptions(parts: GaragePart[], selectedId: string): GarageOption[] {
    return parts.map((part) => {
      const locked = this.state.isLocked(part);
      return {
        id: part.id,
        name: part.name,
        icon: locked ? "lock" : part.icon,
        description: locked ? part.unlock : part.description,
        deltas: deltaLabels(part),
        locked,
        selected: part.id === selectedId,
      };
    });
  }
}
