import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from "@angular/core";
import { Router } from "@angular/router";
import { GameMode } from "../../engine/models/rules";
import {
  GARAGE_TABS,
  GarageTab,
  GaragePart,
  LIVERIES,
  Livery,
  STATS,
  TALENTS,
  TYRES,
  modeInfo,
} from "../../menu/catalog";
import { MenuStateService } from "../../menu/menu-state.service";
import { MenuScreenComponent } from "../../menu/ui/menu-screen.component";
import { StatBarsComponent } from "../../menu/ui/stat-bars.component";
import { IconComponent } from "../../menu/ui/icon.component";
import { DriverCellComponent } from "../driver-choice/driver-cell/driver-cell.component";

export interface GarageOption {
  id: string;
  name: string;
  icon: string;
  description: string;
  deltas: { label: string; minus: boolean }[];
  locked: boolean;
  selected: boolean;
  /** Livery: the colors of its swatch */
  colors?: [string, string];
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

/** Step 2: livery, gadget, tyres and talent of the kart. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-garage",
  templateUrl: "./garage.component.html",
  styleUrls: ["./garage.component.scss"],
  imports: [
    MenuScreenComponent,
    StatBarsComponent,
    IconComponent,
    DriverCellComponent,
  ],
  host: {
    "(document:keydown)": "onKeydown($event)",
  },
})
export class GarageComponent {
  private router = inject(Router);
  readonly state = inject(MenuStateService);

  /** Route parameter */
  readonly mode = input<GameMode>(GameMode.race);

  readonly tabs = GARAGE_TABS;
  readonly tab = signal<GarageTab["id"]>("gadget");
  readonly info = computed(() => modeInfo(this.mode()));
  readonly driver = this.state.driver;
  readonly talent = computed(() => TALENTS[this.driver().id]);
  readonly isArena = computed(() => this.mode() === GameMode.arena);
  readonly keys = [
    { key: "1–4", label: "Onglet" },
    { key: "↑ ↓", label: "Choisir" },
    { key: "↵", label: "Valider" },
    { key: "Échap", label: "Changer de pilote" },
  ];

  readonly liveries = computed(() =>
    LIVERIES.map((livery) => ({
      livery,
      colors: this.colors(livery),
      locked: this.state.isLocked(livery),
      selected: livery.id === this.state.livery().id,
    }))
  );

  /** Value shown under each tab */
  readonly tabValues = computed<Record<GarageTab["id"], string>>(() => ({
    livery: this.state.livery().name,
    gadget: this.state.gadget().name,
    tyres: this.state.tyres().name,
    talent: this.talent()?.name ?? "—",
  }));

  readonly gadgetLabel = computed(() =>
    this.isArena() ? "Gadget de combat" : "Gadget arrière"
  );

  readonly tabTitle = computed(() => {
    switch (this.tab()) {
      case "livery":
        return "Livrée";
      case "gadget":
        return this.gadgetLabel();
      case "tyres":
        return "Pneus";
      default:
        return "Talent";
    }
  });

  readonly options = computed<GarageOption[]>(() => {
    switch (this.tab()) {
      case "livery":
        return this.liveries().map(({ livery, colors, locked, selected }) => ({
          id: livery.id,
          name: livery.name,
          icon: "brush",
          description: locked ? livery.unlock : "Repeint ton kart",
          deltas: [],
          locked,
          selected,
          colors,
        }));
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
  }

  choose(option: GarageOption) {
    if (option.locked) {
      return;
    }
    switch (this.tab()) {
      case "livery":
        this.state.setLoadout({ livery: option.id });
        break;
      case "gadget":
        this.state.setLoadout({ gadget: option.id });
        break;
      case "tyres":
        this.state.setLoadout({ tyres: option.id });
        break;
    }
  }

  chooseLivery(id: string) {
    this.tab.set("livery");
    const option = this.options().find((o) => o.id === id);
    if (option) {
      this.choose(option);
    }
  }

  confirm() {
    // (a cup: its own choice)
    const next: Partial<Record<GameMode, string[]>> = {
      [GameMode.cup]: ["/coupes"],
      [GameMode.hub]: ["/hub"],
    };
    this.router.navigate(next[this.mode()] ?? ["/circuit", this.mode()]);
  }

  back() {
    this.router.navigate(["/pilote", this.mode()]);
  }

  onKeydown(event: KeyboardEvent) {
    const tabIndex = Number(event.key) - 1;
    if (this.tabs[tabIndex]) {
      this.tab.set(this.tabs[tabIndex].id);
    } else
      switch (event.key) {
        case "ArrowUp":
        case "ArrowDown": {
          event.preventDefault();
          const options = this.options().filter((option) => !option.locked);
          const index = options.findIndex((option) => option.selected);
          const step = event.key === "ArrowUp" ? -1 : 1;
          const next =
            options[(index + step + options.length) % options.length];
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
        case "Enter": {
          event.preventDefault();
          this.confirm();

          break;
        }
        case "Escape": {
          this.back();

          break;
        }
        // No default
      }
  }

  private colors(livery: Livery): [string, string] {
    return livery.colors ?? [this.driver().mainColor, "#C9C2B0"];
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
