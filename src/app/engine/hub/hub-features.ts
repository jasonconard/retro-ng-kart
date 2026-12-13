import { Color, Object3D, Scene } from "three";
import { CircuitConveyor } from "../models/circuit";
import { Racer } from "../models/racer";
import { CircuitTrap } from "../traps/trap";
import { TrapHost, Traps } from "../traps/traps";
import { AntiGravitySection } from "../world/antigravity";
import { beltPush, Belts } from "../world/belts";
import { HubAntiGravity, HubSurface } from "./hub-antigravity";

/**
 * The laid circuits' features on the island (features.json, tools/hub/circuit_features.py):
 * their traps (Frost Peak's snowballs, Dédale Ninja's blades, trapdoors, shurikens and
 * lanterns...), conveyor belts and anti-gravity sections (Circuit Tina's curled walls),
 * at their places on the island. The races' own code runs them (traps/traps.ts,
 * world/belts.ts, world/antigravity*.ts) through a host the hub gives (TrapHost: the
 * island's relief, its walls, the kart's spin-out, a trapdoor's fall; the walls'
 * texture: the circuit's decal).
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

/**
 * A laid circuit's walls or its banks too steep to climb (Frost Peak's:
 * tools/hub/frost_run.py run_walls; the island's ground has no walls of its own): a
 * mask over its square from its corner (x, y), `cell` px a cell, `cols` cells a row;
 * each row its runs of cells from its west side, alternately open and walled (the rest
 * of the row open)
 */
export interface HubWalls {
  x: number;
  y: number;
  cell: number;
  cols: number;
  rows: number[][];
}

/** A walls mask unpacked (a byte a cell, 1 walled) */
export interface HubWallMask {
  x: number;
  y: number;
  cell: number;
  cols: number;
  rows: number;
  cells: Uint8Array;
}

/** The walls' runs unpacked into their cells */
export function unpackWalls(walls: HubWalls): HubWallMask {
  const { cols } = walls;
  const cells = new Uint8Array(cols * walls.rows.length);
  walls.rows.forEach((runs, j) => {
    let at = j * cols;
    const end = at + cols;
    runs.forEach((run, k) => {
      if (k % 2) {
        cells.fill(1, at, Math.min(end, at + run));
      }
      at += run;
    });
  });
  return { ...walls, rows: walls.rows.length, cells };
}

/** Is (x, y) (island px) on one of the mask's walls */
export function wallAt(mask: HubWallMask, x: number, y: number): boolean {
  const i = Math.floor((x - mask.x) / mask.cell);
  const j = Math.floor((y - mask.y) / mask.cell);
  return (
    i >= 0 &&
    j >= 0 &&
    i < mask.cols &&
    j < mask.rows &&
    mask.cells[j * mask.cols + i] === 1
  );
}

/**
 * A bank too steep to drive (a circuit's `slopes` mask) stops a kart climbing it only:
 * the ground there rising more than this share of the step (px per px) from where the
 * kart is. Down it, or along it, the kart drives on (stopped on a brink, it saw
 * nothing in its way: an invisible wall); in the air, the ground there higher than the
 * kart (plus SLOPE_AIR px)
 */
export const SLOPE_CLIMB = 0.5;
const SLOPE_AIR = 0.5;

/** Is the kart climbing from where it is to (x, y), the ground's height `heightAt` */
export function climbing(
  racer: Racer,
  x: number,
  y: number,
  heightAt: (x: number, y: number) => number
): boolean {
  const there = heightAt(x, y);
  if (racer.airborne && !Number.isNaN(racer.h)) {
    return there > racer.h + SLOPE_AIR;
  }
  const dist = Math.hypot(x - racer.x, y - racer.y);
  return there - heightAt(racer.x, racer.y) > SLOPE_CLIMB * dist;
}

