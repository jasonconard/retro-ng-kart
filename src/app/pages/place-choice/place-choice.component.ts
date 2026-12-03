import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
} from "@angular/core";
import { Router } from "@angular/router";
import { GameMode } from "../../engine/models/rules";
import {
  ARENAS,
  ARENA_SETTINGS,
  CIRCUITS,
  CircuitInfo,
  DIFFICULTIES,
  Place,
  SANDBOX_SETTINGS,
  Setting,
  modeInfo,
} from "../../menu/catalog";
import { CircuitService } from "../../engine/services/circuit.service";
import { MenuStateService } from "../../menu/menu-state.service";
import { MenuScreenComponent } from "../../menu/ui/menu-screen.component";
import { IconComponent } from "../../menu/ui/icon.component";

const PER_ROW = 2;

/** Step 3: the circuit (race, sandbox) or the arena, and the last settings. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-place-choice",
  templateUrl: "./place-choice.component.html",
  styleUrls: ["./place-choice.component.scss"],
  imports: [MenuScreenComponent, IconComponent],
  host: {
    "(document:keydown)": "onKeydown($event)",
  },
})
export class PlaceChoiceComponent {
  private router = inject(Router);
  private circuitService = inject(CircuitService);
  readonly state = inject(MenuStateService);

  /** Route parameter */
  readonly mode = input<GameMode>(GameMode.race);

  readonly info = computed(() => modeInfo(this.mode()));
  readonly isArena = computed(() => this.mode() === GameMode.arena);
  readonly isRace = computed(() => this.mode() === GameMode.race);
  readonly difficulties = DIFFICULTIES;
  readonly gauge = [1, 2, 3, 4];

  readonly places = computed<Place[]>(() =>
    this.isArena() ? ARENAS : CIRCUITS
  );
  private readonly placeId = computed(() =>
    this.isArena() ? this.state.arenaId() : this.state.circuitId()
  );
  readonly place = computed(
    () =>
      this.places().find((place) => place.id === this.placeId()) ??
      this.places()[0]
  );
  /** The circuit's details (none for an arena) */
  readonly circuit = computed(() =>
    this.isArena() ? null : (this.place() as CircuitInfo)
  );
  /** The arena's game (chosen before the driver): its settings only */
  readonly arenaGame = this.state.arenaGameInfo;
  readonly settings = computed<Setting[]>(() =>
    this.isArena()
      ? ARENA_SETTINGS.filter((setting) =>
          this.arenaGame().settings.includes(setting.id)
        )
      : SANDBOX_SETTINGS
  );
  readonly settingValues = computed(() =>
    this.isArena() ? this.state.arenaSettings() : this.state.sandboxSettings()
  );

  readonly done = computed(() => [
    ...this.state.doneBefore(),
    this.state.driver().name,
    this.state.gadget().id === "none" ? "Garage" : this.state.gadget().name,
  ]);
  readonly cta = computed(() => {
    if (!this.place().available) {
      return { label: "Bientôt disponible", icon: "lock" };
    }
    if (this.isArena()) {
      return { label: "Au combat !", icon: "swords" };
    }
    return this.isRace()
      ? { label: "Lancer la course", icon: "flag" }
      : { label: "Rouler librement", icon: "play" };
  });
  readonly keys = computed(() => [
    { key: "← ↑ → ↓", label: "Choisir" },
    ...(this.isRace() ? [{ key: "C", label: "Cylindrée" }] : []),
    { key: "↵", label: "Valider" },
    { key: "Échap", label: "Garage" },
  ]);

  constructor() {
    effect(() => this.state.mode.set(this.mode()));
  }

  select(place: Place) {
    if (this.isArena()) {
      this.state.arenaId.set(place.id);
    } else {
      this.state.circuitId.set(place.id);
    }
  }

  setSetting(id: string, value: number) {
    const target = this.isArena()
      ? this.state.arenaSettings
      : this.state.sandboxSettings;
    target.update((values) => ({ ...values, [id]: value }));
  }

  /** Off to the race, the ride or the battle */
  launch() {
    if (!this.place().available) {
      return;
    }
    this.state.commitDriver();
    let page = ["/sandbox"];
    if (this.isArena()) {
      page = ["/arene", "combat"];
    } else if (this.isRace()) {
      page = ["/course"];
    }
    // The circuit's data loaded first (once), then the race
    this.circuitService.selectCircuit(this.place().id).subscribe(() => {
      this.router.navigate(page);
    });
  }

  back() {
    this.router.navigate(["/garage", this.mode()]);
  }

  onKeydown(event: KeyboardEvent) {
    const moves: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -PER_ROW,
      ArrowDown: PER_ROW,
    };
    if (event.key in moves) {
      event.preventDefault();
      const places = this.places();
      const next = places[places.indexOf(this.place()) + moves[event.key]];
      if (next) {
        this.select(next);
        // (the list scrolls: the selected card stays in sight)
        setTimeout(() =>
          document
            .querySelector(".place-card.selected")
            ?.scrollIntoView({ block: "nearest", behavior: "smooth" })
        );
      }
    } else if (event.key.toLowerCase() === "c" && this.isRace()) {
      const index = DIFFICULTIES.indexOf(this.state.difficulty());
      this.state.difficultyId.set(
        DIFFICULTIES[(index + 1) % DIFFICULTIES.length].id
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      this.launch();
    } else if (event.key === "Escape") {
      this.back();
    }
  }
}
