import { Injectable, inject } from "@angular/core";
import { ChallengeService } from "../../../engine/hub/challenges/challenge.service";
import {
  Challenge,
  formatValue,
} from "../../../engine/hub/challenges/challenge-catalog";
import { CarnetService } from "../../../engine/hub/carnet/carnet.service";
import { I18nService, TextKey } from "../../../shared/i18n/i18n.service";
import { distanceText } from "../../../shared/speedometer/speedometer";
import { HubService } from "../../../engine/hub/hub.service";
import { isFair } from "../../../engine/hub/prelude/fair-catalog";
import { examTargets } from "../../../engine/hub/school/exam-specs";
import {
  PermitLevel,
  upgradeFactor,
} from "../../../engine/hub/school/weapon-school";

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
  fair: "stamp",
  ascent: "mountain-snow",
  shards: "gem",
  takeoff: "swords",
  bags: "package",
  landing: "crosshair",
  hop: "arrow-up",
  lanterns: "sparkles",
  wicks: "sparkles",
  airboat: "swords",
  roots: "navigation",
};

/** Les attractions de la kermesse, chacune la sienne */
const FAIR_ICONS: Readonly<Record<string, string>> = {
  "drift-prelude": "wind",
  "jump-prelude": "mountain",
  "fair-start": "timer",
  "fair-carpet": "zap",
  "fair-race": "flag",
  "fair-boxes": "target",
  "fair-cannon": "shield",
  "fair-lottery": "package",
  "fair-treasure": "map",
  "fair-guardian": "skull",
};

/**
 * A challenge as the Progression tab writes it, on its card and in its panel: its name,
 * its kind, what it asks, its goals, the record, how far the gold is.
 */
@Injectable({ providedIn: "root" })
export class ChallengeTexts {
  private readonly challenges = inject(ChallengeService);
  private readonly carnet = inject(CarnetService);
  private readonly hub = inject(HubService);
  private readonly i18n = inject(I18nService);

  icon(challenge: Challenge): string {
    return FAIR_ICONS[challenge.id] ?? KIND_ICONS[challenge.kind];
  }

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
    if (isFair(challenge)) {
      return this.i18n.t(`fair.desc.${challenge.id}` as TextKey);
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

  /** The best value (« 0:57.2 », « 5/7 lieux »), "" without one */
  best(challenge: Challenge): string {
    if (challenge.kind === "carnet") {
      const counts = this.carnet.regionCounts()[challenge.region];
      return this.i18n.t("ch.found", {
        found: counts?.found ?? 0,
        total: counts?.total ?? 0,
      });
    }
    const best = this.challenges.best()[challenge.id];
    return best === undefined
      ? ""
      : formatValue(challenge, best, this.i18n.language());
  }

  /** The card's line: « 0:57.2 · or à 0:51.5 », « Pas encore tenté » */
  record(challenge: Challenge): string {
    const best = this.best(challenge);
    if (!best) {
      return this.i18n.t(
        this.challenges.kept()[challenge.id] ? "ch.kept" : "ch.noRecord"
      );
    }
    return challenge.kind === "carnet" ||
      this.challenges.medals()[challenge.id] >= 3
      ? best
      : `${best} · ${this.i18n.t("prog.goldAt", {
          value: this.goal(challenge, 2),
        })}`;
  }

  /** How far the gold is from the record: « or à 5,7 s », "" once won, or no record */
  toGold(challenge: Challenge): string {
    const best =
      challenge.kind === "carnet"
        ? (this.carnet.regionCounts()[challenge.region]?.found ?? 0)
        : this.challenges.best()[challenge.id];
    if (best === undefined || this.challenges.medals()[challenge.id] >= 3) {
      return "";
    }
    const gap = Math.abs(best - challenge.medals[2]);
    const language = this.i18n.language();
    const value =
      challenge.kind === "carnet"
        ? this.i18n.t("prog.placesLeft", { n: gap })
        : /pts$/.test(this.goal(challenge, 2))
          ? formatValue(challenge, gap, language)
          : challenge.fair && challenge.fair.unit !== "time"
            ? formatValue(challenge, challenge.medals[2], language)
            : `${language === "fr" ? gap.toFixed(1).replace(".", ",") : gap.toFixed(1)} s`;
    return this.i18n.t("prog.goldAt", { value });
  }

  /** The start's distance from the kart (« 2,4 km »), "" without one */
  distance(challenge: Challenge): string {
    const at = this.hub.position();
    const start = this.challenges.startOf(challenge);
    return at && start
      ? distanceText(Math.hypot(at.x - start.x, at.y - start.y))
      : "";
  }
}
