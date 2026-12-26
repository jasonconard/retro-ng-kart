import { Injectable, computed, inject } from "@angular/core";
import type { Cosmetic } from "../engine/hub/challenges/challenge-catalog";
import { ChallengeService } from "../engine/hub/challenges/challenge.service";
import { PILOT_LOCKS, pilotOpen } from "../engine/race/pilot-locks";
import { DriverService } from "../engine/services/driver.service";
import { I18nService, TextKey } from "../shared/i18n/i18n.service";
import { GaragePart, KART_GADGETS, NO_PART, TYRES } from "./catalog";
import { LookChange, MenuStateService } from "./menu-state.service";
import { OUTFITS, Outfit, outfitPortrait } from "./outfits";
import { PAINTS, Paint, isPrize, paintThumb } from "./paints";
import {
  AisleId,
  ItemState,
  ShopItem,
  firstShown,
  partText,
  priced,
  styleText,
} from "./shop-items";
import { ShopStoreService } from "./shop-store.service";
import { VehicleShopService } from "./vehicle-shop.service";
import { ZONE_COLORS, ZoneColor, zoneGoods } from "./zone-goods";

export interface Aisle {
  id: AisleId;
  icon: string;
  /** Des vignettes et la fiche de celle choisie ; sinon une ligne par article */
  tiles: boolean;
  items: readonly ShopItem[];
  /** Une phrase au-dessus de ses articles */
  note?: string;
}

/**
 * La boutique du garage rangée en rayons (shop-items.ts) : ce qu'on y voit, l'achat, puis
 * prendre, porter ou remettre l'original. Les véhicules et les couleurs d'effets du
 * départ passent par VehicleShopService, le reste par ShopStoreService. Les pièces du
 * jeu paient tout.
 */
@Injectable({ providedIn: "root" })
export class ShopAislesService {
  private readonly shop = inject(VehicleShopService);
  private readonly store = inject(ShopStoreService);
  private readonly state = inject(MenuStateService);
  private readonly wallet = inject(ChallengeService);
  private readonly drivers = inject(DriverService).drivers;
  private readonly i18n = inject(I18nService);

  readonly aisles = computed<readonly Aisle[]>(() => [
    ...this.zoneAisle(),
    {
      id: "vehicles",
      icon: "car",
      tiles: false,
      items: this.vehicles(),
    },
    { id: "outfits", icon: "shirt", tiles: true, items: this.outfits() },
    { id: "paints", icon: "paint-roller", tiles: true, items: this.paints() },
    { id: "parts", icon: "cog", tiles: false, items: this.parts() },
    { id: "effects", icon: "sparkles", tiles: false, items: this.colors() },
  ]);

  private readonly items = computed(
    () =>
      new Map(
        this.aisles().flatMap((aisle) =>
          aisle.items.map((item) => [item.id, item] as const)
        )
      )
  );

  find(id: string): ShopItem | undefined {
    return this.items().get(id);
  }

  /** Le rayon où se trouve un article ; `near` : celui-là d'abord, s'il l'a aussi */
  aisleOf(id: string, near?: AisleId): AisleId {
    const having = this.aisles().filter((aisle) =>
      aisle.items.some((item) => item.id === id)
    );
    return (
      having.find((aisle) => aisle.id === near) ??
      having[0] ??
      this.aisles()[0]
    ).id;
  }

  /** Ce qu'un rayon montre d'abord : pour les tenues, celle du pilote choisi */
  firstOf(id: AisleId): string {
    const { items } = this.aisles().find((aisle) => aisle.id === id)!;
    const own =
      id === "outfits"
        ? OUTFITS.find((o) => o.driverId === this.state.driver().id)?.id
        : undefined;
    return own ?? firstShown(items) ?? "";
  }

  /** Ce que le podium change pour le montrer, avant tout achat */
  preview(id: string): LookChange {
    const item = this.find(id);
    switch (item?.kind) {
      case "vehicle":
        return { vehicle: id };
      case "outfit":
        return { driver: outfitById(id)?.driverId, outfit: id };
      case "paint":
        return { paint: id };
      case "tyres":
        return { tyres: id };
      case "gadget":
        return { gadget: id };
      case "color": {
        // (tous les effets allumés à cette couleur, sur le kart du joueur)
        const lit = { on: true, color: item.color! };
        return { effects: { flame: lit, neon: lit, trail: lit } };
      }
      default:
        return {};
    }
  }

