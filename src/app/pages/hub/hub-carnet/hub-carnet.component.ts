import { DiagonalStaggerDirective } from "../../../shared/directives/diagonal-stagger.directive";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  OnDestroy,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import {
  CARNET_BIOMES,
  CARNET_FAUNA_GROUPS,
  CARNET_PLACES,
  CARNET_REGIONS,
  CarnetFaunaGroup,
  CarnetRegionId,
} from "../../../engine/hub/carnet/carnet-catalog";
import {
  CHALLENGES,
  MEDAL_COINS,
  medalOf,
} from "../../../engine/hub/challenges/challenge-catalog";
import {
  CarnetService,
  CarnetTab,
} from "../../../engine/hub/carnet/carnet.service";
import { HubService } from "../../../engine/hub/hub.service";
import { GamepadService, PAD } from "../../../engine/services/gamepad.service";
import { ControlsService } from "../../../engine/services/controls.service";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { IconComponent } from "../../../menu/ui/icon.component";
import {
  KeyCapComponent,
  PadButtonComponent,
} from "../../../shared/pad-key/pad-key.component";
import { CarnetPictoComponent } from "./carnet-picto.component";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../../shared/i18n/i18n.service";
import { CarnetRareDrawingComponent } from "./carnet-rare-drawing.component";
import { CarnetPageComponent, CarnetMapTarget } from "./carnet-page.component";
import {
  CarnetEntry,
  FAUNA_GROUP_NAMES,
  biomeName,
  placeEntries,
  speciesEntries,
} from "./carnet-entries";

export type CarnetShow = "all" | "found" | "todo";
export type FaunaSort = "catalog" | "count" | "name";

/** The arrows' directions on screen */
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const SORT_NAMES: Record<FaunaSort, string> = {
  catalog: "carnet",
  count: "nombre vu",
  name: "nom",
};

/** A filter of the left column (a region, a group of the wildlife) */
interface SideFilter {
  id: string | null;
  name: string;
  short: string;
  found: number;
  total: number;
}

/**
 * The island's notebook (design/retro-ng-kart.pen, « Carnet de l'île »): two tabs, the
 * places found (Découvertes) and the animals seen (Faune), a grid of cards (the ones
 * not found yet a silhouette, their region as a hint), a page per card. Opened from
 * the island's pause; its keys come from the hub's page (onKey): the arrows move,
 * Enter opens, Escape goes back, Tab or F (X) changes tab (Lieux / Animaux).
 */
