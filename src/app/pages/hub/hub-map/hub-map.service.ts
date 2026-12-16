import { Injectable, signal } from "@angular/core";

/** Where the map is asked to open: a map point (map px), its zoom, its name */
export interface MapFocus {
  x: number;
  y: number;
  zoom: number;
  label?: string;
}

/** The zoom of `openMapAt` when none is given (1: the whole island) */
export const FOCUS_ZOOM = 4;

/**
 * The island's big map, the pause's Carte tab, asked for from anywhere on the hub's
 * page (the island's notebook: "Voir sur la carte", the console):
 *
 *   inject(HubMapService).openMapAt(x, y, zoom?, label?)
 *
 * opens the pause on its Carte tab centred on (x, y) (map px, as island.json's sites
 * and landmarks.json), at `zoom` (1: the whole island, up to 16; FOCUS_ZOOM by
 * default), the point ringed (with `label` next to it).
 */
@Injectable({ providedIn: "root" })
export class HubMapService {
  private readonly focusAt = signal<MapFocus | null>(null);
  private readonly asked = signal(0);
  /** The point it was asked to show (null: the whole island) */
  readonly focus = this.focusAt.asReadonly();
  /** Bumped each time the map is asked for (the hub's page opens its pause there) */
  readonly requests = this.asked.asReadonly();

  /** The pause opened on its Carte tab, centred on (x, y) (map px), the point ringed */
  openMapAt(x: number, y: number, zoom = FOCUS_ZOOM, label?: string) {
    this.focusOn(x, y, zoom, label);
    this.asked.update((n) => n + 1);
  }

  /** The point the map shows next (the pause's Carte tab), without opening it */
  focusOn(x: number, y: number, zoom = FOCUS_ZOOM, label?: string) {
    this.focusAt.set({ x, y, zoom, label });
  }

  /** The map shows the whole island next */
  clearFocus() {
    this.focusAt.set(null);
  }
}
