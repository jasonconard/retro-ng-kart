import { Color, Object3D, Scene } from "three";
import { Actions } from "../ai/ai-driver";
import { CircuitConveyor } from "../models/circuit";
import { Racer } from "../models/racer";
import { CircuitTrap } from "../traps/trap";
import { TrapHost, Traps } from "../traps/traps";
import { AntiGravitySection } from "../world/antigravity";
import { beltPush, Belts } from "../world/belts";
import { Bouncer, Bounces } from "../world/bouncers";
import { HubAntiGravity, HubSurface } from "./hub-antigravity";
import type { LavaRiseData } from "./hub-lava-rise";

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
 * built, going on only with the hub's physics (standing still while paused); in a race
 * on the island, the race's clock (ms since its start: the same on every side of a race
 * together, each judging its own karts against traps where the others see them), the
 * group's going on from it afterwards.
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

/** A laid circuit's traps and belts (island px) */
export interface HubCircuitFeatures {
  id: string;
  name: string;
  /** Its square on the island: x0, y0, x1, y1 */
  box: [number, number, number, number];
  /** A circuit in the air: the ground it takes under it (challenges/course-ground.ts) */
  groundBox?: [number, number, number, number];
  traps: CircuitTrap[];
  conveyors: CircuitConveyor[];
  /**
   * Its anti-gravity sections (their points the island's; Toit Néon's: its tower's
   * climbing lanes, folds), if it has any
   */
  antiGravity?: AntiGravitySection[];
  /**
   * Its lava rising over a low lane for a while, again and again (Lava Works'
   * twisted ribbons: hub-lava-rise.ts), if it has one
   */
  lavaRise?: LavaRiseData;
  /**
   * Its walls, each fenced by something seen (Frost Peak's packed snow between its
   * lacets and its tunnels' cuttings, behind their nets), if it has any
   */
  walls?: HubWalls;
  /**
   * Its gulf (as `walls`), if it has one (Valhalla's crater: the fall to its lake,
   * the lake, the scree and the rocks in it, its wall's foot): a kart there has
   * fallen off the track and can't drive back to it: it is put back, as one fallen in
   * the water (`pitAt`). Never the track, its bridges, its tunnels' bands
   */
  pit?: HubWalls;
  /**
   * Its guided bounces (la Forêt des Champignons : a pad throwing the kart from
   * mushroom to mushroom onto the plateau, world/bouncers.ts), if it has any
   */
  bouncers?: Bouncer[];
}

export interface HubFeaturesFile {
  format: number;
  circuits: HubCircuitFeatures[];
}

/** What the features need from the hub, besides the traps' host */
export interface HubFeaturesHost extends TrapHost {
  /** The island's ground is loaded over this box (its heights known) */
  ready(box: HubCircuitFeatures["box"]): boolean;
  /**
   * A belt pushes the kart (map px), if it can go there; in a race the checkpoints it
   * is pushed through count (RacerService.push)
   */
  push(racer: Racer, dx: number, dy: number): void;
  /**
   * A kart's steering in the air (-1 left .. 1 right: the player's keys, 0 an AI),
   * on a guided bounce's arc
   */
  steer?(racer: Racer): number;
  /** A kart down at the end of its guided bounces (put on its ground, its line) */
  landed?(racer: Racer): void;
  /** A kart thrown by a bounce pad (its sound) */
  thrown?(racer: Racer): void;
  /** The texture of a circuit's square (its decal), for its anti-gravity walls */
  surface?(box: HubCircuitFeatures["box"]): HubSurface | null;
  /**
   * A group just built: its objects (added to the scene) shown once their shaders are
   * compiled, not compiled on the spot by the next frame (a hitch as the kart comes
   * near a circuit with anti-gravity walls)
   */
  warm?(objects: Object3D[]): void;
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
  /** Its gulf (unpacked while it is live) */
  pit: HubWallMask | null;
  /** Its guided bounces' karts in the air (while it is live) */
  bounces: Bounces | null;
  live: boolean;
  /** px: from the player's kart to its box, at the last physics step */
  distance: number;
  /** Physics ticks since it was built (its clock) */
  ticks: number;
}

export class HubFeatures {
  private readonly groups: Group[];
  /** The built tracks' (`setBuilt`), an island each */
  private readonly made: (Group | null)[] = [];
  private shown = false;

  constructor(
    private readonly scene: Scene,
    features: HubCircuitFeatures[],
    private readonly host: HubFeaturesHost,
    /** The profile's featureRange (px) */
    private readonly range: number
  ) {
    this.groups = features.map((f) => this.groupOf(f));
  }

  private groupOf(features: HubCircuitFeatures): Group {
    return {
      features,
      traps: null,
      belts: null,
      walls: null,
      banks: null,
      pit: null,
      bounces: null,
      live: false,
      distance: Infinity,
      ticks: 0,
    };
  }

  /**
   * In a circuit's gulf (its `pit`): a kart on the ground there has fallen off the
   * track, nothing to drive back up: put back as from the water (the hub, its races)
   */
  pitAt(x: number, y: number): boolean {
    return this.groups.some((g) => g.pit !== null && wallAt(g.pit, x, y));
  }

