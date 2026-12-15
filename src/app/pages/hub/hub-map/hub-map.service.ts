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
 * The island's big map, open or not, from anywhere on the hub's page (M, the minimap,
 * Select, the island's notebook: "Voir sur la carte").
 *
 *   inject(HubMapService).openMapAt(x, y, zoom?, label?)
 *
 * opens it centred on (x, y) (map px, as island.json's sites and landmarks.json), at
 * `zoom` (1: the whole island, up to 16; FOCUS_ZOOM by default), the point ringed
 * (with `label` next to it). Over the pause menu, the pause closes first. The hub's page
 * pauses the game while it is open.
 */
@Injectable({ providedIn: "root" })
export class HubMapService {
  private readonly opened = signal(false);
  private readonly focusAt = signal<MapFocus | null>(null);
  /** The map is open */
  readonly isOpen = this.opened.asReadonly();
  /** The point it was asked to show (null: opened on the whole island) */
  readonly focus = this.focusAt.asReadonly();

  /** Opens the map on the whole island */
  openMap() {
    this.focusAt.set(null);
    this.opened.set(true);
  }

  /** Opens the map centred on (x, y) (map px), at that zoom, the point ringed */
  openMapAt(x: number, y: number, zoom = FOCUS_ZOOM, label?: string) {
    this.focusAt.set({ x, y, zoom, label });
    this.opened.set(true);
  }

  /** The point the map shows next (the pause's Carte tab), without opening it */
  focusOn(x: number, y: number, zoom = FOCUS_ZOOM, label?: string) {
    this.focusAt.set({ x, y, zoom, label });
  }

  /** The map shows the whole island next */
  clearFocus() {
    this.focusAt.set(null);
  }

  close() {
    this.opened.set(false);
  }
}
