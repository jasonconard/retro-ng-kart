import {
  arenaEntry,
  islandBossArenas,
} from "../../../engine/hub/boss/kraken-cove";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  output,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import { HubService } from "../../../engine/hub/hub.service";
import type { IslandInfo } from "../../../engine/hub/island";
import { GamepadService } from "../../../engine/services/gamepad.service";
import { ControlsService } from "../../../engine/services/controls.service";
import { PadButtonComponent } from "../../../shared/pad-key/pad-key.component";
import { ChallengeService } from "../../../engine/hub/challenges/challenge.service";
import {
  CHALLENGES,
  Challenge,
  formatValue,
} from "../../../engine/hub/challenges/challenge-catalog";
import {
  CARNET_PLACES,
  CARNET_REGIONS,
} from "../../../engine/hub/carnet/carnet-catalog";
import { CarnetService } from "../../../engine/hub/carnet/carnet.service";
import { distanceText } from "../../../shared/speedometer/speedometer";
import { HubMapService } from "./hub-map.service";
import { AloftService } from "../../../engine/hub/aloft/aloft.service";
import { DeepService } from "../../../engine/hub/deep/deep.service";
import { type MapPen, drawPassages, drawSky, secretPois } from "./map-secrets";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../../shared/i18n/i18n.service";
import { MultiService, PlayerSpot } from "../../../engine/multi/multi.service";
import {
  MAX_ZOOM,
  MapView,
  centreOn,
  panBy,
  toMap,
  toScreen,
  viewScale,
  zoomAt,
} from "./map-view";
import { ShownPoi, declutter } from "./map-declutter";
import { MapTiles, SEA } from "./map-tiles";
import { type MapIndex, type MapZone, ZoneLines, zoneNames } from "./map-zones";
import { PreludeService } from "../../../engine/hub/prelude/prelude.service";
import { ProgressionService } from "../../../engine/hub/progression/progression.service";
import {
  SCHOOL_NAME,
  SCHOOL_SITE,
} from "../../../engine/hub/school/exam-specs";
import {
  PRELUDE_PLACES,
  insidePrelude,
} from "../../../engine/hub/prelude/prelude-catalog";
import { BossService } from "../../../engine/hub/boss/boss.service";
import { BossId } from "../../../engine/hub/boss/boss-catalog";
import {
  MapPoi,
  POI_KINDS,
  PoiKind,
  formatCoord,
  challengePois,
  islandPois,
  loadHiddenKinds,
  saveHiddenKinds,
} from "./map-poi";

