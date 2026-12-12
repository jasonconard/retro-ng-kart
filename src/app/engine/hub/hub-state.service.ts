import { Injectable, signal } from "@angular/core";

/** Where the kart was on the island when it went off to a race */
export interface HubReturn {
  x: number;
  y: number;
  rotation: number;
  /**
   * The tunnel it was in (island.json's `tunnels`, its index), if any: put back on
   * its floor, not on the mountain over it
   */
  tunnel?: number;
  /** Its height there (px): where two tunnels cross, one over the other, its floor */
  h?: number;
}

/**
 * The hub's state kept while a race launched from it is played: the kart is put back
 * where it was when the race ends.
 */
@Injectable({ providedIn: "root" })
export class HubStateService {
  /** Set while a race launched from the hub is played */
  readonly returnTo = signal<HubReturn | null>(null);

  /** The race's page leaves: back to the hub if it came from there */
  takeReturn(): HubReturn | null {
    const back = this.returnTo();
    this.returnTo.set(null);
    return back;
  }
}
