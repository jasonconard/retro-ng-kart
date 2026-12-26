import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  output,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import { ABILITIES } from "../../../engine/hub/progression/abilities";
import { bossChallenges, BOSSES } from "../../../engine/hub/boss/boss-catalog";
import { BossService } from "../../../engine/hub/boss/boss.service";
import {
  arenaEntry,
  islandBossArenas,
} from "../../../engine/hub/boss/kraken-cove";
import {
  CARNET_BIOMES,
  CARNET_PLACES,
  CARNET_REGIONS,
  CarnetRegionId,
} from "../../../engine/hub/carnet/carnet-catalog";
import {
  CarnetService,
  placeThumb,
} from "../../../engine/hub/carnet/carnet.service";
import { PLACE_HINTS } from "../../../engine/hub/carnet/place-hints";
import { zoneSpecies } from "../../../engine/hub/carnet/species-zones";
import {
  Challenge,
  formatTime,
} from "../../../engine/hub/challenges/challenge-catalog";
import { ChallengeService } from "../../../engine/hub/challenges/challenge.service";
import { HubService } from "../../../engine/hub/hub.service";
import { PreludeService } from "../../../engine/hub/prelude/prelude.service";
import { ProgressionService } from "../../../engine/hub/progression/progression.service";
import {
  ZONE_COVERS,
  ZoneId,
  ZoneState,
  islandState,
  zoneChallenges,
  zoneState,
} from "../../../engine/hub/progression/zone-progress";
import { TreasureService } from "../../../engine/hub/treasures/treasure.service";
import { clueOf, treasureOf } from "../../../engine/hub/treasures/treasures";
import { GamepadService, PAD } from "../../../engine/services/gamepad.service";
import { IconComponent } from "../../../menu/ui/icon.component";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../../shared/i18n/i18n.service";
import { StaggerDirective } from "../../../shared/motion/stagger.directive";
import { distanceText } from "../../../shared/speedometer/speedometer";
import {
  CarnetEntry,
  placeEntries,
  speciesEntries,
} from "../hub-carnet/carnet-entries";
import {
  CarnetMapTarget,
  CarnetPageComponent,
} from "../hub-carnet/carnet-page.component";
import { CarnetPictoComponent } from "../hub-carnet/carnet-picto.component";
import { CarnetRareDrawingComponent } from "../hub-carnet/carnet-rare-drawing.component";
import { QuestService } from "../../../engine/hub/quests/quest.service";
import { QUESTS } from "../../../engine/hub/quests/quest-table";
import { ChallengeTexts } from "./challenge-texts";
import { ProgressionSheetComponent } from "./progression-sheet.component";

/** What the tab shows (the pause's keys at the bottom follow it) */
export type ProgressionView = "zones" | "zone" | "sheet" | "page";

type BossState = "asleep" | "awake" | "beaten";

interface ZoneCard {
  id: ZoneId;
  name: string;
  image: string;
  state: ZoneState;
  boss: BossState | null;
  /** The kart is there */
  here: boolean;
  /** Not yet: the prelude first */
  locked: boolean;
  /** Something found there, not looked at yet */
  fresh: boolean;
  /** In place of the counters (the prelude, the school) */
  line: string;
}

const BOSS_ICONS: Record<BossState, string> = {
  asleep: "lock",
  awake: "swords",
  beaten: "circle-check",
};

/** The ones found first, the « ??? » after them */
const foundFirst = (a: CarnetEntry, b: CarnetEntry) => +b.found - +a.found;

