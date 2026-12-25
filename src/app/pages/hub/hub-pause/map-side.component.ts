import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from "@angular/core";
import { HubService } from "../../../engine/hub/hub.service";
import { CarnetService } from "../../../engine/hub/carnet/carnet.service";
import { CARNET_REGIONS } from "../../../engine/hub/carnet/carnet-catalog";
import { ArchipelService } from "../../../engine/hub/archipel/archipel.service";
import { PLOTS } from "../../../engine/hub/archipel/plot";
import { PreludeService } from "../../../engine/hub/prelude/prelude.service";
import { BossService } from "../../../engine/hub/boss/boss.service";
import { ChallengeService } from "../../../engine/hub/challenges/challenge.service";
import {
  CHALLENGES,
  Challenge,
  formatValue,
} from "../../../engine/hub/challenges/challenge-catalog";
import { MultiService } from "../../../engine/multi/multi.service";
import { weatherNameIn } from "../../../engine/hub/weather/hub-weather-catalog";
import { MAX_PLAYERS } from "../../../engine/multi/multi-config";
import { IconComponent } from "../../../menu/ui/icon.component";
import { distanceText } from "../../../shared/speedometer/speedometer";
import { StaggerDirective } from "../../../shared/motion/stagger.directive";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../../shared/i18n/i18n.service";

/** A challenge's medal as a word (none yet: « Nouveau ») */
const MEDAL_WORDS = [
  "island.side.new",
  "ch.medal.1",
  "ch.medal.2",
  "ch.medal.3",
] as const satisfies readonly TextKey[];
const KIND_ICONS: Record<string, string> = {
  trial: "timer",
  drift: "wind",
  jump: "rocket",
  carnet: "book-open",
  route: "navigation",
  climb: "mountain-snow",
};

/**
 * The pause's Carte tab, beside the map (design/roam-riders.pen, « Carte (mix) »):
 * where the kart is (its area, its place, the hour, the weather), the island's
 * progress, the challenge followed (« Voyage rapide »; on a tablet, a phone), the
 * online party (« Y aller » near a player), the challenges nearby (one picked: followed,
 * its bubble on the map).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-map-side",
  templateUrl: "./map-side.component.html",
  styleUrl: "./map-side.component.scss",
  imports: [IconComponent, StaggerDirective, TranslatePipe],
})
export class MapSideComponent {
  readonly hub = inject(HubService);
  readonly carnet = inject(CarnetService);
  readonly challenges = inject(ChallengeService);
  readonly islandPercent = inject(BossService).islandPercent;
  readonly multi = inject(MultiService);
  readonly archipelago = inject(ArchipelService);
  readonly prelude = inject(PreludeService);
  private readonly i18n = inject(I18nService);

  /** « Voyage rapide » done: the pause to close */
  readonly travelled = output<void>();
  /** Ses îles de l'archipel : les voir */
  readonly archipel = output<void>();
  /** « Y aller » near a player (the map takes the kart there) */
  readonly goToPlayer = output<string>();

  readonly maxPlayers = MAX_PLAYERS;
  /** Ses îles de l'archipel, leurs noms */
  readonly isles = computed(() =>
    this.i18n.t("arch.map.isles", {
      n: this.archipelago.count(),
      // (chez un ami : les siennes, sans celles à acheter)
      total:
        this.archipelago.host() === null
          ? PLOTS.length
          : this.archipelago.count(),
      names: this.archipelago
        .plots()
        .map(({ name }) => name)
        .join(", "),
    })
  );
  readonly busy = signal(false);

  readonly place = computed(() => {
    const hud = this.hub.hud();
    // (sur une des îles construites : l'archipel, et son nom)
    const plot = this.archipelago.plots()[this.hub.plotHere()];
    if (plot) {
      return { area: this.archipelago.title(), name: plot.name };
    }
    return {
      area: hud.biome,
      name: hud.site?.name ?? this.i18n.t("island.islandOne"),
    };
  });

  /** A weather's name in the language shown */
  weatherWord(name: string): string {
    return weatherNameIn(name, this.i18n.language());
  }

  /** The challenge followed: its region, the gold to beat, the record, how far */
  readonly tracked = computed(() => {
    const challenge = this.challenges.tracked();
    if (!challenge || !this.challenges.startOf(challenge)) {
      return null;
    }
    const best = this.challenges.best()[challenge.id];
    return {
      challenge,
      region: CARNET_REGIONS.find((r) => r.id === challenge.region)?.name ?? "",
      detail: [
        this.i18n.t("island.side.gold", {
          value: formatValue(
            challenge,
            challenge.medals[2],
            this.i18n.language()
          ),
        }),
        ...(best == null
          ? []
          : [
              this.i18n.t("island.side.record", {
                value: formatValue(challenge, best, this.i18n.language()),
              }),
            ]),
      ].join(" · "),
      distance: this.distance(challenge),
    };
  });

  /** The three challenges nearest the kart (with a start), their medal */
  readonly nearby = computed(() => {
    const at = this.hub.position();
    const medals = this.challenges.medals();
    if (!at) {
      return [];
    }
    return CHALLENGES.flatMap((challenge) => {
      const start = this.challenges.startOf(challenge);
      return start
        ? [{ challenge, d: Math.hypot(at.x - start.x, at.y - start.y) }]
        : [];
    })
      .sort((a, b) => a.d - b.d)
      .slice(0, 3)
      .map(({ challenge, d }) => ({
        challenge,
        icon: KIND_ICONS[challenge.kind] ?? "flag",
        distance: distanceText(d),
        medal: medals[challenge.id] ?? 0,
        word: MEDAL_WORDS[medals[challenge.id] ?? 0],
      }));
  });

  distance(challenge: Challenge): string {
    const at = this.hub.position();
    const start = this.challenges.startOf(challenge);
    return at && start
      ? distanceText(Math.hypot(at.x - start.x, at.y - start.y))
      : "";
  }

  /** A challenge nearby picked: followed (its bubble on the map), or no longer */
  follow(challenge: Challenge) {
    this.challenges.track(
      this.challenges.tracked()?.id === challenge.id ? null : challenge
    );
  }

  async travel(challenge: Challenge) {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    const there = await this.challenges.travel(challenge);
    this.busy.set(false);
    if (there) {
      this.travelled.emit();
    }
  }
}
