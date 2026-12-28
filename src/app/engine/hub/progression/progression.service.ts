import { Injectable, computed, effect, inject, signal } from "@angular/core";
import {
  CARNET_RARE_SPECIES,
  CARNET_REGIONS,
  CarnetRegionId,
} from "../carnet/carnet-catalog";
import { CarnetService } from "../carnet/carnet.service";
import { ChallengeService } from "../challenges/challenge.service";
import { BossService } from "../boss/boss.service";
import { HubService } from "../hub.service";
import { I18nService } from "../../../shared/i18n/i18n.service";
import { ISLET_SECRETS } from "../islets/islets";
import { IsletService } from "../islets/islet.service";
import { bossChallenges } from "../boss/boss-catalog";
import { THEME_COURSES } from "../challenges/theme-courses";
import { addHubDebug } from "../hub-debug-views";
import {
  SEAL_EXCHANGES,
  SEAL_MILESTONES,
  milestoneOpen,
  nextMilestone,
  relayOpen,
  sealBalance,
  sealsEarned,
} from "./progression";

/** Les pièces de la première rencontre d'un animal rare */
const RARE_COINS = 100;
/** ... et de la dernière : tous rencontrés */
const ALL_RARES_COINS = 1000;

const ISLET_SUCCESS = {
  oeil: "hud.islet.oeil",
  coffre: "hud.islet.coffre",
  lumiere: "hud.islet.lumiere",
  rebond: "hud.islet.rebond",
} as const;

export const PROGRESSION_STORAGE_KEY = "retro-ng-kart.progression.v1";

interface ProgressionSave {
  /** Les échanges faits au garage (leurs ids : SEAL_EXCHANGES) */
  exchanged: string[];
}

/** Ce que montre un gain de sceaux (le HUD, quelques secondes) */
export interface SealGain {
  n: number;
  total: number;
  at: number;
}

/**
 * La progression de l'île (progression.ts) avec cette sauvegarde : les sceaux gagnés
 * (depuis les médailles et les boss : rien à convertir), leur solde après les
 * échanges, les paliers ouverts, les relais des zones ouverts (montrés sur l'île,
 * le voyage rapide vers eux).
 */
@Injectable({ providedIn: "root" })
export class ProgressionService {
  private readonly challenges = inject(ChallengeService);
  private readonly bosses = inject(BossService);
  private readonly hub = inject(HubService);
  private readonly islets = inject(IsletService);
  private readonly i18n = inject(I18nService);
  private readonly carnet = inject(CarnetService);
  private readonly save = signal<ProgressionSave>(ProgressionService.load());

  /** Les animaux rares rencontrés (le carnet) */
  private readonly raresFound = computed(
    () => CARNET_RARE_SPECIES.filter((s) => this.carnet.species()[s.id]).length
  );

  readonly seals = computed(() =>
    sealsEarned(
      this.challenges.medals(),
      this.bosses.beaten().length,
      this.raresFound(),
      this.islets.count()
    )
  );
  readonly balance = computed(() =>
    sealBalance(this.seals(), this.save().exchanged)
  );
  readonly exchanged = computed(() => this.save().exchanged);
  readonly milestones = computed(() =>
    SEAL_MILESTONES.map((m) => ({ ...m, open: milestoneOpen(m, this.seals()) }))
  );
  readonly next = computed(() => nextMilestone(this.seals()));
  /** Les zones dont le relais est ouvert */
  readonly openRelays = computed(
    () =>
      new Set<CarnetRegionId>(
        CARNET_REGIONS.filter(
          (region) =>
            !!THEME_COURSES[region.id]?.relay &&
            relayOpen(region.id, this.challenges.medals(), bossChallenges)
        ).map((region) => region.id)
      )
  );
  /** Le dernier gain de sceaux (null : aucun depuis l'arrivée) */
  readonly sealGain = signal<SealGain | null>(null);
  private before: number | null = null;

