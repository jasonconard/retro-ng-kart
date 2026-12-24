import {
  openPilots,
  PILOT_LOCKS,
  pilotOpen,
} from "../../engine/race/pilot-locks";
import { ChallengeService } from "../../engine/hub/challenges/challenge.service";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import { Driver } from "../../engine/models/driver";
import { DriverService } from "../../engine/services/driver.service";
import { CARNET_RARE_SPECIES } from "../../engine/hub/carnet/carnet-catalog";
import { CarnetService } from "../../engine/hub/carnet/carnet.service";
import { STICKERS, stickerUrl } from "../../engine/kart3d/stickers";
import { pilotLook, portraitUrl } from "../../engine/kart3d/kart3d-looks";
import {
  DIFFICULTIES,
  EFFECTS,
  EFFECT_COLORS,
  EffectId,
  EffectInfo,
  GaragePart,
  PILOT_BIOS,
  STATS,
  TALENTS,
  TYRES,
  VEHICLES,
} from "../../menu/catalog";
import {
  DIFFICULTY_NAMES_EN,
  EFFECTS_EN,
  NICKNAMES_EN,
  PARTS_EN,
  TALENTS_EN,
} from "../../menu/catalog-en";
import { MenuStateService, STAT_LIMIT } from "../../menu/menu-state.service";
import { IconComponent } from "../../menu/ui/icon.component";
import { KartShowroomComponent } from "../../menu/ui/kart-showroom.component";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../shared/i18n/i18n.service";
import { PadGlyph } from "../../shared/pad-key/pad-key.component";
import { StaggerDirective } from "../../shared/motion/stagger.directive";
import { VehicleShopService } from "../../menu/vehicle-shop.service";
import { VehicleShopComponent } from "./vehicle-shop.component";

/** A key's help under the board (the pause's or the workshop's footer) */
export interface GarageHint {
  key: string;
  pad: PadGlyph[];
  label: string;
}

/**
 * The pilot first (Enter: to the vehicle), then the vehicle's lines moved through
 * with ↑ ↓ (← → change them; Escape: back to the pilot)
 */
export type GarageRow =
  "pilot" | "vehicle" | "tyres" | "gadget" | "cc" | "custom" | "shop";
export const GARAGE_ROWS: GarageRow[] = [
  "pilot",
  "vehicle",
  "tyres",
  "gadget",
  "cc",
  "custom",
  "shop",
];
/** The phone's sub-tabs */
export type GarageSub = "pilot" | "vehicle" | "stats";

/** A part's line: its category, its name, its place in the list */
export interface PartRow {
  row: Exclude<GarageRow, "pilot" | "custom" | "shop">;
  label: TextKey;
  icon: string;
  name: string;
  position: string;
}

/** A stat's notch: kept (gold), gained (green), lost (red) or empty */
function cellOf(i: number, base: number, value: number): string {
  if (i < Math.min(base, value)) {
    return "on";
  }
  if (i < value) {
    return "gain";
  }
  return i < base ? "loss" : "off";
}

/** A stat that changed: down or up, and its change's number (to play its tint again) */
export interface StatTrend {
  down: boolean;
  stamp: number;
}

/** The stats that went up or down from `before` to `now` (the others: as they were) */
export function statTrends(
  before: Record<string, number> | undefined,
  now: Record<string, number>,
  last: Record<string, StatTrend | undefined> = {}
): Record<string, StatTrend | undefined> {
  const result: Record<string, StatTrend | undefined> = {};
  for (const key of Object.keys(now)) {
    const was = before?.[key];
    result[key] =
      was === undefined || was === now[key]
        ? last[key]
        : { down: now[key] < was, stamp: (last[key]?.stamp ?? 0) + 1 };
  }
  return result;
}

/** The parts of a list that can be chosen (the locked ones skipped) */
function usable(parts: GaragePart[], locked: (p: GaragePart) => boolean) {
  return parts.filter((part) => !locked(part));
}

