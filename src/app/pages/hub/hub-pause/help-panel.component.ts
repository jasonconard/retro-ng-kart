import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
} from "@angular/core";
import { PowerKind } from "../../../engine/models/power";
import { IconComponent } from "../../../menu/ui/icon.component";
import {
  HelpItem,
  helpGenres,
  helpItems,
} from "../../../shared/help/help-items";
import {
  HelpTip,
  helpTipLevels,
  helpTips,
} from "../../../shared/help/help-tips";
import { I18nService, TranslatePipe } from "../../../shared/i18n/i18n.service";
import { StaggerDirective } from "../../../shared/motion/stagger.directive";

export type HelpTab = "items" | "tips";
/** Where the keys are in the list: the tabs, the kinds' filters, the cards */
type HelpRow = "tabs" | "filters" | "list";

/**
 * Options → Aide: the objects (sorted by kind, a filter per kind) and the game tips,
 * each opening its card with « précédent / suivant » (design/roam-riders.pen, page
 * « 8 · Aide »). The data: shared/help/help-items.ts and help-tips.ts. Keys (onKey):
 * arrows move in the list (above it: the filters, then the tabs), Enter opens, F
 * switches Objets / Astuces; a card: ← → or Enter the previous / next, Escape back.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-help-panel",
  templateUrl: "./help-panel.component.html",
  styleUrls: ["./help-panel.component.scss"],
  imports: [IconComponent, StaggerDirective, TranslatePipe],
})
export class HelpPanelComponent {
  /** The keys are here (else on the options' column) */
  readonly active = input(false);

  private readonly i18n = inject(I18nService);
  /** The cards in the game's language (French or English) */
  private readonly allItems = computed(() => helpItems(this.i18n.language()));
  readonly levels = computed(() => helpTipLevels(this.i18n.language()));
  readonly tips = computed(() => helpTips(this.i18n.language()));
  readonly itemCount = computed(() => this.allItems().length);

  readonly tab = signal<HelpTab>("items");
  readonly filter = signal<PowerKind | "all">("all");
  readonly row = signal<HelpRow>("list");
  /** The card chosen in the list (or the filter, on the filters' row) */
  readonly cursor = signal(0);
  /** The card open: its index in the list shown, or null */
  readonly openIndex = signal<number | null>(null);

  readonly items = computed(() => {
    const filter = this.filter();
    const items = this.allItems();
    return filter === "all"
      ? items
      : items.filter((item) => item.genre.kind === filter);
  });
  readonly openItem = computed<HelpItem | null>(() => {
    const index = this.openIndex();
    return this.tab() === "items" && index !== null
      ? (this.items()[index] ?? null)
      : null;
  });
  readonly openTip = computed<HelpTip | null>(() => {
    const index = this.openIndex();
    return this.tab() === "tips" && index !== null
      ? (this.tips()[index] ?? null)
      : null;
  });
  /** The number of cards in the list shown */
  readonly count = computed(() =>
    this.tab() === "items" ? this.items().length : this.tips().length
  );
  /** The filters: « Tous » then each kind with its number of objects */
  readonly filters = computed(() => [
    {
      kind: "all" as const,
      name: this.i18n.t("help.all"),
      color: "",
      count: this.itemCount(),
    },
    ...helpGenres(this.i18n.language()).map((genre) => ({
      kind: genre.kind,
      name: genre.name,
      color: genre.color,
      count: this.allItems().filter((item) => item.genre.kind === genre.kind)
        .length,
    })),
  ]);
  readonly bars = [1, 2, 3, 4, 5, 6, 7, 8];

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  constructor() {
    // The card chosen with the keys brought into view
    // (a card opened: its panel from the top)
    effect(() => {
      this.cursor();
      this.row();
      const open = this.openIndex();
      afterNextRender(
        () => {
          const host = this.host.nativeElement;
          if (open === null) {
            host
              .querySelector(".focus")
              ?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
          } else {
            host.closest(".rows")?.scrollTo?.({ top: 0 });
          }
        },
        { injector: this.injector }
      );
    });
  }

  selectTab(tab: HelpTab) {
    this.tab.set(tab);
    this.openIndex.set(null);
    this.cursor.set(0);
  }

  selectFilter(kind: PowerKind | "all") {
    this.filter.set(kind);
    this.openIndex.set(null);
  }

  open(index: number) {
    this.openIndex.set(index);
    this.cursor.set(index);
    this.row.set("list");
  }

  close() {
    this.openIndex.set(null);
  }

  /** The previous / next card (from the last: the first again) */
  step(delta: number) {
    const index = this.openIndex();
    if (index === null) {
      return;
    }
    const count = this.count();
    const next = (index + delta + count) % count;
    this.openIndex.set(next);
    this.cursor.set(next);
  }

  /** The pause's key hints: a card open, or the list */
  readonly hints = computed(() =>
    this.openIndex() === null ? "list" : "card"
  );

  /** The keys: true when used */
  onKey(event: KeyboardEvent): boolean {
    if (this.openIndex() !== null) {
      return this.onCardKey(event);
    }
    if (event.key === "f" || event.key === "F") {
      this.selectTab(this.tab() === "items" ? "tips" : "items");
      return true;
    }
    switch (this.row()) {
      case "tabs":
        return this.onTabsKey(event);
      case "filters":
        return this.onFiltersKey(event);
      default:
        return this.onListKey(event);
    }
  }

  private onCardKey(event: KeyboardEvent): boolean {
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight":
        this.step(event.key === "ArrowRight" ? 1 : -1);
        return true;
      case "Enter":
        event.preventDefault();
        this.step(1);
        return true;
      case "Escape":
      case "Backspace":
        this.close();
        return true;
      case "ArrowUp":
      case "ArrowDown":
        this.host.nativeElement
          .querySelector(".card-body")
          ?.scrollBy?.({ top: event.key === "ArrowDown" ? 80 : -80 });
        return true;
    }
    return false;
  }

  private onTabsKey(event: KeyboardEvent): boolean {
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight":
        this.selectTab(event.key === "ArrowRight" ? "tips" : "items");
        this.row.set("tabs");
        return true;
      case "ArrowDown":
      case "Enter":
        event.preventDefault();
        this.row.set(this.tab() === "items" ? "filters" : "list");
        this.cursor.set(0);
        return true;
    }
    return false;
  }

  private onFiltersKey(event: KeyboardEvent): boolean {
    const filters = this.filters();
    const index = filters.findIndex((f) => f.kind === this.filter());
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight": {
        const next = filters[index + (event.key === "ArrowRight" ? 1 : -1)];
        if (next) {
          this.selectFilter(next.kind);
          return true;
        }
        // (left of « Tous »: back to the options' column)
        return event.key === "ArrowRight";
      }
      case "ArrowUp":
        this.row.set("tabs");
        return true;
      case "ArrowDown":
      case "Enter":
        event.preventDefault();
        this.row.set("list");
        this.cursor.set(0);
        return true;
    }
    return false;
  }

  private onListKey(event: KeyboardEvent): boolean {
    const cursor = this.cursor();
    const count = this.count();
    const columns = this.tab() === "items" ? this.columns() : 1;
    switch (event.key) {
      case "ArrowLeft":
        if (cursor % columns === 0) {
          return false;
        }
        this.cursor.set(cursor - 1);
        return true;
      case "ArrowRight":
        this.cursor.set(Math.min(count - 1, cursor + 1));
        return true;
      case "ArrowUp":
        if (cursor < columns) {
          this.row.set(this.tab() === "items" ? "filters" : "tabs");
        } else {
          this.cursor.set(cursor - columns);
        }
        return true;
      case "ArrowDown":
        this.cursor.set(Math.min(count - 1, cursor + columns));
        return true;
      case "Enter":
        event.preventDefault();
        this.open(Math.min(cursor, count - 1));
        return true;
    }
    return false;
  }

  /** The grid's columns as laid out (5 on a desktop, 3 on a landscape phone, 2) */
  private columns(): number {
    const cards = [
      ...this.host.nativeElement.querySelectorAll<HTMLElement>(".item"),
    ];
    const top = cards[0]?.offsetTop;
    const columns = cards.filter((card) => card.offsetTop === top).length;
    return Math.max(1, columns);
  }
}
