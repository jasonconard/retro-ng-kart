import { Injectable, computed, inject, signal } from "@angular/core";
import { BossId } from "../../../engine/hub/boss/boss-catalog";
import { BossService } from "../../../engine/hub/boss/boss.service";
import {
  arenaEntry,
  islandBossArenas,
} from "../../../engine/hub/boss/kraken-cove";
import {
  CARNET_PLACES,
  CARNET_REGIONS,
} from "../../../engine/hub/carnet/carnet-catalog";
import { CarnetService } from "../../../engine/hub/carnet/carnet.service";
import { CHALLENGES } from "../../../engine/hub/challenges/challenge-catalog";
import {
  CROSSES,
  FAIR_CHALLENGES,
} from "../../../engine/hub/prelude/fair-catalog";
import { FairService } from "../../../engine/hub/prelude/fair.service";
import { ChallengeService } from "../../../engine/hub/challenges/challenge.service";
import { SkyGardenService } from "../../../engine/hub/sky-garden/sky-garden.service";
import { DeepService } from "../../../engine/hub/deep/deep.service";
import { HubService } from "../../../engine/hub/hub.service";
import { ArchipelService } from "../../../engine/hub/archipel/archipel.service";
import { HOME, landing } from "../../../engine/hub/archipel/ferry";
import { PLOTS, plotMiddle } from "../../../engine/hub/archipel/plot";
import { MUSEUM } from "../../../engine/hub/museum/museum-layout";
import { ProgressionService } from "../../../engine/hub/progression/progression.service";
import {
  SCHOOL_NAME,
  SCHOOL_SITE,
} from "../../../engine/hub/school/exam-specs";
import { I18nService } from "../../../shared/i18n/i18n.service";
import { circuitName } from "../../../menu/catalog-en";
import { MapPoi, challengePois, islandPois, loadHiddenKinds } from "./map-poi";
import { gardenPois, secretPois } from "./map-secrets";
import { cupPois } from "./map-cups";
import { shopPois } from "./map-shops";

/**
 * Les points de l'île, les mêmes sur la grande carte et sur la minimap : ce qui est
 * ouvert, ce qui est trouvé, ce que la légende cache.
 */
@Injectable({ providedIn: "root" })
export class MapPointsService {
  private readonly hub = inject(HubService);
  private readonly i18n = inject(I18nService);
  private readonly archipel = inject(ArchipelService);
  private readonly carnet = inject(CarnetService);
  private readonly challenges = inject(ChallengeService);
  private readonly bosses = inject(BossService);
  private readonly deep = inject(DeepService);
  private readonly skyGarden = inject(SkyGardenService);
  private readonly progression = inject(ProgressionService);
  private readonly fair = inject(FairService);

  /** Les genres que la légende cache */
  readonly hidden = signal(loadHiddenKinds());

  /** La Chasse au trésor de la kermesse : ses croix sur la carte, le temps qu'elle dure */
  private readonly hunting = computed(
    () => this.challenges.run()?.challenge.id === "fair-treasure"
  );

  /** The island's points, and the challenges' starts (to do, or won: a medal) */
  readonly pois = computed(() => {
    const info = this.hub.islandInfo();
    if (!info) {
      return [];
    }
    const medals = this.challenges.medals();
    const stamps = this.fair.stamps();
    const starts: MapPoi[] = [...CHALLENGES, ...FAIR_CHALLENGES].flatMap(
      (challenge) => {
        const start = this.challenges.startOf(challenge);
        return start
          ? [
              {
                id: `challenge-${challenge.id}`,
                kind:
                  medals[challenge.id] > 0 || stamps.includes(challenge.id)
                    ? "won"
                    : "todo",
                name:
                  this.i18n.language() === "en"
                    ? challenge.nameEn
                    : challenge.name,
                x: start.x,
                y: start.y,
                rank: 1,
              } satisfies MapPoi,
            ]
          : [];
      }
    );
    // (the bosses' arenas open: their zone's 3 challenges in bronze)
    const unlocked = this.bosses.unlocked();
    const bosses: MapPoi[] = islandBossArenas(info)
      .filter((arena) => unlocked.includes(arena.id as BossId))
      .map((arena) => ({
        id: `boss-${arena.id}`,
        kind: "boss",
        name: arena.name,
        ...arenaEntry(arena),
        rank: 1,
      }));
    // (the weapons school, the relays open: étapes 2 and 3 of the challenges)
    const open = this.progression.openRelays();
    const relays = CARNET_REGIONS.flatMap((region) => {
      const at = open.has(region.id)
        ? this.progression.relayOf(region.id)
        : null;
      return at
        ? [
            {
              zone: region.id,
              name: this.i18n.t("island.map.relayName", { name: region.name }),
              ...at,
            },
          ]
        : [];
    });
    const places = challengePois(
      {
        x: SCHOOL_SITE.x,
        y: SCHOOL_SITE.y,
        name:
          this.i18n.language() === "en"
            ? this.i18n.t("island.map.kind.school")
            : SCHOOL_NAME,
      },
      relays
    );
    const found = this.carnet.places();
    const language = this.i18n.language();
    const pois = islandPois(info, undefined, (place) => place in found).map(
      (poi) => ({
        ...poi,
        name: circuitName(poi.id.replace(/^site-/, ""), poi.name, language),
      })
    );
    const secrets =
      info.id === "island1"
        ? [
            ...secretPois(
              found,
              this.deep.zones(),
              language === "en",
              CARNET_PLACES
            ),
            ...gardenPois(this.skyGarden.found().isles, language === "en"),
          ]
        : [];
    const museum: MapPoi[] =
      info.id === "island1"
        ? [
            {
              id: "museum",
              kind: "museum",
              name: this.i18n.language() === "en" ? MUSEUM.nameEn : MUSEUM.name,
              x: MUSEUM.x,
              y: MUSEUM.y,
              rank: 1,
              land: { x: MUSEUM.x - 180, y: MUSEUM.y },
            },
          ]
        : [];
    const shops =
      info.id === "island1" ? shopPois(this.i18n.language() === "en") : [];
    const cups = info.id === "island1" ? cupPois() : [];
    // (l'archipel : la navette sur la plage du sud, ses îles construites)
    const archipel: MapPoi[] =
      info.id === "island1"
        ? [
            {
              id: "ferry",
              kind: "port",
              name: this.i18n.t("arch.ferry"),
              ...landing(HOME),
              rank: 1,
            },
            ...this.archipel.plots().map(({ name }, k): MapPoi => ({
              id: PLOTS[k].id,
              kind: "port",
              name,
              ...plotMiddle(k),
              rank: 1,
              land: landing(PLOTS[k].id),
            })),
          ]
        : [];
    return [
      ...pois,
      ...museum,
      ...shops,
      ...cups,
      ...archipel,
      ...secrets,
      ...bosses,
      ...places,
      ...starts,
      ...(this.hunting()
        ? CROSSES.map(([x, y], k): MapPoi => ({
            id: `cross-${k}`,
            kind: "todo",
            name: this.i18n.t("fair.treasure.cross", {
              n: k + 1,
              total: CROSSES.length,
            }),
            x,
            y,
            rank: 1,
          }))
        : []),
    ];
  });

  /** The challenge followed: its start's id among the points */
  readonly trackedId = computed(() => {
    const tracked = this.challenges.tracked();
    return tracked ? `challenge-${tracked.id}` : null;
  });
}
