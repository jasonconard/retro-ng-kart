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

const KIND_ICONS: Record<Challenge["kind"], string> = {
  trial: "timer",
  drift: "wind",
  jump: "mountain",
  carnet: "book-open",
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

  /** Taken to a challenge's start: the pause to close */
  readonly travelled = output<void>();

  readonly regions = CARNET_REGIONS;
  readonly cosmetics = COSMETICS;
  readonly coinsOf = MEDAL_COINS;
  readonly medalKeys: TextKey[] = ["ch.medal.1", "ch.medal.2", "ch.medal.3"];
  readonly icons = KIND_ICONS;
  readonly region = signal<CarnetRegionId | "all">("all");
  readonly selectedId = signal<string | null>(null);
  readonly busy = signal(false);

  readonly list = computed(() => {
    const region = this.region();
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
    return done;
  });

  name(challenge: Challenge): string {
    return this.i18n.language() === "en" ? challenge.nameEn : challenge.name;
  }

  kindLabel(challenge: Challenge): TextKey {
    return `ch.kind.${challenge.kind}` as TextKey;
  }

  description(challenge: Challenge): string {
    return this.i18n.t(`ch.desc.${challenge.kind}` as TextKey, {
      to: challenge.finish?.name ?? "",
      window: challenge.window,
      gates:
        challenge.drift?.gates.length ?? challenge.trial?.gates.length ?? 0,
      tries: challenge.tries,
    });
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

  selectRegion(id: CarnetRegionId | "all") {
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
        const ids: (CarnetRegionId | "all")[] = [
          "all",
          ...CARNET_REGIONS.map((r) => r.id),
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
