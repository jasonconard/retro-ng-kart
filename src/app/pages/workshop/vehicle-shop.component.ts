import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  linkedSignal,
  model,
  output,
  signal,
} from "@angular/core";
import { GaragePart, STATS } from "../../menu/catalog";
import { PARTS_EN } from "../../menu/catalog-en";
import { MenuStateService } from "../../menu/menu-state.service";
import { IconComponent } from "../../menu/ui/icon.component";
import { OfferState } from "../../menu/vehicle-shop";
import { VehicleShopService } from "../../menu/vehicle-shop.service";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../shared/i18n/i18n.service";
import { MenuSfxService } from "../../shared/services/menu-sfx.service";

/** Ce qu'une ligne montre d'un véhicule : son nom, son texte, ses écarts */
export interface PartText {
  name: string;
  description: string;
  chips: { text: string; plus: boolean }[];
}

/** Une ligne de la boutique : un véhicule, ou une couleur d'effets (`color`) */
interface ShopLine extends PartText {
  id: string;
  icon: string;
  color: string | null;
  state: OfferState;
  missing: number;
  price: number;
  taken: boolean;
  boss: string;
  /** Un exploit : ce qu'il faut (court), où aller */
  goal: string;
  way: string;
}

/** Le texte d'une pièce du garage dans la langue du jeu, ses écarts nommés */
export function partText(part: GaragePart, i18n: I18nService): PartText {
  const en = i18n.language() === "en" ? PARTS_EN[part.id] : undefined;
  return {
    name: en?.name ?? part.name,
    description: en?.description ?? part.description,
    chips: STATS.filter(({ key }) => part.deltas[key]).map(({ key }) => {
      const delta = part.deltas[key]!;
      const sign = delta > 0 ? "+" : "−";
      return {
        text: `${i18n.t(`stat.${key}` as TextKey)} ${sign}${Math.abs(delta)}`,
        plus: delta > 0,
      };
    }),
  };
}

/**
 * La boutique des véhicules, sur le côté du garage : le véhicule de la ligne tourne sur
 * le podium ; sous eux, les couleurs des effets (le pilote les porte). Les flèches choisissent, Entrée achète (une question d'abord) ou prend
 * celui qu'on a, Échap ferme.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-vehicle-shop",
  templateUrl: "./vehicle-shop.component.html",
  styleUrls: ["./vehicle-shop.component.scss"],
  imports: [IconComponent, TranslatePipe],
})
export class VehicleShopComponent {
  readonly shop = inject(VehicleShopService);
  private readonly state = inject(MenuStateService);
  private readonly i18n = inject(I18nService);
  private readonly sfx = inject(MenuSfxService);

  constructor() {
    // (une longue liste sur un petit écran : la ligne choisie reste visible)
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterRenderEffect(() => {
      this.picked();
      host.querySelector(".offer.on")?.scrollIntoView?.({ block: "nearest" });
    });
  }

  /** Le véhicule regardé (celui du podium) */
  readonly picked = model.required<string>();
  readonly closed = output<void>();

  /** La question « Acheter ? » posée ; le dernier acheté (son message) */
  readonly asking = linkedSignal<string, boolean>({
    source: this.picked,
    computation: () => false,
  });
  readonly bought = signal<string | null>(null);

  /** Les véhicules, puis les couleurs des effets */
  readonly lines = computed<ShopLine[]>(() => [
    ...this.shop.offers().map((offer) => ({
      ...partText(offer.part, this.i18n),
      id: offer.part.id,
      icon: offer.part.icon,
      color: null,
      state: offer.state,
      missing: offer.missing,
      price: offer.part.price ?? 0,
      taken: offer.part.id === this.state.vehicle().id,
      boss: this.bossName(offer.part),
      goal: this.english
        ? (offer.part.feat?.goalEn ?? "")
        : (offer.part.feat?.goal ?? ""),
      way: this.english
        ? (offer.part.feat?.wayEn ?? "")
        : (offer.part.feat?.way ?? ""),
    })),
    ...this.shop.colors().map(({ color, state, missing }) => ({
      id: color.id,
      name: this.i18n.language() === "en" ? color.nameEn : color.name,
      description: this.i18n.t("garage2.shop.colorText"),
      chips: [],
      icon: "palette",
      color: color.color,
      state,
      missing,
      price: color.price,
      taken: false,
      boss: "",
      goal: "",
      way: "",
    })),
  ]);
  /** La première couleur : son titre au-dessus */
  readonly firstColor = computed(
    () => this.lines().find((line) => line.color)?.id
  );
  readonly index = computed(() =>
    Math.max(
      0,
      this.lines().findIndex((line) => line.id === this.picked())
    )
  );
  readonly line = computed(() => this.lines()[this.index()]);

  number(n: number): string {
    return n.toLocaleString(this.i18n.language() === "en" ? "en-GB" : "fr-FR");
  }

  /** Le bouton de la ligne (ou Entrée) : la question, puis l'achat ; ou le prendre */
  act(id = this.line().id) {
    this.picked.set(id);
    const line = this.line();
    if (line.state === "owned" && !line.color) {
      this.state.setLoadout({ vehicle: id });
      this.sfx.play("confirm");
    } else if (line.state === "buy") {
      this.bought.set(null);
      this.asking.set(true);
    } else {
      this.sfx.play("back");
    }
  }

  confirm() {
    if (!this.asking()) {
      return;
    }
    this.asking.set(false);
    if (this.shop.buy(this.picked())) {
      this.bought.set(this.picked());
      this.sfx.play("confirm");
    }
  }

  cancel() {
    this.asking.set(false);
  }

  /** Le clavier (la manette par lui) : tout est à la boutique tant qu'elle est là */
  onKey(event: KeyboardEvent): boolean {
    const last = this.lines().length - 1;
    switch (event.key) {
      case "ArrowUp":
      case "ArrowDown": {
        const step = event.key === "ArrowUp" ? -1 : 1;
        const next = Math.min(last, Math.max(0, this.index() + step));
        this.picked.set(this.lines()[next].id);
        break;
      }
      case "Enter":
      case " ":
        // (la touche gardée : une question ne se répond pas toute seule)
        if (event.repeat) {
          break;
        }
        if (this.asking()) {
          this.confirm();
        } else {
          this.act();
        }
        break;
      case "Escape":
        if (this.asking()) {
          this.cancel();
        } else {
          this.closed.emit();
        }
        break;
    }
    return true;
  }

  private bossName(part: GaragePart): string {
    return (this.english ? part.boss?.nameEn : part.boss?.name) ?? "";
  }

  private get english(): boolean {
    return this.i18n.language() === "en";
  }
}
