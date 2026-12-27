import { Injectable, computed, inject, signal } from "@angular/core";
import {
  CARNET_RARE_SPECIES,
  CarnetRegionId,
} from "../engine/hub/carnet/carnet-catalog";
import { CarnetService } from "../engine/hub/carnet/carnet.service";
import {
  COSMETICS,
  Cosmetic,
} from "../engine/hub/challenges/challenge-catalog";
import { ChallengeService } from "../engine/hub/challenges/challenge.service";
import { merchantName } from "../engine/hub/village/zone-merchants";
import { portraitUrl } from "../engine/kart3d/kart3d-looks";
import { STICKERS, isSticker, stickerUrl } from "../engine/kart3d/stickers";
import { pilotOpen } from "../engine/race/pilot-locks";
import { Driver } from "../engine/models/driver";
import { DriverService } from "../engine/services/driver.service";
import { I18nService, TextKey } from "../shared/i18n/i18n.service";
import {
  EFFECTS,
  EFFECT_COLORS,
  EffectId,
  GaragePart,
  KART_GADGETS,
  PILOT_BIOS,
  TYRES,
  VEHICLES,
} from "./catalog";
import { PARTS_EN } from "./catalog-en";
import {
  GarageItem,
  GarageKind,
  GarageList,
  priced,
  sorted,
} from "./garage-items";
import { GARAGE_SECRETS } from "./garage-secrets";
import { Effects, MenuStateService } from "./menu-state.service";
import { OUTFITS, Outfit, outfitPortrait } from "./outfits";
import { PAINTS, Paint, isPrize } from "./paints";
import { ShopStoreService } from "./shop-store.service";
import { VehicleShopService } from "./vehicle-shop.service";
import { ZONE_COLORS, zoneGoods } from "./zone-goods";

/** Le village de départ : sa garagiste vend aussi tout ce qui n'est d'aucune zone */
const VILLAGE: CarnetRegionId = "campagne";
/** Les vignettes : design/garage/render_thumbs.py */
const THUMBS = "assets/img/garage/";
/** Les accessoires montés à l'avant du kart */
const FRONT_MODELS = new Set(["pare-choc", "fer"]);
/** Une pièce gagnée dans l'ancien mode Défis, fermé : montrée à qui l'a, sinon rien */
const OLD_MODE = "stars:";

/**
 * Tout ce que montre le garage (garage-items.ts), à soi ou pas encore, liste par liste ;
 * et ce que vend un marchand. Choisir (`take`) et acheter (`buy`, pris aussitôt) passent
 * ici. Les véhicules et les quatre couleurs du départ s'achètent par VehicleShopService,
 * le reste par ShopStoreService ; les pièces du jeu paient tout.
 */
@Injectable({ providedIn: "root" })
export class GarageStockService {
  private readonly shop = inject(VehicleShopService);
  private readonly store = inject(ShopStoreService);
  private readonly state = inject(MenuStateService);
  private readonly wallet = inject(ChallengeService);
  private readonly drivers = inject(DriverService).drivers;
  private readonly carnet = inject(CarnetService);
  private readonly i18n = inject(I18nService);

  private readonly english = computed(() => this.i18n.language() === "en");
  /** (un boss battu se lit dans le navigateur : relu chaque fois que le garage s'ouvre) */
  private readonly visits = signal(0);

  refresh() {
    this.visits.update((n) => n + 1);
  }

  /** La livrée légendaire : à qui a rencontré tous les animaux rares */
  readonly raresSeen = computed(
    () => CARNET_RARE_SPECIES.filter((s) => this.carnet.species()[s.id]).length
  );
  readonly legendWon = computed(
    () => this.raresSeen() >= CARNET_RARE_SPECIES.length
  );

  /** Chaque liste du garage, prête à montrer */
  readonly lists = computed<Record<GarageList, readonly GarageItem[]>>(() => {
    this.visits();
    return {
      pilot: sorted(this.drivers().map((driver) => this.pilot(driver))),
      outfit: [this.ownClothes(), ...this.outfits(this.state.driver().id)],
      vehicle: sorted(VEHICLES.map((part) => this.part(part, "vehicle"))),
      // (la livrée légendaire : toujours la dernière)
      paint: [
        this.ownColours(),
        ...sorted(PAINTS.map((paint) => this.paint(paint))),
        this.legend(),
      ],
      sticker: this.stickers(),
      tyres: sorted(TYRES.map((part) => this.part(part, "tyres"))),
      gadget: sorted(
        this.state
          .gadgets()
          .filter(
            (part) =>
              !part.unlockKey?.startsWith(OLD_MODE) ||
              !this.state.isLocked(part)
          )
          .map((part) => this.part(part, "gadget"))
      ),
      flame: this.effect("flame"),
      neon: this.effect("neon"),
      trail: this.effect("trail"),
    };
  });

