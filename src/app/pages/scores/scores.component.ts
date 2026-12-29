import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import { RaceResult } from "../../engine/models/raceResult";
import { RaceRecords } from "../../engine/hub/race/race-rewards";
import { ControlsService } from "../../engine/services/controls.service";
import { GamepadService, PAD } from "../../engine/services/gamepad.service";
import { IconComponent } from "../../menu/ui/icon.component";
import {
  KeyCapComponent,
  PadButtonComponent,
  PadGlyph,
} from "../../shared/pad-key/pad-key.component";
import {
  ArenaScoresRow,
  ScoresClock,
  ScoresRow,
  arenaScores,
  coinsShown,
  scoresHeading,
  scoresLap,
  scoresRewards,
  scoresRows,
  scoresStep,
} from "./scores-model";

/** The light confetti of a win: their spot, colour, size, fall (deterministic) */
const CONFETTI_COLORS = [
  "#ffc83d",
  "#35d6ff",
  "#ff4f5e",
  "#4be38b",
  "#ff4f9a",
  "#eaf6ff",
];
const CONFETTI = Array.from({ length: 34 }, (_, i) => {
  const r = (n: number) =>
    (((Math.sin(i * 12.9898 + n * 78.233) * 43_758.5453) % 1) + 1) % 1;
  return {
    left: r(1) * 100,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    w: 4 + Math.round(r(2) * 4),
    h: 7 + Math.round(r(3) * 6),
    delay: -r(4) * 5,
    time: 3.6 + r(5) * 2.4,
    sway: Math.round((r(6) - 0.5) * 80),
  };
});

/**
 * The scores at a race's end (design « 10 · Scores »): over the race going on (the
 * player's kart on autopilot, a cinema camera, hub.service scoresShot), the title on
 * the left, a see-through panel on the right (at the bottom on a phone held upright)
 * with the standings, the best lap, the rewards and « Continuer / Rejouer / Quitter ».
 * It appears in four steps (scores-model.ts); A, Enter or a touch skips to the end.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-scores",
  templateUrl: "./scores.component.html",
  styleUrls: ["./scores.component.scss"],
  imports: [IconComponent, PadButtonComponent, KeyCapComponent],
  host: {
    role: "dialog",
    "aria-modal": "true",
    "[class.s2]": "step() >= 2",
    "[class.s3]": "step() >= 3",
    "[class.s4]": "step() >= 4",
    "[class.s5]": "step() >= 5",
    "[class.skipped]": "skipped()",
    "[class.victory]": "heading().victory",
    "(document:keydown)": "onKey($event)",
    "(click)": "skip()",
  },
})
export class ScoresComponent {
  private readonly pad = inject(GamepadService);
  readonly padActive = this.pad.active;
  /** (no keys to show on a touch screen) */
  readonly touch = inject(ControlsService).isTouchDevice;

  readonly result = input.required<RaceResult>();
  /** The circuit's name, its laps */
  readonly course = input("");
  readonly laps = input(3);
  /** The coins won, the circuit's records (null: none kept), the next tier */
  readonly coins = input(0);
  readonly records = input<RaceRecords | null>(null);
  readonly next = input<{ place: number; coins: number } | null>(null);
  /** « Rejouer » offered (not in a race together) */
  readonly retryable = input(true);

  readonly continued = output<void>();
  readonly retry = output<void>();

  private readonly clock = new ScoresClock(performance.now());
  /** ms into the show (frames until its end) */
  readonly elapsed = signal(0);
  readonly step = computed(() => scoresStep(this.elapsed()));
  readonly skipped = signal(false);
  private readonly ready = signal(false);

  /** An arena's game (« 13 · Arènes », section 10): its own heading, cells and stat */
  readonly arena = computed(() => arenaScores(this.result(), this.course()));
  readonly heading = computed(() => {
    const arena = this.arena();
    return arena
      ? arena.heading
      : {
          ...scoresHeading(this.result(), this.course(), this.laps()),
          title: "VICTOIRE !",
        };
  });
  readonly rows = computed<(ScoresRow & Partial<ArenaScoresRow>)[]>(
    () => this.arena()?.rows ?? scoresRows(this.result())
  );
  /** Over the standings, on the right: « 3 tours · 8 pilotes », « Survie · 3 min » */
  readonly panelInfo = computed(() => {
    const laps = this.laps();
    return (
      this.arena()?.info ??
      `${laps} tour${laps > 1 ? "s" : ""} · ${this.result().standings.length} pilotes`
    );
  });
  readonly lap = computed(() => {
    if (this.arena()) {
      return null;
    }
    const times = this.result().lapTimes;
    return scoresLap(
      times.length > 0 ? Math.min(...times) : null,
      this.records()
    );
  });
  /**
   * What the race gave; none for an arena's game (no coins, no record, no success
   * kept for them: nothing shown that the game does not give)
   */
  readonly rewards = computed(() =>
    this.arena() ? [] : scoresRewards(this.coins(), this.records(), this.next())
  );
  readonly coinsNow = computed(() => coinsShown(this.elapsed(), this.coins()));
  readonly confetti = CONFETTI;

  readonly hints = computed<
    { pad: PadGlyph; key: string; label: string; show: boolean }[]
  >(() => [
    { pad: "X", key: "R", label: "Rejouer", show: this.retryable() },
    { pad: "A", key: "Entrée", label: "Continuer", show: true },
  ]);

  /** Le bouton tenu (les flèches, la croix) : Entrée, A le prennent */
  readonly choice = signal<"continue" | "retry">("continue");

  private frame = 0;

  constructor() {
    const tick = () => {
      const now = performance.now();
      this.elapsed.set(this.clock.elapsed(now));
      this.ready.set(this.clock.canContinue(now));
      if (!this.ready() || this.step() < 5) {
        this.frame = requestAnimationFrame(tick);
      }
    };
    this.frame = requestAnimationFrame(tick);
    // (the pad's X: « Rejouer »; A and B come as Enter and Escape)
    const sub = this.pad.pressed$.subscribe(({ button, driving }) => {
      if (!driving && button === PAD.X) {
        this.act("retry");
      }
    });
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.frame);
      sub.unsubscribe();
    });
  }

  /** Straight to the end of the appearance (all shown) */
  skip() {
    if (this.clock.skip(performance.now())) {
      this.skipped.set(true);
      this.elapsed.set(this.clock.elapsed(performance.now()));
    }
  }

  /** A button: during the appearance (or too soon after it) a skip only */
  act(what: "continue" | "retry", event?: Event) {
    event?.stopPropagation();
    if (!this.clock.canContinue(performance.now())) {
      this.skip();
      return;
    }
    if (what === "continue") {
      this.continued.emit();
    } else if (this.retryable()) {
      this.retry.emit();
    }
  }

  onKey(event: KeyboardEvent) {
    const key = event.key;
    switch (key) {
      case "Enter":
      case " ": {
        // (a focused button: its own click)
        if (
          (event.target as HTMLElement | null)?.closest?.("button") &&
          this.clock.canContinue(performance.now())
        ) {
          return;
        }
        event.preventDefault();
        this.act(this.choice());

        break;
      }
      case "ArrowLeft":
      case "ArrowRight": {
        event.preventDefault();
        this.choice.set(
          key === "ArrowLeft" && this.retryable() ? "retry" : "continue"
        );

        break;
      }
      case "Escape": {
        // (no « Quitter » any more: Escape, the pad's B, continues too)
        event.preventDefault();
        this.act("continue");

        break;
      }
      case "r":
      case "R": {
        this.act("retry");

        break;
      }
      // No default
    }
  }
}
