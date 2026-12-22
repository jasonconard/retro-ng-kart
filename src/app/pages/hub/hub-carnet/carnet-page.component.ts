import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import {
  CARNET_BIOMES,
  CARNET_PLACES,
} from "../../../engine/hub/carnet/carnet-catalog";
import {
  CarnetService,
  placeThumb,
} from "../../../engine/hub/carnet/carnet.service";
import { GamepadService } from "../../../engine/services/gamepad.service";
import { ControlsService } from "../../../engine/services/controls.service";
import { HubService } from "../../../engine/hub/hub.service";
import { photoDate } from "../../../engine/hub/carnet/carnet-photos";
import { IconComponent } from "../../../menu/ui/icon.component";
import { weatherNameIn } from "../../../engine/hub/weather/hub-weather-catalog";
import { I18nService, TranslatePipe } from "../../../shared/i18n/i18n.service";
import { distanceText } from "../../../shared/speedometer/speedometer";
import {
  KeyCapComponent,
  PadButtonComponent,
} from "../../../shared/pad-key/pad-key.component";
import { CarnetPictoComponent } from "./carnet-picto.component";
import {
  CarnetEntry,
  ISLAND_HEIGHT,
  ISLAND_WIDTH,
  longDate,
} from "./carnet-entries";

/** A place to show on the island's map */
export interface CarnetMapTarget {
  x: number;
  y: number;
  name: string;
}