  /** Ce que vend le marchand chez qui l'on est (rien : on n'est chez personne) */
  readonly sold = computed<readonly GarageItem[]>(() => {
    this.visits();
    return this.shop.open() ? this.goodsOf(this.shop.zone() ?? VILLAGE) : [];
  });

  /** Tout ce que vend le marchand d'une zone, le moins cher d'abord dans chaque genre */
  goodsOf(zone: CarnetRegionId): GarageItem[] {
    const { paints, colors, gadgets } = zoneGoods(zone);
    const cheap = (list: GarageItem[]) =>
      list.sort((a, b) => a.price - b.price);
    const classic = zone === VILLAGE;
    const plain = (part: GaragePart) => !!part.price && !part.zone;
    return [
      ...cheap(
        (classic ? VEHICLES.filter(plain) : []).map((part) =>
          this.part(part, "vehicle")
        )
      ),
      // (un pilote pas encore gagné reste une surprise : sa tenue aussi)
      ...cheap(
        (classic ? OUTFITS.filter((o) => pilotOpen(o.driverId)) : []).map(
          (outfit) => this.outfit(outfit)
        )
      ),
      ...cheap(
        [
          ...(classic ? PAINTS.filter((p) => !p.zone && !isPrize(p)) : []),
          ...paints,
        ].map((paint) => this.paint(paint))
      ),
      ...cheap(
        (classic ? TYRES.filter(plain) : []).map((part) =>
          this.part(part, "tyres")
        )
      ),
      ...cheap(
        [...(classic ? KART_GADGETS.filter(plain) : []), ...gadgets].map(
          (part) => this.part(part, "gadget")
        )
      ),
      ...cheap(
        [...(classic ? COSMETICS : []), ...colors].map((color) =>
          this.color(color)
        )
      ),
    ];
  }

  /** Un article de cette liste, tel qu'il est maintenant (`sold` : chez le marchand) */
  find(list: GarageList | "sold", id: string): GarageItem | undefined {
    return (list === "sold" ? this.sold() : this.lists()[list]).find(
      (item) => item.id === id
    );
  }

  /** Un achat : vrai s'il s'est fait (ni en double, ni à découvert) ; pris aussitôt */
  buy(id: string): boolean {
    const item = this.find("sold", id);
    if (item?.state !== "buy") {
      return false;
    }
    const first = COSMETICS.some((color) => color.id === id);
    if (item.kind === "vehicle" || first) {
      if (!this.shop.buy(id)) {
        return false;
      }
    } else {
      if (!this.wallet.spend(item.price)) {
        return false;
      }
      this.store.grant(id);
    }
    this.take(this.find("sold", id)!);
    return true;
  }

  /** Mis sur le kart (à soi seulement) ; une tenue d'un autre pilote : lui avec */
  take(item: GarageItem) {
    if (item.state !== "owned") {
      return;
    }
    const { change } = item;
    switch (item.kind) {
      case "pilot":
        this.choose(item.id);
        return;
      case "outfit": {
        const pilot = change.driver ?? this.state.driver().id;
        this.state.wearOutfit(pilot, change.outfit ?? null);
        this.choose(pilot);
        return;
      }
      case "paint":
        if (change.legend) {
          this.state.setLoadout({ legend: true });
        } else {
          this.state.wearPaint(change.paint ?? null);
        }
        return;
      case "color": {
        // (sur les effets allumés ; aucun : la flamme s'allume)
        const lit = EFFECTS.filter(({ id }) => this.state.effects()[id].on);
        for (const { id } of lit.length > 0 ? lit : [EFFECTS[0]]) {
          this.state.setEffect(id, { on: true, color: item.color! });
        }
        return;
      }
      case "flame":
      case "neon":
      case "trail":
        this.state.setEffect(
          item.kind,
          item.color ? { on: true, color: item.color } : { on: false }
        );
        return;
      default:
        this.state.setLoadout(change);
    }
  }

  private choose(id: string) {
    const pilot = this.drivers().find((driver) => driver.id === id);
    if (pilot) {
      this.state.selectDriver(pilot);
    }
  }

  // ---- où l'avoir ----

  number(n: number): string {
    return n.toLocaleString(this.english() ? "en-GB" : "fr-FR");
  }

