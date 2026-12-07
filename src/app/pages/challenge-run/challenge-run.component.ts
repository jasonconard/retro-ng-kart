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
import { GameMode, Rules } from "../../engine/models/rules";
import {
  ChallengeStats,
  Criterion,
  criterionLabel,
  criterionProgress,
  isLost,
  isMet,
} from "../../engine/models/challenge";
import { GameService } from "../../engine/services/game.service";
import { ControlsService } from "../../engine/services/controls.service";
import { RaceService } from "../../engine/services/race.service";
import { CircuitService } from "../../engine/services/circuit.service";
import { ChallengeInfo, WORLDS, WorldInfo } from "../../menu/catalog";
import { MenuStateService } from "../../menu/menu-state.service";
import { ProgressService, RecordOutcome } from "../../menu/progress.service";
import { IconComponent } from "../../menu/ui/icon.component";
import { LapTimePipe } from "../../shared/pipes/lap-time.pipe";

type CriterionState = "met" | "lost" | "pending";

/** The garage parts won by a challenge's stars: [challenge, stars, what] */
const GARAGE_REWARDS: [string, number, string][] = [
  ["city-4", 3, "Le Parapluie est débloqué au garage"],
];

/** A challenge: its race, its objectives live, then the stars won. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-challenge-run",
  templateUrl: "./challenge-run.component.html",
  styleUrls: ["./challenge-run.component.scss"],
  imports: [RaceComponent, IconComponent, LapTimePipe],
  host: {
    "[class.touch]": "isTouch",
    "(document:keydown)": "onKeydown($event)",
  },
})
export class ChallengeRunComponent implements OnDestroy {
  private router = inject(Router);
  /** A touch screen: the quit button goes up, away from the stick */
  readonly isTouch = inject(ControlsService).isTouchDevice;
  private raceService = inject(RaceService);
  private circuitService = inject(CircuitService);
  private state = inject(MenuStateService);
  private progress = inject(ProgressService);
  private gameService = inject(GameService);

  /** Route parameters */
  readonly world = input.required<string>();
  readonly challenge = input.required<string>();

  readonly worldInfo = computed<WorldInfo>(
    () => WORLDS.find((world) => world.id === this.world()) ?? WORLDS[0]
  );
  readonly info = computed<ChallengeInfo>(() => {
    const world = this.worldInfo();
    return (
      [...world.challenges, world.boss].find(
        (c) => c.id === this.challenge()
      ) ?? world.challenges[0]
    );
  });
  readonly isBoss = computed(() => this.info().id === this.worldInfo().boss.id);
  readonly rules = computed<Rules>(() => {
    const info = this.info();
    return {
      mode: GameMode.challenge,
      laps: info.laps,
      difficulty: info.difficulty,
      opponents: info.opponents,
      countdown: true,
      opponentIds: info.opponentIds,
      aiSkill: info.aiSkill,
      weather: info.weather,
      challenge: { id: info.id, ...info.rules },
    };
  });

  /** The circuit is loaded: the race can start */
  readonly ready = signal(false);
  readonly stats = this.gameService.challengeStats;
  readonly result = this.gameService.result;
  readonly outcome = signal<RecordOutcome | null>(null);
  readonly rewards = signal<string[]>([]);
  readonly stars = [1, 2, 3];

  /** Live objectives: each star's criterion and where the player stands */
  readonly objectives = computed(() => {
    const stats = this.stats();
    return this.info().rules.stars.map((criterion) => ({
      label: criterionLabel(criterion, this.info().rules),
      progress: stats ? criterionProgress(criterion, stats) : "",
      state: stats ? this.stateOf(criterion, stats) : "pending",
    }));
  });

  /** In a zone: the time left (ms), the gate to drive through next ("3 / 8") */
  readonly timeLeft = computed(() => {
    const limit = this.info().rules.zone?.limit;
    const stats = this.stats();
    return limit && stats ? Math.max(0, limit - stats.time) : null;
  });
  readonly nextGate = computed(() => {
    const gates = this.info().rules.gates?.length;
    const stats = this.stats();
    return gates && stats
      ? `${Math.min(stats.gates + 1, gates)} / ${gates}`
      : null;
  });
  readonly coinsLeft = computed(() => {
    const coins = this.info().rules.coins?.length;
    const stats = this.stats();
    return coins && stats ? `${stats.coins} / ${coins}` : null;
  });

  readonly won = computed(() => this.result()?.challenge?.stars ?? 0);
  readonly title = computed(() => {
    const challenge = this.result()?.challenge;
    if (!challenge || challenge.stars === 0) {
      return this.isBoss() ? "Le boss t'a battu" : "Défi raté";
    }
    if (this.isBoss()) {
      return "Boss battu !";
    }
    return challenge.stars === 3 ? "Parfait !" : "Défi réussi !";
  });
  readonly next = computed<ChallengeInfo | null>(() => {
    const world = this.worldInfo();
    const index = world.challenges.findIndex((c) => c.id === this.info().id);
    if (index >= 0 && index < world.challenges.length - 1) {
      return world.challenges[index + 1];
    }
    if (index === world.challenges.length - 1) {
      return this.progress.isBossUnlocked(world) ? world.boss : null;
    }
    return null;
  });

  constructor() {
    // The driver chosen last, then the circuit, then the race
    this.state.mode.set(GameMode.challenge);
    this.state.commitDriver();
    effect(() => {
      const circuitId = this.worldInfo().circuitId;
      untracked(() => {
        if (!circuitId) {
          this.backToList();
          return;
        }
        this.circuitService
          .selectCircuit(circuitId)
          .subscribe(() => this.ready.set(true));
      });
    });

    // Another challenge on the same page (the next one): a new race, no result
    effect(() => {
      this.info();
      untracked(() => {
        this.result.set(null);
        this.outcome.set(null);
        this.rewards.set([]);
      });
    });

    // The result kept once (the best of the old and the new one)
    effect(() => {
      const result = this.result();
      const challenge = result?.challenge;
      if (!challenge) {
        return;
      }
      untracked(() => {
        const info = this.info();
        const before = new Set(
          GARAGE_REWARDS.filter(
            ([id, stars]) => this.progress.stars(id) >= stars
          )
        );
        this.outcome.set(
          this.progress.record(
            this.worldInfo(),
            info,
            challenge.stars,
            challenge.stats.finished ? challenge.stats.time : null,
            this.state.driver().id
          )
        );
        this.rewards.set(
          GARAGE_REWARDS.filter(
            (reward) =>
              this.progress.stars(reward[0]) >= reward[1] && !before.has(reward)
          ).map(([, , text]) => text)
        );
      });
    });
  }

  ngOnDestroy(): void {
    this.result.set(null);
    this.circuitService.weatherOverride = undefined;
    this.circuitService.closures = [];
  }

  retry() {
    this.result.set(null);
    this.outcome.set(null);
    this.rewards.set([]);
    this.raceService.retry();
  }

  playNext() {
    const next = this.next();
    if (next) {
      const challenges = this.worldInfo().challenges;
      const index = challenges.findIndex((c) => c.id === next.id);
      // (the boss: after the 8 challenges)
      this.state.challengeIndex.set(index >= 0 ? index : challenges.length);
      this.router.navigate(["/defis", this.world(), next.id]);
    }
  }

  backToList() {
    this.router.navigate(["/defis", this.world()]);
  }

  onKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      this.backToList();
    } else if (event.key === "Enter" && this.result()) {
      event.preventDefault();
      this.retry();
    }
  }

  private stateOf(criterion: Criterion, stats: ChallengeStats): CriterionState {
    if (isLost(criterion, stats)) {
      return "lost";
    }
    // The ones that can only be told at the end stay pending until then
    const atTheEnd = ["finish", "time", "position"].includes(criterion.kind);
    if (atTheEnd && !stats.finished) {
      return "pending";
    }
    if (["falls", "walls"].includes(criterion.kind) && !stats.finished) {
      return "pending";
    }
    return isMet(criterion, stats) ? "met" : "pending";
  }
}
