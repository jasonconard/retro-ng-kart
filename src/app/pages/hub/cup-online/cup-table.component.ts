import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  output,
  signal,
} from "@angular/core";
import {
  cupLaps,
  trackName,
  trackPhoto,
} from "../../../engine/hub/cup/custom-cup";
import { pilotLook, portraitUrl } from "../../../engine/kart3d/kart3d-looks";
import type { CupLine } from "../../../engine/multi/multi-cup";
import { HOST_ID } from "../../../engine/multi/multi-session";
import { MultiService } from "../../../engine/multi/multi.service";
import { ControlsService } from "../../../engine/services/controls.service";
import { GamepadService } from "../../../engine/services/gamepad.service";
import { circuitName } from "../../../menu/catalog-en";
import { IconComponent } from "../../../menu/ui/icon.component";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../../shared/i18n/i18n.service";
import {
  KeyCapComponent,
  PadButtonComponent,
} from "../../../shared/pad-key/pad-key.component";
import { NgTemplateOutlet } from "@angular/common";

const MEDALS = ["gold", "silver", "bronze"];
/** Rien n'est pris avant ce temps (ms) : la touche des scores ne passe pas */
const GUARD = 500;
/** Quitter arrête la coupe de tous : l'hôte appuie deux fois, sous ce temps (ms) */
const SURE = 3000;
/** Le compte à rebours (ms) */
const EVERY = 250;

/** Ce que fait le bouton doré */
type Main = "ready" | "again" | "home";

