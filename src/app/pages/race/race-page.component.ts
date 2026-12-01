import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  inject,
} from "@angular/core";
import { Router } from "@angular/router";
import { RaceComponent } from "../../engine/race/race.component";
import { GameMode } from "../../engine/models/rules";
import { MenuStateService } from "../../menu/menu-state.service";
import { GameService } from "../../engine/services/game.service";
import { RaceService } from "../../engine/services/race.service";
import { RaceResultComponent } from "./race-result/race-result.component";

/** A race against the AIs: 3 laps, the standings at the end. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-race-page",
  templateUrl: "./race-page.component.html",
  styleUrls: ["./race-page.component.scss"],
  imports: [RaceComponent, RaceResultComponent],
  host: {
    "(document:keydown.escape)": "backToMenu()",
  },
})
export class RacePageComponent implements OnDestroy {
  private router = inject(Router);
  private raceService = inject(RaceService);

  /** 3 laps against the AIs, at the engine class chosen in the menu */
  readonly rules = inject(MenuStateService).raceRules();
  readonly result = inject(GameService).result;

  ngOnDestroy(): void {
    this.result.set(null);
  }

  retry() {
    this.result.set(null);
    this.raceService.retry();
  }

  backToMenu() {
    this.router.navigate(["/"]);
  }

  changeDriver() {
    this.router.navigate(["/pilote", GameMode.race]);
  }
}
