import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  untracked,
  inject,
} from "@angular/core";
import { Router } from "@angular/router";
import { RaceComponent } from "../../engine/race/race.component";
import { MenuStateService } from "../../menu/menu-state.service";
import { GameService } from "../../engine/services/game.service";
import { ControlsService } from "../../engine/services/controls.service";
import { RaceService } from "../../engine/services/race.service";
import { RaceResultComponent } from "./race-result/race-result.component";
import { ScoresComponent } from "../scores/scores.component";
import { TranslatePipe } from "../../shared/i18n/i18n.service";
import { CircuitService } from "../../engine/services/circuit.service";
import { RaceRecords, recordRace } from "../../engine/hub/race/race-rewards";

/** A race against the AIs: 3 laps, the standings at the end. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-race-page",
  templateUrl: "./race-page.component.html",
  styleUrls: ["./race-page.component.scss"],
  imports: [RaceComponent, RaceResultComponent, ScoresComponent, TranslatePipe],
  host: {
    "[class.touch]": "isTouch",
    "(document:keydown.escape)": "backToMenu()",
  },
})
export class RacePageComponent implements OnDestroy {
  private router = inject(Router);
  /** A touch screen: the quit button goes up, away from the stick */
  readonly isTouch = inject(ControlsService).isTouchDevice;
  private raceService = inject(RaceService);

  /** 3 laps against the AIs, at the engine class chosen in the menu */
  readonly rules = inject(MenuStateService).raceRules();
  readonly result = inject(GameService).result;
  private readonly circuit = inject(CircuitService).currentCircuit;
  readonly courseName = this.circuit?.name ?? "";
  /** The circuit's records, compared and saved once per race's end */
  readonly records = computed<RaceRecords | null>(() => {
    const result = this.result();
    if (!result || result.battle || result.challenge || !this.circuit) {
      return null;
    }
    const times = result.lapTimes;
    return untracked(() =>
      recordRace(
        this.circuit.id,
        result.raceTime,
        times.length > 0 ? Math.min(...times) : null
      )
    );
  });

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

  changeDriver() {
    this.router.navigate(["/atelier"]);
  }
}
