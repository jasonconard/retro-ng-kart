import {
  AdditiveBlending,
  Camera,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  RingGeometry,
  Scene,
} from "three";
import { Point } from "../models/point";
import { Racer } from "../models/racer";
import { SurfacePlacer } from "../world/antigravity-place";
import { ArenaHudState, ArenaMarker } from "./arena-hud";
import { ArenaFacts } from "../models/raceResult";
import type { Actions } from "../ai/ai-driver";
import type { PowerThingVisit } from "../world/powers";
import type { PowerAim, PowerId } from "../models/power";

/** Something to find on the island's mini-map (an arena's game: hub/race/hub-race-map.ts) */
export interface MinimapMarker {
  x: number;
  y: number;
  kind: "zone" | "flag" | "base" | "bomb" | "circle";
  color: string;
  /** A circle's radius (map pixels) */
  radius?: number;
}

/** What the island gives an arena game (hub/race/hub-arena-game.ts) */
export interface ArenaHost {
  scene: Scene;
  /** Every kart, the player first */
  racers: Racer[];
  player: Racer;
  /** The karts still in play */
  active(): Racer[];
  heightAt(x: number, y: number): number;
  /** The anti-gravity sections (what lies on them drawn on their surface), if any */
  surface?: SurfacePlacer | null;
  /** Can a kart drive there (no wall) */
  open(x: number, y: number): boolean;
  /** The arena's floor: its middle, the radius where the karts drive */
  arena: { x: number; y: number; radius: number };
  /** Places of the arena (item boxes, starts): goals, a zone's places */
  spots: Point[];
  /** Those on the anti-gravity folds, if any (none on the island: its roof's floor) */
  wallSpots?: Point[];
  /** Two bases far apart (capture the flag) */
  bases: [Point, Point];
  /** Out of the game: it explodes, leaves the arena */
  knockOut(racer: Racer, now: number): void;
  /** A hit: spins out a moment (true: hit, not protected) */
  spin(racer: Racer, now: number): boolean;
  sound(kind: "good" | "bad" | "boom"): void;
  /** Faster (a speed factor) for a while (ms) */
  boost(racer: Racer, amount: number, duration: number): void;
  /** Time since the start (ms) */
  elapsed(now: number): number;
  /**
   * An AI cornered (hardly moving for long, the game saw it): carried back onto the
   * arena's ring, as a kart wedged
   */
  rescue?(racer: Racer, now: number): void;
  /** Un kart poussé de tant (px), jamais dans un mur (conduit ailleurs : rien) */
  push?(racer: Racer, dx: number, dy: number): void;
  /** Le mode Destruction : un kart devient une épave (son bruit ; il reste en piste) */
  wrecked?(racer: Racer, now: number): void;
  /** ... un kart remis à neuf à sa place, arrêté (la manche suivante) */
  replace?(
    racer: Racer,
    place: { x: number; y: number; h: number; rotation: number },
    now: number
  ): void;
  /** The floor's grip (0..1, the rink's ice: slippery; none: 1) */
  grip?: number;
  /** The item boxes there now (none: no objects) */
  boxes?(now: number): Point[];
  /**
   * Each object on the ground or in flight now (world/powers.ts eachThing: the
   * Peinture's splashes); none: no objects
   */
  things?(visit: PowerThingVisit): void;
  /**
   * Online, a guest's side: the host decides the game (who is hit, passed the
   * bomb, contaminated, scores...), its state coming with `follow`; this side only
   * shows it (and drives its own kart: its speed on the paint, the bomb's boost)
   */
  readonly follower?: boolean;
  /** Online: a kart driven elsewhere (its place the network's); none given: none */
  remote?(racer: Racer): boolean;
  /**
   * The karts in an order every side shares (an online game's grid: each side's
   * racers start with its own player): the teams, the paint's slots. None: racers
   */
  readonly order?: Racer[];
}

/**
 * An online game's state told across the network (hub/race/hub-online-arena.ts):
 * each kart by its id on the grid
 */
export interface ArenaSyncLink {
  id(racer: Racer): string | undefined;
  racer(id: string): Racer | undefined;
}

/** The game's start on this side's clock (ms): `now` less the time played */
export const startOf = (host: ArenaHost, now: number) =>
  now - host.elapsed(now);

/**
 * A game's paint on the mini-map (the Peinture): its grid's cells (0 blank, 1 blue,
 * 2 red, `size` a side from (x0, y0), `cell` map px each), changed when `version` is
 */
export interface MinimapPaint {
  owner: Uint8Array;
  size: number;
  x0: number;
  y0: number;
  cell: number;
  version: number;
}