/** The arrows' directions on screen */
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * The pause's Progression tab (design/roam-riders.pen, « 15 · Progression »), in place
 * of the challenges' list and the notebook: a card per zone (its picture, its name, how
 * much of it is done), then a zone's page, all of it in one scroll: its boss, its
 * challenges, its places, its animals. What is not found yet: « ??? » and a hint. A
 * challenge opens in a panel, a place or an animal on its notebook page.
 *
 * Its keys come from the pause (onKey): the arrows move, Enter opens, Escape goes back,
 * F (the pad's X) shows the zone on the map; on a challenge, C (Y) follows it.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hub-progression",
  templateUrl: "./hub-progression.component.html",
  styleUrls: ["./hub-progression.component.scss"],
  imports: [
    IconComponent,
    TranslatePipe,
    StaggerDirective,
    CarnetPageComponent,
    CarnetPictoComponent,
    CarnetRareDrawingComponent,
    ProgressionSheetComponent,
  ],
  host: { "[style.--minimap]": "minimap" },
})
export class HubProgressionComponent {
  private readonly carnet = inject(CarnetService);
  private readonly treasures = inject(TreasureService);
  readonly challenges = inject(ChallengeService);
  private readonly bosses = inject(BossService);
  readonly progression = inject(ProgressionService);
  private readonly hub = inject(HubService);
  private readonly i18n = inject(I18nService);
  private readonly questing = inject(QuestService);
  private readonly pad = inject(GamepadService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly texts = inject(ChallengeTexts);
  readonly preludeLocked = inject(PreludeService).active;
  /** (the notebook pages' small map) */
  readonly minimap = `url("${this.hub.islandAsset("minimap.png")}")`;

  /** Back to the game (Escape on the zones) */
  readonly closed = output<void>();
  /** The kart taken somewhere: the pause closes */
  readonly travelled = output<void>();
  readonly showOnMap = output<CarnetMapTarget>();

  readonly zone = this.carnet.zone;
  readonly openId = this.carnet.openId;
  readonly challenge = signal<Challenge | null>(null);
  readonly rare = signal<CarnetEntry | null>(null);
  readonly busy = signal(false);
  readonly turn = signal<1 | -1>(1);
  readonly bossIcons = BOSS_ICONS;
  readonly dots = [1, 2, 3];

  private readonly page = viewChild(CarnetPageComponent);
  private readonly sheet = viewChild(ProgressionSheetComponent);

  readonly view = computed<ProgressionView>(() =>
    this.open()
      ? "page"
      : this.challenge() || this.rare()
        ? "sheet"
        : this.zone()
          ? "zone"
          : "zones"
  );

  // ---- What is done ----

  private readonly save = computed(() => ({
    medals: this.challenges.medals(),
    places: this.carnet.places(),
    species: this.carnet.species(),
    beaten: this.bosses.beaten(),
  }));
  private readonly states = computed(() => {
    const save = this.save();
    return new Map<ZoneId, ZoneState>(
      [...CARNET_REGIONS.map((r) => r.id), "prelude" as const, "ecole" as const]
        // (the prelude over: done, its lessons' medals left or not)
        .map((id) => {
          const state = zoneState(id, save);
          return [
            id,
            id === "prelude" && !this.preludeLocked()
              ? { ...state, percent: 100 }
              : state,
          ];
        })
    );
  });
  /** The zone the kart is in: its nearest place's */
  readonly here = computed<ZoneId>(() => {
    if (this.preludeLocked()) {
      return "prelude";
    }
    const at = this.hub.position();
    let best: ZoneId = CARNET_REGIONS[0].id;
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
  });

  /** The zones' order: the kart's first, the catalog's, the prelude and the school */
  readonly order = computed<ZoneId[]>(() => {
    const here = this.here();
    const all: ZoneId[] = [
      ...CARNET_REGIONS.map((r) => r.id),
      "prelude",
      "ecole",
    ];
    return [here, ...all.filter((id) => id !== here)];
  });

  readonly cards = computed<ZoneCard[]>(() =>
    this.order().map((id) => {
      const state = this.states().get(id)!;
      return {
        id,
        name: this.zoneName(id),
        image: this.cover(id),
        state,
        boss: this.bossState(id),
        here: id === this.here(),
        locked: this.preludeLocked() && id !== "prelude",
        fresh: this.freshIn(id),
        line: this.line(id, state),
      };
    })
  );

  /** The whole island: its zones and the school, medals won */
  readonly total = computed(() =>
    islandState(
      [...this.states()]
        .filter(([id]) => id !== "prelude")
        .map(([, state]) => state)
    )
  );

  /** The next tier of seals, the balance to exchange (the seals' tooltip) */
  readonly sealsLine = computed(() => {
    const next = this.progression.next();
    const tier = next
      ? this.i18n.t("ch.sealsNext", {
          name: this.english() ? next.nameEn : next.name,
          n: next.seals,
        })
      : this.i18n.t("ch.sealsAll");
    return `${tier} · ${this.i18n.t("ch.sealsToSpend", {
      n: this.progression.balance(),
    })}`;
  });

  private english(): boolean {
    return this.i18n.language() === "en";
  }

  number(n: number): string {
    return n.toLocaleString(this.english() ? "en-GB" : "fr-FR");
  }

  zoneName(id: ZoneId): string {
    return id === "prelude"
      ? this.i18n.t("prog.prelude")
      : id === "ecole"
        ? this.i18n.t("ch.school")
        : (CARNET_REGIONS.find((r) => r.id === id)?.name ?? "");
  }

  private cover(id: ZoneId): string {
    return id === "prelude"
      ? "assets/img/boss/gardien.png"
      : id === "ecole"
        ? "assets/img/boss/prelude-range.png"
        : placeThumb(ZONE_COVERS[id]);
  }

  private bossState(id: ZoneId): BossState | null {
    const boss = BOSSES.find((one) => one.zone === id);
    if (!boss) {
      return null;
    }
    return this.bosses.beaten().includes(boss.id)
      ? "beaten"
      : this.bosses.unlocked().includes(boss.id)
        ? "awake"
        : "asleep";
  }

  private freshIn(id: ZoneId): boolean {
    const places = this.carnet.places();
    const species = this.carnet.species();
    return (
      id !== "prelude" &&
      id !== "ecole" &&
      (CARNET_PLACES.some(
        (place) => place.region === id && places[place.id]?.fresh
      ) ||
        zoneSpecies(id).some((kind) => species[kind.id]?.fresh))
    );
  }

  private line(id: ZoneId, state: ZoneState): string {
    if (this.preludeLocked()) {
      return id === "prelude"
        ? this.i18n.t("prog.lessons", { ...state.challenges })
        : this.i18n.t("ch.afterPrelude");
    }
    return id === "prelude"
      ? this.i18n.t("prog.preludeDone")
      : id === "ecole"
        ? this.i18n.t("prog.permits", { ...state.challenges })
        : "";
  }

  // ---- The zone open ----

  readonly state = computed(() => {
    const zone = this.zone();
    return zone ? this.states().get(zone)! : null;
  });
  readonly region = computed<CarnetRegionId | null>(() => {
    const zone = this.zone();
    return zone && zone !== "prelude" && zone !== "ecole" ? zone : null;
  });
  /** Les petites quêtes de la zone (engine/hub/quests/) ; null : elle n'en a pas */
  readonly quests = computed(() => {
    const rows = QUESTS.filter((quest) => quest.zone === this.region()).map(
      (quest) => {
        const done = this.questing.done().includes(quest.id);
        const active = this.questing.active()?.id === quest.id;
        return {
          id: quest.id,
          done,
          name: this.questing.say(quest.name),
          state: done
            ? this.i18n.t("quest.list.done")
            : active
              ? this.i18n.t("quest.list.active")
              : this.i18n.t("quest.list.waits", {
                  name: this.questing.npcName(quest.giver),
                }),
        };
      }
    );
    return rows.length > 0
      ? { rows, done: rows.filter((row) => row.done).length }
      : null;
  });

  /** Le trésor légendaire de la zone : son nom une fois trouvé, sinon son indice */
  readonly treasure = computed(() => {
    const one = treasureOf(this.region() ?? "");
    const english = this.english();
    return one
      ? {
          found: this.treasures.has(one.id),
          name: english ? one.nameEn : one.name,
          clue: clueOf(one, english),
        }
      : null;
  });
  readonly list = computed(() => {
    const zone = this.zone();
    return zone ? zoneChallenges(zone) : [];
  });
  readonly places = computed(() => {
    const region = this.region();
    return region
      ? placeEntries(this.carnetSave())
          .filter((entry) => entry.region === region)
          .sort(foundFirst)
      : [];
  });
  readonly fauna = computed(() => {
    const region = this.region();
    if (!region) {
      return [];
    }
    const kinds = zoneSpecies(region);
    return speciesEntries(
      this.carnetSave(),
      Date.now(),
      this.carnet.hintsRead(),
      this.i18n.language()
    )
      .filter((entry) => kinds.includes(entry.species!))
      .sort((a, b) => +!!a.rare - +!!b.rare || foundFirst(a, b));
  });
  private readonly carnetSave = computed(() => ({
    places: this.carnet.places(),
    species: this.carnet.species(),
  }));
  /** « Le dernier : Skjaldvik » */
  readonly lastPlace = computed(() => {
    const found = this.places().filter((entry) => entry.found);
    return [...found].sort((a, b) => b.at - a.at)[0]?.name ?? "";
  });

  /** The zone's boss, as its state lets it be told */
  readonly boss = computed(() => {
    const zone = this.zone();
    const state = zone ? this.bossState(zone) : null;
    const boss = BOSSES.find((one) => one.zone === zone);
    if (!boss || !state) {
      return null;
    }
    const ability = ABILITIES.find((one) => one.id === boss.ability);
    const { done, total } = this.bosses.progress()[boss.id];
    const best = this.bosses.best()[boss.id];
    const arena = this.arena(boss.id);
    const at = this.hub.position();
    return {
      id: boss.id,
      state,
      name: state === "asleep" ? "???" : boss.name,
      image: `assets/img/boss/${boss.id}.png`,
      // (from the page, not from the style sheet)
      photo: `/${placeThumb(ZONE_COVERS[boss.zone])}`,
      text:
        state === "asleep"
          ? this.i18n.t("prog.boss.wake", {
              done,
              total,
              kinds: [
                ...new Set(
                  bossChallenges(boss.zone).map((c) =>
                    this.i18n
                      .t(`ch.kind.${c.kind}` as TextKey)
                      .toLocaleLowerCase()
                  )
                ),
              ].join(", "),
            })
          : boss.tagline,
      reward:
        (this.english() ? ability?.nameEn : ability?.name) ??
        boss.accessory?.name ??
        this.i18n.t("ch.coins", { n: boss.coins }),
      best:
        state === "beaten" && best !== undefined ? formatTime(best / 1000) : "",
      distance:
        arena && at
          ? distanceText(Math.hypot(at.x - arena.x, at.y - arena.y))
          : "",
      arena,
    };
  });

  /** The zone's relay: open (fast travel), or how far its opening is */
  readonly relay = computed(() => {
    const region = this.region();
    if (!region || this.preludeLocked() || !this.progression.relayOf(region)) {
      return null;
    }
    const mine = bossChallenges(region);
    const medals = this.challenges.medals();
    const done = mine.filter((c) => medals[c.id] > 0).length;
    const open = this.progression.openRelays().has(region);
    return {
      open,
      label: open
        ? this.i18n.t("prog.relay")
        : `${this.i18n.t("prog.relay")} ${done}/${mine.length}`,
      title: `${this.i18n.t("ch.relay")} · ${
        open
          ? this.i18n.t("ch.relayOpen")
          : this.i18n.t("ch.relayClosed", { done, total: mine.length })
      }`,
    };
  });

  /** An animal's line under its name (its home while not seen; a rare one's) */
  animalNote(entry: CarnetEntry): string {
    if (entry.rare) {
      return entry.found
        ? `✦ ${this.i18n.t("prog.rareShort")}`
        : `✦ ${
            entry.rare.hintRead
              ? (entry.rare.conditions[0]?.label ?? "")
              : this.i18n.t("prog.stele")
          }`;
    }
    return entry.found
      ? entry.curiosity
        ? this.i18n.t("island.carnet.curiosity")
        : ""
      : entry.where;
  }

  placeHint(entry: CarnetEntry): string {
    return PLACE_HINTS[entry.id] ?? CARNET_BIOMES[entry.biome ?? ""] ?? "";
  }

  // ---- The notebook's pages ----

  readonly open = computed(() => {
    const id = this.openId();
    return id
      ? ([...this.places(), ...this.fauna()].find((e) => e.id === id) ?? null)
      : null;
  });
  readonly siblings = computed(() => {
    const kind = this.open()?.kind;
    return (kind === "place" ? this.places() : this.fauna()).filter(
      (entry) => entry.found
    );
  });

  // ---- Actions ----

  constructor() {
    // (the zone kept from last time may be shut now, the save erased: its card instead)
    if (this.preludeLocked() && this.zone() !== "prelude") {
      this.zone.set(null);
      this.openId.set(null);
    }
    const presses = this.pad.pressed$.subscribe(({ button, driving }) => {
      if (button === PAD.X && !driving) {
        this.zoneOnMap();
      }
    });
    inject(DestroyRef).onDestroy(() => presses.unsubscribe());
    // Each screen: the focus on what was left there, else on its first card
    effect(() => {
      this.view();
      this.zone();
      const id = this.openId();
      untracked(() =>
        afterNextRender(() => this.focusFirst(!!id), {
          injector: this.injector,
        })
      );
    });
  }

  /** The card the focus goes back to */
  private focusId: string | null = null;

  openZone(id: ZoneId) {
    if (this.preludeLocked() && id !== "prelude") {
      return;
    }
    this.focusId = null;
    this.challenge.set(null);
    this.rare.set(null);
    this.openId.set(null);
    this.zone.set(id);
  }

  backToZones() {
    this.focusId = this.zone();
    this.zone.set(null);
  }

  /** The zone before / after, in the cards' order (none shut) */
  stepZone(delta: 1 | -1) {
    const ids = this.cards()
      .filter((card) => !card.locked)
      .map((card) => card.id);
    const at = ids.indexOf(this.zone()!);
    this.openZone(ids[(at + delta + ids.length) % ids.length]);
  }

  openChallenge(challenge: Challenge) {
    this.focusId = challenge.id;
    this.challenge.set(challenge);
  }

  /** A place or an animal: its page; a rare one not met yet: what its stele says */
  openEntry(entry: CarnetEntry) {
    this.focusId = entry.id;
    if (entry.found) {
      this.openId.set(entry.id);
      this.carnet.markSeen(entry.id);
    } else if (entry.rare) {
      this.rare.set(entry);
    }
  }

  closeSheet() {
    this.challenge.set(null);
    this.rare.set(null);
  }

  /** Another notebook page: it slides in from the side of its place in the list */
  goTo(id: string, turn?: 1 | -1) {
    const ids = this.siblings().map((entry) => entry.id);
    this.turn.set(
      turn ?? (ids.indexOf(id) < ids.indexOf(this.openId() ?? "") ? -1 : 1)
    );
    this.focusId = id;
    this.openId.set(id);
    this.carnet.markSeen(id);
  }

  step(delta: number) {
    const list = this.siblings();
    if (list.length > 0) {
      const at = list.findIndex((entry) => entry.id === this.openId());
      const next = list[(at + delta + list.length) % list.length];
      this.goTo(next.id, delta < 0 ? -1 : 1);
    }
  }

  private arena(id: string): { x: number; y: number } | null {
    const arena = islandBossArenas(this.hub.islandInfo()).find(
      (one) => one.id === id
    );
    return arena ? arenaEntry(arena) : null;
  }

  /** The kart taken to the boss's arena (its nearest shore when it is at sea) */
  async goToBoss() {
    const arena = this.boss()?.arena;
    if (!arena || this.busy() || this.hub.racing()) {
      return;
    }
    this.busy.set(true);
    let there = await this.hub.teleport(arena.x, arena.y);
    if (!there) {
      const near = await this.hub.nearestLand(arena.x, arena.y);
      there = near ? await this.hub.teleport(near.x, near.y) : null;
    }
    this.busy.set(false);
    if (there) {
      this.travelled.emit();
    }
  }

  async goToRelay() {
    const region = this.region();
    if (!region || !this.relay()?.open || this.busy()) {
      return;
    }
    this.busy.set(true);
    const there = await this.progression.travelRelay(region);
    this.busy.set(false);
    if (there) {
      this.travelled.emit();
    }
  }

  /** « Voir sur la carte »: the zone open, or the card the focus is on */
  zoneOnMap() {
    const view = this.view();
    const id =
      view === "zones"
        ? (document.activeElement as HTMLElement | null)?.dataset["card"]
        : view === "zone"
          ? this.zone()
          : null;
    const cover = CARNET_PLACES.find(
      (place) => place.id === ZONE_COVERS[id as CarnetRegionId]
    );
    if (id && cover && !this.preludeLocked()) {
      const { x, y } = cover.points[0];
      this.showOnMap.emit({ x, y, name: this.zoneName(id as ZoneId) });
    }
  }

  // ---- The keys ----

  /** A key (from the pause while the tab is shown) */
  onKey(event: KeyboardEvent) {
    const view = this.view();
    switch (event.key) {
      case "Escape":
        event.preventDefault();
        this.back();
        return;
      case "Enter":
        // (a page with nothing focused: « Voir sur la carte »)
        if (view === "page" && !this.focusedButton()) {
          event.preventDefault();
          this.page()?.map();
        }
        return;
      case "v":
      case "V":
        if (view === "page" && !event.repeat) {
          event.preventDefault();
          void this.page()?.travel();
        }
        return;
      case "c":
      case "C":
        if (view === "sheet" && !event.repeat) {
          this.sheet()?.follow();
        }
        return;
      case "f":
      case "F":
        if (!event.repeat) {
          this.zoneOnMap();
        }
        return;
      case "ArrowLeft":
      case "ArrowRight":
        event.preventDefault();
        if (view === "page") {
          this.step(event.key === "ArrowRight" ? 1 : -1);
        } else {
          this.moveFocus(event.key);
        }
        return;
      case "ArrowUp":
      case "ArrowDown":
        event.preventDefault();
        this.moveFocus(event.key);
        return;
    }
  }

  back() {
    switch (this.view()) {
      case "page":
        this.openId.set(null);
        return;
      case "sheet":
        this.closeSheet();
        return;
      case "zone":
        this.backToZones();
        return;
      default:
        this.closed.emit();
    }
  }

  private focusedButton(): boolean {
    const focused = document.activeElement;
    return (
      focused instanceof HTMLButtonElement &&
      this.host.nativeElement.contains(focused)
    );
  }

  private focusFirst(page: boolean) {
    const root = this.host.nativeElement;
    const view = this.view();
    // (the sheet takes the focus itself)
    if (view === "sheet") {
      return;
    }
    const card = this.focusId
      ? root.querySelector<HTMLElement>(`[data-card="${this.focusId}"]`)
      : null;
    if (page) {
      root.querySelector<HTMLElement>("[data-first]")?.focus();
    } else if (card) {
      card.focus();
      card.scrollIntoView?.({ block: "nearest" });
    } else {
      root.querySelector(".scroll")?.scrollTo?.({ top: 0 });
      root
        .querySelector<HTMLElement>(".scroll [data-nav]:not(:disabled)")
        ?.focus({ preventScroll: true });
    }
  }

  /** The arrows: the focus to the nearest target that way (any layout) */
  private moveFocus(key: string) {
    // (the panel open: its buttons only)
    const root =
      this.host.nativeElement.querySelector("app-progression-sheet") ??
      this.host.nativeElement;
    const targets = [
      ...root.querySelectorAll<HTMLElement>("[data-nav]:not(:disabled)"),
    ].filter((el) => el.offsetWidth > 0);
    const current = document.activeElement as HTMLElement | null;
    if (!current || !targets.includes(current)) {
      targets[0]?.focus();
      return;
    }
    const from = current.getBoundingClientRect();
    const fx = from.left + from.width / 2;
    const fy = from.top + from.height / 2;
    const [ax, ay] = ARROWS[key];
    let best: HTMLElement | null = null;
    let bestScore = Infinity;
    for (const el of targets) {
      const r = el.getBoundingClientRect();
      const dx = r.left + r.width / 2 - fx;
      const dy = r.top + r.height / 2 - fy;
      const along = dx * ax + dy * ay;
      if (el === current || along <= 4) {
        continue;
      }
      const across = Math.abs(dx * ay) + Math.abs(dy * ax);
      // (left, right: the same row only)
      if (ax !== 0 && across > (from.height + r.height) / 2) {
        continue;
      }
      const score = along + across * (ax === 0 ? 0.6 : 2.5);
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }
    best?.focus({ preventScroll: true });
    best?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }
}
