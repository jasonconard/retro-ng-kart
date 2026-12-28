import {
  Injectable,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from "@angular/core";
import type { CarnetRegionId } from "../engine/hub/carnet/carnet-catalog";
import {
  COSMETICS,
  Cosmetic,
} from "../engine/hub/challenges/challenge-catalog";
import { ChallengeService } from "../engine/hub/challenges/challenge.service";
import { addHubDebug } from "../engine/hub/hub-debug-views";
import { HubService } from "../engine/hub/hub.service";
import { NoticeService } from "../engine/hub/notices/notice.service";
import { I18nService } from "../shared/i18n/i18n.service";
import { CUPS, GaragePart, VEHICLES } from "./catalog";
import { PARTS_EN } from "./catalog-en";
import { CupProgressService } from "./cup-progress.service";
import { MenuStateService } from "./menu-state.service";
import {
  offerOf,
  shopParts,
  wonByCups,
  wonByMedals,
  wonByRace,
} from "./vehicle-shop";
import { PAINTS, isPrize } from "./paints";
import { StyleRewardsService } from "./style-rewards.service";
import { VehicleStoreService, WINNABLE } from "./vehicle-store.service";

/** Une couleur d'effets à vendre : à soi, à portée, ou des pièces manquent */
export interface ColorOffer {
  color: Cosmetic;
  state: "owned" | "buy" | "short";
  missing: number;
}

/**
 * La boutique des véhicules (vehicle-shop.ts) avec cette sauvegarde : le solde de
 * pièces, chaque offre, l'achat, les véhicules gagnés par un exploit ; et les
 * couleurs des effets. Au garage (pages/workshop), et devant la garagiste
 * du village (la page de l'île : `open`, la boutique ouverte avec le garage).
 */
@Injectable({ providedIn: "root" })
export class VehicleShopService {
  private readonly rewards = inject(StyleRewardsService);
  private readonly challenges = inject(ChallengeService);
  private readonly cups = inject(CupProgressService);
  private readonly state = inject(MenuStateService);
  private readonly store = inject(VehicleStoreService);
  private readonly hub = inject(HubService);
  private readonly notices = inject(NoticeService);
  private readonly i18n = inject(I18nService);

  /** Les véhicules gagnés pas encore annoncés (l'île vide ses avis en se chargeant) */
  private readonly untold = signal<readonly GaragePart[]>([]);

  readonly coins = this.challenges.coins;
  /** La boutique est ouverte dans le garage (la page de l'île peut l'ouvrir avec lui) */
  readonly open = signal(false);
  /** Le marchand de cette zone l'a ouverte (null : le garage) ; fermée, oublié */
  readonly zone = linkedSignal<boolean, CarnetRegionId | null>({
    source: this.open,
    computation: () => null,
  });
  /** (relues à chaque ouverture : un boss battu entre-temps se lit dans le navigateur) */
  readonly offers = computed(() => {
    this.open();
    return shopParts(VEHICLES).map((part) =>
      offerOf(part, this.state.isLocked(part), this.coins())
    );
  });

  /** Les couleurs des effets (flammes, néons, traînées) */
  readonly colors = computed<ColorOffer[]>(() =>
    COSMETICS.map((color) => {
      const missing = Math.max(0, color.price - this.coins());
      return {
        color,
        state: this.challenges.owned().includes(color.id)
          ? "owned"
          : missing > 0
            ? "short"
            : "buy",
        missing,
      };
    })
  );

  constructor() {
    // (une médaille d'avant cette version compte aussi : donné à l'ouverture de l'île)
    effect(() => {
      const won = wonByMedals(WINNABLE, this.challenges.medals());
      untracked(() => this.win(won));
    });
    // (les coupes de même, celles d'avant comprises)
    effect(() => {
      const won = wonByCups(
        VEHICLES,
        CUPS.map(({ id }) => id),
        (cup) => this.cups.bestPlace(cup)
      );
      untracked(() => this.win(won));
    });
    effect(() => {
      const parts = this.untold();
      if (parts.length > 0 && !this.hub.loading()) {
        untracked(() => this.tell(parts));
      }
    });
    addHubDebug("vehicule", (id?: string) => this.debug(id));
    addHubDebug("pieces", (n = 1000) => {
      this.challenges.earn(n);
      return `${this.coins()} pièces`;
    });
    // (les peintures à gagner : « champion-ville », « quetes-ile » ; « tout », « rien »)
    addHubDebug("peinture", (id?: string) => {
      const prizes = PAINTS.filter((paint) => isPrize(paint)).map((p) => p.id);
      if (id === "rien") {
        this.rewards.reset();
      } else if (id === "tout" || prizes.includes(id ?? "")) {
        (id === "tout" ? prizes : [id!]).forEach((one) =>
          this.rewards.award(one)
        );
      } else {
        return `À gagner : ${prizes.join(", ")} (ou « tout », « rien »)`;
      }
      return `Gagnées : ${this.rewards.won().join(", ") || "aucune"}`;
    });
  }

  /** Un achat : vrai s'il s'est fait (ni en double, ni à découvert), le véhicule pris */
  buy(id: string): boolean {
    if (COSMETICS.some((color) => color.id === id)) {
      return this.challenges.buy(id);
    }
    const offer = this.offers().find((one) => one.part.id === id);
    if (offer?.state !== "buy" || !this.challenges.spend(offer.part.price!)) {
      return false;
    }
    this.store.grant(id);
    this.state.setLoadout({ vehicle: id });
    return true;
  }

  /** Ouverte par un marchand, sur les spécialités de sa zone */
  openAt(zone: CarnetRegionId | null) {
    this.open.set(true);
    this.zone.set(zone);
  }

  /** Une course de l'île finie à cette place : son véhicule gagné, s'il y en a un */
  raceDone(course: string, position: number) {
    this.win(wonByRace(VEHICLES, course, position));
  }

  /** Gagnés par un exploit : gardés, annoncés une fois */
  private win(parts: readonly GaragePart[]) {
    const fresh = parts.filter((part) => !this.store.has(part.id));
    if (fresh.length === 0) {
      return;
    }
    fresh.forEach((part) => this.store.grant(part.id));
    this.untold.update((list) => [...list, ...fresh]);
  }

  private tell(parts: readonly GaragePart[]) {
    this.untold.set([]);
    for (const part of parts) {
      const name =
        (this.i18n.language() === "en" ? PARTS_EN[part.id]?.name : null) ??
        part.name;
      const eyebrow = this.i18n.t("garage2.won.eyebrow");
      this.notices.push({
        kind: "success",
        eyebrow,
        name,
        waiting: `${eyebrow} · ${name}`,
      });
    }
  }

  /**
   * La console : `hubDebug.vehicule()` la liste, `("moto-neon")` donné et pris,
   * `("tous")` tous donnés, `("aucun")` tous repris
   */
  private debug(id?: string): string {
    if (id === "aucun") {
      this.store.reset();
    } else if (id === "tous") {
      VEHICLES.forEach((part) => this.store.grant(part.id));
    } else if (id) {
      if (!VEHICLES.some((part) => part.id === id)) {
        return `inconnu : ${VEHICLES.map((part) => part.id).join(", ")}`;
      }
      this.store.grant(id);
      this.state.setLoadout({ vehicle: id });
    }
    if (id) {
      // (ses performances tout de suite, comme en sortant de la pause)
      this.state.commitDriver();
      void this.hub.setDriver(this.state.preparedDriver());
    }
    return VEHICLES.map(
      (part) =>
        `${part.id}${part.id === this.state.vehicle().id ? " (pris)" : ""} : ${this.state.isLocked(part) ? "verrouillé" : "à toi"}`
    ).join("\n");
  }
}