/** A line of the HUD's board: a kart (or a team) and its score */
export interface ArenaBoardRow {
  name: string;
  isPlayer: boolean;
  text: string;
  out?: boolean;
  /** "#rrggbb": a team's color */
  color?: string;
}

/** The end of a game: the karts from the best, their score, the title */
export interface ArenaOutcome {
  title: string;
  ranking: Racer[];
  scores: Map<Racer, string>;
  /** What each kart did, the player's stat, the teams' captures (the scores' screen) */
  facts?: Map<Racer, ArenaFacts>;
  stat?: number;
  teams?: [number, number];
}

/**
 * A game of the arena (survival, bomb, virus, zone, flag): its rules each tick, what
 * it shows, where its AIs drive, its end.
 */
export interface ArenaMode {
  /** After the physics tick */
  tick(now: number): void;
  /** Every frame (the karts placed) */
  render(now: number, camera: Camera): void;
  /** Two karts touched */
  contact?(a: Racer, b: Racer, now: number): void;
  /** Online, a guest's side: two karts touched here (only shown, its own kart pushed) */
  felt?(a: Racer, b: Racer, now: number): void;
  /** Its karts bumping are heard (Destruction: the races' own sound) */
  readonly bumps?: boolean;
  /** A kart's keys as the game lets them through (Destruction: a wreck, a spin) */
  steer?(racer: Racer, actions: Actions, now: number): Actions;
  /** A kart held where it is: not wedged, never carried back (a wreck) */
  holds?(racer: Racer): boolean;
  /** The kart the camera follows, the player's out of it (null: its own) */
  watched?(now: number): Racer | null;
  /** The player out chooses it: the one before (-1), the next (1) */
  watchOther?(step: -1 | 1, now: number): void;
  /** The player out does not wait: what is left of the round ended */
  skip?(now: number): void;
  /** Hit by an object */
  hit?(racer: Racer, by: Racer | null, now: number): void;
  /** Where an AI drives; null: the battle's way (boxes, karts) */
  aiTarget?(racer: Racer, now: number): Point | null;
  /**
   * The objects (the arena's boxes on): a box's object for this kart (null: the
   * usual draw), how an AI uses its own (world/powers.ts PowerHost.aiAim: an aim,
   * null to keep it, undefined the usual way), a kart in a potion's puddle (true:
   * the game took it, not sickened). The Épidémie's boosts and potion
   */
  draw?(racer: Racer): PowerId | null;
  aiItem?(racer: Racer, now: number): PowerAim | null | undefined;
  puddle?(racer: Racer, owner: Racer, now: number): boolean;
  /** The mini-map: a kart's ring color (null: the usual one), what to find */
  minimapColor?(racer: Racer): string | null;
  minimapMarkers?(now: number): MinimapMarker[];
  /** The paint on the floor (the Peinture), drawn under the marks */
  minimapPaint?(): MinimapPaint | null;
  /** The HUD: a line for the player, the board */
  status(now: number): string | null;
  board(): ArenaBoardRow[];
  /** The HUD's state (« 13 · Arènes »), its marks in the arena (read only) */
  hud?(now: number): ArenaHudState;
  markers?(now: number): ArenaMarker[];
  /**
   * How far (map px) the nearest threat the player should hear is (the Épidémie's
   * Geiger counter: a contaminated kart, the player healthy); null: none
   */
  danger?(): number | null;
  /** The pilots' tags: a kart carries the flag, its team's colour (null: none) */
  carries?(racer: Racer): boolean;
  teamColor?(racer: Racer): string | null;
  /**
   * A pause over (`waited` ms from `pausedAt`, performance.now): its own clocks moved
   * on (a bomb's fuse, a meteor's fall, a dropped flag's return...)
   */
  shift?(pausedAt: number, waited: number): void;
  /**
   * One of each object it makes while it is played (a meteor, a ring under a kart,
   * its puffs): compiled before the game starts, then let go (their materials only:
   * the geometries may be the game's)
   */
  samples?(): Object3D[];
  /**
   * Online, the host: the game's own state for the guests (JSON, short: ~10 times a
   * second; its times in ms of the game, its karts by their ids)
   */
  snapshot?(link: ArenaSyncLink, now: number): unknown;
  /**
   * Online, the host, each step: something the guests must hear at once, the state
   * told now without waiting for its turn (said once)
   */
  news?(): boolean;
  /**
   * Online, a guest: the host's state taken (checked: a broken one ignored), its
   * news shown as they come (a blast, a sound)
   */
  follow?(state: unknown, link: ArenaSyncLink, now: number): void;
  /** The game is over (its own end; the time limit is the host's) */
  over(now: number): boolean;
  outcome(timeUp: boolean): ArenaOutcome;
  dispose(): void;
}

