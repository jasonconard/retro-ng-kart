import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import { hubProfile } from "../../engine/hub/hub-profile";
import { SanctuaryService } from "../../engine/hub/sanctuary/sanctuary.service";
import { AbilityService } from "../../engine/hub/progression/ability.service";
import { merchantName } from "../../engine/hub/village/zone-merchants";
import { DriverService } from "../../engine/services/driver.service";
import {
  GaragePart,
  STATS,
  TALENTS,
  TYRES,
  VEHICLES,
} from "../../menu/catalog";
import { TALENTS_EN } from "../../menu/catalog-en";
import {
  GARAGE_CATEGORIES,
  GarageCategory,
  GarageItem,
  GarageKind,
  GarageList,
  categoryOf,
} from "../../menu/garage-items";
import { GarageStockService } from "../../menu/garage-stock.service";
import {
  MenuStateService,
  STAT_LIMIT,
  sumDeltas,
} from "../../menu/menu-state.service";
import { IconComponent } from "../../menu/ui/icon.component";
import {
  KartShowroomComponent,
  ShowroomPose,
} from "../../menu/ui/kart-showroom.component";
import { VehicleShopService } from "../../menu/vehicle-shop.service";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../shared/i18n/i18n.service";
import { StaggerDirective } from "../../shared/motion/stagger.directive";
import { PadGlyph } from "../../shared/pad-key/pad-key.component";
import { MenuSfxService } from "../../shared/services/menu-sfx.service";
import { SettingsService } from "../../shared/services/settings.service";
import { StatTrend, cellOf, statTrends } from "./garage-stats";
import { KartPowersComponent } from "./kart-powers.component";

/** A key's help under the board (the pause's or the workshop's footer) */
export interface GarageHint {
  key: string;
  pad: PadGlyph[];
  label: string;
}

/** Where the camera looks, by kind of item */
const POSES: Record<GarageKind, ShowroomPose> = {
  pilot: "face",
  outfit: "bust",
  vehicle: "whole",
  paint: "side",
  sticker: "side",
  tyres: "wheel",
  gadget: "back",
  flame: "engine",
  neon: "engine",
  trail: "engine",
  color: "engine",
};

const UNLIT = { on: false, color: "#ffffff" };
const DARK = { flame: UNLIT, neon: UNLIT, trail: UNLIT };

/** The kinds that change the kart's stats: theirs alone show them */
const WITH_STATS = new Set<GarageKind>(["pilot", "vehicle", "tyres", "gadget"]);

/** « ÉQUIPÉ », « ÉQUIPÉE », « ÉQUIPÉES » */
const ON: Record<GarageKind, "m" | "f" | "fp"> = {
  pilot: "m",
  outfit: "f",
  vehicle: "m",
  paint: "f",
  sticker: "m",
  tyres: "fp",
  gadget: "m",
  flame: "f",
  neon: "m",
  trail: "fp",
  color: "f",
};

/** A merchant's tab: everything, or one category */
type Aisle = GarageCategory | "all";

