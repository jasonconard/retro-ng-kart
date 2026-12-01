import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from "@angular/core";
import { Router } from "@angular/router";
import { GameMode } from "../../engine/models/rules";
import { DriverService } from "../../engine/services/driver.service";
import { BOSS_REQUIRED, WORLDS, modeInfo } from "../../menu/catalog";
import { MenuStateService } from "../../menu/menu-state.service";
import { MenuScreenComponent } from "../../menu/ui/menu-screen.component";
import { IconComponent } from "../../menu/ui/icon.component";
import { DriverCellComponent } from "../driver-choice/driver-cell/driver-cell.component";

const PER_ROW = 2;

/**
 * Challenge mode, step 2: 8 challenges and the boss of the world. Not playable yet
 * (placeholders): no progress, the boss stays locked.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-challenges",
  templateUrl: "./challenges.component.html",
  styleUrls: ["./challenges.component.scss"],
  imports: [MenuScreenComponent, IconComponent, DriverCellComponent],
  host: {
    "(document:keydown)": "onKeydown($event)",
  },
})
export class ChallengesComponent {
  private router = inject(Router);
  private state = inject(MenuStateService);
  private drivers = inject(DriverService).drivers;

  /** Route parameter: the world's id */
  readonly world = input<string>(WORLDS[0].id);

  readonly info = modeInfo(GameMode.challenge);
  readonly bossRequired = BOSS_REQUIRED;
  readonly stars = [1, 2, 3];
  readonly worldInfo = computed(
    () => WORLDS.find((world) => world.id === this.world()) ?? WORLDS[0]
  );
  readonly challenges = computed(() => this.worldInfo().challenges);
  /** 0 to 7: a challenge, 8: the boss */
  readonly selected = this.state.challengeIndex;
  readonly isBoss = computed(() => this.selected() >= this.challenges().length);
  readonly challenge = computed(() => this.challenges()[this.selected()]);
  readonly bossDriver = computed(() =>
    this.drivers().find((d) => d.id === this.worldInfo().boss.driverId)
  );
  /** Challenges succeeded (no progress yet) */
  readonly succeeded = 0;
  readonly keys = [
    { key: "← ↑ → ↓", label: "Choisir" },
    { key: "↵", label: "Valider" },
    { key: "Échap", label: "Changer de monde" },
  ];

  constructor() {
    this.state.mode.set(GameMode.challenge);
  }

  play() {
    if (!this.isBoss()) {
      this.router.navigate(["/defis", this.world(), "jouer"]);
    }
  }

  back() {
    this.router.navigate(["/defis"]);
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
      const count = this.challenges().length;
      let next = this.selected() + moves[event.key];
      // The boss is below the last row
      if (this.isBoss() && event.key === "ArrowUp") {
        next = count - 1;
      }
      if (next >= 0 && next <= count) {
        this.selected.set(Math.min(next, count));
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      this.play();
    } else if (event.key === "Escape") {
      this.back();
    }
  }
}