/** The kinds' icons (24×24, stroked) */
const ICONS: Record<PoiKind, string> = {
  todo: "M5 21V4M5 4h12l-2 4 2 4H5",
  won: "M5 12l5 5 9-10",
  friend:
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  circuit: "M6 21V4M6 4h11l-2.5 4L17 12H6",
  arena: "M4 4l11 11M20 4L9 15M6 16l-2 4M18 16l2 4M5 13l6 6M19 13l-6 6",
  school:
    "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8M12 12h.01",
  relay:
    "M12 12v9M9 21h6M8.5 15.5l7-7M15.5 15.5l-7-7M12 12a1 1 0 1 0 0-2 1 1 0 0 0 0 2M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14",
  boss: "M12 3a7 7 0 0 0-7 7c0 2.6 1.4 4.3 3 5.3V19h8v-3.7c1.6-1 3-2.7 3-5.3a7 7 0 0 0-7-7M9 11h.01M15 11h.01M10 19v2M14 19v2",
  place: "M3 21h18M5 21v-9M10 21v-9M14 21v-9M19 21v-9M2 10l10-6 10 6z",
  town: "M3 11l9-7 9 7M5 10v11h14V10M10 21v-6h4v6",
  port: "M12 8v13M12 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M5 13a7 7 0 0 0 14 0M8 11h8",
  bridge: "M2 17h20M4 17v-4a8 8 0 0 1 16 0v4M8 17v-6M16 17v-6M12 17V9",
  nature: "M2 20h20M3 20l6-11 4 6M11 20l5-9 6 9",
  sky: "M7 18a4 4 0 0 1-.5-8 6 6 0 0 1 11.3 1.2A3.5 3.5 0 0 1 17.5 18z",
  deep: "M12 3v12M7 10l5 5 5-5M3 20c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0",
};
/** A tap this close to a point (CSS px) aims at it */
const POI_REACH = 22;
/** A press moved this far (CSS px) is a drag, not a tap */
const DRAG_START = 6;
/** The buttons' zoom step, the keys' pan step (share of the frame) */
const ZOOM_STEP = 1.6;
/** From this share of the deepest zoom, the points too close are fanned out */
const FAN_ZOOM = 0.98;
/** A kind as a group's list names it (a challenge's start: its gold's goal) */
const KIND_NAMES: Record<PoiKind, TextKey> = {
  todo: "island.map.kind.todo",
  won: "island.map.kind.won",
  friend: "island.map.kind.friend",
  circuit: "island.map.kind.circuit",
  arena: "island.map.kind.arena",
  boss: "island.map.kind.boss",
  school: "island.map.kind.school",
  relay: "island.map.kind.relay",
  place: "island.map.kind.place",
  town: "island.map.kind.town",
  port: "island.map.kind.port",
  bridge: "island.map.kind.bridge",
  nature: "island.map.kind.nature",
  sky: "island.map.kind.sky",
  deep: "island.map.kind.deep",
};
const PAN_STEP = 0.15;
/** The pad: its stick's pan (frames per second at full tilt), its triggers' zoom (×/s) */
const PAD_PAN = 0.9;
const PAD_ZOOM = 1.8;
/** The other players' places read again this often (ms) */
const PLAYERS_EVERY = 120;
/** « Y aller »: the kart put this far behind the player (map px) */
const BEHIND = 14;
/** The arrows' pan (the map moves the other way: the view goes the arrow's way) */
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [1, 0],
  ArrowRight: [-1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

/** The point aimed at, before the teleport */
export interface MapTarget {
  x: number;
  y: number;
  poi?: MapPoi;
}

/** Where the aimed point stands: checked, drivable, in the water (or off the island) */
export type TargetState = "checking" | "land" | "water";

/**
 * The whole island's map, the pause's Carte tab (M, a tap on the minimap, Select;
 * HubMapService.openMapAt):
 * zoomed (wheel, pinch, + / −, the pad's triggers or shoulders) about the pointer,
 * dragged (mouse, finger, the pad's stick), its points of interest (map-poi.ts) by
 * kind, each kind hidden or shown by the legend (remembered), the kart; the circuits
 * and big landmarks too close to tell apart gathered in a group with their count (a tap
 * on it, or A over it, zooms in until they part). A tap aims at
 * a point (its coordinates, its name if a point of interest): the kart goes there only
 * with the panel's button (A, Enter); in the water, the nearest ground is offered. The
 * kart's coordinates always shown, the pointer's (or the aimed point's) live. An
 * online party: the other players (their head, their colour, their pseudo), and
 * their list, « Y aller » taking the kart near one of them (MP11).
 */
/** The medals' names in a challenge's window */
const MEDAL_LABELS: readonly TextKey[] = [
  "ch.medal.1",
  "ch.medal.2",
  "ch.medal.3",
];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hub-map",
  templateUrl: "./hub-map.component.html",
  styleUrls: ["./hub-map.component.scss", "./map-cluster.scss"],
  imports: [PadButtonComponent, TranslatePipe],
  host: {
    "[attr.aria-label]": "i18n.t('island.map.label')",
    "[class.pad]": "padActive()",
    "[class.touch]": "touch",
    // (always inside the pause's Carte tab)
    class: "embedded",
  },
})
export class HubMapComponent {
  private readonly carnet = inject(CarnetService);
  readonly hub = inject(HubService);
  readonly multi = inject(MultiService);
  readonly i18n = inject(I18nService);
  private readonly maps = inject(HubMapService);
  private readonly pad = inject(GamepadService);
  readonly touch = inject(ControlsService).isTouchDevice;
  readonly padActive = this.pad.active;
  /** The map is to close: `true` the kart taken somewhere */
  readonly closed = output<boolean>();

  private readonly frame = viewChild.required<ElementRef<HTMLElement>>("frame");
  private readonly canvas =
    viewChild.required<ElementRef<HTMLCanvasElement>>("canvas");

  /** The legend's kinds, their names in the chosen language */
  readonly kinds = computed(() =>
    POI_KINDS.map(({ kind }) => ({
      kind,
      label: this.i18n.t(`island.map.filter.${kind}` as TextKey),
    }))
  );
  readonly icons = ICONS;
  readonly coord = formatCoord;