/** The medal to win next (« médaille d'argent ») */
const MEDAL_NAMES: readonly TextKey[] = [
  "island.carnet.medal.1",
  "island.carnet.medal.2",
  "island.carnet.medal.3",
];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hub-carnet",
  templateUrl: "./hub-carnet.component.html",
  styleUrls: ["./hub-carnet.component.scss"],
  imports: [
    IconComponent,
    KeyCapComponent,
    PadButtonComponent,
    CarnetPictoComponent,
    CarnetPageComponent,
    CarnetRareDrawingComponent,
    DiagonalStaggerDirective,
    TranslatePipe,
  ],
  host: {
    "[style.--minimap]": "minimap",
    "[class.embedded]": "embedded()",
  },
})
export class HubCarnetComponent implements OnDestroy {
  readonly carnet = inject(CarnetService);
  private readonly i18n = inject(I18nService);
  private sfx = inject(MenuSfxService);
  private pad = inject(GamepadService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private injector = inject(Injector);
  readonly padActive = this.pad.active;
  /** The island's map (the cards' corner, the pages' map) */
  private hub = inject(HubService);
  readonly minimap = `url("${this.hub.islandAsset("minimap.png")}")`;
  readonly touch = inject(ControlsService).isTouchDevice;

  /** Back to the pause menu */
  readonly closed = output<void>();
  /** The kart taken to a place from its page (the pause closes) */
  readonly travelled = output<void>();
  /** The way the pages turn (the page's carousel): 1 next, -1 previous */
  readonly turn = signal<1 | -1>(1);
  /** Inside the pause's Carnet tab: no backdrop, no way back of its own */
  readonly embedded = input(false);
  /** A place shown on the island's map */
  readonly showOnMap = output<CarnetMapTarget>();

  readonly tab = this.carnet.tab;
  private readonly page = viewChild(CarnetPageComponent);
  readonly openId = this.carnet.openId;

  /** Découvertes: the state shown, the region, the biome */
  readonly show = signal<CarnetShow>("all");
  readonly region = signal<CarnetRegionId | null>(null);
  readonly biome = signal<string | null>(null);
  /** Faune: the state shown, the group, the order */
  readonly faunaShow = signal<CarnetShow>("all");
  readonly group = signal<CarnetFaunaGroup | null>(null);
  readonly sort = signal<FaunaSort>("catalog");

  private readonly save = computed(() => ({
    places: this.carnet.places(),
    species: this.carnet.species(),
  }));
  private readonly places = computed(() =>
    placeEntries(this.save(), Date.now(), (id) => this.carnet.photo(id))
  );
  private readonly species = computed(() =>
    speciesEntries(
      this.save(),
      Date.now(),
      this.carnet.hintsRead(),
      (id) => this.carnet.photo(id),
      this.i18n.language()
    )
  );

  readonly states = computed(() =>
    this.tab() === "places"
      ? [
          { id: "all" as const, name: "Tous" },
          { id: "found" as const, name: "Découverts" },
          { id: "todo" as const, name: "À trouver" },
        ]
      : [
          { id: "all" as const, name: "Tous" },
          { id: "found" as const, name: "Vus" },
          { id: "todo" as const, name: "Pas encore vus" },
        ]
  );
  readonly shown = computed(() =>
    this.tab() === "places" ? this.show() : this.faunaShow()
  );

  /** The X filter's label */
  readonly filterLabel = computed(() =>
    this.tab() === "places"
      ? `Biome : ${biomeName(this.biome())}`
      : `Trier : ${SORT_NAMES[this.sort()]}`
  );
  readonly filterShort = computed(() =>
    this.tab() === "places" ? "Biome" : "Trier"
  );

  /** The left column (regions, or the wildlife's groups) and their counts */
  readonly sides = computed<SideFilter[]>(() => {
    if (this.tab() === "places") {
      const counts = this.carnet.regionCounts();
      return CARNET_REGIONS.map((region) => ({
        id: region.id,
        name: region.name,
        short: region.short,
        ...counts[region.id],
      }));
    }
    const species = this.species().filter((s) => !s.curiosity);
    return CARNET_FAUNA_GROUPS.map((group) => {
      const own = species.filter((s) => s.group === group.id);
      return {
        id: group.id,
        name: group.name,
        short: group.name.replace("La campagne", "Campagne"),
        found: own.filter((s) => s.found).length,
        total: own.length,
      };
    });
  });
  readonly side = computed(() =>
    this.tab() === "places" ? this.region() : this.group()
  );
  /** The title: the region (or the group) shown */
  readonly sideName = computed(
    () => this.sides().find((item) => item.id === this.side())?.name ?? ""
  );

  /** The region's « Défi du carnet »: its places found, the next medal */
  readonly challenge = computed(() => {
    const region = this.region();
    const challenge = CHALLENGES.find(
      (c) => c.kind === "carnet" && c.region === region
    );
    if (this.tab() !== "places" || !region || !challenge) {
      return null;
    }
    const { found, total } = this.carnet.regionCounts()[region];
    const medal = medalOf(challenge, found);
    return {
      name: CARNET_REGIONS.find((r) => r.id === region)?.name ?? "",
      found,
      total,
      next:
        medal < 3
          ? {
              medal: this.i18n.t(MEDAL_NAMES[medal]),
              goal: challenge.medals[medal],
              coins: MEDAL_COINS[medal + 1],
            }
          : null,
    };
  });

  /** The cards shown, filtered and in order */
  readonly entries = computed<CarnetEntry[]>(() => {
    if (this.tab() === "places") {
      const show = this.show();
      const region = this.region();
      const biome = this.biome();
      return this.places().filter(
        (entry) =>
          (!region || entry.region === region) &&
          (!biome || entry.biome === biome) &&
          (show === "all" || entry.found === (show === "found"))
      );
    }
    const show = this.faunaShow();
    const group = this.group();
    const list = this.species().filter(
      (entry) =>
        (!group || entry.group === group) &&
        (show === "all" || entry.found === (show === "found"))
    );
    const sort = this.sort();
    if (sort === "count") {
      list.sort((a, b) => b.count - a.count);
    } else if (sort === "name") {
      list.sort(
        (a, b) =>
          Number(b.found) - Number(a.found) || a.name.localeCompare(b.name)
      );
    }
    return list;
  });

  /** The page open, and its neighbours (the cards found, in the grid's order) */
  readonly open = computed(() => {
    const id = this.openId();
    return id
      ? ([...this.places(), ...this.species()].find((e) => e.id === id) ?? null)
      : null;
  });
  readonly siblings = computed(() =>
    this.entries().filter((entry) => entry.found)
  );

  readonly progress = computed(() =>
    this.tab() === "places"
      ? {
          found: this.carnet.placesFound(),
          total: this.carnet.placesTotal,
          unit: "lieux",
        }
      : {
          found: this.carnet.speciesFound(),
          total: this.carnet.speciesTotal,
          unit: "animaux",
        }
  );

  readonly groupNames = FAUNA_GROUP_NAMES;
  /** The card focused when a page closes */
  private focusId: string | null = null;

  constructor() {
    this.sfx.setOverlay(true);
    // (no « Tout »: the region the kart is in, the first wildlife's group)
    if (!this.region()) {
      this.region.set(this.nearRegion());
    }
    if (!this.group()) {
      this.group.set(CARNET_FAUNA_GROUPS[0].id);
    }
    // (the pad's X: Lieux / Animaux; the other buttons come as keys)
    const presses = this.pad.pressed$.subscribe(({ button, driving }) => {
      if (button === PAD.X && !driving && !this.openId()) {
        this.cycleTab();
      }
    });
    inject(DestroyRef).onDestroy(() => presses.unsubscribe());
    // Each screen (a tab, a page): the focus on its first card, or the page's button
    effect(() => {
      this.tab();
      const open = this.openId();
      untracked(() =>
        afterNextRender(() => this.focusFirst(open), {
          injector: this.injector,
        })
      );
    });
  }

  ngOnDestroy() {
    this.sfx.setOverlay(false);
  }

  /** The region of the notebook's place nearest the kart (the first without it) */
  private nearRegion(): CarnetRegionId {
    const at = this.hub.position();
    let best: CarnetRegionId = CARNET_REGIONS[0].id;
    let far = Infinity;
    for (const place of at ? CARNET_PLACES : []) {
      for (const point of place.points) {
        const d = Math.hypot(point.x - at!.x, point.y - at!.y);
        if (d < far) {
          far = d;
          best = place.region;
        }
      }
    }
    return best;
  }

  /** A card's line under its name: a place's first words, a hint, an animal's home */
  sub(entry: CarnetEntry): string {
    // (a rare animal: its stele's poem once read, else where its stele hides)
    if (entry.rare && !entry.found) {
      return entry.rare.hintRead
        ? entry.rare.poem
        : this.i18n.t("island.carnet.steleHidden", {
            region: entry.rare.region,
          });
    }
    if (entry.kind === "place") {
      return entry.found
        ? (entry.place?.description.split(/[!.:;?]/)[0] ?? "")
        : this.i18n.t("island.carnet.hint", {
            hint: (
              CARNET_BIOMES[entry.biome ?? ""] ?? entry.where
            ).toLowerCase(),
          });
    }
    return entry.found
      ? entry.where
      : this.i18n.t("island.carnet.hint", { hint: entry.where });
  }

  // ---- Actions ----

  selectTab(tab: CarnetTab) {
    if (this.tab() !== tab) {
      this.tab.set(tab);
    }
    this.openId.set(null);
  }

  cycleTab() {
    this.selectTab(this.tab() === "places" ? "fauna" : "places");
  }

  setShow(show: CarnetShow) {
    if (this.tab() === "places") {
      this.show.set(show);
    } else {
      this.faunaShow.set(show);
    }
  }

  setSide(id: string | null) {
    if (this.tab() === "places") {
      this.region.set(id as CarnetRegionId | null);
    } else {
      this.group.set(id as CarnetFaunaGroup | null);
    }
  }

  /** A card chosen: its page (the ones not found: nothing to read yet) */
  openEntry(entry: CarnetEntry) {
    if (!entry.found) {
      return;
    }
    this.focusId = entry.id;
    this.openId.set(entry.id);
    this.carnet.markSeen(entry.id);
  }

  /** Another page (the previous, the next, a neighbour): it slides in from the side
   * of its place in the list */
  goTo(id: string, turn?: 1 | -1) {
    if (turn === undefined) {
      const list = this.siblings();
      const from = list.findIndex((entry) => entry.id === this.openId());
      turn = list.findIndex((entry) => entry.id === id) < from ? -1 : 1;
    }
    this.turn.set(turn);
    this.focusId = id;
    this.openId.set(id);
    this.carnet.markSeen(id);
  }

  closePage() {
    this.openId.set(null);
  }

  back() {
    if (this.openId()) {
      this.closePage();
    } else {
      this.closed.emit();
    }
  }

  /** A key (from the hub's page while the notebook is open) */
  onKey(event: KeyboardEvent) {
    switch (event.key) {
      case "Escape":
        event.preventDefault();
        this.back();
        return;
      case "Tab":
        event.preventDefault();
        this.cycleTab();
        return;
      case "Enter": {
        // (a page, nothing focused: « Voir sur la carte »)
        const focused = document.activeElement;
        if (
          this.openId() &&
          !(
            focused instanceof HTMLButtonElement &&
            this.host.nativeElement.contains(focused)
          )
        ) {
          event.preventDefault();
          this.page()?.map();
        }
        return;
      }
      case "v":
      case "V":
        if (this.openId() && !event.repeat) {
          event.preventDefault();
          void this.page()?.travel();
          return;
        }
        return;
      case "f":
      case "F":
        if (!event.repeat && !this.openId()) {
          this.cycleTab();
        }
        return;
      case "ArrowLeft":
      case "ArrowRight":
        if (this.openId()) {
          event.preventDefault();
          this.step(event.key === "ArrowRight" ? 1 : -1);
          return;
        }
        event.preventDefault();
        this.moveFocus(event.key);
        return;
      case "ArrowUp":
      case "ArrowDown":
        event.preventDefault();
        this.moveFocus(event.key);
        return;
    }
  }

  /** The previous / next page found */
  step(delta: number) {
    const list = this.siblings();
    if (list.length === 0) {
      return;
    }
    const index = list.findIndex((entry) => entry.id === this.openId());
    const next = list[(index + delta + list.length) % list.length];
    this.goTo(next.id, delta < 0 ? -1 : 1);
  }

  // ---- Focus ----

  private focusFirst(open: string | null) {
    const root = this.host.nativeElement;
    const target = open
      ? root.querySelector<HTMLElement>("[data-first]")
      : ((this.focusId
          ? root.querySelector<HTMLElement>(`[data-card="${this.focusId}"]`)
          : null) ?? root.querySelector<HTMLElement>(".grid [data-nav]"));
    this.focusId = null;
    target?.focus({ preventScroll: false });
  }

  /** The arrows: the focus to the nearest target that way (any layout) */
  private moveFocus(key: string) {
    const targets = [
      ...this.host.nativeElement.querySelectorAll<HTMLElement>("[data-nav]"),
    ].filter((el) => el.offsetParent !== null);
    const current = document.activeElement as HTMLElement | null;
    if (!current || !targets.includes(current)) {
      targets.find((el) => el.closest(".grid"))?.focus();
      return;
    }
    const from = current.getBoundingClientRect();
    const fx = from.left + from.width / 2;
    const fy = from.top + from.height / 2;
    const [ax, ay] = ARROWS[key] ?? [0, 1];
    let best: HTMLElement | null = null;
    let bestScore = Infinity;
    for (const el of targets) {
      if (el === current) {
        continue;
      }
      const r = el.getBoundingClientRect();
      const dx = r.left + r.width / 2 - fx;
      const dy = r.top + r.height / 2 - fy;
      const along = dx * ax + dy * ay;
      if (along <= 4) {
        continue;
      }
      const across = Math.abs(dx * ay) + Math.abs(dy * ax);
      const score = along + across * 2.5;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }
    best?.focus();
    best?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }
}