/** Team colors (capture the flag), the infected's */
export const TEAM_COLORS = ["#2f7fd8", "#d8342f"];
export const VIRUS_COLOR = "#5ee04a";

/** "#rrggbb" as a number */
export const hex = (color: string) => Number.parseInt(color.slice(1), 16);

/**
 * Away from a threat: a point this far, kept in the arena (turning along its edge
 * when backed against it)
 */
export function fleePoint(
  racer: Point,
  threat: Point,
  arena: { x: number; y: number; radius: number },
  distance = 120
): Point {
  let dx = racer.x - threat.x;
  let dy = racer.y - threat.y;
  const length = Math.hypot(dx, dy) || 1;
  dx /= length;
  dy /= length;
  const inside = (p: Point) =>
    Math.hypot(p.x - arena.x, p.y - arena.y) < arena.radius * 0.85;
  // Straight away, else more and more to the side
  for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.7, -1.7]) {
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const point = {
      x: racer.x + (dx * cos - dy * sin) * distance,
      y: racer.y + (dx * sin + dy * cos) * distance,
    };
    if (inside(point)) {
      return point;
    }
  }
  return { x: arena.x, y: arena.y };
}

/** A random place of the floor, at most `share` of the radius from the middle */
export function randomPoint(
  arena: { x: number; y: number; radius: number },
  share = 0.8
): Point {
  const a = Math.random() * Math.PI * 2;
  const r = Math.sqrt(Math.random()) * arena.radius * share;
  return { x: arena.x + Math.cos(a) * r, y: arena.y + Math.sin(a) * r };
}

/** The nearest kart of a list (null: none) */
export function nearestOf(from: Point, racers: Racer[]): Racer | null {
  let best: Racer | null = null;
  let bestDist = Infinity;
  for (const racer of racers) {
    const dist = Math.hypot(racer.x - from.x, racer.y - from.y);
    if (racer !== from && dist < bestDist) {
      best = racer;
      bestDist = dist;
    }
  }
  return best;
}

/** Where a chased kart will be soon */
export function ahead(racer: Racer, ticks = 10): Point {
  return {
    x: racer.x + Math.sin(racer.angle) * racer.speed * ticks,
    y: racer.y + Math.cos(racer.angle) * racer.speed * ticks,
  };
}

/** A roaming goal (an AI with nothing better to do): a pause moves its end on */
export function shiftWander(
  wander: Map<Racer, { point: Point; until: number }>,
  waited: number
) {
  for (const entry of wander.values()) {
    entry.until += waited;
  }
}

/** A colored ring on the ground under the karts (teams, the infected...) */
export class KartRings {
  private readonly rings = new Map<Racer, Mesh>();
  private readonly geometry = new RingGeometry(4.2, 5.4, 20);

  constructor(
    private readonly scene: Scene,
    private readonly heightAt: (x: number, y: number) => number,
    private readonly surface: SurfacePlacer | null = null,
    /** This side's kart (none under it); none given: the karts driven by an AI only */
    private readonly player: Racer | null = null
  ) {}

  /** A ring as the karts get (compiled before the game), not in the scene */
  sample(): Mesh {
    return new Mesh(this.geometry, KartRings.material());
  }

  private static material(): MeshBasicMaterial {
    return new MeshBasicMaterial({
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
    });
  }

  set(racer: Racer, color: string | null) {
    let ring = this.rings.get(racer);
    if (!color) {
      if (ring) {
        this.scene.remove(ring);
        (ring.material as MeshBasicMaterial).dispose();
        this.rings.delete(racer);
      }
      return;
    }
    if (!ring) {
      ring = new Mesh(this.geometry, KartRings.material());
      this.scene.add(ring);
      this.rings.set(racer, ring);
    }
    (ring.material as MeshBasicMaterial).color.setHex(hex(color));
  }

  render(now: number) {
    for (const [racer, ring] of this.rings) {
      const obj = racer.design?.obj;
      // (not under the player's kart: right under the camera, it would fill the view)
      // (online: under the other players' karts too)
      ring.visible =
        !!obj?.visible &&
        racer.outAt < 0 &&
        (this.player ? racer !== this.player : !!racer.ai);
      if (!ring.visible || !obj) {
        continue;
      }
      const ground = this.heightAt(racer.x, racer.y);
      const spin = now / 600;
      // (on an anti-gravity section: on its surface, turned to it)
      if (
        !this.surface?.place(ring, racer.x, racer.y, ground, 0.3, true, spin)
      ) {
        ring.position.set(obj.position.x, obj.position.y, ground + 0.3);
        ring.rotation.z = spin;
      }
    }
  }

  dispose() {
    for (const racer of this.rings.keys()) {
      this.set(racer, null);
    }
    this.geometry.dispose();
  }
}