/**
 * A page of the notebook (« Fiche détaillée »): a place's picture, its text, when it
 * was found, its region's progress and its neighbours, the island's map with it,
 * « Voir sur la carte » and « Voyage rapide »; an animal's picto, how many were seen,
 * its colors. Another page slides in from the side it comes from (a carousel).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-carnet-page",
  templateUrl: "./carnet-page.component.html",
  styleUrls: ["./carnet-page.component.scss"],
  imports: [
    IconComponent,
    KeyCapComponent,
    PadButtonComponent,
    CarnetPictoComponent,
    NgTemplateOutlet,
    TranslatePipe,
  ],
})
export class CarnetPageComponent {
  private carnet = inject(CarnetService);
  private hub = inject(HubService);
  private readonly i18n = inject(I18nService);
  readonly padActive = inject(GamepadService).active;
  readonly touch = inject(ControlsService).isTouchDevice;

  readonly entry = input.required<CarnetEntry>();
  /** The pages found in the grid's order (previous / next) */
  readonly siblings = input<CarnetEntry[]>([]);
  /** The way the pages turned: 1 the next (it comes from the right), -1 the previous */
  readonly turn = input<1 | -1>(1);
  readonly back = output<void>();
  /** The kart taken to the place (« Voyage rapide »): the pause closes */
  readonly travelled = output<void>();
  readonly step = output<number>();
  readonly goTo = output<string>();
  readonly showOnMap = output<CarnetMapTarget>();

  readonly index = computed(
    () => this.siblings().findIndex((e) => e.id === this.entry().id) + 1
  );
  /** « Découverte 07 » */
  readonly number = computed(() => {
    const entry = this.entry();
    const list =
      entry.kind === "place"
        ? CARNET_PLACES.map((p) => p.id)
        : this.siblings().map((e) => e.id);
    return String(list.indexOf(entry.id) + 1).padStart(2, "0");
  });

  readonly record = computed(() => {
    const entry = this.entry();
    return entry.kind === "place"
      ? this.carnet.places()[entry.id]
      : this.carnet.species()[entry.id];
  });
  readonly when = computed(() => {
    const record = this.record();
    return record ? longDate(record.at, Date.now(), this.i18n.language()) : "";
  });
  /**
   * The photo's badge: « Photo du 19 déc. à 23:56 », « Nouvelle photo à ta prochaine
   * visite » (asked again); none: its drawing's stamp
   */
  readonly photoBadge = computed(() => {
    const entry = this.entry();
    if (entry.retake) {
      return this.i18n.t("island.carnet.photoNext");
    }
    if (!entry.photo || !entry.photoAt) {
      return "";
    }
    if (this.i18n.language() !== "en") {
      return photoDate(entry.photoAt);
    }
    const at = new Date(entry.photoAt);
    return this.i18n.t("island.carnet.photoOf", {
      day: at.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
      time: at.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    });
  });

  /** A weather's name in the language shown */
  weatherWord(name: string): string {
    return weatherNameIn(name, this.i18n.language());
  }

  /** « Reprendre la photo »: a new one at the next visit, the old one kept meanwhile */
  retakePhoto() {
    this.carnet.retakePhoto(this.entry().id);
  }

  /** « Garder celle-ci »: the photo asked again no longer */
  keepPhoto() {
    this.carnet.keepPhoto(this.entry().id);
  }

  readonly biome = computed(
    () => CARNET_BIOMES[this.entry().biome ?? ""] ?? ""
  );

  /** The place's region: found, in all, its places (the neighbours' strip) */
  readonly region = computed(() => {
    const entry = this.entry();
    if (entry.kind !== "place" || !entry.region) {
      return null;
    }
    const counts = this.carnet.regionCounts()[entry.region];
    const places = this.carnet.places();
    return {
      ...counts,
      done: counts.found === counts.total,
      neighbours: CARNET_PLACES.filter((p) => p.region === entry.region).map(
        (p) => ({
          id: p.id,
          name: p.name,
          found: !!places[p.id],
          thumb: this.carnet.photo(p.id) ?? placeThumb(p.id),
          current: p.id === entry.id,
        })
      ),
    };
  });

  /** The stamps (the lighthouses): each point, found or not */
  readonly stamps = computed(() => {
    const place = this.entry().place;
    const record = this.carnet.places()[this.entry().id];
    return place?.stamps
      ? place.points.map((point, k) => ({
          name: point.name ?? "",
          found: !!record?.points.includes(k),
        }))
      : [];
  });

  /** Its points' names on the big map (not the lighthouses: their stamps), once each */
  readonly spots = computed(() => {
    const place = this.entry().place;
    if (!place || place.stamps) {
      return [];
    }
    const names = new Set(
      place.points.map((point) => point.name ?? "").filter(Boolean)
    );
    names.delete(place.name);
    return [...names];
  });

  /** The other places found, on the small map */
  readonly dots = computed(() => {
    const places = this.carnet.places();
    return CARNET_PLACES.filter(
      (p) => places[p.id] && p.id !== this.entry().id
    ).map((p) => ({
      id: p.id,
      x: (p.points[0].x / ISLAND_WIDTH) * 100,
      y: (p.points[0].y / ISLAND_HEIGHT) * 100,
    }));
  });

  /** The eyebrow's « Lieu 04 / 68 » */
  readonly placesTotal = CARNET_PLACES.length;
  readonly busy = signal(false);

  /** The place's distance from the kart (« 2,2 km »), "" when not known */
  distance(): string {
    const point = this.entry().place?.points[0];
    const at = this.hub.position();
    return point && at
      ? distanceText(Math.hypot(at.x - point.x, at.y - point.y))
      : "";
  }

  /** « Voyage rapide »: the kart put down at the place, the pause closed */
  async travel() {
    const point = this.entry().place?.points[0];
    if (!point || this.busy() || this.hub.racing()) {
      return;
    }
    this.busy.set(true);
    const there = await this.hub.teleport(point.x, point.y);
    this.busy.set(false);
    if (there) {
      this.travelled.emit();
    }
  }

  readonly colorsSeen = computed(
    () => this.entry().variants.filter((v) => v.seen).length
  );

  map() {
    const place = this.entry().place;
    if (place) {
      const point = place.points[0];
      this.showOnMap.emit({ x: point.x, y: point.y, name: place.name });
    }
  }

  neighbour(id: string, found: boolean) {
    if (found && id !== this.entry().id) {
      this.goTo.emit(id);
    }
  }

  // ---- Swipes: the previous / next page ----

  private swipeX: number | null = null;
  private swipeY = 0;

  touchStart(event: TouchEvent) {
    this.swipeX = event.touches[0]?.clientX ?? null;
    this.swipeY = event.touches[0]?.clientY ?? 0;
  }

  touchEnd(event: TouchEvent) {
    const start = this.swipeX;
    this.swipeX = null;
    const touch = event.changedTouches[0];
    if (start === null || !touch) {
      return;
    }
    const dx = touch.clientX - start;
    const dy = touch.clientY - this.swipeY;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      this.step.emit(dx < 0 ? 1 : -1);
    }
  }
}
