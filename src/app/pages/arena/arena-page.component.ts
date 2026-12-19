import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  inject,
  signal,
} from "@angular/core";
import { Router } from "@angular/router";
import { RaceComponent } from "../../engine/race/race.component";
import { MenuStateService } from "../../menu/menu-state.service";
import { GameService } from "../../engine/services/game.service";
import { ControlsService } from "../../engine/services/controls.service";
import { RaceService } from "../../engine/services/race.service";
import { CircuitService } from "../../engine/services/circuit.service";
import { ScoresComponent } from "../scores/scores.component";

/**
 * An arena's game on its own map (the battle and the five others): its scores at the
 * end (« 13 · Arènes », section 10), back to the island after.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-arena-page",
  templateUrl: "./arena-page.component.html",
  styleUrls: ["../race/race-page.component.scss"],
  imports: [RaceComponent, ScoresComponent],
  host: {
    "[class.touch]": "isTouch",
    "(document:keydown.escape)": "backToMenu()",
  },
})
export class ArenaPageComponent implements OnDestroy {
  private router = inject(Router);
  /** A touch screen: the quit button goes up, away from the stick */
  readonly isTouch = inject(ControlsService).isTouchDevice;
  private raceService = inject(RaceService);

  private state = inject(MenuStateService);

  /** The battle with the settings chosen in the menu */
  readonly rules = this.state.arenaRules();
  readonly result = inject(GameService).result;
  /** The arena is the current circuit (its name: the scores') */
  readonly ready = signal(false);
  readonly arenaName = signal("");

  constructor() {
    const circuits = inject(CircuitService);
    circuits.selectCircuit(this.state.arenaId()).subscribe(() => {
      this.arenaName.set(circuits.currentCircuit?.name ?? "");
      this.ready.set(true);
    });
  }

  ngOnDestroy(): void {
    this.result.set(null);
  }

  retry() {
    this.result.set(null);
    this.raceService.retry();
  }

  backToMenu() {
    // (launched from the island: back on it)
    this.router.navigate(["/hub"]);
  }

}
