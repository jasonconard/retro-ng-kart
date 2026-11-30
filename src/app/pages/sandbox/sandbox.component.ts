import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { Router } from "@angular/router";
import { RaceComponent } from "../../engine/race/race.component";
import { GameMode, SANDBOX_RULES } from "../../engine/models/rules";

/** Free driving in the city: laps are timed, the race never ends. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-sandbox",
  templateUrl: "./sandbox.component.html",
  styleUrls: ["./sandbox.component.scss"],
  imports: [RaceComponent],
  host: {
    "(document:keydown.escape)": "backToMenu()",
  },
})
export class SandboxComponent {
  private router = inject(Router);

  readonly rules = SANDBOX_RULES;

  backToMenu() {
    this.router.navigate(["/"]);
  }

  changeDriver() {
    this.router.navigate(["/pilote", GameMode.sandbox]);
  }
}
