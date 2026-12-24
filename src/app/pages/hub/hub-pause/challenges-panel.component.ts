import { DiagonalStaggerDirective } from "../../../shared/directives/diagonal-stagger.directive";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from "@angular/core";
import { ChallengeService } from "../../../engine/hub/challenges/challenge.service";
import {
  CHALLENGES,
  COSMETICS,
  Challenge,
  MEDAL_COINS,
  formatValue,
} from "../../../engine/hub/challenges/challenge-catalog";
import {
  CARNET_REGIONS,
  CarnetRegionId,
} from "../../../engine/hub/carnet/carnet-catalog";
import { CarnetService } from "../../../engine/hub/carnet/carnet.service";
import { IconComponent } from "../../../menu/ui/icon.component";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../../shared/i18n/i18n.service";
import { distanceText } from "../../../shared/speedometer/speedometer";
import { HubService } from "../../../engine/hub/hub.service";
import { StaggerDirective } from "../../../shared/motion/stagger.directive";
import { ProgressionService } from "../../../engine/hub/progression/progression.service";
import { bossChallengeProgress } from "../../../engine/hub/boss/boss-catalog";
import {
  EXAM_CHALLENGES,
  examTargets,
} from "../../../engine/hub/school/exam-specs";
import {
  PermitLevel,
  upgradeFactor,
} from "../../../engine/hub/school/weapon-school";
import { PreludeService } from "../../../engine/hub/prelude/prelude.service";
import { LESSON_CHALLENGES } from "../../../engine/hub/prelude/prelude-catalog";

/** The pause's lists: all, a region's, the weapons school's exams */
type PanelRegion = CarnetRegionId | "all" | "ecole";

const KIND_ICONS: Record<Challenge["kind"], string> = {
  trial: "timer",
  drift: "wind",
  jump: "mountain",
  carnet: "book-open",
  duel: "swords",
  chase: "siren",
  escape: "triangle-alert",
  delivery: "package",
  rings: "circle-dot",
  precision: "crosshair",
  collect: "gem",
  night: "moon",
  exam: "target",
  route: "navigation",
  climb: "mountain-snow",
};

