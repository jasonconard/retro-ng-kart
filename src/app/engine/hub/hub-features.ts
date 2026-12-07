import { Scene } from "three";
import { CircuitConveyor } from "../models/circuit";
import { Racer } from "../models/racer";
import { CircuitTrap } from "../traps/trap";
import { TrapHost, Traps } from "../traps/traps";
import { beltPush, Belts } from "../world/belts";

/**
 * The laid circuits' features on the island (features.json, tools/hub/circuit_features.py):
 * their traps (Frost Peak's snowballs, Dédale Ninja's blades, trapdoors, shurikens and
 * lanterns...) and conveyor belts, at their places on the island. The races' own code
 * runs them (traps/traps.ts, world/belts.ts) through a host the hub gives (TrapHost:
 * the island's relief, its walls, the kart's spin-out, a trapdoor's fall).
 *
 * Mobiles first: a circuit's group is built only while the kart is within the profile's
 * `featureRange` of its square, let go (its meshes freed) once it is FEATURE_HYSTERESIS
 * further; nothing runs elsewhere. Each group has its own clock, from 0 when it is
 * built, going on only with the hub's physics (standing still while paused).
 */

export const FEATURES_FORMAT = 1;
/** A group is let go this much further than it is built (px): no flicker at the edge */
export const FEATURE_HYSTERESIS = 250;
const PHYSICS_STEP = 1000 / 60;
/**
 * A belt's strip this much higher on the island than in the races (px): the hub's
 * ground (its road's decal) drawn over it otherwise
 */
const BELT_LIFT = 0.9;

/** A laid circuit's traps and belts (island px) */
export interface HubCircuitFeatures {
  id: string;
  name: string;
  /** Its square on the island: x0, y0, x1, y1 */
  box: [number, number, number, number];
  traps: CircuitTrap[];
  conveyors: CircuitConveyor[];
}

export interface HubFeaturesFile {
  format: number;
  circuits: HubCircuitFeatures[];
}

/** What the features need from the hub, besides the traps' host */
export interface HubFeaturesHost extends TrapHost {
  /** The island's ground is loaded over this box (its heights known) */
  ready(box: HubCircuitFeatures["box"]): boolean;
  /** A belt pushes the kart (map px), if it can go there */
  push(racer: Racer, dx: number, dy: number): void;
}

/** Distance from (x, y) to the box (0 inside) */
export function boxDistance(
  box: HubCircuitFeatures["box"],
  x: number,
  y: number
): number {
  const [x0, y0, x1, y1] = box;
  const dx = Math.max(x0 - x, 0, x - x1);
  const dy = Math.max(y0 - y, 0, y - y1);
  return Math.hypot(dx, dy);
}

/** Should a group be live: built within `range`, kept up to `range + hysteresis` */
export function nextLive(
  live: boolean,
  distance: number,
  range: number,
  hysteresis = FEATURE_HYSTERESIS
): boolean {
  return live ? distance <= range + hysteresis : distance < range;
}

/** The island's features.json (none: an island without, or an older one) */
export async function loadFeatures(url: string): Promise<HubCircuitFeatures[]> {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      return [];
    }
    const file = (await response.json()) as HubFeaturesFile;
    return file.format === FEATURES_FORMAT ? (file.circuits ?? []) : [];
  } catch {
    return [];
  }
}

interface Group {
  features: HubCircuitFeatures;
  traps: Traps | null;
  belts: Belts | null;
  live: boolean;
  /** Physics ticks since it was built (its clock) */
  ticks: number;
}

export class HubFeatures {
  private readonly groups: Group[];

  constructor(
    private readonly scene: Scene,
    features: HubCircuitFeatures[],
    private readonly host: HubFeaturesHost,
    /** The profile's featureRange (px) */
    private readonly range: number
  ) {
    this.groups = features.map((f) => ({
      features: f,
      traps: null,
      belts: null,
      live: false,
      ticks: 0,
    }));
  }

  /** The circuits whose features are live now (tests, the console) */
  get live(): string[] {
    return this.groups.filter((g) => g.live).map((g) => g.features.id);
  }

  /**
   * A physics step: the groups built or let go by the kart's distance, the live ones'
   * traps (hits on the kart) and belts (pushing it)
   */
  tick(now: number, player: Racer) {
    for (const group of this.groups) {
      const distance = boxDistance(group.features.box, player.x, player.y);
      const want = nextLive(group.live, distance, this.range);
      if (want && !group.live) {
        if (!this.host.ready(group.features.box)) {
          continue;
        }
        this.build(group);
      } else if (!want && group.live) {
        this.release(group);
      }
      if (!group.live) {
        continue;
      }
      group.ticks++;
      group.traps?.tick(now, group.ticks * PHYSICS_STEP, [player], player);
      if (player.airborne || player.fallStart >= 0) {
        continue;
      }
      for (const belt of group.features.conveyors) {
        const push = beltPush(belt, player);
        if (push) {
          this.host.push(player, push[0], push[1]);
        }
      }
    }
  }

  /** Every frame: the live groups drawn (`light`: the belts' arrows by the hour) */
  render(now: number, player: Racer, light = 1) {
    for (const group of this.groups) {
      if (!group.live) {
        continue;
      }
      group.traps?.render(now, group.ticks * PHYSICS_STEP, [player]);
      group.belts?.setLight(light);
      group.belts?.render(now);
    }
  }

  /** A live trap in the way (a crusher down): the kart can't go there */
  blocks(racer: Racer, x: number, y: number): boolean {
    return this.groups.some((g) => g.traps?.blocks(racer, x, y) ?? false);
  }

  dispose() {
    for (const group of this.groups) {
      this.release(group);
    }
  }

  private build(group: Group) {
    const { traps, conveyors } = group.features;
    group.traps =
      traps.length > 0 ? new Traps(this.scene, traps, this.host) : null;
    const belts = Belts.wanted(conveyors);
    group.belts =
      belts.length > 0
        ? new Belts(
            this.scene,
            belts,
            (x, y) => this.host.heightAt(x, y) + BELT_LIFT
          )
        : null;
    group.ticks = 0;
    group.live = true;
  }

  private release(group: Group) {
    group.traps?.dispose();
    group.belts?.dispose();
    group.traps = null;
    group.belts = null;
    group.live = false;
  }
}
