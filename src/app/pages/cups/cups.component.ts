import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
} from "@angular/core";
import { Router } from "@angular/router";
import { GameMode } from "../../engine/models/rules";
import { DriverService } from "../../engine/services/driver.service";
import {
  CUPS,
  CupInfo,
  DIFFICULTIES,
  cupRace,
  isPlayable,
  modeInfo,
} from "../../menu/catalog";
import { MenuStateService } from "../../menu/menu-state.service";
import { CupProgressService } from "../../menu/cup-progress.service";
import { MenuScreenComponent } from "../../menu/ui/menu-screen.component";
import { IconComponent } from "../../menu/ui/icon.component";
import { DriverCellComponent } from "../driver-choice/driver-cell/driver-cell.component";

/** A race of the cup as shown on its card */
export interface CupRaceView {
  id: string;
  name: string;
  meta: string;
  /** Picture of a circuit, none for a placeholder */
  image: string | null;
  playable: boolean;
  /** A placeholder: the driver it belongs to, its theme's icon */
  driverId: string | null;
  color: string;
  icon: string;
}

/** Cups, step 3: the cup (4 races) and the engine class. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-cups",
  templateUrl: "./cups.component.html",
  styleUrls: ["./cups.component.scss"],
  imports: [MenuScreenComponent, IconComponent, DriverCellComponent],
  host: {
    "(document:keydown)": "onKeydown($event)",
  },
})
export class CupsComponent {
  private router = inject(Router);
  private drivers = inject(DriverService).drivers;
  readonly state = inject(MenuStateService);
  readonly progress = inject(CupProgressService);

  readonly info = modeInfo(GameMode.cup);
  readonly cups = CUPS;
  readonly difficulties = DIFFICULTIES;
  readonly gauge = [1, 2, 3, 4];
  readonly keys = [
    { key: "↑ ↓", label: "Coupe" },
    { key: "C", label: "Cylindrée" },
    { key: "↵", label: "Lancer" },
    { key: "Échap", label: "Garage" },
  ];

  readonly cup = computed(
    () => CUPS.find((cup) => cup.id === this.state.cupId()) ?? CUPS[0]
  );
  readonly races = computed(() => this.racesOf(this.cup()));
  readonly playable = computed(
    () => this.races().filter((race) => race.playable).length
  );
  readonly best = computed(() =>
    this.progress.best(this.cup().id, this.state.difficultyId())
  );
  readonly done = computed(() => [
    this.state.driver().name,
    this.state.gadget().id === "none" ? "Garage" : this.state.gadget().name,
  ]);
  readonly cta = computed(() =>
    this.playable() > 0
      ? { label: "Lancer la coupe", icon: "flag" }
      : { label: "Bientôt disponible", icon: "lock" }
  );

  constructor() {
    effect(() => this.state.mode.set(GameMode.cup));
  }

  racesOf(cup: CupInfo): CupRaceView[] {
    return cup.races.map((entry) => {
      const race = cupRace(entry);
      if ("driverId" in race) {
        const driver = this.drivers().find((d) => d.id === race.driverId);
        return {
          id: race.id,
          name: race.name,
          meta: race.meta,
          image: null,
          playable: false,
          driverId: race.driverId,
          color: driver?.mainColor ?? "#888",
          icon: race.icon,
        };
      }
      return {
        id: race.id,
        name: race.name,
        meta: race.meta,
        image: race.image,
        playable: isPlayable(race),
        driverId: null,
        color: "",
        icon: "flag",
      };
    });
  }

  playableCount(cup: CupInfo): number {
    return this.racesOf(cup).filter((race) => race.playable).length;
  }

  driver(id: string) {
    return this.drivers().find((driver) => driver.id === id);
  }

  select(cup: CupInfo) {
    this.state.cupId.set(cup.id);
  }

  launch() {
    if (this.playable() === 0) {
      return;
    }
    this.state.commitDriver();
    this.router.navigate(["/coupes", this.cup().id]);
  }

  back() {
    this.router.navigate(["/garage", GameMode.cup]);
  }

  onKeydown(event: KeyboardEvent) {
    const index = CUPS.indexOf(this.cup());
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const step = event.key === "ArrowUp" ? -1 : 1;
      this.select(CUPS[(index + step + CUPS.length) % CUPS.length]);
    } else if (event.key.toLowerCase() === "c") {
      const cc = DIFFICULTIES.indexOf(this.state.difficulty());
      this.state.difficultyId.set(
        DIFFICULTIES[(cc + 1) % DIFFICULTIES.length].id
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      this.launch();
    } else if (event.key === "Escape") {
      this.back();
    }
  }
}