  /** The island (map px) */
  readonly size = computed(() => {
    const info = this.hub.islandInfo();
    return info
      ? {
          width: (info.cols - 1) * info.cell,
          height: (info.rows - 1) * info.cell,
        }
      : { width: 1, height: 1 };
  });
  readonly view = signal<MapView>({
    cx: 0,
    cy: 0,
    zoom: 1,
    width: 0,
    height: 0,
  });
  private readonly challenges = inject(ChallengeService);
  private readonly bosses = inject(BossService);
  private readonly deep = inject(DeepService);
  private readonly aloft = inject(AloftService);
  private readonly progression = inject(ProgressionService);
  /** The prelude not done: the big island veiled, its basin only (prelude.service.ts) */
  readonly prelude = inject(PreludeService);
  /** The island's points, and the challenges' starts (to do, or won: a medal) */
  readonly pois = computed(() => {
    const info = this.hub.islandInfo();
    if (!info) {
      return [];
    }
    const medals = this.challenges.medals();
    const starts: MapPoi[] = CHALLENGES.flatMap((challenge) => {
      const start = this.challenges.startOf(challenge);
      return start
        ? [
            {
              id: `challenge-${challenge.id}`,
              kind: medals[challenge.id] > 0 ? "won" : "todo",
              name: challenge.name,
              x: start.x,
              y: start.y,
              rank: 1,
            } satisfies MapPoi,
          ]
        : [];
    });
    // (the bosses' arenas open: their zone's 3 challenges in bronze)
    const unlocked = this.bosses.unlocked();
    const bosses: MapPoi[] = islandBossArenas(info)
      .filter((arena) => unlocked.includes(arena.id as BossId))
      .map((arena) => ({
        id: `boss-${arena.id}`,
        kind: "boss",
        name: arena.name,
        ...arenaEntry(arena),
        rank: 1,
      }));
    // (the weapons school, the relays open: étapes 2 and 3 of the challenges)
    const open = this.progression.openRelays();
    const relays = CARNET_REGIONS.flatMap((region) => {
      const at = open.has(region.id)
        ? this.progression.relayOf(region.id)
        : null;
      return at
        ? [
            {
              zone: region.id,
              name: this.i18n.t("island.map.relayName", { name: region.name }),
              ...at,
            },
          ]
        : [];
    });
    const places = challengePois(
      {
        x: SCHOOL_SITE.x,
        y: SCHOOL_SITE.y,
        name:
          this.i18n.language() === "en"
            ? this.i18n.t("island.map.kind.school")
            : SCHOOL_NAME,
      },
      relays
    );
    const found = this.carnet.places();
    const pois = islandPois(info, undefined, (place) => place in found);
    const secrets =
      info.id === "island1"
        ? secretPois(
            found,
            this.deep.zones(),
            this.i18n.language() === "en",
            CARNET_PLACES
          )
        : [];
    return [...pois, ...secrets, ...bosses, ...places, ...starts];
  });
  /** The challenge followed: its start's id among the points */
  readonly trackedId = computed(() => {
    const tracked = this.challenges.tracked();
    return tracked ? `challenge-${tracked.id}` : null;
  });
  /**
   * The challenge followed, a bubble beside its start (a desktop's map, nothing aimed):
   * its region, its name, the gold's goal and the record, « Voyage rapide »
   */
  readonly trackedBubble = computed(() => {
    const challenge = this.challenges.tracked();
    const view = this.view();
    const start = challenge ? this.challenges.startOf(challenge) : null;
    if (
      !challenge ||
      !start ||
      this.target() ||
      this.hidden().has("todo") ||
      // (a smaller map, a tablet's: the challenge in the column beside it)
      view.width < 1000 ||
      view.height < 420
    ) {
      return null;
    }
    const [sx, sy] = this.at(start.x, start.y);
    if (sx < 0 || sy < 0 || sx > view.width || sy > view.height) {
      return null;
    }
    const width = 320;
    const best = this.challenges.best()[challenge.id];
    const kart = this.kartAt();
    return {
      challenge,
      region: CARNET_REGIONS.find((r) => r.id === challenge.region)?.name ?? "",
      detail: [
        this.i18n.t("island.side.gold", {
          value: formatValue(
            challenge,
            challenge.medals[2],
            this.i18n.language()
          ),
        }),
        ...(best == null
          ? []
          : [
              this.i18n.t("island.side.record", {
                value: formatValue(challenge, best, this.i18n.language()),
              }),
            ]),
      ].join(" · "),
      distance: kart
        ? distanceText(Math.hypot(kart.x - start.x, kart.y - start.y))
        : "",
      left: Math.max(
        12,
        sx + 30 + width <= view.width - 76 ? sx + 30 : sx - 30 - width
      ),
      top: Math.min(Math.max(12, sy - 30), view.height - 150 - 12),
    };
  });

  /**
   * A challenge's start aimed at: its window (its kind, its region, how far, its
   * three medals, the one won, the record), « Voyage rapide », follow it or no longer
   */
  readonly aimedChallenge = computed(() => {
    const id = this.target()?.poi?.id;
    const challenge = id?.startsWith("challenge-")
      ? CHALLENGES.find((c) => `challenge-${c.id}` === id)
      : undefined;
    if (!challenge) {
      return null;
    }
    const start = this.challenges.startOf(challenge);
    const kart = this.kartAt();
    const best = this.challenges.best()[challenge.id];
    const won = this.challenges.medals()[challenge.id] ?? 0;
    return {
      challenge,
      kind: this.i18n.t(`ch.kind.${challenge.kind}` as TextKey),
      region: CARNET_REGIONS.find((r) => r.id === challenge.region)?.name ?? "",
      distance:
        kart && start
          ? distanceText(Math.hypot(kart.x - start.x, kart.y - start.y))
          : "",
      medals: MEDAL_LABELS.map((label, i) => ({
        label: this.i18n.t(label),
        value: formatValue(
          challenge,
          challenge.medals[i],
          this.i18n.language()
        ),
        won: won > i,
      })),
      record:
        best == null
          ? null
          : formatValue(challenge, best, this.i18n.language()),
      tracked: this.challenges.tracked()?.id === challenge.id,
    };
  });

  /** The aimed challenge followed (its bubble, the HUD), or no longer */
  toggleTrack(challenge: Challenge) {
    this.challenges.track(
      this.challenges.tracked()?.id === challenge.id ? null : challenge
    );
  }

