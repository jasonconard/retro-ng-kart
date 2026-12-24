import { Injectable, computed, inject, signal } from "@angular/core";
import {
  COSMETICS,
  Cosmetic,
} from "../engine/hub/challenges/challenge-catalog";
import { ChallengeService } from "../engine/hub/challenges/challenge.service";
import { addHubDebug } from "../engine/hub/hub-debug-views";
import { HubService } from "../engine/hub/hub.service";
import { VEHICLES } from "./catalog";
import { MenuStateService } from "./menu-state.service";
import { offerOf, shopParts } from "./vehicle-shop";
import { VehicleStoreService } from "./vehicle-store.service";

/** Une couleur d'effets à vendre : à soi, à portée, ou des pièces manquent */
export interface ColorOffer {
  color: Cosmetic;
  state: "owned" | "buy" | "short";
  missing: number;
}

/**
 * La boutique des véhicules (vehicle-shop.ts) avec cette sauvegarde : le solde de
 * pièces, chaque offre, l'achat ; et les
 * couleurs des effets. Au garage (pages/workshop), et devant la garagiste
 * du village (la page de l'île : `open`, la boutique ouverte avec le garage).
 */
@Injectable({ providedIn: "root" })
export class VehicleShopService {
  private readonly challenges = inject(ChallengeService);
  private readonly state = inject(MenuStateService);
  private readonly store = inject(VehicleStoreService);
  private readonly hub = inject(HubService);

  readonly coins = this.challenges.coins;
  /** La boutique est ouverte dans le garage (la page de l'île peut l'ouvrir avec lui) */
  readonly open = signal(false);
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
    addHubDebug("vehicule", (id?: string) => this.debug(id));
    addHubDebug("pieces", (n = 1000) => {
      this.challenges.earn(n);
      return `${this.coins()} pièces`;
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