  /** Un achat : vrai s'il s'est fait (ni en double, ni à découvert) ; pris aussitôt */
  buy(id: string): boolean {
    const item = this.find(id);
    if (item?.state !== "buy") {
      return false;
    }
    if (
      item.kind === "vehicle" ||
      (item.kind === "color" && !ZONE_COLORS.some((one) => one.id === id))
    ) {
      return this.shop.buy(id);
    }
    if (!this.wallet.spend(item.price)) {
      return false;
    }
    this.store.grant(id);
    this.take(id);
    return true;
  }

  /** Prendre ce qu'on a, le porter (une tenue : son pilote choisi avec elle) */
  take(id: string) {
    const item = this.find(id);
    if (item?.state !== "owned") {
      return;
    }
    if (item.kind === "vehicle") {
      this.state.setLoadout({ vehicle: id });
    }
    if (item.kind === "paint") {
      this.state.wearPaint(id);
    }
    if (item.kind === "tyres" || item.kind === "gadget") {
      this.state.setLoadout({ [item.kind]: id });
    }
    const outfit = item.kind === "outfit" ? outfitById(id) : undefined;
    if (outfit) {
      this.state.wearOutfit(outfit.driverId, id);
      const pilot = this.drivers().find((d) => d.id === outfit.driverId);
      if (pilot) {
        this.state.selectDriver(pilot);
      }
    }
  }

  /** La tenue d'origine remise, les couleurs du pilote retrouvées, la pièce démontée */
  undress(id: string) {
    switch (this.find(id)?.kind) {
      case "paint":
        this.state.wearPaint(null);
        return;
      case "tyres":
        this.state.setLoadout({ tyres: TYRES[0].id });
        return;
      case "gadget":
        this.state.setLoadout({ gadget: NO_PART.id });
        return;
    }
    const outfit = outfitById(id);
    if (outfit) {
      this.state.wearOutfit(outfit.driverId, null);
    }
  }

  private vehicles(): ShopItem[] {
    const english = this.i18n.language() === "en";
    return this.shop.offers().map(({ part, state, missing }) => {
      const boss = (english ? part.boss?.nameEn : part.boss?.name) ?? "";
      const goal = (english ? part.feat?.goalEn : part.feat?.goal) ?? "";
      return {
        ...partText(part, this.i18n.language()),
        id: part.id,
        kind: "vehicle",
        over: "",
        icon: part.icon,
        image: null,
        color: null,
        state,
        missing,
        price: part.price ?? 0,
        taken: part.id === this.state.vehicle().id,
        lock: boss ? this.i18n.t("garage2.shop.boss", { name: boss }) : goal,
        way: boss
          ? this.i18n.t("garage2.shop.bossSoon", { name: boss })
          : ((english ? part.feat?.wayEn : part.feat?.way) ?? ""),
      };
    });
  }

  private outfits(): ShopItem[] {
    // (un boss battu entre-temps se lit dans le navigateur : relu à l'ouverture)
    this.shop.open();
    const language = this.i18n.language();
    const coins = this.wallet.coins();
    return OUTFITS.map((outfit) => {
      const pilot = this.drivers().find((d) => d.id === outfit.driverId);
      const open = pilotOpen(outfit.driverId);
      const offer = priced(outfit.price, this.store.has(outfit.id), coins);
      const hint = PILOT_LOCKS[outfit.driverId]?.hint[language] ?? "";
      return {
        ...styleText(outfit, language),
        ...offer,
        id: outfit.id,
        kind: "outfit",
        over: pilot?.name ?? "",
        chips: [],
        icon: "shirt",
        image: outfitPortrait(outfit),
        color: null,
        state: open ? offer.state : "pilot",
        taken: this.state.outfitWorn(outfit.driverId)?.id === outfit.id,
        lock: open ? "" : this.i18n.t("garage2.pilot.locked"),
        way: open ? "" : hint,
      };
    });
  }