  /** « Voyage rapide » to the challenge followed: the kart there, the map closed */
  async travelTracked(challenge: Challenge) {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    const there = await this.challenges.travel(challenge);
    this.busy.set(false);
    if (there) {
      this.closed.emit(true);
    }
  }
  readonly hidden = signal(loadHiddenKinds());
  readonly counts = computed(() => {
    const counts: Partial<Record<PoiKind, number>> = {};
    // (the prelude not done: its island's points only, as shown)
    const veiled = this.prelude.active();
    for (const poi of this.pois()) {
      if (veiled && !insidePrelude(poi.x, poi.y)) {
        continue;
      }
      counts[poi.kind] = (counts[poi.kind] ?? 0) + 1;
    }
    counts.friend = this.players().length;
    return counts;
  });
  readonly legendOpen = signal(true);
  /** The point under the mouse (map px), null without one */
  readonly cursor = signal<[number, number] | null>(null);
  readonly target = signal<MapTarget | null>(null);
  readonly targetState = signal<TargetState>("checking");
  /** The ground nearest an aimed point in the water */
  readonly nearest = signal<{ x: number; y: number } | null>(null);
  readonly busy = signal(false);
  readonly kartAt = signal(this.hub.position(true));
  /** The kart's height (z, px), shown beside its x and y */
  readonly kartZ = signal(this.hub.height());
  /** The kart's coordinates just copied (the button says so for a moment) */
  readonly copied = signal(false);

