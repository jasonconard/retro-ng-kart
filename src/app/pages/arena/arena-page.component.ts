import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  inject,
  signal,
} from "@angular/core";
import { Router } from "@angular/router";
import { RaceComponent } from "../../engine/race/race.component";
import { GameMode } from "../../engine/models/rules";
import { HubStateService } from "../../engine/hub/hub-state.service";
import { MenuStateService } from "../../menu/menu-state.service";
import { GameService } from "../../engine/services/game.service";
import { ControlsService } from "../../engine/services/controls.service";
import { RaceService } from "../../engine/services/race.service";
import { CircuitService } from "../../engine/services/circuit.service";
import { RaceResultComponent } from "../race/race-result/race-result.component";

/** A battle in the arena: hearts, objects, the last one standing wins. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-arena-page",
  templateUrl: "./arena-page.component.html",
  styleUrls: ["../race/race-page.component.scss"],
  imports: [RaceComponent, RaceResultComponent],
  host: {
    "[class.touch]": "isTouch",
    "(document:keydown.escape)": "backToMenu()",
  },
})
export class ArenaPageComponent implements OnDestroy {
  private router = inject(Router);
  /** A touch screen: the quit button goes up, away from the stick */
  readonly isTouch = inject(ControlsService).isTouchDevice;
  private hubState = inject(HubStateService);
  private raceService = inject(RaceService);

  private state = inject(MenuStateService);

  /** The battle with the settings chosen in the menu */
  readonly rules = this.state.arenaRules();
  readonly result = inject(GameService).result;
  /** The arena is the current circuit */
  readonly ready = signal(false);

  constructor() {
    inject(CircuitService)
      .selectCircuit(this.state.arenaId())
      .subscribe(() => this.ready.set(true));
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
    this.router.navigate(
      this.hubState.returnTo() ? ["/hub"] : ["/circuit", GameMode.arena]
    );
  }

  changeDriver() {
    this.router.navigate(["/pilote", GameMode.arena]);
  }
}
