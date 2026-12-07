import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from "@angular/core";
import { Router } from "@angular/router";
import { RaceComponent } from "../../engine/race/race.component";
import { GameMode, RACE_RULES, Rules } from "../../engine/models/rules";
import { GameService } from "../../engine/services/game.service";
import { ControlsService } from "../../engine/services/controls.service";
import { CircuitService } from "../../engine/services/circuit.service";
import { DriverService } from "../../engine/services/driver.service";
import {
  CUPS,
  CUP_POINTS,
  CircuitInfo,
  CupInfo,
  cupRace,
  isPlayable,
} from "../../menu/catalog";
import { MenuStateService } from "../../menu/menu-state.service";
import { CupProgressService } from "../../menu/cup-progress.service";
import { IconComponent } from "../../menu/ui/icon.component";
import { DriverCellComponent } from "../driver-choice/driver-cell/driver-cell.component";
import { CupEntry, addRace } from "./cup-standings";

/** Karts in a cup's race: the player and 7 AIs */
const OPPONENTS = 7;

/** A cup: its playable races one after the other, the points, the podium. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-cup-run",
  templateUrl: "./cup-run.component.html",
  styleUrls: ["./cup-run.component.scss"],
  imports: [RaceComponent, IconComponent, DriverCellComponent],
  host: {
    "[class.touch]": "isTouch",
    "(document:keydown)": "onKeydown($event)",
  },
})
export class CupRunComponent implements OnDestroy {
  private router = inject(Router);
  /** A touch screen: the quit button goes up, away from the stick */
  readonly isTouch = inject(ControlsService).isTouchDevice;
  private circuitService = inject(CircuitService);
  private driverService = inject(DriverService);
  private state = inject(MenuStateService);
  private progress = inject(CupProgressService);
  private gameService = inject(GameService);

  /** Route parameter */
  readonly cup = input.required<string>();

  readonly cupInfo = computed<CupInfo>(
    () => CUPS.find((cup) => cup.id === this.cup()) ?? CUPS[0]
  );
  /** The races that can be played (the others are not built yet) */
  readonly races = computed<CircuitInfo[]>(() =>
    this.cupInfo()
      .races.map((race) => cupRace(race))
      .filter((race) => isPlayable(race))
  );
  readonly index = signal(0);
  readonly race = computed(() => this.races()[this.index()]);
  readonly isLast = computed(() => this.index() >= this.races().length - 1);
  /** The circuit is loaded: the race can start */
  readonly ready = signal(false);
  readonly result = this.gameService.result;
  readonly standings = signal<CupEntry[]>([]);
  /** All the races run: the podium */
  readonly finished = signal(false);
  readonly newBest = signal(false);

  /** The same 7 opponents for the whole cup */
  private readonly opponentIds = this.pickOpponents();
  readonly rules = computed<Rules>(() => ({
    ...RACE_RULES,
    mode: GameMode.cup,
    difficulty: this.state.difficulty().value,
    // (the circuit's own number of laps: fewer on the long ones)
    laps: this.race()?.laps ?? RACE_RULES.laps,
    opponents: OPPONENTS,
    opponentIds: this.opponentIds,
  }));

  readonly podium = computed(() => this.standings().slice(0, 3));
  readonly playerPlace = computed(
    () => this.standings().findIndex((entry) => entry.isPlayer) + 1
  );
  readonly ccLabel = computed(() => this.state.difficulty().label);

  constructor() {
    this.state.mode.set(GameMode.cup);
    this.state.commitDriver();

    // Each race: its circuit loaded first
    effect(() => {
      const race = this.race();
      untracked(() => {
        if (!race) {
          this.quit();
          return;
        }
        this.ready.set(false);
        this.circuitService
          .selectCircuit(race.id)
          .subscribe(() => this.ready.set(true));
      });
    });

    // A race over: its points added once
    effect(() => {
      const result = this.result();
      if (!result) {
        return;
      }
      untracked(() =>
        this.standings.update((entries) =>
          addRace(entries, result.standings, CUP_POINTS)
        )
      );
    });
  }

  ngOnDestroy(): void {
    this.result.set(null);
  }

  /** Next race, or the podium after the last one */
  next() {
    if (!this.result()) {
      return;
    }
    if (this.isLast()) {
      this.showPodium();
      return;
    }
    this.result.set(null);
    this.index.update((index) => index + 1);
  }

  /** The whole cup again (new opponents' points, same opponents) */
  restart() {
    this.result.set(null);
    this.standings.set([]);
    this.finished.set(false);
    this.newBest.set(false);
    if (this.index() === 0) {
      // (same circuit: the race component is rebuilt by the key)
      this.ready.set(false);
      setTimeout(() => this.ready.set(true));
    }
    this.index.set(0);
  }

  quit() {
    this.router.navigate(["/coupes"]);
  }

  onKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      this.quit();
    } else if (event.key === "Enter" && this.result() && !this.finished()) {
      event.preventDefault();
      this.next();
    }
  }

  private showPodium() {
    this.finished.set(true);
    const player = this.standings().find((entry) => entry.isPlayer);
    if (player) {
      this.newBest.set(
        this.progress.record(this.cupInfo().id, this.state.difficultyId(), {
          place: this.playerPlace(),
          points: player.points,
          driverId: player.driverId,
          at: Date.now(),
        })
      );
    }
  }

  private pickOpponents(): string[] {
    const playerId = this.driverService.currentDriver?.id;
    const others = this.driverService
      .drivers()
      .filter((driver) => driver.id !== playerId)
      .map((driver) => driver.id);
    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [others[i], others[j]] = [others[j], others[i]];
    }
    return others.slice(0, OPPONENTS);
  }

  driver(id: string) {
    return this.driverService.drivers().find((driver) => driver.id === id);
  }
}
