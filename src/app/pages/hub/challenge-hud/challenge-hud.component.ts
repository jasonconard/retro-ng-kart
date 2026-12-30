import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from "@angular/core";

/** Seals just won shown this long (ms) */
const SEAL_SHOWN = 3500;
import { ChallengeService } from "../../../engine/hub/challenges/challenge.service";
import {
  formatValue,
  medalOf,
  timed,
} from "../../../engine/hub/challenges/challenge-catalog";
import {
  ChallengeTip,
  DRIFT_POINTS,
} from "../../../engine/hub/challenges/challenge-rules";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../../shared/i18n/i18n.service";
import { IconComponent } from "../../../menu/ui/icon.component";
import { distanceText } from "../../../shared/speedometer/speedometer";
import { PadButtonComponent } from "../../../shared/pad-key/pad-key.component";
import { StartGaugeComponent } from "../../../shared/start-gauge/start-gauge.component";
import { ProgressionService } from "../../../engine/hub/progression/progression.service";

/** Contre quelqu'un : la valeur est l'écart à l'arrivée */
const AGAINST: ReadonlySet<string> = new Set(["duel", "takeoff", "airboat"]);

/**
 * A challenge on the island (design « 6 · Défi en cours »): its run's panel at the top
 * (the clock, the next medal, the way to a time trial's finish), its countdown; out of
 * a run the start the kart is on (« Entrée : lancer », a button on a touch screen), the
 * challenge followed (its arrow, its distance) and a notebook's medal's coins.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-challenge-hud",
  templateUrl: "./challenge-hud.component.html",
  styleUrls: ["./challenge-hud.component.scss"],
  imports: [
    TranslatePipe,
    PadButtonComponent,
    IconComponent,
    StartGaugeComponent,
  ],
  host: { "[class.touch]": "touch()" },
})
export class ChallengeHudComponent {
  readonly challenges = inject(ChallengeService);
  private readonly i18n = inject(I18nService);
  private readonly progression = inject(ProgressionService);

  /** Seals just won (« +3 sceaux · 42 »), shown a few seconds, null: none */
  readonly sealShown = signal<{ n: number; total: number } | null>(null);
  private sealTimer = 0;

  readonly touch = input(false);
  readonly pad = input(false);
  /** The start's prompt hidden (a race's entrance there, a dialog) */
  readonly quiet = input(false);
  /** Une promenade ou une manche a son bandeau, en haut : aucun guide par-dessus */
  readonly banner = input(false);
  readonly started = output<void>();

  readonly distance = distanceText;

  /** What each tip says (challenge-rules.ts) */
  readonly tipKeys: Record<ChallengeTip, TextKey> = {
    wait: "hud.ch.tip.wait",
    drift: "hud.ch.tip.drift",
    hold: "hud.ch.tip.hold",
    release: "hud.ch.tip.release",
    faster: "hud.ch.tip.faster",
    slower: "hud.ch.tip.slower",
    aim: "hud.ch.tip.aim",
  };
  /** The jump's control as the player has it: a pad's button, SAUT, the space bar */
  readonly jumpName = computed(() =>
    this.pad()
      ? "RB"
      : this.i18n.t(
          this.touch() ? "hud.ch.tip.jumpTouch" : "hud.ch.tip.jumpKey"
        )
  );

  readonly name = computed(() => {
    const run = this.challenges.run();
    const challenge = run?.challenge ?? this.challenges.offer()?.first;
    if (!challenge) {
      return "";
    }
    return this.i18n.language() === "en" ? challenge.nameEn : challenge.name;
  });

  /** Les deux boutons d'un duel, d'une revanche ; null : un seul bouton */
  readonly choice = computed<{ first: TextKey; second: TextKey } | null>(() => {
    const offer = this.challenges.offer();
    if (!offer || (!offer.second && !offer.later)) {
      return null;
    }
    return offer.second
      ? { first: "ch.accept.rematch", second: "ch.other.duel" }
      : { first: "ch.accept.duel", second: "ch.other.later" };
  });

  /** The run's big figure */
  readonly figure = computed(() => {
    const run = this.challenges.run();
    if (!run) {
      return "";
    }
    const challenge = run.challenge;
    // (a duel: its clock; its value, the gap, comes at the finish)
    if (AGAINST.has(challenge.kind)) {
      return formatValue({ ...challenge, kind: "trial" }, run.elapsed);
    }
    return formatValue(
      challenge,
      timed(challenge) ? run.elapsed : run.value,
      this.i18n.language()
    );
  });

  /** The next medal to aim at (the best one still reachable) */
  readonly target = computed(() => {
    const run = this.challenges.run();
    if (!run) {
      return null;
    }
    const challenge = run.challenge;
    // (a duel: against the champion, its line says how it goes)
    if (AGAINST.has(challenge.kind)) {
      return null;
    }
    const clock = timed(challenge);
    const now = clock ? null : run.value;
    const won = clock ? 0 : medalOf(challenge, now);
    // (a time trial: the best medal its clock still allows)
    const medal = clock
      ? ([3, 2, 1].find((m) => run.elapsed <= challenge.medals[m - 1]) ?? 0)
      : Math.min(3, won + 1);
    if (medal === 0) {
      return null;
    }
    return {
      medal,
      label: `ch.medal.${medal}` as TextKey,
      goal: formatValue(
        challenge,
        challenge.medals[medal - 1],
        this.i18n.language()
      ),
      done: !clock && won >= 3,
    };
  });

  /** A jump's tries: one pip each */
  tryPips(count: number): number[] {
    return Array.from({ length: count }, (_, i) => i);
  }

  /** 3, 2, 1 */
  readonly count = computed(() =>
    Math.ceil(this.challenges.run()?.countdown ?? 0)
  );

  readonly timeLeft = computed(() => {
    const run = this.challenges.run();
    return run &&
      !timed(run.challenge) &&
      run.challenge.window > 0 &&
      run.landed === 0
      ? Math.max(0, Math.ceil(run.challenge.window - run.elapsed))
      : null;
  });

  /** The drift's chain: its pips (lit: the chain now), its most */
  readonly chainPips = Array.from(
    { length: DRIFT_POINTS.chainMax },
    (_, i) => i
  );

  /** Ahead of the ghost or behind it (« 1,2 s d'avance sur le fantôme ») */
  readonly ghostLine = computed(() => {
    const gap = this.challenges.run()?.ghostGap ?? null;
    if (gap === null || Math.abs(gap) < 0.05) {
      return null;
    }
    const language = this.i18n.language();
    const s = Math.abs(gap).toFixed(1);
    return {
      ahead: gap < 0,
      text: this.i18n.t(gap < 0 ? "ch.ghostAhead" : "ch.ghostBehind", {
        s: language === "fr" ? s.replace(".", ",") : s,
      }),
    };
  });

  readonly trackedName = computed(() => {
    const tracked = this.challenges.tracked();
    if (!tracked) {
      return "";
    }
    return this.i18n.language() === "en" ? tracked.nameEn : tracked.name;
  });

  constructor() {
    effect(() => {
      const gain = this.progression.sealGain();
      if (gain) {
        untracked(() => {
          this.sealShown.set({ n: gain.n, total: gain.total });
          clearTimeout(this.sealTimer);
          this.sealTimer = window.setTimeout(
            () => this.sealShown.set(null),
            SEAL_SHOWN
          );
        });
      }
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.sealTimer));
  }

  start() {
    if (this.challenges.nearby()) {
      this.challenges.accept();
      this.started.emit();
    }
  }
}
