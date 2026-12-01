import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { Router } from "@angular/router";
import { GameMode } from "../../engine/models/rules";
import { criterionLabel } from "../../engine/models/challenge";
import { DriverService } from "../../engine/services/driver.service";
import {
  BOSS_REQUIRED,
  ChallengeInfo,
  WORLDS,
  modeInfo,
} from "../../menu/catalog";
import { MenuStateService } from "../../menu/menu-state.service";
import { ProgressService, RecordMark } from "../../menu/progress.service";
import { MenuScreenComponent } from "../../menu/ui/menu-screen.component";
import { IconComponent } from "../../menu/ui/icon.component";
import { DriverCellComponent } from "../driver-choice/driver-cell/driver-cell.component";
import { LapTimePipe } from "../../shared/pipes/lap-time.pipe";

const PER_ROW = 2;

/** "01/12/2026 à 14:32" */
const DATE_FORMAT = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const HOUR_FORMAT = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
});

export function markDate(at: number): string {
  return `${DATE_FORMAT.format(at)} à ${HOUR_FORMAT.format(at)}`;
}

/** Challenge mode, step 2: the 8 challenges and the boss of the world. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-challenges",
  templateUrl: "./challenges.component.html",
  styleUrls: ["./challenges.component.scss"],
  imports: [
    NgTemplateOutlet,
    MenuScreenComponent,
    IconComponent,
    DriverCellComponent,
    LapTimePipe,
  ],
  host: {
    "(document:keydown)": "onKeydown($event)",
  },
})
export class ChallengesComponent {
  private router = inject(Router);
  private state = inject(MenuStateService);
  private drivers = inject(DriverService).drivers;
  readonly progress = inject(ProgressService);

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
  /** The selected challenge (or the boss) */
  readonly challenge = computed<ChallengeInfo>(() =>
    this.isBoss() ? this.worldInfo().boss : this.challenges()[this.selected()]
  );
  readonly criteria = computed(() =>
    this.challenge().rules.stars.map((criterion) =>
      criterionLabel(criterion, this.challenge().rules)
    )
  );
  /** When and with whom the stars and the best time were set */
  readonly marks = computed(() => {
    const id = this.challenge().id;
    return {
      stars: this.describe(this.progress.starsMark(id)),
      best: this.describe(this.progress.bestMark(id)),
    };
  });
  readonly bossDriver = computed(() =>
    this.drivers().find((d) => d.id === this.worldInfo().boss.driverId)
  );
  readonly succeeded = computed(() =>
    this.progress.succeeded(this.worldInfo())
  );
  readonly bossLocked = computed(
    () => !this.progress.isBossUnlocked(this.worldInfo())
  );
  readonly playable = computed(
    () => !!this.worldInfo().circuitId && !(this.isBoss() && this.bossLocked())
  );
  readonly cta = computed(() => {
    if (this.isBoss() && this.bossLocked()) {
      return `${this.succeeded()}/${BOSS_REQUIRED} défis réussis`;
    }
    return this.isBoss() ? "Affronter le boss" : "Relever le défi";
  });
  readonly keys = [
    { key: "← ↑ → ↓", label: "Choisir" },
    { key: "↵", label: "Jouer" },
    { key: "Échap", label: "Changer de monde" },
  ];

  constructor() {
    this.state.mode.set(GameMode.challenge);
    if (this.selected() > this.challenges().length) {
      this.selected.set(0);
    }
  }

  play() {
    if (this.playable()) {
      this.router.navigate([
        "/defis",
        this.world(),
        this.challenge().id,
        "pilote",
      ]);
    }
  }

  back() {
    this.router.navigate(["/defis"]);
  }

  private describe(mark: RecordMark | null) {
    if (!mark) {
      return null;
    }
    const driver = this.drivers().find((d) => d.id === mark.driverId);
    return {
      date: markDate(mark.at),
      name: driver?.name ?? mark.driverId,
      color: driver?.mainColor ?? "currentColor",
    };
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