  /**
   * An archipelago's built track's (archipel/track-extras.ts; `island`: its rank) in
   * the place of its last ones, built as the kart comes near, as any circuit's (at once
   * while its building is open: `building`); null: none
   */
  setBuilt(island: number, features: HubCircuitFeatures | null) {
    const at = this.groups.indexOf(this.made[island] ?? null);
    if (at >= 0) {
      this.release(this.groups[at]);
      this.groups.splice(at, 1);
    }
    const made = features && this.groupOf(features);
    this.made[island] = made;
    if (made) {
      this.groups.push(made);
      this.buildMade();
    }
  }

  /**
   * The archipelago's building open: the game is paused under its camera, the built
   * track's traps are there at once and go on moving (seen, they hit nobody)
   */
  set building(open: boolean) {
    this.shown = open;
    this.buildMade();
  }

  private buildMade() {
    if (!this.shown) {
      return;
    }
    for (const made of this.made) {
      if (made && !made.live && this.host.ready(made.features.box)) {
        this.build(made);
      }
    }
  }

  /** The circuits whose features are live now (tests, the console) */
  get live(): string[] {
    return this.groups.filter((g) => g.live).map((g) => g.features.id);
  }

  /**
   * A physics step: the groups built or let go by the kart's distance, the live ones'
   * traps (hits on the karts) and belts (pushing them). `racers`: every kart there (a
   * race on the island: hub-race.ts), the player alone otherwise; `clock`: the race's
   * time (ms since its start), the groups' own clocks otherwise.
   */
  tick(
    now: number,
    player: Racer,
    racers: readonly Racer[] = [player],
    clock: number | null = null
  ) {
    for (const group of this.groups) {
      const distance = boxDistance(group.features.box, player.x, player.y);
      group.distance = distance;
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
      group.ticks =
        clock === null ? group.ticks + 1 : Math.round(clock / PHYSICS_STEP);
      group.traps?.tick(
        now,
        group.ticks * PHYSICS_STEP,
        racers as Racer[],
        player
      );
      // (the guided bounces: the karts in the air on their arcs, those on a pad
      // thrown; before the belts, an arc's kart not pushed)
      group.bounces?.tick(
        racers.filter(
          (racer) => racer.fallStart < 0 && this.host.active(racer)
        ),
        (racer) => this.host.steer?.(racer) ?? 0,
        (racer) => this.host.landed?.(racer),
        (racer) => this.host.thrown?.(racer),
        // (a tractor beam, le Vaisseau alien's: out of the races only)
        clock === null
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
   * An AI's driving with the live traps (traps.ts aiActions: it waits before a trap
   * that will be firing when it gets there), as in the races
   */
  aiActions(racer: Racer, actions: Actions): Actions {
    let out = actions;
    for (const group of this.groups) {
      if (group.traps) {
        out = group.traps.aiActions(racer, out);
      }
    }
    return out;
  }

  /** The kart is in the air on a guided bounce's arc (driven by it, not its keys) */
  flying(racer: Racer): boolean {
    return this.groups.some((g) => g.bounces?.flying(racer) ?? false);
  }

  /** The kart is carried by a tractor beam (le Vaisseau alien's), not bounced */
  beaming(racer: Racer): boolean {
    return this.groups.some((g) => g.bounces?.beaming(racer) ?? false);
  }

  /** A kart in a teleporter's light: the screen's veil (0..1), 0 elsewhere */
  veil(racer: Racer): number {
    let veil = 0;
    for (const group of this.groups) {
      veil = Math.max(veil, group.bounces?.veil(racer) ?? 0);
    }
    return veil;
  }

  /** A kart put elsewhere (a respawn, a race's start or end): out of the air */
  land(racer: Racer) {
    for (const group of this.groups) {
      group.bounces?.cancel(racer);
    }
  }

  /**
   * The live anti-gravity sections, null far from them: of two circuits live at once,
   * the nearest the player's kart (Toit Néon's lanes were lost under the east end of
   * its deck, a neighbour's track live from there on, before it in the list)
   */
  antiGravity(): HubAntiGravity | null {
    let nearest: Group | null = null;
    for (const group of this.groups) {
      if (group.walls && (!nearest || group.distance < nearest.distance)) {
        nearest = group;
      }
    }
    return nearest?.walls ?? null;
  }

  /**
   * Every frame: the live groups drawn (`light`: the belts' arrows by the hour; `tint`:
   * the traps' and the anti-gravity walls' light, their glows left bright; `racers`:
   * every kart there, a squashed one drawn flat)
   */
  render(
    now: number,
    player: Racer,
    light = 1,
    tint: Color | null = null,
    racers: readonly Racer[] = [player]
  ) {
    for (const group of this.groups) {
      if (!group.live) {
        continue;
      }
      const time =
        this.shown && this.made.includes(group)
          ? now
          : group.ticks * PHYSICS_STEP;
      group.traps?.render(now, time, racers as Racer[]);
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
    group.pit = group.features.pit ? unpackWalls(group.features.pit) : null;
    group.bounces = group.features.bouncers?.length
      ? new Bounces(group.features.bouncers)
      : null;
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
    group.pit = null;
    group.bounces = null;
    group.live = false;
  }
}