/**
 * Le classement d'une coupe en ligne (design/roam-riders.pen, « 19 · Coupe en ligne ») :
 * entre deux courses (tous prêts, ou vingt secondes), à la fin avec le podium, ou quand
 * l'hôte est parti. L'allure (et les styles) des scores.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-cup-table",
  templateUrl: "./cup-table.component.html",
  styleUrls: [
    "../../scores/scores.component.scss",
    "./cup-table.component.scss",
  ],
  imports: [
    IconComponent,
    KeyCapComponent,
    NgTemplateOutlet,
    PadButtonComponent,
    TranslatePipe,
  ],
  host: {
    class: "s2 s3 s4 s5",
    role: "dialog",
    "aria-modal": "true",
    "[class.final]": "phase() === 'final'",
    "(document:keydown)": "onKey($event)",
  },
})
export class CupTableComponent {
  private readonly multi = inject(MultiService);
  private readonly i18n = inject(I18nService);
  readonly padActive = inject(GamepadService).active;
  readonly touch = inject(ControlsService).isTouchDevice;

  /** La coupe quittée : retour sur l'île */
  readonly left = output<void>();

  readonly cup = this.multi.cup.view;
  readonly phase = computed(() => this.cup()?.phase ?? "board");
  readonly host = computed(() => this.multi.role() === "host");
  private readonly now = signal(performance.now());
  private readonly since = performance.now();
  /** « Quitter la coupe » touché une fois par l'hôte */
  readonly sure = signal(false);
  private sureTimer = 0;

  private readonly me = this.multi.cup.me;
  /** (l'hôte parti : son nom, tel qu'au classement) */
  readonly hostName = computed(
    () =>
      this.cup()?.rows.find((row) => row.id === HOST_ID)?.name ??
      this.multi.hostName()
  );

  readonly rows = computed(() =>
    (this.cup()?.rows ?? []).map((row, k) => ({
      ...row,
      place: k + 1,
      me: row.id === this.me,
      label: this.label(row),
      icon: this.icon(row),
      color: pilotLook(row.driver).color,
      portrait: portraitUrl(row.driver),
      medal: MEDALS[k] ?? "",
      delay: k * 60,
    }))
  );
  /** Les trois premiers, comme sur les marches : 2, 1, 3 */
  readonly stairs = computed(() => {
    const [first, second, third] = this.rows();
    return this.phase() === "final"
      ? [second, first, third].filter((one) => !!one)
      : [];
  });
  readonly mine = computed(() => this.rows().find((row) => row.me));
  readonly won = computed(
    () => this.phase() === "final" && this.mine()?.place === 1
  );
  readonly rank = computed(() => {
    const place = this.mine()?.place;
    return place
      ? place <= 3
        ? this.i18n.t(`hud.ord.${place}` as TextKey)
        : this.i18n.t("hud.ord.n", { n: place })
      : "";
  });

  readonly eyebrow = computed(() => {
    const cup = this.cup();
    if (!cup) {
      return "";
    }
    const total = cup.races.length;
    switch (this.phase()) {
      case "stopped": {
        return this.i18n.t("online.cup.hostGone", { host: this.hostName() });
      }
      case "final": {
        return this.i18n.t("online.cup.end", { cup: cup.name, n: total });
      }
      default: {
        return this.i18n.t("online.cup.race", {
          cup: cup.name,
          n: cup.done,
          total,
        });
      }
    }
  });
  readonly summary = computed(() => {
    const cup = this.cup();
    const [first, second] = this.rows();
    const mine = this.mine();
    if (!cup || !first) {
      return "";
    }
    if (this.phase() === "stopped") {
      const total = cup.races.length;
      return cup.done === 1
        ? this.i18n.t("online.cup.stoppedOne", { total })
        : this.i18n.t("online.cup.stopped", { n: cup.done, total });
    }
    if (this.phase() === "final") {
      return this.i18n.t("online.cup.bravo", {
        n: (mine ?? first).points,
        name: first.name,
      });
    }
    if (!mine) {
      return "";
    }
    const points = this.i18n.t("online.cup.points", { n: mine.points });
    const other = mine === first ? second : first;
    if (!other) {
      return points;
    }
    const gap = Math.abs(mine.points - other.points);
    const key =
      gap === 0
        ? "tie"
        : `${mine === first ? "behind" : "ahead"}${gap === 1 ? "One" : ""}`;
    return `${points} · ${this.i18n.t(`online.cup.${key}` as TextKey, {
      n: gap,
      name: other.name,
    })}`;
  });

  /** Avant la course suivante (s) */
  readonly seconds = computed(() =>
    Math.max(0, Math.ceil((this.multi.cup.until() - this.now()) / 1000))
  );
  readonly info = computed(() => {
    switch (this.phase()) {
      case "final": {
        return this.i18n.t("online.cup.final");
      }
      case "stopped": {
        return this.i18n.t("online.cup.moment");
      }
      default: {
        return this.i18n.t("online.cup.due", { n: this.seconds() });
      }
    }
  });
  readonly next = computed(() => {
    const cup = this.cup();
    const id = cup?.races[cup.done];
    if (!cup || !id || this.phase() === "stopped") {
      return null;
    }
    const laps = cupLaps(id, cup.settings.length);
    return {
      photo: trackPhoto(id),
      name: `${circuitName(id, trackName(id), this.i18n.language())} · ${this.i18n.t(
        laps === 1 ? "cup.own.lap" : "cup.own.laps",
        { n: laps }
      )}`,
    };
  });
  readonly readied = computed(() => this.mine()?.status === "ready");
  readonly main = computed<Main>(() => {
    if (this.phase() === "stopped") {
      return "home";
    }
    if (this.phase() === "final") {
      return this.host() ? "again" : "home";
    }
    return "ready";
  });
  /** Un second bouton : partir */
  readonly leaves = computed(() => this.main() !== "home");

  constructor() {
    const timer = window.setInterval(
      () => this.now.set(performance.now()),
      EVERY
    );
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      clearTimeout(this.sureTimer);
    });
  }

  private label({ id, name, status }: CupLine): string {
    if (id === this.me) {
      return this.i18n.t("online.cup.me", { name });
    }
    if (this.phase() === "stopped") {
      return id === HOST_ID ? this.i18n.t("online.cup.gone", { name }) : name;
    }
    return status === "away" && this.phase() !== "final"
      ? this.i18n.t("online.cup.away", { name })
      : name;
  }

  private icon({ id, status }: CupLine): string {
    switch (this.phase()) {
      case "stopped": {
        return id === HOST_ID ? "log-out" : "";
      }
      case "final": {
        return "";
      }
      default: {
        return { ai: "", wait: "hourglass", ready: "check", away: "monitor" }[
          status
        ];
      }
    }
  }

  act(what: Main | "leave") {
    if (performance.now() - this.since < GUARD) {
      return;
    }
    if (what === "ready") {
      this.multi.cup.ready();
    } else if (what === "again") {
      this.multi.cup.again();
    } else if (
      what === "leave" &&
      this.phase() !== "final" &&
      this.host() &&
      !this.sure()
    ) {
      this.sure.set(true);
      clearTimeout(this.sureTimer);
      this.sureTimer = window.setTimeout(() => this.sure.set(false), SURE);
    } else {
      this.left.emit();
    }
  }

  onKey(event: KeyboardEvent) {
    if (event.repeat) {
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      // (un bouton visé : son propre clic)
      if ((event.target as HTMLElement | null)?.closest?.("button")) {
        return;
      }
      event.preventDefault();
      this.act(this.main());
    } else if (event.key === "Escape") {
      event.preventDefault();
      this.act("leave");
    }
  }
}