/**
 * The Roam Riders garage, one board: the pilots' grid, the kart on its podium (3D),
 * the cylinder class, the parts changed with ‹ ›, the effects, the stats and the pilot's
 * card. Used by the workshop page (first launch, the island's garage building) and by
 * the pause's Garage tab. The keys come from its host (onKey).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-garage-board",
  templateUrl: "./garage-board.component.html",
  styleUrls: ["./garage-board.component.scss"],
  imports: [
    IconComponent,
    KartShowroomComponent,
    TranslatePipe,
    StaggerDirective,
    VehicleShopComponent,
  ],
})
export class GarageBoardComponent {
  private readonly challenges = inject(ChallengeService);
  readonly state = inject(MenuStateService);
  private readonly i18n = inject(I18nService);
  private readonly showroom = viewChild(KartShowroomComponent);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** In the pause: a note that the changes apply on resuming */
  readonly inPause = input(false);
  /** Enter pressed on the board */
  readonly confirmed = output<void>();

  readonly drivers = inject(DriverService).drivers;
  readonly driver = this.state.driver;
  /** Un pilote à gagner (engine/race/pilot-locks.ts) : son ombre, et comment l'avoir */
  readonly isOpen = (driver: Driver) => pilotOpen(driver.id);
  readonly lockedPick = signal<string | null>(null);
  readonly lockHint = computed(() => {
    const hint = PILOT_LOCKS[this.lockedPick() ?? ""]?.hint;
    return hint ? (this.english() ? hint.en : hint.fr) : null;
  });
  /** The game in English: the catalogue's texts from catalog-en.ts */
  private readonly english = computed(() => this.i18n.language() === "en");
  /** The effects, their name and description in the game's language */
  private readonly shownEffects = computed<EffectInfo[]>(() =>
    this.english()
      ? EFFECTS.map((fx) => ({ ...fx, ...EFFECTS_EN[fx.id] }))
      : EFFECTS
  );
  get effects(): EffectInfo[] {
    return this.shownEffects();
  }
  /** The effects' colours: the garage's, then the cosmetics bought with the coins */
  readonly colors = computed(() => [
    ...EFFECT_COLORS,
    ...this.challenges.extraColors(),
  ]);
  readonly stats = STATS;
  readonly notches = Array.from({ length: STAT_LIMIT }, (_, i) => i);

  readonly row = signal<GarageRow>("pilot");
  readonly sub = signal<GarageSub>("pilot");
  readonly effectsOpen = signal(false);
  /** The vehicles' shop, in place of the parts (vehicle-shop.component.ts) */
  readonly shop = inject(VehicleShopService);
  private readonly shopView = viewChild(VehicleShopComponent);
  /** The vehicle looked at in the shop (its chosen one first), on the podium */
  readonly shopPick = linkedSignal<boolean, string>({
    source: this.shop.open,
    // (once, as it opens: a purchase does not move it)
    computation: () => untracked(() => this.shopStart()),
  });
  /** A window over the board (the effects, the shop): the keys are its own */
  readonly windowOpen = computed(() => this.effectsOpen() || this.shop.open());
  /** Enter opens this line's window (else: it confirms the garage) */
  readonly rowOpens = computed(
    () => this.row() === "custom" || this.row() === "shop"
  );
  readonly podiumLook = computed(() => {
    if (!this.shop.open()) {
      return this.state.kartLook();
    }
    // (an effects' colour: every effect lit with it, on the player's kart)
    const color = this.pickedColor()?.color.color;
    if (color) {
      const lit = { on: true, color };
      return this.state.lookWith({
        effects: { flame: lit, neon: lit, trail: lit },
      });
    }
    return this.state.lookWith({ vehicle: this.shopPick() });
  });
  private readonly pickedColor = computed(() =>
    this.shop.colors().find((one) => one.color.id === this.shopPick())
  );
  /** The podium shows a vehicle, or a colour, that is not the player's yet */
  readonly podiumLocked = computed(
    () =>
      this.shop.open() &&
      (this.shop
        .offers()
        .some((o) => o.part.id === this.shopPick() && o.state !== "owned") ||
        (!!this.pickedColor() && this.pickedColor()!.state !== "owned"))
  );
  readonly shopCoins = computed(() =>
    this.i18n.t("garage2.shop.balance", {
      n: this.shop.coins().toLocaleString(this.english() ? "en-GB" : "fr-FR"),
    })
  );

  constructor() {
    // (the pause resumed with the shop open: closed for the next time)
    inject(DestroyRef).onDestroy(() => this.shop.open.set(false));
    if (this.shop.open()) {
      this.row.set("shop");
      this.sub.set("vehicle");
    }
  }

  /** The shop's first line: the chosen vehicle's, else the first one for sale */
  private shopStart(): string {
    const offers = this.shop.offers();
    const chosen = this.state.vehicle().id;
    return (offers.find((o) => o.part.id === chosen) ?? offers[0]).part.id;
  }

  /** In the effects' window: the line under the keys (the last one: « Terminé ») */
  readonly fxIndex = signal(0);

  /**
   * The keys that do something now, for the line under the board: the pilots' grid,
   * the parts (↑ from the vehicle: the pilots), the effects' window
   */
  readonly hints = computed<GarageHint[]>(() => {
    const t = (key: string) => this.i18n.t(`garage.hint.${key}` as TextKey);
    const cross: PadGlyph[] = ["cross"];
    if (this.effectsOpen()) {
      return [
        { key: "↑ ↓", pad: cross, label: t("effect") },
        { key: "← →", pad: cross, label: t("color") },
        { key: "↵", pad: ["A"], label: t("toggle") },
        { key: "Échap", pad: ["B"], label: t("close") },
      ];
    }
    if (this.shop.open()) {
      return this.shopHints(cross);
    }
    return [
      ...this.rowHints(this.row(), t, cross),
      { key: "Q E", pad: [], label: t("turn") },
      { key: "C", pad: ["Y"], label: t("random") },
    ];
  });

  /** The shop's keys: its question's, else its lines' */
  private shopHints(cross: PadGlyph[]): GarageHint[] {
    const t = (key: string) => this.i18n.t(`garage2.shop.${key}` as TextKey);
    if (this.shopView()?.asking()) {
      return [
        { key: "↵", pad: ["A"], label: t("hint.confirm") },
        { key: "Échap", pad: ["B"], label: t("cancel") },
      ];
    }
    const color = this.pickedColor();
    const state =
      color?.state ??
      this.shop.offers().find((o) => o.part.id === this.shopPick())?.state;
    const enter =
      state === "owned" && !color ? "take" : state === "buy" ? "buy" : null;
    return [
      { key: "↑ ↓", pad: cross, label: t("hint.pick") },
      ...(enter
        ? [{ key: "↵", pad: ["A"], label: t(enter) } satisfies GarageHint]
        : []),
      { key: "Échap", pad: ["B"], label: t("close") },
    ];
  }

  /** The arrows' help: the pilots' grid, else the vehicle's lines */
  private rowHints(
    row: GarageRow,
    t: (key: string) => string,
    cross: PadGlyph[]
  ): GarageHint[] {
    if (row === "pilot") {
      return [
        { key: "← → ↑ ↓", pad: cross, label: t("pilot") },
        { key: "↵", pad: ["A"], label: t("vehicle") },
      ];
    }
    return [
      { key: "↑ ↓", pad: cross, label: t("rows") },
      row === "custom" || row === "shop"
        ? {
            key: "↵",
            pad: ["A"],
            label:
              row === "shop" ? this.i18n.t("garage2.shop.open") : t("effects"),
          }
        : { key: "← →", pad: cross, label: t("change") },
      { key: "Échap", pad: ["B"], label: t("back") },
    ];
  }

  readonly portrait = (driver: Driver) => portraitUrl(driver.id);
  readonly bio = computed(() => {
    const id = this.driver().id;
    const bio = PILOT_BIOS[id];
    const gabarit = pilotLook(id).gabarit;
    return {
      nickname:
        (this.english() ? NICKNAMES_EN[id] : null) ?? bio?.nickname ?? "",
      role: bio ? (this.i18n.language() === "en" ? bio.roleEn : bio.role) : "",
      gabarit: this.i18n.t(`garage.gabarit.${gabarit}` as TextKey),
      talent: (this.english() ? TALENTS_EN[id] : null) ?? TALENTS[id] ?? null,
    };
  });

  private readonly carnet = inject(CarnetService);
  /** Les autocollants gagnés : les animaux rares rencontrés, l'emblème d'abord */
  readonly stickers = computed(() => {
    const seen = this.carnet.species();
    return [
      {
        id: null as string | null,
        name: this.i18n.t("garage.sticker.none"),
        url: `assets/img/emblems/${this.driver().id}.png`,
      },
      ...STICKERS.filter((id) => seen[id]).map((id) => ({
        id: id as string | null,
        name: CARNET_RARE_SPECIES.find((s) => s.id === id)?.name ?? id,
        url: stickerUrl(id),
      })),
    ];
  });
  /** La livrée légendaire : gagnée quand tous les animaux rares sont rencontrés */
  readonly raresSeen = computed(
    () => CARNET_RARE_SPECIES.filter((s) => this.carnet.species()[s.id]).length
  );
  readonly raresTotal = CARNET_RARE_SPECIES.length;
  readonly legendWon = computed(() => this.raresSeen() >= this.raresTotal);
  readonly legend = computed(
    () => this.legendWon() && !!this.state.loadout().legend
  );
  readonly sticker = computed(() => this.state.loadout().sticker ?? null);

  /** The effects' line: how many are on */
  readonly effectsText = computed(() => {
    const on = EFFECTS.filter((e) => this.state.effects()[e.id].on).length;
    if (on === 0) {
      return this.i18n.t("garage.effectsNone");
    }
    return on === 1
      ? this.i18n.t("garage.effectsOne")
      : this.i18n.t("garage.effectsOn", { n: on });
  });

  readonly parts = computed<PartRow[]>(() => {
    const line = (
      row: PartRow["row"],
      label: TextKey,
      list: GaragePart[],
      current: GaragePart
    ): PartRow => {
      const index = list.findIndex((part) => part.id === current.id);
      return {
        row,
        label,
        icon: current.icon,
        name:
          (this.english() ? PARTS_EN[current.id]?.name : null) ?? current.name,
        position: `${index + 1}/${list.length}`,
      };
    };
    const cc = Math.max(
      0,
      DIFFICULTIES.findIndex((d) => d.id === this.state.difficultyId())
    );
    const ccName =
      (this.english() ? DIFFICULTY_NAMES_EN[DIFFICULTIES[cc].id] : null) ??
      DIFFICULTIES[cc].name;
    return [
      line("vehicle", "garage.vehicle", VEHICLES, this.state.vehicle()),
      line("tyres", "garage.tyres", TYRES, this.state.tyres()),
      line(
        "gadget",
        "garage.gadget",
        this.state.gadgets(),
        this.state.gadget()
      ),
      // (the cylinder class: the island's races, with the parts)
      {
        row: "cc",
        label: "garage.ccRow",
        icon: "gauge",
        name: `${DIFFICULTIES[cc].label} · ${ccName}`,
        position: `${cc + 1}/${DIFFICULTIES.length}`,
      },
    ];
  });

  /** Each stat: the driver's, the parts' change (gold, green gain, red loss) */
  readonly statLines = computed(() => {
    const stats = this.driver().stats as unknown as Record<string, number>;
    const deltas = this.state.deltas() as Record<string, number | undefined>;
    return STATS.map(({ key }) => {
      const base = Math.min(STAT_LIMIT, stats[key] ?? 0);
      const delta = deltas[key] ?? 0;
      const value = Math.max(1, Math.min(STAT_LIMIT, base + delta));
      return {
        key,
        label: `stat.${key}` as TextKey,
        value,
        delta: value - base,
        cells: this.notches.map((i) => cellOf(i, base, value)),
      };
    });
  });

  /** Each stat that just went up or down (a pilot, a part, an accessory changed) */
  readonly statTrend = linkedSignal<
    Record<string, number>,
    Record<string, StatTrend | undefined>
  >({
    source: () =>
      Object.fromEntries(this.statLines().map((l) => [l.key, l.value])),
    computation: (now, previous) =>
      statTrends(previous?.source, now, previous?.value),
  });

  selectDriver(driver: Driver) {
    this.pickDriver(driver);
    this.row.set("pilot");
  }

  /** Pris, ou (à gagner) ce qu'il faut pour l'avoir */
  private pickDriver(driver: Driver) {
    const open = pilotOpen(driver.id);
    this.lockedPick.set(open ? null : driver.id);
    if (open) {
      this.state.selectDriver(driver);
    }
  }

  setDifficulty(id: string) {
    this.state.difficultyId.set(id);
  }

  /** The next (1) or previous (-1) choice on a line */
  step(row: GarageRow, direction: 1 | -1) {
    this.row.set(row);
    switch (row) {
      case "pilot": {
        const drivers = openPilots(this.drivers());
        const index = drivers.findIndex((d) => d.id === this.driver().id);
        this.lockedPick.set(null);
        this.state.selectDriver(
          drivers[(index + direction + drivers.length) % drivers.length]
        );
        break;
      }
      case "vehicle":
        this.stepPart(VEHICLES, this.state.vehicle(), direction, (id) =>
          this.state.setLoadout({ vehicle: id })
        );
        break;
      case "tyres":
        this.stepPart(TYRES, this.state.tyres(), direction, (id) =>
          this.state.setLoadout({ tyres: id })
        );
        break;
      case "gadget":
        this.stepPart(
          this.state.gadgets(),
          this.state.gadget(),
          direction,
          (id) => this.state.setLoadout({ gadget: id })
        );
        break;
      case "cc": {
        const index = DIFFICULTIES.findIndex(
          (d) => d.id === this.state.difficultyId()
        );
        const next =
          (index + direction + DIFFICULTIES.length) % DIFFICULTIES.length;
        this.setDifficulty(DIFFICULTIES[next].id);
        break;
      }
      case "custom":
        this.openEffects();
        break;
      case "shop":
        this.openShop();
        break;
    }
  }

  /** The pilot chosen: on to the vehicle (its first line) */
  toVehicle() {
    this.row.set("vehicle");
    this.sub.set("vehicle");
  }

  /** Back to the pilot (Escape on the vehicle) */
  toPilot() {
    this.row.set("pilot");
    this.sub.set("pilot");
  }

  openEffects() {
    this.row.set("custom");
    this.fxIndex.set(0);
    this.effectsOpen.set(true);
  }

  openShop() {
    this.row.set("shop");
    this.sub.set("vehicle");
    this.shop.open.set(true);
  }

  /** The pilots' grid's columns (as laid out: 5 on a wide screen) */
  private gridColumns() {
    const grid = this.host.nativeElement.querySelector(".grid");
    const template = grid ? getComputedStyle(grid).gridTemplateColumns : "";
    // (laid out: one width a column; not yet: « repeat(5, 1fr) »)
    const repeat = /repeat\((\d+)/.exec(template);
    const columns = repeat
      ? Number(repeat[1])
      : template.split(" ").filter(Boolean).length;
    return Math.max(1, columns || 5);
  }

  /** ↑ ↓ in the pilots' grid: a row up or down (Enter: on to the vehicle) */
  private pilotRow(direction: 1 | -1) {
    const drivers = this.drivers();
    const index = drivers.findIndex((d) => d.id === this.driver().id);
    const columns = this.gridColumns();
    // (la dernière ligne, moins longue : sa dernière case)
    const below =
      Math.floor(index / columns) < Math.floor((drivers.length - 1) / columns);
    const next =
      direction > 0 && below
        ? Math.min(index + columns, drivers.length - 1)
        : index + direction * columns;
    if (next >= 0 && next < drivers.length) {
      this.pickDriver(drivers[next]);
    }
  }

  /** The effects' window's keys: ↑ ↓ a line, ← → its colour, Enter on / off */
  private effectsKey(event: KeyboardEvent): boolean {
    // (les effets, l'autocollant, la livrée légendaire, « Terminé »)
    const last = EFFECTS.length + 2;
    const index = this.fxIndex();
    const fx = EFFECTS[index];
    switch (event.key) {
      case "ArrowUp":
        this.fxIndex.set(Math.max(0, index - 1));
        return true;
      case "ArrowDown":
        this.fxIndex.set(Math.min(last, index + 1));
        return true;
      case "ArrowLeft":
      case "ArrowRight": {
        const step = event.key === "ArrowLeft" ? -1 : 1;
        if (index === EFFECTS.length) {
          const list = this.stickers();
          const now = list.findIndex((s) => s.id === this.sticker());
          this.stick(list[(now + step + list.length) % list.length].id);
          return true;
        }
        if (index === EFFECTS.length + 1) {
          this.toggleLegend();
          return true;
        }
        if (!fx) {
          return true;
        }
        const colors = this.colors();
        const at = colors.indexOf(this.state.effects()[fx.id].color);
        this.colorEffect(
          fx.id,
          colors[(at + step + colors.length) % colors.length]
        );
        return true;
      }
      case "Enter":
      case " ":
        if (fx) {
          this.toggleEffect(fx.id);
        } else if (index === EFFECTS.length + 1) {
          this.toggleLegend();
        } else if (index === last) {
          this.effectsOpen.set(false);
        }
        return true;
      case "Escape":
        this.effectsOpen.set(false);
        return true;
    }
    return false;
  }

  toggleEffect(id: EffectId) {
    this.state.setEffect(id, { on: !this.state.effects()[id].on });
  }

  /** Un autocollant posé (null : l'emblème du pilote) */
  stick(id: string | null) {
    this.state.setLoadout({ sticker: id ?? undefined });
  }

  toggleLegend() {
    if (this.legendWon()) {
      this.state.setLoadout({ legend: !this.legend() || undefined });
    }
  }

  colorEffect(id: EffectId, color: string) {
    this.state.setEffect(id, { on: true, color });
  }

  /** A random pilot and random parts */
  random() {
    const pick = <T>(list: T[]) =>
      list[Math.floor(Math.random() * list.length)];
    const locked = (part: GaragePart) => this.state.isLocked(part);
    this.state.selectDriver(pick(openPilots(this.drivers())));
    this.state.setLoadout({
      vehicle: pick(usable(VEHICLES, locked)).id,
      tyres: pick(usable(TYRES, locked)).id,
      gadget: pick(usable(this.state.gadgets(), locked)).id,
    });
  }

  /** The keyboard (and a pad, through its keys): true when the key was used */
  onKey(event: KeyboardEvent): boolean {
    if (this.effectsOpen()) {
      return this.effectsKey(event);
    }
    if (this.shop.open()) {
      return this.shopView()?.onKey(event) ?? true;
    }
    const index = GARAGE_ROWS.indexOf(this.row());
    switch (event.key) {
      case "ArrowUp":
        if (this.row() === "pilot") {
          this.pilotRow(-1);
        } else {
          // (the vehicle's first line the top: Escape goes back to the pilot)
          this.row.set(GARAGE_ROWS[Math.max(1, index - 1)]);
        }
        return true;
      case "ArrowDown":
        if (this.row() === "pilot") {
          this.pilotRow(1);
        } else {
          this.row.set(
            GARAGE_ROWS[Math.min(GARAGE_ROWS.length - 1, index + 1)]
          );
        }
        return true;
      case "ArrowLeft":
        this.step(this.row(), -1);
        return true;
      case "ArrowRight":
        this.step(this.row(), 1);
        return true;
      case "Enter":
        if (this.row() === "pilot") {
          this.toVehicle();
        } else if (this.row() === "custom") {
          this.openEffects();
        } else if (this.row() === "shop") {
          this.openShop();
        } else {
          this.confirmed.emit();
        }
        return true;
      case "Escape":
        if (this.row() === "pilot") {
          // (the host's: the pause resumes)
          return false;
        }
        this.toPilot();
        return true;
      case "q":
      case "Q":
        this.showroom()?.turn(-1);
        return true;
      case "e":
      case "E":
        this.showroom()?.turn(1);
        return true;
      case "c":
      case "C":
      case "r":
      case "R":
        this.random();
        return true;
    }
    return false;
  }

  private stepPart(
    list: GaragePart[],
    current: GaragePart,
    direction: 1 | -1,
    set: (id: string) => void
  ) {
    const choices = usable(list, (part) => this.state.isLocked(part));
    if (choices.length === 0) {
      return;
    }
    const index = choices.findIndex((part) => part.id === current.id);
    const next =
      choices[
        (Math.max(0, index) + direction + choices.length) % choices.length
      ];
    set(next.id);
  }
}