  constructor() {
    // (un secret d'îlot, la première fois : ses pièces, son succès ; ses sceaux ci-dessus)
    this.hub.onIsletSecret = (secret) => {
      const info = ISLET_SECRETS.find((one) => one.id === secret);
      if (info) {
        this.challenges.award(this.i18n.t(ISLET_SUCCESS[secret]), info.coins);
      }
    };
    // (le trésor d'une paroi marquée, une fois : ses pièces)
    this.hub.onClimbTreasure = (name, coins) =>
      this.challenges.award(name, coins);
    // (un animal rare rencontré : ses pièces, une fois ; son autocollant : au garage)
    // (tous : le succès, la livrée légendaire)
    this.carnet.onRareFound = () => {
      this.challenges.award(
        // (son nom est sur la carte de la découverte, juste dessous)
        this.i18n.t("hud.rare.found"),
        RARE_COINS
      );
      if (this.raresFound() === CARNET_RARE_SPECIES.length) {
        this.challenges.award(this.i18n.t("hud.rare.all"), ALL_RARES_COINS);
      }
    };
    this.hub.onTrailCoin = (coins) => this.challenges.pick(coins);
    this.hub.onRareCoin = (coins) =>
      this.challenges.award(this.i18n.t("hud.rare.coin"), coins);
    effect(() => {
      localStorage.setItem(
        PROGRESSION_STORAGE_KEY,
        JSON.stringify(this.save())
      );
    });
    effect(() => {
      // (a hub without it in the pages' tests: nothing to light)
      this.hub.setOpenRelays?.(this.openRelays());
    });
    // (un gain : son chiffre au HUD ; ceux déjà là à l'arrivée : rien)
    effect(() => {
      const seals = this.seals();
      if (this.before !== null && seals > this.before) {
        this.sealGain.set({
          n: seals - this.before,
          total: seals,
          at: performance.now(),
        });
      }
      this.before = seals;
    });
    // (la console : `hubDebug.relais("toundra")` vers un relais, `hubDebug.sceaux()`)
    addHubDebug("relais", async (zone?: string) => {
      if (!zone) {
        return CARNET_REGIONS.map(
          (r) => `${r.id} : ${this.openRelays().has(r.id) ? "ouvert" : "fermé"}`
        ).join("\n");
      }
      return (await this.travelRelay(zone as CarnetRegionId, true))
        ? `relais ${zone}`
        : "pas de relais là";
    });
    addHubDebug(
      "sceaux",
      () =>
        `${this.seals()} sceaux gagnés, ${this.balance()} à échanger ; prochain palier : ${this.next()?.name ?? "aucun"}`
    );
  }

  /** Le relais d'une zone : où il est (null : aucun) */
  relayOf(zone: CarnetRegionId): { x: number; y: number } | null {
    return THEME_COURSES[zone]?.relay ?? null;
  }

  /** Le voyage rapide vers le relais d'une zone (ouvert ; `any` : même fermé) */
  async travelRelay(zone: CarnetRegionId, any = false): Promise<boolean> {
    const relay = this.relayOf(zone);
    if (!relay || (!any && !this.openRelays().has(zone)) || this.hub.racing()) {
      return false;
    }
    // (devant le pilier, tourné vers lui)
    return !!(await this.hub.teleport(relay.x, relay.y + 55, 180));
  }

  /** Un échange du garage contre des sceaux : true s'il a pu se faire */
  exchange(id: string): boolean {
    const item = SEAL_EXCHANGES.find((e) => e.id === id);
    const save = this.save();
    if (!item || save.exchanged.includes(id) || this.balance() < item.price) {
      return false;
    }
    this.save.set({ ...save, exchanged: [...save.exchanged, id] });
    return true;
  }

  // ---- La sauvegarde (Options › Données) ----

  snapshot(): ProgressionSave {
    return structuredClone(this.save());
  }

  import(saved: unknown) {
    this.save.set(ProgressionService.clean(saved));
  }

  reset() {
    this.save.set({ exchanged: [] });
  }

  private static clean(saved: unknown): ProgressionSave {
    const data = (saved ?? {}) as Partial<ProgressionSave>;
    return {
      exchanged: Array.isArray(data.exchanged)
        ? data.exchanged.filter((id) => SEAL_EXCHANGES.some((e) => e.id === id))
        : [],
    };
  }

  private static load(): ProgressionSave {
    try {
      return ProgressionService.clean(
        JSON.parse(localStorage.getItem(PROGRESSION_STORAGE_KEY) ?? "null")
      );
    } catch {
      return { exchanged: [] };
    }
  }
}
