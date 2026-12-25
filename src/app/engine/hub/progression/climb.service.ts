import { Injectable, signal } from "@angular/core";
import { NEEDLE_CHEST } from "../canyon/canyon-layout";
import { HERON_CHEST } from "../brumevase/brumevase-layout";
import { CARILLON } from "../torii/torii-layout";
import { FAIR_PRIZES } from "../fair/fair-layout";
import { EMBER_CHEST } from "../eastcoast/black-layout";
import { CARGO_PRIZE } from "../eastcoast/cargo-round";
import { CHIME_PRIZE } from "../canopy/canopy-round";
import { STAR_PRIZE } from "../orrery/orrery-round";
import { SLIDE_PRIZE } from "../dam/dam-run";
import { TOWEL_PRIZE } from "../beach/beach-run";
import { DRUM_PRIZE } from "../frogs/frogs-round";
import { GOLF_PRIZE } from "../golf/golf-round";
import { CARAVAN_PRIZE } from "../sandworm/sandworm-run";
import { WINDS_PRIZE } from "../relay/relay-winds";
import { DISC_CHEST } from "../ixcalune/ixcalune-layout";
import { CLIMB_WALLS } from "./climb-places";
import { FROST_TREASURES } from "./frost-runs";

export const CLIMB_STORAGE_KEY = "retro-ng-kart.climb.v1";

const TREASURES = [
  ...CLIMB_WALLS.filter((wall) => wall.treasure).map((wall) => wall.id),
  ...FROST_TREASURES.map((one) => one.id),
  NEEDLE_CHEST.id,
  HERON_CHEST.id,
  DISC_CHEST.id,
  CARILLON.id,
  ...Object.values(FAIR_PRIZES).map((one) => one.id),
  GOLF_PRIZE.id,
  CARGO_PRIZE.id,
  EMBER_CHEST.id,
  CARAVAN_PRIZE.id,
  CHIME_PRIZE.id,
  WINDS_PRIZE.id,
  STAR_PRIZE.id,
  SLIDE_PRIZE.id,
  TOWEL_PRIZE.id,
  DRUM_PRIZE.id,
];

const clean = (saved: unknown): string[] =>
  Array.isArray(saved) ? TREASURES.filter((id) => saved.includes(id)) : [];

/** Les trésors trouvés en haut des parois et des langues de glace, gardés dans le navigateur */
@Injectable({ providedIn: "root" })
export class ClimbService {
  readonly found = signal<string[]>(ClimbService.load());

  has(id: string): boolean {
    return this.found().includes(id);
  }

  /** Un trésor trouvé : vrai la première fois */
  claim(id: string): boolean {
    if (this.has(id) || !TREASURES.includes(id)) {
      return false;
    }
    this.store([...this.found(), id]);
    return true;
  }

  import(saved: unknown) {
    this.store(clean(saved));
  }

  reset() {
    this.store([]);
  }

  private store(found: string[]) {
    this.found.set(found);
    try {
      localStorage.setItem(CLIMB_STORAGE_KEY, JSON.stringify(found));
    } catch {
      // (pas de stockage : gardés le temps de la page)
    }
  }

  private static load(): string[] {
    try {
      return clean(JSON.parse(localStorage.getItem(CLIMB_STORAGE_KEY) ?? "[]"));
    } catch {
      return [];
    }
  }
}