  /** Copies the kart's « x, y, z » to the clipboard, to hand on a place */
  async copyKart() {
    const k = this.kartAt();
    if (!k) {
      return;
    }
    const z = this.kartZ();
    const text = [k.x, k.y, ...(z === null ? [] : [z])]
      .map((v) => Math.round(v))
      .join(", ");
    try {
      await navigator.clipboard.writeText(`(${text})`);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1500);
    } catch {
      this.copied.set(false);
    }
  }
  readonly focus = this.maps.focus;
  /** An online party's other players on the island, where they are */
  readonly players = signal<readonly PlayerSpot[]>([]);
  readonly playersShown = computed(() =>
    (this.hidden().has("friend") ? [] : this.players()).map((spot) => {
      const [sx, sy] = this.at(spot.x, spot.y);
      return { spot, sx, sy };
    })
  );
  private playersAt = -Infinity;

  /** « Y aller »: the kart taken just behind a player */
  async goTo(spot: PlayerSpot) {
    if (this.busy()) {
      return;
    }
    const angle = (spot.rotation * Math.PI) / 180;
    const x = spot.x - Math.sin(angle) * BEHIND;
    const y = spot.y - Math.cos(angle) * BEHIND;
    this.busy.set(true);
    let at = await this.hub.teleport(x, y);
    if (!at) {
      const near = await this.hub.nearestLand(x, y);
      at = near ? await this.hub.teleport(near.x, near.y) : null;
    }
    this.busy.set(false);
    if (at) {
      this.closed.emit(true);
    }
  }

  /** Les noms des zones, carte entière (pas pendant le prélude : l'île est voilée) */
  readonly zoneNames = computed(() => {
    const view = this.view();
    const size = this.size();
    return this.prelude.active()
      ? []
      : zoneNames(this.zones(), view.zoom, viewScale(view, size), (x, y) =>
          toScreen(view, size, x, y)
        );
  });

  /**
   * The points shown, where on screen, named or not: by rank and zoom, the lesser
   * names left out where they would overlap (map-declutter.ts); the aimed one always
   */
  readonly layout = computed(() => {
    const names = this.zoneNames();
    const view = this.view();
    const size = this.size();
    const hidden = this.hidden();
    const aimed = this.target()?.poi?.id;
    return declutter(
      this.pois().filter((poi) => !hidden.has(poi.kind)),
      view.zoom,
      (x, y) => toScreen(view, size, x, y),
      view.width,
      view.height,
      // (the aimed point, the challenge followed: always apart, named)
      new Set([aimed, this.trackedId()].filter((id): id is string => !!id)),
      // (zoomed in to the full: the points too close fanned out, not gathered)
      view.zoom >= MAX_ZOOM * FAN_ZOOM,
      names.map((n) => n.box)
    );
  });
  /** The same, the point under the mouse named too */
  readonly shown = computed(() => {
    // (the prelude not done: only its island's points, the big island veiled)
    const layout = this.prelude.active()
      ? this.layout().filter((p) => insidePrelude(p.poi.x, p.poi.y))
      : this.layout();
    const cursor = this.cursor();
    const hover = cursor
      ? this.shownNear(...toScreen(this.view(), this.size(), ...cursor))
      : null;
    return hover
      ? layout.map((p) => (p === hover ? { ...p, named: true } : p))
      : layout;
  });
  /** A map point on screen (CSS px) */
  readonly at = (x: number, y: number) =>
    toScreen(this.view(), this.size(), x, y);
  readonly kartScreen = computed(() => {
    const kart = this.kartAt();
    if (!kart) {
      return null;
    }
    const [sx, sy] = this.at(kart.x, kart.y);
    // (rotation 0: south, 90: east; the arrow drawn pointing north)
    return { sx, sy, angle: 180 - kart.rotation };
  });
  /** The live coordinates: the aimed point's, else the mouse's, else the centre's */
  readonly readout = computed(() => {
    const target = this.target();
    if (target) {
      return {
        label: this.i18n.t("island.map.aimed"),
        x: target.x,
        y: target.y,
      };
    }
    const cursor = this.cursor();
    if (cursor) {
      return {
        label: this.i18n.t("island.map.cursor"),
        x: cursor[0],
        y: cursor[1],
      };
    }
    const view = this.view();
    return { label: this.i18n.t("island.map.centre"), x: view.cx, y: view.cy };
  });
  /**
   * A wide map: the aimed point's panel a bubble beside it, on its right (on its left
   * near the right edge), kept inside the frame (design: « Carte (mix) · desktop ·
   * viser »); a phone: the panel at the bottom
   */
  readonly bubble = computed(() => {
    const target = this.target();
    const view = this.view();
    if (!target || view.width < 720 || view.height < 420) {
      return null;
    }
    const [sx, sy] = this.at(target.x, target.y);
    const width = 330;
    // (a challenge's window: its medals, a row more)
    const height = this.aimedChallenge() ? 250 : 190;
    const left = sx + 40 + width <= view.width - 76 ? sx + 40 : sx - 40 - width;
    return {
      left: Math.max(12, left),
      top: Math.min(Math.max(12, sy - 30), view.height - height - 12),
    };
  });
  readonly zoomLabel = computed(() => {
    const zoom = this.view().zoom;
    return `×${zoom < 10 ? Math.round(zoom * 10) / 10 : Math.round(zoom)}`;
  });

  private image: HTMLImageElement | null = null;
  private tiles: MapTiles | null = null;
  private lines: ZoneLines | null = null;
  private readonly zones = signal<readonly MapZone[]>([]);
  private gone = false;
  private readonly imageReady = signal(false);
  private drawFrame = 0;
  private loopFrame = 0;
  private lastTick = 0;
  /** The pad's stick out (its arrows then ignored: the loop pans already) */
  private stickOut = false;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private dragged = false;
  private pressAt: { x: number; y: number } | null = null;
  private aimToken = 0;
  private sized = false;

  constructor() {
    const destroy = inject(DestroyRef);
    if (typeof matchMedia === "function") {
      // (a phone: folded, a « Filtres » button)
      this.legendOpen.set(
        !matchMedia("(max-height: 500px), (max-width: 760px)").matches
      );
    }
    // The map redrawn when its view or its image change
    effect(() => {
      this.view();
      this.imageReady();
      this.hidden();
      untracked(() => this.requestDraw());
    });
    // Asked to show a point while open (openMapAt again)
    effect(() => {
      const focus = this.focus();
      if (focus && untracked(() => this.sized)) {
        untracked(() =>
          this.view.update((v) =>
            centreOn(v, this.size(), focus.x, focus.y, focus.zoom)
          )
        );
      }
    });
    afterNextRender(() => {
      const frame = this.frame().nativeElement;
      frame.focus({ preventScroll: true });
      const measure = () =>
        this.setFrameSize(frame.clientWidth, frame.clientHeight);
      measure();
      if (typeof ResizeObserver !== "undefined") {
        const observer = new ResizeObserver(measure);
        observer.observe(frame);
        destroy.onDestroy(() => observer.disconnect());
      }
      this.lastTick = performance.now();
      this.loopFrame = requestAnimationFrame(this.loop);
      const index = this.hub.islandInfo()?.mapTiles;
      if (index) {
        void this.loadIndex(index);
      }
    });
    destroy.onDestroy(() => {
      this.gone = true;
      this.tiles?.dispose();
      cancelAnimationFrame(this.loopFrame);
      cancelAnimationFrame(this.drawFrame);
    });
  }

  /** The frame's size (CSS px): the first one places the view (the island, or the focus) */
  setFrameSize(width: number, height: number) {
    const w = width > 0 ? width : 800;
    const h = height > 0 ? height : 560;
    const size = this.size();
    if (this.sized) {
      this.view.update((v) =>
        centreOn({ ...v, width: w, height: h }, size, v.cx, v.cy)
      );
    } else {
      this.sized = true;
      const focus = this.focus();
      const start = {
        cx: size.width / 2,
        cy: size.height / 2,
        zoom: 1,
        width: w,
        height: h,
      };
      this.view.set(
        focus ? centreOn(start, size, focus.x, focus.y, focus.zoom) : start
      );
    }
    const canvas = this.canvas().nativeElement;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    this.requestDraw();
  }

  // ---- The view ----

  zoomBy(factor: number, sx?: number, sy?: number) {
    // (the groups change with the zoom: a list opened closed)
    this.cluster.set(null);
    this.view.update((v) => zoomAt(v, this.size(), v.zoom * factor, sx, sy));
  }

  pan(dx: number, dy: number) {
    this.view.update((v) => panBy(v, this.size(), dx, dy));
  }

  /** Back on the kart (at least a little zoomed in) */
  recentre() {
    const kart = this.hub.position(true);
    if (kart) {
      this.view.update((v) =>
        centreOn(v, this.size(), kart.x, kart.y, Math.max(v.zoom, 3))
      );
    }
  }

  toggleKind(kind: PoiKind) {
    const hidden = new Set(this.hidden());
    if (!hidden.delete(kind)) {
      hidden.add(kind);
    }
    this.hidden.set(hidden);
    saveHiddenKinds(hidden);
  }

  // ---- Aiming, the teleport ----

  /** A point aimed at (map px): its ground checked, the panel shown */
  async aim(x: number, y: number, poi?: MapPoi) {
    const token = ++this.aimToken;
    this.target.set({ x: Math.round(x), y: Math.round(y), poi });
    this.targetState.set("checking");
    this.nearest.set(null);
    const spot = await this.hub.landAt(poi?.land?.x ?? x, poi?.land?.y ?? y);
    if (token !== this.aimToken) {
      return;
    }
    if (spot) {
      this.targetState.set("land");
    } else {
      await this.offerNearest(x, y, token);
    }
  }

  private async offerNearest(x: number, y: number, token: number) {
    this.targetState.set("water");
    const near = await this.hub.nearestLand(x, y);
    if (token === this.aimToken) {
      this.nearest.set(
        near ? { x: Math.round(near.x), y: Math.round(near.y) } : null
      );
    }
  }

  cancelAim() {
    this.aimToken++;
    this.target.set(null);
    this.nearest.set(null);
  }

  /** The panel's button: the kart taken to the aimed point (or the nearest ground) */
  async go() {
    const target = this.target();
    const aimed = this.aimedChallenge();
    if (aimed) {
      return this.travelTracked(aimed.challenge);
    }
    if (!target || this.busy() || this.targetState() === "checking") {
      return;
    }
    const aimedAt = target.poi?.land ?? target;
    const to = this.targetState() === "water" ? this.nearest() : aimedAt;
    if (!to) {
      return;
    }
    this.busy.set(true);
    const spot = await this.hub.teleport(to.x, to.y);
    this.busy.set(false);
    if (spot) {
      this.closed.emit(true);
    } else if (to === aimedAt) {
      await this.offerNearest(target.x, target.y, this.aimToken);
    }
  }

  close() {
    this.closed.emit(false);
  }

  // ---- Pointer, wheel ----

  private local(event: { clientX: number; clientY: number }): [number, number] {
    const rect = this.frame().nativeElement.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }

  /** The shown point (or group) nearest a point of the frame (CSS px), within reach */
  private shownNear(sx: number, sy: number): ShownPoi | null {
    let best: ShownPoi | null = null;
    let reach = POI_REACH;
    for (const shown of this.layout()) {
      const d = Math.hypot(shown.sx - sx, shown.sy - sy);
      if (d < reach) {
        reach = d;
        best = shown;
      }
    }
    return best;
  }

  /** A group's names (hovered) */
  readonly groupNames = (group: readonly MapPoi[]) =>
    group.map((poi) => poi.name).join(" · ");

  /**
   * A group's bubble opened (a tap on it, the zoom unchanged): its list, above the
   * group's middle (map px, following the map as it pans)
   */
  readonly cluster = signal<{
    x: number;
    y: number;
    members: readonly MapPoi[];
  } | null>(null);
  readonly clusterAt = computed(() => {
    const cluster = this.cluster();
    return cluster ? this.at(cluster.x, cluster.y) : null;
  });

  /** A group's list opened at its bubble */
  openGroup(shown: ShownPoi) {
    if (!shown.group) {
      return;
    }
    const [x, y] = toMap(this.view(), this.size(), shown.sx, shown.sy);
    this.cluster.set({ x, y, members: shown.group });
  }

  /** A group's witnesses on its bubble: its first two points of different kinds */
  readonly witnesses = (group: readonly MapPoi[]) =>
    group
      .filter((poi, i) => group.findIndex((o) => o.kind === poi.kind) === i)
      .slice(0, 2);

  /** A fanned icon's line from its real point: its angle (radians), its length */
  readonly fanAngle = (p: ShownPoi) =>
    p.anchor ? Math.atan2(p.sy - p.anchor.sy, p.sx - p.anchor.sx) : 0;
  readonly fanLength = (p: ShownPoi) =>
    p.anchor ? Math.hypot(p.sx - p.anchor.sx, p.sy - p.anchor.sy) : 0;

  /** A line of a group's list: what the point is (a challenge: its gold's goal) */
  readonly clusterKind = (poi: MapPoi) => {
    const challenge = poi.id.startsWith("challenge-")
      ? CHALLENGES.find((c) => `challenge-${c.id}` === poi.id)
      : undefined;
    return challenge
      ? this.i18n.t("island.map.kindGold", {
          kind: this.i18n.t(KIND_NAMES[poi.kind]),
          value: formatValue(
            challenge,
            challenge.medals[2],
            this.i18n.language()
          ),
        })
      : this.i18n.t(KIND_NAMES[poi.kind]);
  };

  /** A line of a group's list taken: the point aimed at, as a tap on it */
  pickFromCluster(poi: MapPoi) {
    this.cluster.set(null);
    void this.aim(poi.x, poi.y, poi);
  }

  /** A shown point taken: a group's list opened, a point aimed at */
  private take(shown: ShownPoi) {
    if (shown.group) {
      this.openGroup(shown);
    } else {
      this.cluster.set(null);
      void this.aim(shown.poi.x, shown.poi.y, shown.poi);
    }
  }

  /** (the overlays — buttons, legend, panel — are not the map) */
  private static onControl(event: Event): boolean {
    return !!(event.target as Element | null)?.closest?.(".ctl");
  }

  down(event: PointerEvent) {
    if (HubMapComponent.onControl(event)) {
      return;
    }
    const [x, y] = this.local(event);
    this.pointers.set(event.pointerId, { x, y });
    (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
    if (this.pointers.size === 1) {
      this.dragged = false;
      this.pressAt = { x, y };
    } else {
      this.dragged = true;
    }
  }

  move(event: PointerEvent) {
    const [x, y] = this.local(event);
    if (event.pointerType === "mouse") {
      this.cursor.set(
        HubMapComponent.onControl(event)
          ? null
          : toMap(this.view(), this.size(), x, y)
      );
    }
    const previous = this.pointers.get(event.pointerId);
    if (!previous) {
      return;
    }
    if (this.pointers.size === 1) {
      if (
        !this.dragged &&
        this.pressAt &&
        Math.hypot(x - this.pressAt.x, y - this.pressAt.y) > DRAG_START
      ) {
        this.dragged = true;
      }
      if (this.dragged) {
        this.pan(x - previous.x, y - previous.y);
      }
      this.pointers.set(event.pointerId, { x, y });
      return;
    }
    // Two fingers: the pinch zooms about their middle, which pans as it moves
    const other = [...this.pointers.entries()].find(
      ([id]) => id !== event.pointerId
    )?.[1];
    this.pointers.set(event.pointerId, { x, y });
    if (!other) {
      return;
    }
    const before = Math.hypot(previous.x - other.x, previous.y - other.y);
    const after = Math.hypot(x - other.x, y - other.y);
    const mx = (x + other.x) / 2;
    const my = (y + other.y) / 2;
    if (before > 0) {
      this.zoomBy(after / before, mx, my);
    }
    this.pan(mx - (previous.x + other.x) / 2, my - (previous.y + other.y) / 2);
  }

  up(event: PointerEvent) {
    const had = this.pointers.delete(event.pointerId);
    if (!had || this.pointers.size > 0) {
      return;
    }
    if (event.type === "pointerup" && !this.dragged && this.cluster()) {
      // (a tap beside a group's opened list: only closes it)
      this.cluster.set(null);
    } else if (event.type === "pointerup" && !this.dragged) {
      const [x, y] = this.local(event);
      const near = this.shownNear(x, y);
      if (near) {
        this.take(near);
      } else {
        const [mx, my] = toMap(this.view(), this.size(), x, y);
        void this.aim(mx, my);
      }
    }
    this.pressAt = null;
  }

  leave(event: PointerEvent) {
    if (event.pointerType === "mouse") {
      this.cursor.set(null);
    }
  }

  wheel(event: WheelEvent) {
    event.preventDefault();
    const [x, y] = this.local(event);
    const unit = event.deltaMode === 1 ? 0.05 : 0.0015;
    this.zoomBy(Math.exp(-event.deltaY * unit), x, y);
  }

  // ---- Keys (the page's, the pad's as keys) ----

  onKey(event: KeyboardEvent) {
    const key = event.key;
    const onButton = !!(event.target as Element | null)?.closest?.(
      "button, input, label"
    );
    let handled = true;
    if (key === "Escape") {
      if (this.cluster()) {
        this.cluster.set(null);
      } else if (this.target()) {
        this.cancelAim();
      } else {
        this.close();
      }
    } else if (key.toLowerCase() === "m" && !event.repeat) {
      this.close();
    } else if (key === "Enter") {
      if (onButton) {
        return;
      }
      if (this.target()) {
        void this.go();
      } else {
        const view = this.view();
        const near = this.shownNear(view.width / 2, view.height / 2);
        if (near) {
          this.take(near);
        } else {
          void this.aim(view.cx, view.cy);
        }
      }
    } else if (key.startsWith("Arrow")) {
      if (!event.isTrusted && this.stickOut) {
        event.preventDefault();
        return;
      }
      const view = this.view();
      const step = Math.min(view.width, view.height) * PAN_STEP;
      const [dx, dy] = ARROWS[key] ?? [0, 0];
      this.pan(dx * step, dy * step);
    } else if (key === "+" || key === "=" || event.code === "NumpadAdd") {
      this.zoomBy(ZOOM_STEP);
    } else if (key === "-" || key === "_" || event.code === "NumpadSubtract") {
      this.zoomBy(1 / ZOOM_STEP);
    } else if (key === "Tab" && !event.isTrusted) {
      // (the pad's shoulders: LB out, RB in)
      this.zoomBy(event.shiftKey ? 1 / ZOOM_STEP : ZOOM_STEP);
    } else if (event.code === "KeyC" || key === "0") {
      this.recentre();
    } else {
      handled = false;
    }
    if (handled) {
      event.preventDefault();
    }
  }

  // ---- The loop: the pad's stick and triggers, the kart ----

  private readonly loop = (now: number) => {
    this.loopFrame = requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, Math.max(0, (now - this.lastTick) / 1000));
    this.lastTick = now;
    if (now - this.playersAt >= PLAYERS_EVERY) {
      this.playersAt = now;
      if (this.multi.active() || this.players().length > 0) {
        this.players.set(this.multi.active() ? this.multi.spots() : []);
      }
    }
    const kart = this.hub.position(true);
    const was = this.kartAt();
    if (
      kart &&
      (!was ||
        was.x !== kart.x ||
        was.y !== kart.y ||
        was.rotation !== kart.rotation)
    ) {
      this.kartAt.set(kart);
    }
    const s = this.pad.snapshot();
    if (!s) {
      this.stickOut = false;
      return;
    }
    const x = Math.abs(s.lx) > Math.abs(s.rx) ? s.lx : s.rx;
    const y = Math.abs(s.ly) > Math.abs(s.ry) ? s.ly : s.ry;
    this.stickOut = Math.max(Math.abs(s.lx), Math.abs(s.ly)) >= 0.45;
    if (x || y) {
      const view = this.view();
      const speed = Math.min(view.width, view.height) * PAD_PAN * dt;
      this.pan(-x * speed, -y * speed);
    }
    const zoom = s.rt - s.lt;
    if (Math.abs(zoom) > 0.05) {
      this.zoomBy(Math.exp(zoom * Math.log(PAD_ZOOM) * dt * 2));
    }
  };

  // ---- Drawing the island's image ----

  private requestDraw() {
    if (!this.drawFrame) {
      this.drawFrame = requestAnimationFrame(() => {
        this.drawFrame = 0;
        this.draw();
      });
    }
  }

  private draw() {
    const info = this.hub.islandInfo();
    const canvas = this.canvas().nativeElement;
    const ctx = canvas.getContext?.("2d");
    if (!info || !ctx) {
      return;
    }
    const view = this.view();
    const ratio = canvas.width / Math.max(1, view.width);
    const scale = viewScale(view, this.size()) * ratio;
    const pen: MapPen = {
      ctx,
      at: (x, y) => {
        const [sx, sy] = toScreen(view, this.size(), x, y);
        return [sx * ratio, sy * ratio];
      },
      scale,
      ratio,
      zoom: view.zoom,
    };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = SEA;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (info.mapTiles) {
      this.tiles?.draw(pen, canvas.width, canvas.height);
      this.lines?.draw(pen);
    } else {
      this.drawImage(info, pen);
    }
    if (info.id === "island1") {
      if (!this.hidden().has("deep")) {
        drawPassages(pen);
      }
      if (!this.hidden().has("sky")) {
        drawSky(pen, (treasure) => this.aloft.chests().has(treasure));
      }
    }
    // (the prelude not done: a veil over all but its island, lifted at the
    // belvedere's flyover)
    if (this.prelude.active()) {
      const [bx0, by0, bx1, by1] = PRELUDE_PLACES.box;
      const [sx0, sy0] = toScreen(view, this.size(), bx0, by0);
      const [sx1, sy1] = toScreen(view, this.size(), bx1, by1);
      ctx.fillStyle = "rgba(12, 20, 38, 0.86)";
      ctx.beginPath();
      ctx.rect(0, 0, canvas.width, canvas.height);
      ctx.rect(
        sx0 * ratio,
        sy0 * ratio,
        (sx1 - sx0) * ratio,
        (sy1 - sy0) * ratio
      );
      ctx.fill("evenodd");
    }
  }

  /** Une île sans tuiles : l'image de sa mini-carte */
  private drawImage(info: IslandInfo, { ctx, at, scale }: MapPen) {
    if (!this.image) {
      this.image = new Image();
      this.image.onload = () => this.imageReady.set(true);
      this.image.src = this.hub.islandAsset(info.minimap);
    }
    const image = this.image;
    if (image.complete && image.naturalWidth) {
      const [x, y] = at(0, 0);
      const k = info.minimapScale * scale;
      ctx.drawImage(
        image,
        x,
        y,
        image.naturalWidth * k,
        image.naturalHeight * k
      );
    }
  }

  /** L'index des tuiles et des zones (les tuiles elles-mêmes : à mesure qu'on les voit) */
  private async loadIndex(path: string) {
    try {
      const response = await fetch(this.hub.islandAsset(path));
      const index = (await response.json()) as MapIndex;
      if (this.gone) {
        return;
      }
      const folder = path.slice(0, path.lastIndexOf("/") + 1);
      this.tiles = new MapTiles(
        index.size,
        index.levels,
        (tile) => this.hub.islandAsset(folder + tile),
        () => this.requestDraw()
      );
      this.lines = new ZoneLines(index);
      this.zones.set(index.zones);
      this.requestDraw();
    } catch {
      // (hors ligne, jamais ouverte : la mer, les icônes restent utilisables)
    }
  }
}
