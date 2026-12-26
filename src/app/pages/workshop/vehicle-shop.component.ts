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
import { NgTemplateOutlet } from "@angular/common";
import { IconComponent } from "../../menu/ui/icon.component";
import { ShopAislesService } from "../../menu/shop-aisles.service";
import { AisleId, ItemKind, ShopItem, StatChip } from "../../menu/shop-items";
import { VehicleShopService } from "../../menu/vehicle-shop.service";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../shared/i18n/i18n.service";
import { MenuSfxService } from "../../shared/services/menu-sfx.service";

/** Ce que fait Entrée (ou le bouton) sur un article ; null : rien */
export type ShopAct = "buy" | "take" | "wear" | "undress";

export function actOf(item: ShopItem | undefined): ShopAct | null {
  if (item?.state === "buy") {
    return "buy";
  }
  if (item?.state !== "owned" || item.kind === "color") {
    return null;
  }
  if (item.kind === "outfit") {
    return item.taken ? "undress" : "wear";
  }
  if (item.kind === "paint") {
    return item.taken ? "undress" : "take";
  }
  return item.taken ? null : "take";
}

/** Ce que dit le bouton (et l'aide des touches) pour ce geste */
export function actText(act: ShopAct, kind: ItemKind): TextKey {
  return act === "undress" && kind === "paint"
    ? "garage2.paint.undress"
    : `garage2.shop.${act}`;
}

/**
 * La boutique, sur le côté du garage : ses rayons en onglets (shop-aisles.service.ts),
 * l'article choisi montré sur le podium. Un rayon est une liste (véhicules, couleurs) ou
 * une grille de vignettes avec la fiche de celle choisie au pied (tenues, peintures).
 * Les flèches choisissent, Tab (LB / RB) change de rayon, Entrée achète (une question d'abord),
 * prend, porte ou enlève, Échap ferme.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-vehicle-shop",
  templateUrl: "./vehicle-shop.component.html",
  styleUrls: ["./vehicle-shop.component.scss"],
  imports: [IconComponent, NgTemplateOutlet, TranslatePipe],
})
export class VehicleShopComponent {
  readonly shop = inject(VehicleShopService);
  private readonly stock = inject(ShopAislesService);
  private readonly i18n = inject(I18nService);
  private readonly sfx = inject(MenuSfxService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    // (une longue liste sur un petit écran : la ligne choisie reste visible)
    const host = this.host.nativeElement;
    afterRenderEffect(() => {
      this.picked();
      this.aisleId();
      host.querySelector(".offer.on, .tile.on")?.scrollIntoView?.({
        block: "nearest",
      });
    });
  }

  /** L'article regardé (celui du podium) */
  readonly picked = model.required<string>();
  readonly closed = output<void>();

  /** La question « Acheter ? » posée ; le dernier acheté (son message) */
  readonly asking = linkedSignal<string, boolean>({
    source: this.picked,
    computation: () => false,
  });
  readonly bought = signal<string | null>(null);

  readonly aisles = this.stock.aisles;
  /** Le rayon de l'article regardé */
  readonly aisleId = linkedSignal<string, AisleId>({
    source: this.picked,
    computation: (id, previous) => this.stock.aisleOf(id, previous?.value),
  });
  readonly aisle = computed(
    () =>
      this.aisles().find((aisle) => aisle.id === this.aisleId()) ??
      this.aisles()[0]
  );
  readonly index = computed(() =>
    Math.max(
      0,
      this.aisle().items.findIndex((item) => item.id === this.picked())
    )
  );
  readonly item = computed(() => this.aisle().items[this.index()]);
  readonly act = computed(() => actOf(this.item()));
  readonly actOf = actOf;
  readonly actText = actText;

  number(n: number): string {
    return n.toLocaleString(this.i18n.language() === "en" ? "en-GB" : "fr-FR");
  }

  /** « Vitesse +1 » */
  chip({ key, delta }: StatChip): string {
    const sign = delta > 0 ? "+" : "−";
    return `${this.i18n.t(`stat.${key}` as TextKey)} ${sign}${Math.abs(delta)}`;
  }

  /** Un rayon ouvert : ce qu'il montre d'abord */
  open(id: AisleId) {
    if (id !== this.aisleId()) {
      this.aisleId.set(id);
      this.picked.set(this.stock.firstOf(id));
      // (un article à deux endroits : ce rayon-ci)
      this.aisleId.set(id);
    }
  }

  /** Le bouton de l'article (ou Entrée) : la question, puis l'achat ; ou le prendre */
  press(id = this.item().id) {
    this.picked.set(id);
    switch (this.act()) {
      case "buy":
        this.bought.set(null);
        this.asking.set(true);
        return;
      case "take":
      case "wear":
        this.stock.take(id);
        this.sfx.play("confirm");
        return;
      case "undress":
        this.bought.set(null);
        this.stock.undress(id);
        this.sfx.play("confirm");
        return;
      default:
        this.sfx.play("back");
    }
  }

  confirm() {
    if (!this.asking()) {
      return;
    }
    this.asking.set(false);
    if (this.stock.buy(this.picked())) {
      this.bought.set(this.picked());
      this.sfx.play("confirm");
    }
  }

  cancel() {
    this.asking.set(false);
  }

  /** Le clavier (la manette par lui) : tout est à la boutique tant qu'elle est là */
  onKey(event: KeyboardEvent): boolean {
    const { key } = event;
    if (key === "Tab") {
      if (!this.asking()) {
        this.turn(event.shiftKey ? -1 : 1);
      }
    } else if (key.startsWith("Arrow")) {
      this.move(key);
    } else if (key === "Enter" || key === " ") {
      // (la touche gardée : une question ne se répond pas toute seule)
      if (!event.repeat) {
        if (this.asking()) {
          this.confirm();
        } else {
          this.press();
        }
      }
    } else if (key === "Escape") {
      if (this.asking()) {
        this.cancel();
      } else {
        this.closed.emit();
      }
    }
    return true;
  }

  /** Le rayon suivant ou précédent, en boucle */
  private turn(step: 1 | -1) {
    const list = this.aisles();
    const at = list.findIndex((aisle) => aisle.id === this.aisleId());
    this.open(list[(at + step + list.length) % list.length].id);
  }

  /** Les flèches : une ligne ; dans une grille, une vignette ou une rangée */
  private move(key: string) {
    const { items, tiles } = this.aisle();
    const back = key === "ArrowUp" || key === "ArrowLeft";
    const along = key === "ArrowLeft" || key === "ArrowRight";
    if (along && !tiles) {
      return;
    }
    const last = items.length - 1;
    const step = tiles && !along ? this.columns() : 1;
    let next = this.index() + (back ? -step : step);
    if (next > last && !along) {
      // (la dernière rangée, moins longue : sa dernière vignette)
      const row = (k: number) => Math.floor(k / step);
      next = row(last) > row(this.index()) ? last : this.index();
    }
    if (next >= 0 && next <= last) {
      this.picked.set(items[next].id);
    }
  }

  /** Les colonnes de la grille, comme elle est mise en page */
  private columns(): number {
    const grid = this.host.nativeElement.querySelector(".tiles");
    const template = grid ? getComputedStyle(grid).gridTemplateColumns : "";
    // (pas encore mise en page : « repeat(5, 1fr) »)
    const repeat = /repeat\((\d+)/.exec(template);
    return Math.max(
      1,
      repeat
        ? Number(repeat[1])
        : template.split(" ").filter(Boolean).length || 5
    );
  }
}
