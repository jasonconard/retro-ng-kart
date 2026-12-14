import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  viewChild,
} from "@angular/core";
import { Router } from "@angular/router";
import { DriverService } from "../../engine/services/driver.service";
import { Driver } from "../../engine/models/driver";
import { GameMode } from "../../engine/models/rules";
import { TALENTS, WORLDS, modeInfo } from "../../menu/catalog";
import { MenuStateService } from "../../menu/menu-state.service";
import { MenuScreenComponent } from "../../menu/ui/menu-screen.component";
import { StatBarsComponent } from "../../menu/ui/stat-bars.component";
import { IconComponent } from "../../menu/ui/icon.component";
import {
  GABARIT_LABEL,
  pilotLook,
  portraitUrl,
} from "../../engine/kart3d/kart3d-looks";

const GABARIT_ICON = { leger: "wind", moyen: "sparkles", lourd: "anchor" };

/** Size class shown next to the name (its vehicle's size in 3D) */
export function weightClass(driver: Driver): { icon: string; label: string } {
  const gabarit = pilotLook(driver.id).gabarit;
  return { icon: GABARIT_ICON[gabarit], label: GABARIT_LABEL[gabarit] };
}

/** Step 1 of the race, sandbox and arena, last step of a challenge: the driver. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-driver-choice",
  templateUrl: "./driver-choice.component.html",
  styleUrls: ["./driver-choice.component.scss"],
  imports: [MenuScreenComponent, StatBarsComponent, IconComponent],
  host: {
    "(document:keydown)": "onKeydown($event)",
  },
})
export class DriverChoiceComponent {
  private router = inject(Router);
  private state = inject(MenuStateService);

  /** Route parameter: the mode to play after the choice */
  readonly mode = input<GameMode>(GameMode.race);
  /** Route parameters of a challenge: the driver is chosen last */
  readonly world = input<string>();
  readonly challenge = input<string>();

  readonly challengeInfo = computed(() => {
    const world = WORLDS.find((w) => w.id === this.world());
    const challenge = world
      ? [...world.challenges, world.boss].find((c) => c.id === this.challenge())
      : undefined;
    return world && challenge ? { world, challenge } : null;
  });

  private readonly roster = viewChild<ElementRef<HTMLElement>>("roster");

  /** A driver's manga portrait */
  readonly portrait = (driver: Driver) => portraitUrl(driver.id);

  readonly drivers = inject(DriverService).drivers;
  readonly selected = this.state.driver;
  readonly info = computed(() => modeInfo(this.mode()));
  /** Step of the driver in the mode, and the steps done before it */
  readonly step = computed(() =>
    this.challengeInfo() ? 2 : (this.info().firstStep ?? 0)
  );
  readonly eyebrow = computed(() => {
    const info = this.challengeInfo();
    return info
      ? `Défi · ${info.challenge.name}`
      : `Mode · ${this.info().label}`;
  });
  readonly done = computed(() => {
    const info = this.challengeInfo();
    if (info) {
      return [info.world.name, info.challenge.name];
    }
    return this.mode() === GameMode.arena
      ? [this.state.arenaGameInfo().name]
      : [];
  });
  readonly weightClass = computed(() => weightClass(this.selected()));
  readonly talent = computed(() => TALENTS[this.selected().id]);
  readonly keys = [
    { key: "← ↑ → ↓", label: "Choisir" },
    { key: "↵", label: "Valider" },
    { key: "Échap", label: "Retour" },
  ];

  constructor() {
    effect(() => this.state.mode.set(this.mode()));
  }

  select(driver: Driver) {
    this.state.selectDriver(driver);
  }

  /** A random driver (touch screens) */
  random() {
    const drivers = this.drivers();
    this.select(drivers[Math.floor(Math.random() * drivers.length)]);
  }

  confirm() {
    const info = this.challengeInfo();
    if (info) {
      this.router.navigate(["/defis", info.world.id, info.challenge.id]);
    } else {
      this.router.navigate(["/garage", this.mode()]);
    }
  }

  back() {
    const info = this.challengeInfo();
    if (info) {
      this.router.navigate(["/defis", info.world.id]);
    } else if (this.mode() === GameMode.arena) {
      this.router.navigate(["/arene", "mode"]);
    } else {
      this.router.navigate(["/"]);
    }
  }

  /** Arrows: choose the driver, Enter: confirm, Escape: back to the menu */
  onKeydown(event: KeyboardEvent) {
    const perRow = this.itemsPerRow();
    const moves: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -perRow,
      ArrowDown: perRow,
    };
    if (event.key in moves) {
      event.preventDefault();
      const index = this.drivers().findIndex(
        (driver) => driver.id === this.selected().id
      );
      const driver = this.drivers()[index + moves[event.key]];
      if (driver) {
        this.select(driver);
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      this.confirm();
    } else if (event.key === "Escape") {
      this.back();
    }
  }

  /** Tiles on the first row of the grid */
  private itemsPerRow(): number {
    const tiles = [...(this.roster()?.nativeElement.children ?? [])];
    const top = (tiles[0] as HTMLElement)?.offsetTop;
    return Math.max(
      1,
      tiles.filter((tile) => (tile as HTMLElement).offsetTop === top).length
    );
  }
}