/**
 * The Roam Riders garage (design/roam-riders.pen, « 18 · Garage 2 »): the kart in 3D seen
 * as the part looked at asks, the categories' band and their tiles. What is owned goes on
 * the kart as it is chosen; the rest is tried on, its sheet telling where to find it.
 * At a merchant's (VehicleShopService.open): the same screen, on what they sell, with a
 * header of its own and a button that buys and equips. Used by the workshop page (first
 * launch) and by the pause's Garage tab. The keys come from its host (onKey).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-garage-board",
  templateUrl: "./garage-board.component.html",
  styleUrls: ["./garage-board.component.scss"],
  imports: [
    IconComponent,
    KartPowersComponent,
    KartShowroomComponent,
    StaggerDirective,
    TranslatePipe,
  ],
  host: {
    "[class.merchant]": "trading()",
    "[class.short]": "trading() || !inPause()",
  },
})
export class GarageBoardComponent {
  readonly state = inject(MenuStateService);
  readonly stock = inject(GarageStockService);
  readonly shop = inject(VehicleShopService);
  private readonly i18n = inject(I18nService);
  private readonly sfx = inject(MenuSfxService);
  private readonly abilities = inject(AbilityService);
  private readonly drivers = inject(DriverService).drivers;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly showroom = viewChild(KartShowroomComponent);

  /** Enter pressed on something owned */
  readonly confirmed = output<void>();
  /** Back from the merchant's to the island */
  readonly left = output<void>();
  /** In the pause (its own bar over the board) */
  readonly inPause = input(false);

  /** At a merchant's: their goods, their header; the keys are the board's own */
  readonly trading = this.shop.open.asReadonly();
  readonly windowOpen = this.trading;
  readonly merchant = computed(() => {
    const zone = this.shop.zone() ?? "campagne";
    return {
      name: merchantName(zone, this.i18n.language()),
      zone: this.i18n.t(`garage3.zone.${zone}` as TextKey),
    };
  });

  // ---- the device ----

  private readonly settings = inject(SettingsService);
  private readonly profile = computed(() =>
    hubProfile(this.settings.settings().hubProfile)
  );
  /** The models the island already loaded: there at once */
  readonly detail = computed(() => this.profile().pilots);
  /** The strong devices: the garage in 3D around the kart */
  readonly room = computed(() =>
    ["desktop", "ultra"].includes(this.profile().id)
  );

  // ---- the categories, the tiles ----

  readonly category = signal<GarageCategory>("pilot");
  readonly aisle = signal<Aisle>("all");
  /** The second choice kept for each category (Peinture, Effets) */
  private readonly parts = signal<Partial<Record<GarageCategory, GarageList>>>(
    {}
  );
  /** The band: every category, or a merchant's own */
  readonly tabs = computed<{ id: Aisle; icon: string; on: boolean }[]>(() => {
    if (!this.trading()) {
      return GARAGE_CATEGORIES.map(({ id, icon }) => ({
        id,
        icon,
        on: id === this.category(),
      }));
    }
    const kinds = new Set(
      this.stock.sold().map(({ kind }) => categoryOf(kind))
    );
    return [
      { id: "all" as Aisle, icon: "layout-grid" },
      ...GARAGE_CATEGORIES.filter(({ id }) => kinds.has(id)),
    ].map(({ id, icon }) => ({ id, icon, on: id === this.aisle() }));
  });
  /** The lists of the category shown (two or more: the choice over the tiles) */
  readonly lists = computed(() =>
    this.trading()
      ? []
      : GARAGE_CATEGORIES.find(({ id }) => id === this.category())!.lists
  );
  readonly list = computed<GarageList>(
    () => this.parts()[this.category()] ?? this.lists()[0] ?? "pilot"
  );
  readonly items = computed<readonly GarageItem[]>(() => {
    if (!this.trading()) {
      return this.stock.lists()[this.list()];
    }
    const aisle = this.aisle();
    return this.stock
      .sold()
      .filter(({ kind }) => aisle === "all" || categoryOf(kind) === aisle);
  });
  /** The tile looked at: what the kart wears, as a list opens */
  readonly picked = linkedSignal<string, string>({
    source: () =>
      this.trading() ? `sold ${this.aisle()}` : `own ${this.list()}`,
    computation: () => untracked(() => this.firstOf(this.items())),
  });
  readonly item = computed<GarageItem>(() => {
    const items = this.items();
    return items.find(({ id }) => id === this.picked()) ?? items[0];
  });

  /** What the kart wears; at a merchant's, the first thing within reach */
  private firstOf(items: readonly GarageItem[]): string {
    const first =
      (this.trading()
        ? (items.find(({ state }) => state === "buy") ??
          items.find(({ state }) => state === "short"))
        : items.find(({ worn }) => worn)) ?? items[0];
    return first?.id ?? "";
  }

  // ---- the kart shown ----

  readonly look = computed(
    () => {
      const { change, worn, secret } = this.item();
      const tried = worn ? {} : change;
      const look = this.state.lookWith(
        this.runesTried() ? { ...tried, runes: true } : tried
      );
      // (a surprise's outline: nothing glows around it)
      return secret ? { ...look, effects: DARK } : look;
    },
    // (the same kart: not built again)
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) }
  );
  /** A surprise whose shape shows on the kart: a silhouette */
  readonly shadow = computed(() => {
    const { secret, kind } = this.item();
    return secret && (kind === "vehicle" || kind === "pilot");
  });
  readonly pose = computed<ShowroomPose>(() => {
    const { kind, front } = this.item();
    return front ? "front" : POSES[kind];
  });
  readonly waiting = computed(() => this.showroom()?.waiting?.() ?? false);

  // ---- the sheet ----

  readonly eyebrow = computed(() => {
    const { kind, worn, secret } = this.item();
    const what =
      kind === "color"
        ? "garage3.kind.color"
        : ["sticker", "flame", "neon", "trail"].includes(kind)
          ? `garage3.list.${kind}`
          : `garage3.cat.${kind}`;
    const how = secret
      ? "garage3.secret"
      : worn
        ? `garage3.on.${ON[kind]}`
        : "garage3.try";
    return `${this.i18n.t(what as TextKey)} · ${this.i18n.t(how as TextKey)}`;
  });

  /** The pilot looked at: their talent */
  readonly talent = computed(() => {
    const { kind, id, secret } = this.item();
    if (kind !== "pilot" || secret) {
      return null;
    }
    return (
      (this.i18n.language() === "en" ? TALENTS_EN[id] : null) ??
      TALENTS[id] ??
      null
    );
  });

  readonly notches = Array.from({ length: STAT_LIMIT }, (_, i) => i);
  /** Each stat: the driver's, the parts' change (gold, green gain, red loss) */
  readonly statLines = computed(() => {
    const { kind, secret, change } = this.item();
    if (secret || !WITH_STATS.has(kind)) {
      return [];
    }
    const pilot =
      this.drivers().find((d) => d.id === change.driver) ?? this.state.driver();
    const stats = pilot.stats as unknown as Record<string, number>;
    const part = (
      list: readonly GaragePart[],
      id: string | undefined,
      now: GaragePart
    ) => list.find((one) => one.id === id) ?? now;
    const deltas = sumDeltas([
      part(VEHICLES, change.vehicle, this.state.vehicle()),
      part(TYRES, change.tyres, this.state.tyres()),
      part(this.state.gadgets(), change.gadget, this.state.gadget()),
    ]) as Record<string, number | undefined>;
    return STATS.map(({ key }) => {
      const base = Math.min(STAT_LIMIT, stats[key] ?? 0);
      const value = Math.max(
        1,
        Math.min(STAT_LIMIT, base + (deltas[key] ?? 0))
      );
      const delta = value - base;
      return {
        key,
        label: `stat.${key}` as TextKey,
        value,
        delta,
        change: delta ? `${delta > 0 ? "+" : "−"}${Math.abs(delta)}` : "",
        cells: this.notches.map((i) => cellOf(i, base, value)),
      };
    });
  });
  /** Each stat that just went up or down (a pilot, a part, an accessory changed) */
  readonly trends = linkedSignal<
    Record<string, number>,
    Record<string, StatTrend | undefined>
  >({
    source: () =>
      Object.fromEntries(this.statLines().map((l) => [l.key, l.value])),
    computation: (now, previous) =>
      statTrends(previous?.source, now, previous?.value),
  });

  // ---- the runic wheels: a switch over the wheels, on any of them ----

  readonly runesWon = inject(SanctuaryService).done;
  readonly runes = computed(
    () => this.runesWon() && !!this.state.loadout().runes
  );
  /** Not won yet: tried on while the wheels are looked at */
  private readonly runesAsked = linkedSignal<string, boolean>({
    source: () => `${this.trading()} ${this.list()}`,
    computation: () => false,
  });
  readonly runesTried = computed(() => this.runesAsked() && !this.runesWon());

  toggleRunes() {
    if (this.runesWon()) {
      this.state.setLoadout({ runes: !this.runes() || undefined });
    } else {
      this.runesAsked.update((on) => !on);
    }
  }

  // ---- the spectral lantern: once won, a switch over the accessories ----

  readonly lanternWon = computed(() =>
    this.abilities.owned().includes("lanterne")
  );
  readonly lanternShown = computed(() => !this.state.loadout().noLantern);
  /** Lit on the kart while the accessories are looked at (by day it is put away) */
  readonly lanternLit = computed(
    () => this.lanternWon() && !this.trading() && this.category() === "gadget"
  );

  toggleLantern() {
    this.state.setLoadout({ noLantern: this.lanternShown() || undefined });
  }

  // ---- at a merchant's ----

  readonly coins = computed(() => this.stock.number(this.shop.coins()));
  /** The button: to buy, to put on, or what is missing */
  readonly deal = computed(() => {
    const { state, worn, missing, price } = this.item();
    const n = this.stock.number(state === "short" ? missing : price);
    return {
      can: state === "buy" || (state === "owned" && !worn),
      icon: state === "owned" ? "check" : "coins",
      text: this.i18n.t(
        state === "owned"
          ? worn
            ? "garage3.equipped"
            : "garage3.equip"
          : state === "short"
            ? "garage3.missing"
            : "garage3.buy",
        { n }
      ),
      short:
        state === "buy" ? this.i18n.t("garage3.buyShort", { n }) : undefined,
    };
  });

  press() {
    const { id, state, worn } = this.item();
    const done =
      state === "buy"
        ? this.stock.buy(id)
        : state === "owned" && !worn && !!this.wear(this.item());
    this.sfx.play(done ? "confirm" : "back");
  }

  private wear(item: GarageItem): boolean {
    this.stock.take(item);
    return true;
  }

  // ---- choosing ----

  constructor() {
    this.stock.refresh();
    // (the pause resumed at a merchant's: closed for the next time)
    inject(DestroyRef).onDestroy(() => this.shop.open.set(false));
    // (a long list: the tile looked at, the category shown stay visible)
    const host = this.host.nativeElement;
    afterRenderEffect(() => {
      this.item();
      this.tabs();
      for (const one of host.querySelectorAll(".tile.on, .cat.on")) {
        one.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      }
    });
  }

  /** A tile: on the kart if it is ours, else tried on (at a merchant's: always tried) */
  pick(item: GarageItem) {
    this.picked.set(item.id);
    if (!this.trading() && !item.worn) {
      this.stock.take(item);
    }
  }

  select(id: Aisle) {
    if (this.trading()) {
      this.aisle.set(id);
    } else if (id !== "all") {
      this.category.set(id);
    }
  }

  selectList(id: GarageList) {
    this.parts.update((parts) => ({ ...parts, [this.category()]: id }));
  }

  /** A random pilot and random parts, among what is ours */
  random() {
    const lists = this.stock.lists();
    for (const id of ["pilot", "vehicle", "tyres", "gadget"] as const) {
      const ours = lists[id].filter(({ state }) => state === "owned");
      this.stock.take(ours[Math.floor(Math.random() * ours.length)]);
    }
    this.picked.set(this.firstOf(this.items()));
  }

  // ---- the keys ----

  /** The keys that do something now, for the line under the board */
  readonly hints = computed<GarageHint[]>(() => {
    const t = (key: string) => this.i18n.t(`garage3.hint.${key}` as TextKey);
    const cross: PadGlyph[] = ["cross"];
    const hints: GarageHint[] = [
      { key: "← →", pad: cross, label: t("pick") },
      { key: "↑ ↓", pad: cross, label: t("category") },
    ];
    if (this.trading()) {
      const { can, text } = this.deal();
      return [
        ...hints,
        ...(can ? [{ key: "↵", pad: ["A"] as PadGlyph[], label: text }] : []),
        { key: "Échap", pad: ["B"], label: t("back") },
      ];
    }
    const list = this.lists();
    const next = list[(list.indexOf(this.list()) + 1) % list.length];
    return [
      ...hints,
      ...(list.length > 1
        ? [
            {
              key: "F",
              pad: ["X"] as PadGlyph[],
              label: this.i18n.t(`garage3.list.${next}` as TextKey),
            },
          ]
        : []),
      ...(this.category() === "tyres"
        ? [
            {
              key: "F",
              pad: ["X"] as PadGlyph[],
              label: this.i18n.t("garage3.runes"),
            },
          ]
        : []),
      ...(this.lanternLit()
        ? [
            {
              key: "F",
              pad: ["X"] as PadGlyph[],
              label: this.i18n.t("garage3.lantern"),
            },
          ]
        : []),
      { key: "Q E", pad: [], label: t("turn") },
      { key: "C", pad: ["Y"], label: t("random") },
    ];
  });

  /** The keyboard (and a pad, through its keys): true when the key was used */
  onKey(event: KeyboardEvent): boolean {
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight":
        this.stepItem(event.key === "ArrowLeft" ? -1 : 1);
        return true;
      case "ArrowUp":
      case "ArrowDown":
        this.stepCategory(event.key === "ArrowUp" ? -1 : 1);
        return true;
      case "Tab":
        // (the host's, but at a merchant's)
        if (this.trading()) {
          this.stepCategory(event.shiftKey ? -1 : 1);
        }
        return this.trading();
      case "Enter":
        this.enter(event);
        return true;
      case "q":
      case "Q":
        this.showroom()?.turn(-1);
        return true;
      case "e":
      case "E":
        this.showroom()?.turn(1);
        return true;
      case "f":
      case "F":
        this.second();
        return true;
      case "c":
      case "C":
        if (!this.trading()) {
          this.random();
        }
        return true;
    }
    return false;
  }

  /** Enter: buys at a merchant's (not while held), else the garage is done */
  private enter(event: KeyboardEvent) {
    if (event.repeat) {
      return;
    }
    if (this.trading()) {
      this.press();
    } else if (this.item().state === "owned") {
      this.confirmed.emit();
    } else {
      this.sfx.play("back");
    }
  }

  private stepItem(step: 1 | -1) {
    const items = this.items();
    const at = items.indexOf(this.item());
    this.pick(items[(at + step + items.length) % items.length]);
  }

  private stepCategory(step: 1 | -1) {
    const tabs = this.tabs();
    const at = tabs.findIndex(({ on }) => on);
    this.select(tabs[(at + step + tabs.length) % tabs.length].id);
  }

  /** The second choice: the category's next list, the runic wheels or the lantern */
  private second() {
    const lists = this.lists();
    if (lists.length > 1) {
      this.selectList(lists[(lists.indexOf(this.list()) + 1) % lists.length]);
    } else if (this.list() === "tyres" && !this.trading()) {
      this.toggleRunes();
    } else if (this.lanternLit()) {
      this.toggleLantern();
    }
  }
}