  private onSale(price: number, zone?: CarnetRegionId): string {
    const n = this.number(price);
    return zone && zone !== VILLAGE
      ? this.i18n.t("garage3.at.zone", {
          n,
          name: merchantName(zone, this.i18n.language()),
          zone: this.i18n.t(`garage3.zone.${zone}` as TextKey),
        })
      : this.i18n.t("garage3.at.village", { n });
  }

  private secret(id: string): string | null {
    return GARAGE_SECRETS[id]?.[this.i18n.language()] ?? null;
  }

  // ---- les articles ----

  private item(
    kind: GarageKind,
    id: string,
    more: Partial<GarageItem>
  ): GarageItem {
    return {
      id,
      kind,
      name: "",
      description: "",
      image: null,
      icon: "circle-off",
      color: null,
      deltas: {},
      state: "owned",
      price: 0,
      missing: 0,
      worn: false,
      secret: false,
      how: "",
      change: {},
      ...more,
    };
  }

  private pilot(driver: Driver): GarageItem {
    const open = pilotOpen(driver.id);
    const bio = PILOT_BIOS[driver.id];
    return this.item("pilot", driver.id, {
      image: portraitUrl(driver.id),
      icon: "user-round",
      worn: open && driver.id === this.state.driver().id,
      change: { driver: driver.id },
      ...(open
        ? {
            name: driver.name,
            description: (this.english() ? bio?.roleEn : bio?.role) ?? "",
          }
        : {
            state: "locked",
            secret: true,
            how: this.secret(driver.id) ?? "",
          }),
    });
  }

  /** La tenue d'origine du pilote choisi */
  private ownClothes(): GarageItem {
    return this.item("outfit", "outfit-none", {
      name: this.i18n.t("garage3.outfit.none"),
      image: portraitUrl(this.state.driver().id),
      icon: "shirt",
      worn: !this.state.outfit(),
      change: { outfit: null },
    });
  }

  private outfits(driver: string): GarageItem[] {
    return OUTFITS.filter((one) => one.driverId === driver).map((outfit) =>
      this.outfit(outfit)
    );
  }

  private outfit(outfit: Outfit): GarageItem {
    const owned = this.store.has(outfit.id);
    return this.item("outfit", outfit.id, {
      ...this.words(outfit),
      ...priced(outfit.price, owned, this.wallet.coins()),
      image: outfitPortrait(outfit),
      icon: "shirt",
      worn:
        this.state.driver().id === outfit.driverId &&
        this.state.outfit()?.id === outfit.id,
      how: owned ? "" : this.onSale(outfit.price),
      change: { driver: outfit.driverId, outfit: outfit.id },
    });
  }

  private words(
    one: Pick<Outfit, "name" | "nameEn" | "description" | "descriptionEn">
  ): Pick<GarageItem, "name" | "description"> {
    return this.english()
      ? { name: one.nameEn, description: one.descriptionEn }
      : { name: one.name, description: one.description };
  }

  /** Un véhicule, des roues, un accessoire */
  private part(
    part: GaragePart,
    kind: "vehicle" | "tyres" | "gadget"
  ): GarageItem {
    const owned = !this.state.isLocked(part);
    const hint = owned ? null : this.secret(part.id);
    const thumb =
      kind === "vehicle"
        ? `v-${part.model}`
        : kind === "tyres"
          ? `r-${part.model}`
          : `a-${part.id}`;
    const english = this.english() ? PARTS_EN[part.id] : undefined;
    const { feat } = part;
    return this.item(kind, part.id, {
      ...(part.price
        ? priced(part.price, owned, this.wallet.coins())
        : { state: owned ? "owned" : "locked" }),
      image: part.model ? `${THUMBS}${thumb}.webp` : null,
      icon: part.icon,
      worn: this.state[kind]().id === part.id,
      change: { [kind]: part.id },
      front: FRONT_MODELS.has(part.model ?? ""),
      ...(hint
        ? { secret: true, how: hint }
        : {
            name: english?.name ?? part.name,
            description: english?.description ?? part.description,
            deltas: part.deltas,
            how: owned
              ? ""
              : part.price
                ? this.onSale(part.price, part.zone)
                : ((this.english() ? feat?.goalEn : feat?.goal) ?? ""),
          }),
    });
  }

  /** Les couleurs du pilote : sans peinture */
  private ownColours(): GarageItem {
    const { id } = this.state.driver();
    return this.item("paint", "paint-none", {
      name: this.i18n.t("garage3.paint.none"),
      image: `${THUMBS}p-${id}.webp`,
      icon: "paint-roller",
      worn: !this.state.paint() && !this.legendWorn(),
      change: { paint: undefined },
    });
  }

  private readonly legendWorn = computed(
    () => this.legendWon() && !!this.state.loadout().legend
  );