/**
 * The pause's Défis tab (design « Pause · Défis »): the regions and the medals won,
 * a region's challenges, the one chosen (its medals and their coins, the record,
 * « Voyage rapide » to its start, « Suivre »), the coins and the cosmetics they buy.
 * Keys: ↑ ↓ a challenge, ← → the region, Enter fast travel, C (the pad's Y) follow.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-challenges-panel",
  templateUrl: "./challenges-panel.component.html",
  styleUrls: ["./challenges-panel.component.scss"],
  imports: [
    IconComponent,
    TranslatePipe,
    DiagonalStaggerDirective,
    StaggerDirective,
  ],
})
export class ChallengesPanelComponent {
  readonly challenges = inject(ChallengeService);
  private readonly carnet = inject(CarnetService);
  private readonly hub = inject(HubService);
  private readonly i18n = inject(I18nService);
  readonly progression = inject(ProgressionService);
  /**
   * The prelude not done: the big island's challenges, relays and the school
   * locked (« Après le prélude »), the list its lessons only (travel refused out
   * of the basin anyway; the map veils them too)
   */
  readonly preludeLocked = inject(PreludeService).active;

  /** The next tier of seals, the balance to exchange */
  readonly sealsLine = computed(() => {
    const next = this.progression.next();
    const english = this.i18n.language() === "en";
    const tier = next
      ? this.i18n.t("ch.sealsNext", {
          name: english ? next.nameEn : next.name,
          n: next.seals,
        })
      : this.i18n.t("ch.sealsAll");
    return `${tier} · ${this.i18n.t("ch.sealsToSpend", {
      n: this.progression.balance(),
    })}`;
  });

  /** The region's relay: open (fast travel) or what opens it */
  readonly relay = computed(() => {
    const region = this.region();
    if (
      this.preludeLocked() ||
      region === "all" ||
      region === "ecole" ||
      !this.progression.relayOf(region)
    ) {
      return null;
    }
    const open = this.progression.openRelays().has(region);
    const { done, total } = bossChallengeProgress(
      region,
      this.challenges.medals()
    );
    return {
      open,
      text: open
        ? this.i18n.t("ch.relayOpen")
        : this.i18n.t("ch.relayClosed", { done, total }),
    };
  });

  /** Taken to a challenge's start: the pause to close */
  readonly travelled = output<void>();

  readonly regions = CARNET_REGIONS;
  readonly cosmetics = COSMETICS;
  readonly english = computed(() => this.i18n.language() === "en");
  readonly coinsOf = MEDAL_COINS;
  readonly medalKeys: TextKey[] = ["ch.medal.1", "ch.medal.2", "ch.medal.3"];
  readonly icons = KIND_ICONS;
  readonly region = signal<PanelRegion>("all");
  readonly selectedId = signal<string | null>(null);
  readonly busy = signal(false);

  readonly list = computed<readonly Challenge[]>(() => {
    if (this.preludeLocked()) {
      return LESSON_CHALLENGES;
    }
    const region = this.region();
    if (region === "ecole") {
      return EXAM_CHALLENGES;
    }
    return CHALLENGES.filter((c) => region === "all" || c.region === region);
  });

  readonly selected = computed(
    () => this.list().find((c) => c.id === this.selectedId()) ?? this.list()[0]
  );

  /** A region's medals won / its challenges */
  readonly regionDone = computed(() => {
    const medals = this.challenges.medals();
    const done: Record<string, string> = {};
    for (const region of ["all", ...CARNET_REGIONS.map((r) => r.id)]) {
      const list = CHALLENGES.filter(
        (c) => region === "all" || c.region === region
      );
      done[region] =
        `${list.filter((c) => medals[c.id] > 0).length}/${list.length}`;
    }
    // (the prelude not done: « Toutes », its lessons)
    if (this.preludeLocked()) {
      done["all"] =
        `${LESSON_CHALLENGES.filter((c) => medals[c.id] > 0).length}/${LESSON_CHALLENGES.length}`;
    }
    // (the school: its permits won / all of them)
    done["ecole"] =
      `${EXAM_CHALLENGES.filter((c) => medals[c.id] > 0).length}/${EXAM_CHALLENGES.length}`;
    return done;
  });

  name(challenge: Challenge): string {
    return this.i18n.language() === "en" ? challenge.nameEn : challenge.name;
  }

  kindLabel(challenge: Challenge): TextKey {
    return `ch.kind.${challenge.kind}` as TextKey;
  }

  description(challenge: Challenge): string {
    const exam = challenge.exam;
    if (exam) {
      const parts: string[] = [];
      const add = (key: TextKey, n: number) => {
        if (n > 0) {
          parts.push(this.i18n.t(key, { n }));
        }
      };
      if (exam.bolts) {
        add("ex.what.bolts", examTargets(exam));
      } else {
        add("ex.what.posts", exam.posts.length);
        add("ex.what.movers", exam.movers.length);
        add("ex.what.crosses", exam.crosses.length);
        add("ex.what.pursuers", exam.pursuers.length);
      }
      return this.i18n.t("ch.desc.exam", {
        what: parts.join(this.i18n.t("ex.what.and")),
        window: exam.window,
        ammo: exam.ammo,
        rule:
          (exam.rule === "any"
            ? ""
            : this.i18n.t(`ex.rule.${exam.rule}` as TextKey)) +
          (exam.lock?.dodge ? this.i18n.t("ex.rule.dodge") : ""),
      });
    }
    const theme = challenge.theme;
    const english = this.i18n.language() === "en";
    const course = theme?.course;
    const kind =
      theme?.entry.mood === "fog" ? "fog" : (challenge.kind as string);
    const text = this.i18n.t(`ch.desc.${kind}` as TextKey, {
      to: challenge.finish?.name ?? "",
      window: challenge.window,
      gates:
        challenge.drift?.gates.length ??
        challenge.trial?.gates.length ??
        course?.route?.gates.length ??
        0,
      tries: challenge.tries,
      giver: theme
        ? english
          ? (theme.entry.giver.nameEn ?? theme.entry.giver.name)
          : theme.entry.giver.name
        : "",
      hazard: theme?.entry.hazard
        ? this.i18n.t(`th.hazard.${theme.entry.hazard}` as TextKey)
        : "",
      cargo: (english ? theme?.entry.cargoEn : theme?.entry.cargo) ?? "",
      n:
        course?.rings?.length ??
        course?.pads?.length ??
        course?.items?.length ??
        0,
    });
    // (a theme: who offers it)
    return theme
      ? `${text} ${this.i18n.t("ch.giver", {
          name:
            (english ? theme.entry.giver.nameEn : null) ??
            theme.entry.giver.name,
        })}.`
      : text;
  }

  /**
   * An exam's weapon (the school): its permit now, what the weapon is with it, what
   * this exam's permit makes it, its lock (the former permit missing)
   */
  examInfo(challenge: Challenge): {
    permit: string;
    now: string;
    next: string;
    locked: string | null;
  } | null {
    const exam = challenge.exam;
    if (!exam) {
      return null;
    }
    const level = this.challenges.permits()[exam.weapon];
    const upgrade = (at: PermitLevel) =>
      at === 0
        ? this.i18n.t("ex.upgrade.none")
        : this.i18n.t(`ex.upgrade.${exam.weapon}` as TextKey, {
            f: this.factor(upgradeFactor(exam.weapon, at)),
          });
    const locked = this.challenges.closedWhy(challenge);
    return {
      permit: this.i18n.t("ex.permit", {
        level: this.i18n.t(`ex.level.${level}` as TextKey),
      }),
      now: this.i18n.t("ex.upgradeNow", { up: upgrade(level) }),
      next: this.i18n.t("ex.upgradeNext", { up: upgrade(exam.level) }),
      locked: locked ? this.i18n.t(locked) : null,
    };
  }

  /** « 1,25 » (French), « 1.25 » */
  private factor(value: number): string {
    const text = String(Math.round(value * 100) / 100);
    return this.i18n.language() === "fr" ? text.replace(".", ",") : text;
  }

  goal(challenge: Challenge, medal: number): string {
    return formatValue(
      challenge,
      challenge.medals[medal],
      this.i18n.language()
    );
  }

  record(challenge: Challenge): string {
    if (challenge.kind === "carnet") {
      const counts = this.carnet.regionCounts()[challenge.region];
      return this.i18n.t("ch.found", {
        found: counts?.found ?? 0,
        total: counts?.total ?? 0,
      });
    }
    const best = this.challenges.best()[challenge.id];
    if (best === undefined && this.challenges.kept()[challenge.id]) {
      return this.i18n.t("ch.kept");
    }
    return best === undefined
      ? this.i18n.t("ch.noRecord")
      : this.i18n.t("ch.record", {
          value: formatValue(challenge, best, this.i18n.language()),
        });
  }

  /** The start's distance from the kart (« 2,4 km »), "" without one */
  distance(challenge: Challenge): string {
    const at = this.hub.position();
    const start = this.challenges.startOf(challenge);
    return at && start
      ? distanceText(Math.hypot(at.x - start.x, at.y - start.y))
      : "";
  }

  selectRegion(id: PanelRegion) {
    if (this.preludeLocked() && id !== "all") {
      return;
    }
    this.region.set(id);
    this.selectedId.set(null);
  }

  async travel(challenge = this.selected()) {
    if (!challenge?.start || this.busy()) {
      return;
    }
    this.busy.set(true);
    const there = await this.challenges.travel(challenge);
    this.busy.set(false);
    if (there) {
      this.travelled.emit();
    }
  }

  /** « Voyage rapide » to the region's relay: the kart there, the pause closed */
  async travelRelay() {
    const region = this.region();
    if (region === "all" || region === "ecole" || this.busy()) {
      return;
    }
    this.busy.set(true);
    const there = await this.progression.travelRelay(region);
    this.busy.set(false);
    if (there) {
      this.travelled.emit();
    }
  }

  follow(challenge = this.selected()) {
    if (challenge) {
      this.challenges.track(challenge);
    }
  }

  onKey(event: KeyboardEvent): boolean {
    const list = this.list();
    const index = Math.max(
      0,
      list.findIndex((c) => c.id === this.selected()?.id)
    );
    switch (event.key) {
      case "ArrowUp":
      case "ArrowDown": {
        const step = event.key === "ArrowDown" ? 1 : -1;
        const next = list[(index + step + list.length) % list.length];
        this.selectedId.set(next?.id ?? null);
        return true;
      }
      case "ArrowLeft":
      case "ArrowRight": {
        if (this.preludeLocked()) {
          return true;
        }
        const ids: PanelRegion[] = [
          "all",
          ...CARNET_REGIONS.map((r) => r.id),
          "ecole",
        ];
        const at = ids.indexOf(this.region());
        const step = event.key === "ArrowRight" ? 1 : -1;
        this.selectRegion(ids[(at + step + ids.length) % ids.length]);
        return true;
      }
      case "Enter":
        event.preventDefault();
        void this.travel();
        return true;
      case "c":
      case "C":
        this.follow();
        return true;
    }
    return false;
  }
}