  /** Chez un marchand de zone : ce qui ne se vend que là */
  private zoneAisle(): Aisle[] {
    const zone = this.shop.zone();
    if (!zone) {
      return [];
    }
    const { paints, colors, gadgets } = zoneGoods(zone);
    return [
      {
        id: "zone",
        icon: "map-pinned",
        tiles: false,
        note: this.i18n.t("garage2.zone.note"),
        items: [
          ...paints.map((paint) => this.paintItem(paint)),
          ...gadgets.map((part) => this.partItem(part, "gadget")),
          ...colors.map((color) => this.zoneColorItem(color)),
        ],
      },
    ];
  }

  /** Les couleurs d'effets achetées chez les marchands de zone */
  readonly zoneColors = computed(() =>
    ZONE_COLORS.filter((color) => this.store.has(color.id))
  );

  /** Celles en vente partout, celles des zones déjà achetées, puis celles à gagner */
  private paints(): ShopItem[] {
    return PAINTS.filter(
      (paint) => !paint.zone || this.state.ownsPaint(paint)
    ).map((paint) => this.paintItem(paint));
  }

  private paintItem(paint: Paint): ShopItem {
    const prize = isPrize(paint);
    const owned = this.state.ownsPaint(paint);
    const locked = prize && !owned;
    const offer = priced(paint.price, owned, this.wallet.coins());
    const wayText = paint.champion
      ? this.i18n.t("garage2.paint.champion", { name: paint.champion })
      : paint.cup
        ? this.i18n.t("garage2.paint.cup", {
            name: this.i18n.t(`cup.name.${paint.cup}` as TextKey),
          })
        : this.i18n.t("garage2.paint.quests");
    return {
      ...styleText(paint, this.i18n.language()),
      ...offer,
      id: paint.id,
      kind: "paint",
      over: paint.champion ?? "",
      chips: [],
      icon: "paint-roller",
      image: paintThumb(paint),
      color: null,
      state: locked ? "prize" : offer.state,
      taken: this.state.paint()?.id === paint.id,
      lock: locked ? this.i18n.t("garage2.paint.locked") : "",
      way: locked ? wayText : "",
    };
  }

  /** Les roues, puis les accessoires (ceux des zones : une fois achetés) */
  private parts(): ShopItem[] {
    const kind = (part: GaragePart) =>
      TYRES.includes(part) ? "tyres" : "gadget";
    return [...TYRES, ...KART_GADGETS]
      .filter((part) => part.price && (!part.zone || this.store.has(part.id)))
      .map((part) => this.partItem(part, kind(part)));
  }

  private partItem(part: GaragePart, kind: "tyres" | "gadget"): ShopItem {
    return {
      ...partText(part, this.i18n.language()),
      ...priced(part.price!, this.store.has(part.id), this.wallet.coins()),
      id: part.id,
      kind,
      over: "",
      icon: part.icon,
      image: null,
      color: null,
      taken: this.state[kind]().id === part.id,
      lock: "",
      way: "",
    };
  }

  private colors(): ShopItem[] {
    return [
      ...this.shop
        .colors()
        .map(({ color, state, missing }) =>
          this.colorItem(color, state, missing)
        ),
      ...this.zoneColors().map((color) => this.zoneColorItem(color)),
    ];
  }

  private zoneColorItem(color: ZoneColor): ShopItem {
    const { price, id } = color;
    const offer = priced(price, this.store.has(id), this.wallet.coins());
    return this.colorItem(color, offer.state, offer.missing);
  }

  private colorItem(
    color: Cosmetic,
    state: ItemState,
    missing: number
  ): ShopItem {
    return {
      id: color.id,
      kind: "color",
      name: this.i18n.language() === "en" ? color.nameEn : color.name,
      over: "",
      description: this.i18n.t("garage2.shop.colorText"),
      chips: [],
      icon: "palette",
      image: null,
      color: color.color,
      state,
      missing,
      price: color.price,
      taken: false,
      lock: "",
      way: "",
    };
  }
}

function outfitById(id: string): Outfit | undefined {
  return OUTFITS.find((outfit) => outfit.id === id);
}