  private legend(): GarageItem {
    const owned = this.legendWon();
    return this.item("paint", "legend", {
      name: this.i18n.t("garage3.legend"),
      description: this.i18n.t("garage3.legend.text"),
      image: `${THUMBS}p-legende.webp`,
      icon: "crown",
      state: owned ? "owned" : "locked",
      worn: this.legendWorn(),
      how: owned
        ? ""
        : this.i18n.t("garage3.legend.how", {
            n: this.raresSeen(),
            total: CARNET_RARE_SPECIES.length,
          }),
      change: { legend: true },
    });
  }

  private paint(paint: Paint): GarageItem {
    const owned = this.state.ownsPaint(paint);
    const won = () =>
      paint.champion
        ? this.i18n.t("garage3.at.champion", { name: paint.champion })
        : paint.cup
          ? this.i18n.t("garage3.at.cup", {
              name: this.i18n.t(`cup.name.${paint.cup}` as TextKey),
            })
          : this.i18n.t("garage3.at.quests");
    return this.item("paint", paint.id, {
      ...this.words(paint),
      ...(isPrize(paint)
        ? { state: owned ? "owned" : "locked" }
        : priced(paint.price, owned, this.wallet.coins())),
      image: `${THUMBS}p-${paint.id}.webp`,
      icon: "paint-roller",
      worn: this.state.paint()?.id === paint.id,
      how: owned
        ? ""
        : isPrize(paint)
          ? won()
          : this.onSale(paint.price, paint.zone),
      change: { paint: paint.id },
    });
  }

  /** L'emblème du pilote, puis les animaux rares ; pas encore rencontré : une surprise */
  private stickers(): GarageItem[] {
    const seen = this.carnet.species();
    const { sticker } = this.state.loadout();
    return [
      this.item("sticker", "sticker-none", {
        name: this.i18n.t("garage3.sticker.none"),
        image: `assets/img/emblems/${this.state.driver().id}.png`,
        icon: "stamp",
        worn: !isSticker(sticker),
        change: { sticker: undefined },
      }),
      ...sorted(
        STICKERS.map((id) =>
          this.item("sticker", id, {
            image: stickerUrl(id),
            icon: "paw-print",
            change: { sticker: id },
            ...(seen[id]
              ? {
                  name:
                    CARNET_RARE_SPECIES.find((s) => s.id === id)?.name ?? id,
                  description: this.i18n.t("garage3.sticker.text"),
                  worn: sticker === id,
                }
              : {
                  state: "locked",
                  secret: true,
                  how: this.i18n.t("garage3.sticker.how"),
                }),
          })
        )
      ),
    ];
  }

  /** Un effet : éteint, ou allumé dans une couleur */
  private effect(id: EffectId): GarageItem[] {
    const { on, color: now } = this.state.effects()[id];
    const tint = (color: string | null): Partial<GarageItem> => ({
      color,
      icon: "circle-off",
      worn: color ? on && now === color : !on,
      change: {
        effects: {
          ...this.state.effects(),
          [id]: color ? { on: true, color } : { on: false, color: now },
        },
      },
    });
    return [
      this.item(id, `${id}-off`, {
        ...tint(null),
        name: this.i18n.t("garage3.effect.off"),
      }),
      ...EFFECT_COLORS.map((color, i) =>
        this.item(id, `${id}-${color}`, {
          ...tint(color),
          name: this.i18n.t(`garage3.color.${i}` as TextKey),
        })
      ),
      ...sorted(
        [...COSMETICS, ...ZONE_COLORS].map((color) => ({
          ...this.color(color),
          ...tint(color.color),
          id: color.id,
          kind: id,
        }))
      ),
    ];
  }

  private color(color: Cosmetic & { zone?: CarnetRegionId }): GarageItem {
    const owned =
      this.store.has(color.id) || this.wallet.owned().includes(color.id);
    // (essayée sur tous les effets, allumés pour la montrer)
    const lit = { on: true, color: color.color };
    const effects: Effects = { flame: lit, neon: lit, trail: lit };
    const on = EFFECTS.map(({ id }) => this.state.effects()[id]).filter(
      (effect) => effect.on
    );
    return this.item("color", color.id, {
      ...priced(color.price, owned, this.wallet.coins()),
      name: this.english() ? color.nameEn : color.name,
      description: this.i18n.t("garage3.color.text"),
      color: color.color,
      icon: "palette",
      worn:
        owned && on.length > 0 && on.every((one) => one.color === color.color),
      how: owned ? "" : this.onSale(color.price, color.zone),
      change: { effects },
    });
  }
}