/** A laid circuit's traps and belts (island px) */
export interface HubCircuitFeatures {
  id: string;
  name: string;
  /** Its square on the island: x0, y0, x1, y1 */
  box: [number, number, number, number];
  traps: CircuitTrap[];
  conveyors: CircuitConveyor[];
  /**
   * Its anti-gravity sections (their points the island's; Toit Néon's: its tower's
   * climbing lanes, folds), if it has any
   */
  antiGravity?: AntiGravitySection[];
  /**
   * Its walls, each fenced by something seen (Frost Peak's packed snow between its
   * lacets and its tunnels' cuttings, behind their nets), if it has any
   */
  walls?: HubWalls;
  /**
   * Its banks too steep to climb (as `walls`), if it has any: they stop a kart going
   * up them only (`climbing`)
   */
  slopes?: HubWalls;
  /**
   * Its gulf (as `walls`), if it has one (Valhalla's crater: the fall to its lake,
   * the lake, the scree and the rocks in it, its wall's foot): a kart there has
   * fallen off the track and can't drive back to it: it is put back, as one fallen in
   * the water (`pitAt`). Never the track, its bridges, its tunnels' bands
   */
  pit?: HubWalls;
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
  /** The texture of a circuit's square (its decal), for its anti-gravity walls */
  surface?(box: HubCircuitFeatures["box"]): HubSurface | null;
  /**
   * A group just built: its objects (added to the scene) shown once their shaders are
   * compiled, not compiled on the spot by the next frame (a hitch as the kart comes
   * near a circuit with anti-gravity walls)
   */
  warm?(objects: Object3D[]): void;
  /**
   * The kart asked about is on a platform or a deck at (x, y) (hub-tunnels.ts
   * perchedAt): over the island's ground, whose steep banks are not in its way (a
   * steep deck over a cliff: Gorge rouage's shortcut)
   */
  perched?(x: number, y: number): boolean;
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
  walls: HubAntiGravity | null;
  /** Its walls (unpacked while it is live) */
  banks: HubWallMask | null;
  /** Its banks too steep to climb (unpacked while it is live) */
  slopes: HubWallMask | null;
  /** Its gulf (unpacked while it is live) */
  pit: HubWallMask | null;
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
      walls: null,
      banks: null,
      slopes: null,
      pit: null,
      live: false,
      ticks: 0,
    }));
  }

  /**
   * In a circuit's gulf (its `pit`): a kart on the ground there has fallen off the
   * track, nothing to drive back up: put back as from the water (the hub, its races)
   */
  pitAt(x: number, y: number): boolean {
    return this.groups.some((g) => g.pit !== null && wallAt(g.pit, x, y));
  }

  /** The circuits whose features are live now (tests, the console) */
  get live(): string[] {
    return this.groups.filter((g) => g.live).map((g) => g.features.id);
  }

  /**
   * A physics step: the groups built or let go by the kart's distance, the live ones'
   * traps (hits on the karts) and belts (pushing them). `racers`: every kart there (a
   * race on the island: hub-race.ts), the player alone otherwise.
   */
  tick(now: number, player: Racer, racers: readonly Racer[] = [player]) {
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
      group.traps?.tick(
        now,
        group.ticks * PHYSICS_STEP,
        racers as Racer[],
        player
      );
      for (const racer of racers) {
        if (racer.airborne || racer.fallStart >= 0) {
          continue;
        }
        for (const belt of group.features.conveyors) {
          const push = beltPush(belt, racer);
          if (push) {
            this.host.push(racer, push[0], push[1]);
          }
        }
      }
    }
  }

  /**
   * The live anti-gravity sections (one circuit has them: the first live one's), null
   * far from them
   */
  antiGravity(): HubAntiGravity | null {
    for (const group of this.groups) {
      if (group.walls) {
        return group.walls;
      }
    }
    return null;
  }

  /**
   * Every frame: the live groups drawn (`light`: the belts' arrows by the hour; `tint`:
   * the traps' and the anti-gravity walls' light, their glows left bright)
   */
  render(now: number, player: Racer, light = 1, tint: Color | null = null) {
    for (const group of this.groups) {
      if (!group.live) {
        continue;
      }
      group.traps?.render(now, group.ticks * PHYSICS_STEP, [player]);
      if (tint) {
        group.traps?.setLight(tint);
      }
      group.belts?.setLight(light);
      group.belts?.render(now);
      group.walls?.render(now, tint);
    }
  }

  /**
   * A live trap in the way (a crusher down), an anti-gravity wall's top, a wall, a
   * bank too steep to climb (going up it): the kart can't go there
   */
  blocks(racer: Racer, x: number, y: number): boolean {
    return this.groups.some(
      (g) =>
        (g.banks !== null && wallAt(g.banks, x, y)) ||
        (g.slopes !== null &&
          wallAt(g.slopes, x, y) &&
          !(this.host.perched?.(x, y) ?? false) &&
          climbing(racer, x, y, (px, py) => this.host.heightAt(px, py))) ||
        (g.traps?.blocks(racer, x, y) ?? false) ||
        (g.walls?.blocks(racer, x, y) ?? false)
    );
  }

  dispose() {
    for (const group of this.groups) {
      this.release(group);
    }
  }

  private build(group: Group) {
    const before = new Set(this.scene.children);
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
    const zones = group.features.antiGravity ?? [];
    group.walls =
      zones.length > 0
        ? new HubAntiGravity(
            this.scene,
            zones,
            (x, y) => this.host.heightAt(x, y),
            this.host.surface?.(group.features.box) ?? null
          )
        : null;
    group.banks = group.features.walls
      ? unpackWalls(group.features.walls)
      : null;
    group.slopes = group.features.slopes
      ? unpackWalls(group.features.slopes)
      : null;
    group.pit = group.features.pit ? unpackWalls(group.features.pit) : null;
    group.ticks = 0;
    group.live = true;
    const added = this.scene.children.filter((child) => !before.has(child));
    if (added.length > 0) {
      this.host.warm?.(added);
    }
  }

  private release(group: Group) {
    group.traps?.dispose();
    group.belts?.dispose();
    group.walls?.dispose();
    group.traps = null;
    group.belts = null;
    group.walls = null;
    group.banks = null;
    group.slopes = null;
    group.pit = null;
    group.live = false;
  }
}
