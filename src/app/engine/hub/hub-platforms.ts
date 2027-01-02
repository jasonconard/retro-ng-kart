import {
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Scene,
} from "three";
import { Belts, PERIOD } from "../world/belts";
import type { JumpRing } from "./hub-rings";
import type { DeckBelt } from "./hub-lanes";

/**
 * The props the kart drives onto (tools/hub/platforms.py, island.json's
 * `platforms`): the relief is a height field, one height per point, so a prop's top
 * is a ground of its own over the island's (as a tunnel's floor is one under it,
 * hub-tunnels.ts). A platform is either a strip (straight from `a` to `b`, its height
 * at both ends, a rim along each side or none: a ramp, a step) or a surface (the
 * prop's own shape: its heights on a grid, the alien ship's hull, a half tunnel's
 * rock).
 *
 * A prop's platforms are described with its model (PLATFORM_PROPS, model units, as
 * SOLID_PROPS: the model is drawn from them); the tool turns them into the island's
 * (map px, absolute heights) once every prop is where it stays.
 *
 * The kart's ground is chosen by its height (TunnelTerrain.attend): of the island's
 * ground and the platforms at (x, y), the highest it can step onto (at most
 * PLATFORM_STEP over it). On a platform, nothing under it counts (the prop's solid,
 * the water); under one, the island as it is, but a platform too low over it to pass
 * (PLATFORM_HEADROOM) is a wall. A strip's rims stop the kart; an open side or end,
 * a surface's edge, let it fall (it takes off).
 *
 * The decks (tools/hub/decks.py, island.json's `decks`; drawn by hub-decks.ts) are
 * grounds of the same kind along a curved line: a roadway `half` wide either side of
 * its centre line (a point every 16 px: x, y, height), climbing or going down, banked
 * a little, over the void, the water or dry ground at any height, its guard rails
 * walls where it has them (`rails`), its open sides and nothing else letting the kart
 * fall onto what lies under it (the ground, the water, another deck). Its piers stop
 * a kart under it only, where they are drawn (`pier`, DECK_PIER: a bent's two legs,
 * a stone pier's shaft, a helix's columns and mast). Two decks, or two stretches of one,
 * may lie one over the other: each kart is on the one it came by, as on any platform
 * (its height). Asked by the same PlatformSet (a deck's line cut in spans of
 * DECK_SPAN segments, each a platform of its own with its box). A deck's inner edge's
 * radius must stay positive (the tool checks it: its mitres never cross on it).
 */
export interface IslandStrip {
  /** Its ends: x, y (map px), its height there (px) */
  a: [number, number, number];
  b: [number, number, number];
  /** Half its driven width (px) */
  half: number;
  /**
   * Its rims' widths beyond that, left and right of a → b (px, seen from above; none
   * or 0: an open side)
   */
  rims?: [number, number];
  /** Chevrons running a → b; driving onto it boosts: the speed factor, its time (ms) */
  boost?: [number, number];
  /** Left by its end b: the kart takes off with this vertical speed (px per tick) */
  launch?: number;
  /** Là pendant ce défi seulement (PlatformSet.playing) ; sinon le kart passe dessous */
  only?: string;
}

/** A prop's shape driven on: its heights on a grid (rows of `cols`, from x, y) */
export interface IslandSurface {
  /** Its grid's first point (map px), its step (px), its points a row */
  x: number;
  y: number;
  cell: number;
  cols: number;
  /** Its heights (px), row after row; null: not the prop there */
  heights: (number | null)[];
}

export type IslandPlatform = IslandStrip | IslandSurface;

/** A deck along a curved line (tools/hub/decks.py) */
export interface IslandDeck {
  id: string;
  /**
   * How it is drawn (hub-decks.ts): planks on trestle bents (of wood, of iron), slabs
   * on stone arches, planks hung from two cables between two portals (a rope bridge:
   * its piers are its portals, their posts stop a kart on the ground), a spiral ramp
   * of steel (a helix: its floors one over the other, its piers straight columns
   * beside its roadway, never under it, and a mast at its centre)
   */
  style:
    | "trestle"
    | "iron"
    | "stone"
    | "suspended"
    | "helix"
    // (la Mine de cristaux : des planches, des rails, des lanternes ; sa spirale en
    // bois, tools/hub/crystal_mine.py)
    | "mine"
    | "minehelix"
    // (le Vaisseau alien : des plaques sombres, des murets aux bandes violettes et
    // leur néon cyan, tout en l'air, tools/hub/alien_mothership.py)
    | "alien"
    // (la Station orbitale : une route grise claire, des murets blancs et leur néon
    // bleu, accrochée aux modules, tout en l'air, tools/hub/orbital_station.py)
    | "orbital";
  /**
   * Drawn only while the camera is in its volume apart (la Station orbitale, hidden
   * from the island: hub-decks.ts `apartShown`)
   */
  apart?: boolean;
  /** Half its driven width (px), its guard rails' width beyond it */
  half: number;
  rim: number;
  /**
   * Un côté sans rambarde se roule jusqu'au bord dessiné (`half` + `rim`) : la piste
   * construite de l'archipel, posée sur l'herbe
   */
  flush?: boolean;
  /** Une piste construite : sa ligne d'arrivée, à damier, sur ce segment */
  finish?: number;
  /** Its centre line's points: x, y (map px), its height there (px) */
  line: [number, number, number][];
  /** Its cross slope at each point (tan: the left of its way raised when positive) */
  bank?: number[];
  /** Its railed stretches: from point, to point, sides (1: left of its way, 2: right) */
  rails: [number, number, number][];
  /** (une piste construite) Ses côtés sans bande de bord, où une autre s'y joint */
  open?: [number, number, number][];
  /**
   * Its piers: x, y on its line, the deck's height there, its left then right foot
   * (x, y, the ground's height)
   */
  piers: number[][];
  /**
   * A stone deck's piers (their ranks) standing on two columns, a street running
   * between them: not a wall from foot to foot
   */
  columns?: number[];
  /**
   * A stone deck's: the ground under its two edges at each point (px: the left of
   * its way, the right). Where a kart cannot drive under it, its side is drawn down
   * to the ground (hub-decks.ts)
   */
  ground?: [number, number][];
  /**
   * A helix's mast at its centre: x, y (map px), its top, the ground's height there
   * (px), its side (px). Its columns are its `piers` (their feet: straight under
   * their tops)
   */
  mast?: [number, number, number, number, number];
  /**
   * That end of it in the air: a jump's lip (no level DECK_END beyond it, the kart
   * leaves it with the vertical speed its grade gives it: racer.service.ts
   * updateHeight), the deck its flight reaches at full speed (decks.py lip_faults)
   */
  lip?: "start" | "end";
  land?: string;
  /** That end of it in the air too: a jump's reception */
  catch?: "start" | "end";
  /** Its reception, a lip too: a jump taken both ways */
  bothWays?: boolean;
  /** A lip's glowing rings over its flight (hub-rings.ts: a boost through each) */
  rings?: JumpRing[];
  /** Its conveyor belts, two lanes swapping (hub-lanes.ts) */
  belts?: DeckBelt[];
}

/**
 * A deck's height on its axis, a share `t` of the way from its point `k` to the next:
 * a smooth curve through its points (Catmull-Rom: no break of slope at a point, where
 * a kart at speed would take off; decks.py deck_height: the same)
 */
export function deckHeight(
  line: readonly (readonly number[])[],
  k: number,
  t: number
): number {
  const z0 = line[k][2];
  const z1 = line[k + 1][2];
  const before = line[Math.max(0, k - 1)][2];
  const after = line[Math.min(line.length - 1, k + 2)][2];
  const m0 = k > 0 ? (z1 - before) / 2 : z1 - z0;
  const m1 = k + 2 < line.length ? (after - z0) / 2 : z1 - z0;
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * z0 +
    (t3 - 2 * t2 + t) * m0 +
    (-2 * t3 + 3 * t2) * z1 +
    (t3 - t2) * m1
  );
}

/** A deck's line cut in spans of this many segments (each asked within its box) */
export const DECK_SPAN = 8;
/**
 * px: a deck's end reaches this far beyond its last point, level (no gap at an
 * abutment nor where it joins another deck, whatever their ends' angle)
 */
const DECK_END = 6;
/**
 * A deck's piers as they are drawn (hub-decks.ts) and as they stop a kart under the
 * deck (`pier`), the same: a bent's two legs (`leg` px a side) are two posts, a disc
 * of `post` px round each foot (the leg and a kart's wheel), nothing between them
 * (its girts and cross braces start `clear` px over its higher foot: over the
 * kart); a stone pier's shaft is a wall from foot to foot, `shaft` px thick along
 * the deck, `beyond` px past each foot; a helix's columns are `column` px a side
 * (decks.py COLUMN), its mast its own side (`mast`), each a disc as a leg's (half its
 * side and a wheel's `post - leg / 2`)
 */
export const DECK_PIER = {
  leg: 6,
  post: 6,
  clear: 18,
  shaft: 16,
  beyond: 4,
  column: 8,
  /** Une pile de pierre sur deux colonnes (IslandDeck.columns) : leur côté */
  pillar: 11,
} as const;

/** px: a straight post `side` px a side stops a kart this far from its axis */
export function postReach(side: number): number {
  return side / 2 + DECK_PIER.post - DECK_PIER.leg / 2;
}

/** px: a point this far beyond a segment's mitre is still on it (no hairline gap) */
const MITRE_EDGE = 1e-6;

/** A deck readied: its segments' numbers */
interface DeckFloor {
  deck: IslandDeck;
  /** Each segment's rails: bit 1 the left of its way, 2 the right */
  rails: Uint8Array;
  /** The line's way at each point (unit: its mitre is square to it) */
  tx: Float64Array;
  ty: Float64Array;
}

function isSurface(platform: IslandPlatform): platform is IslandSurface {
  return "heights" in platform;
}

/** A prop's strip in its model (model units: a map px at scale 100 / 1.5) */
export interface PlatformStrip {
  a: [number, number, number];
  b: [number, number, number];
  half: number;
  rims?: [number, number];
  boost?: [number, number];
  launch?: number;
}

/**
 * A lens lying tilted (the alien ship's hull): its top's profile from its rim in to
 * its axis (radius, height), the whole tilted by `tilt` (radians, its +y side going
 * down) and raised by `lift`
 */
export interface PlatformLens {
  lens: {
    radius: number;
    tilt: number;
    lift: number;
    top: [number, number][];
  };
}

/** A ridge along the model's y (a half tunnel's rock): its profile (x, height) */
export interface PlatformRidge {
  ridge: { half: number; top: [number, number][] };
}

export type PlatformShape = PlatformStrip | PlatformLens | PlatformRidge;

/** A half tunnel's rock over its road, from its lip over the arcade (x, height) */
const CLIFF_ROCK: PlatformRidge = {
  ridge: {
    half: 12,
    top: [
      [25.6, 27],
      [21, 30],
      [12, 33.5],
      [0, 38],
      [-12, 42.5],
      [-24, 45],
      [-33, 41],
      [-41, 30],
      [-47, 14],
      [-50, -8],
    ],
  },
};
/**
 * The props driven onto: by type and variant (its hue; 0: every variant), their
 * platforms in the model's frame (tools/hub/platforms.py PLATFORM_PROPS holds the
 * same numbers: hub-platforms.spec.ts). The models are drawn from them (hub-props.ts).
 *
 * - `alienship`: the crashed ship's hull itself, its plates and its cupola: driven
 *   onto from the sand where its sunk front comes out of it, up it, off its raised
 *   back or its sides;
 * - `launchramp`: a jump of its own (the gangway that was on the ship): from the
 *   ground up to its lip (boost, launch);
 * - `cliffgallery` 1, 9: a half tunnel's rock over the road, from its lip over the
 *   arcade up and back down into the slope: reached from the mountain, left by its
 *   ends onto the road;
 * - `ruinsteps`: the desert temple's stepped platform, each tier a step the kart
 *   climbs (under PLATFORM_STEP px at its scale, 130), up to its bare top.
 */
export const PLATFORM_PROPS: Record<string, Record<number, PlatformShape[]>> = {
  alienship: {
    0: [
      {
        lens: {
          radius: 80,
          tilt: 0.3,
          lift: 5,
          top: [
            [80, 1.5],
            [66, 8],
            [44, 14],
            [25, 17],
            [19, 24],
            [10, 29],
            [0, 30.5],
          ],
        },
      },
    ],
  },
  launchramp: {
    0: [
      {
        a: [0, 70, -8],
        b: [0, -10, 22],
        half: 13,
        rims: [2.5, 2.5],
        boost: [1.5, 2500],
      },
      {
        a: [0, -10, 22],
        b: [0, -64, 48],
        half: 13,
        rims: [2.5, 2.5],
        boost: [1.5, 5000],
        launch: 1.2,
      },
    ],
  },
  ruinsteps: {
    0: [
      { a: [-18, 0, 3], b: [18, 0, 3], half: 14 },
      { a: [-15, 0, 5.9], b: [15, 0, 5.9], half: 11 },
      { a: [-12, 0, 8.8], b: [12, 0, 8.8], half: 8 },
      { a: [-9, 0, 11.7], b: [9, 0, 11.7], half: 5 },
    ],
  },
  cliffgallery: { 1: [CLIFF_ROCK], 9: [CLIFF_ROCK] },
};

/** A prop's strips among its platforms (a ramp's, a temple's tiers) */
export function platformStrips(type: string, variant = 0): PlatformStrip[] {
  return (PLATFORM_PROPS[type]?.[variant] ?? []).filter(
    (shape): shape is PlatformStrip => "a" in shape
  );
}

/**
 * A lens' top over a point of the ground (model x, y), as it lies tilted: its height,
 * NaN beyond its rim (platforms.py lens_top: the same)
 */
export function lensTop(
  { radius, tilt, lift, top }: PlatformLens["lens"],
  x: number,
  y: number
): number {
  const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
  let z = 0;
  for (let n = 0; n < 4; n++) {
    const r = Math.hypot(x, (y - z * s) / c);
    if (r > radius) {
      return Number.NaN;
    }
    z = top.at(-1)[1];
    for (let k = 0; k + 1 < top.length; k++) {
      const [r0, z0] = top[k];
      const [r1, z1] = top[k + 1];
      if (r <= r0 && r >= r1) {
        z = z0 + ((z1 - z0) * (r0 - r)) / (r0 - r1);
        break;
      }
    }
  }
  return z * c - ((y - z * s) / c) * s + lift;
}

/** px: the kart steps onto a platform this much over it at most (a ramp's rise a tick) */
export const PLATFORM_STEP = 6;
/** px: a platform lower than this over the ground is a wall for a kart under it */
export const PLATFORM_HEADROOM = 14;
/** px: a rim counts where no platform's lane is this close under it or over it */
const RIM_SAME = 4;

/** What a kart finds of the platforms at a point: its floor's height, a rim or its lane */
export interface PlatformFloor {
  /** The platform (its index) */
  platform: number;
  h: number;
  /** On a strip's rim: a wall */
  rim: boolean;
}

/** A platform readied: its box; a strip's axis; a deck's span (its segments) */
interface Ready {
  platform: IslandPlatform | null;
  deck: DeckFloor | null;
  /** A deck's span: its first segment, the one after its last */
  from: number;
  to: number;
  ux: number;
  uy: number;
  length: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** A surface's height at (x, y) (between its grid's points), NaN off it */
export function surfaceAt(surface: IslandSurface, x: number, y: number) {
  const { cell, cols, heights } = surface;
  const gx = (x - surface.x) / cell;
  const gy = (y - surface.y) / cell;
  const i = Math.floor(gx);
  const j = Math.floor(gy);
  if (
    i < 0 ||
    j < 0 ||
    i + 1 >= cols ||
    (j + 1) * cols + i + 1 >= heights.length
  ) {
    return Number.NaN;
  }
  const a = heights[j * cols + i];
  const b = heights[j * cols + i + 1];
  const c = heights[(j + 1) * cols + i];
  const d = heights[(j + 1) * cols + i + 1];
  if (a === null || b === null || c === null || d === null) {
    return Number.NaN;
  }
  const fx = gx - i;
  const fy = gy - j;
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

/** The island's platforms, asked by place and height */
export class PlatformSet {
  private readonly ready: Ready[];
  /** Their box (none: nothing to ask) */
  private readonly box = [Infinity, Infinity, -Infinity, -Infinity];
  private readonly found: PlatformFloor = { platform: -1, h: 0, rim: false };
  /** A platform's height at the point last asked, its rim there (`at`) */
  private rimmed = false;
  /** Le défi en cours : ses bandes à lui portent le kart (IslandStrip.only) */
  playing: string | null = null;

  /**
   * The bents' legs, a helix's columns and mast: x, y (a foot, map px), the deck's
   * height over it, its reach (px)
   */
  private readonly posts: number[] = [];
  /** The stone piers: x0, y0, x1, y1 (their feet, map px), the deck's height there */
  private readonly shafts: number[] = [];

  constructor(
    readonly platforms: readonly IslandPlatform[],
    readonly decks: readonly IslandDeck[] = []
  ) {
    this.ready = platforms.map((platform) => {
      let ready: Ready;
      if (isSurface(platform)) {
        const rows = Math.ceil(platform.heights.length / platform.cols);
        ready = {
          platform,
          deck: null,
          from: 0,
          to: 0,
          ux: 0,
          uy: 0,
          length: 0,
          x0: platform.x,
          y0: platform.y,
          x1: platform.x + (platform.cols - 1) * platform.cell,
          y1: platform.y + (rows - 1) * platform.cell,
        };
      } else {
        const dx = platform.b[0] - platform.a[0];
        const dy = platform.b[1] - platform.a[1];
        const length = Math.hypot(dx, dy) || 1;
        const reach = platform.half + Math.max(0, ...(platform.rims ?? [0, 0]));
        ready = {
          platform,
          deck: null,
          from: 0,
          to: 0,
          ux: dx / length,
          uy: dy / length,
          length,
          x0: Math.min(platform.a[0], platform.b[0]) - reach,
          y0: Math.min(platform.a[1], platform.b[1]) - reach,
          x1: Math.max(platform.a[0], platform.b[0]) + reach,
          y1: Math.max(platform.a[1], platform.b[1]) + reach,
        };
      }
      this.grow(ready);
      return ready;
    });
    // (the decks after the props' platforms: these keep their indices)
    for (const deck of decks) {
      const segments = deck.line.length - 1;
      const floor: DeckFloor = {
        deck,
        rails: new Uint8Array(segments),
        tx: new Float64Array(segments + 1),
        ty: new Float64Array(segments + 1),
      };
      for (const [from, to, sides] of deck.rails) {
        floor.rails.fill(sides, from, Math.min(to, segments));
      }
      for (let k = 0; k <= segments; k++) {
        const a = deck.line[Math.max(0, k - 1)];
        const b = deck.line[Math.min(segments, k + 1)];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        floor.tx[k] = (b[0] - a[0]) / length;
        floor.ty[k] = (b[1] - a[1]) / length;
      }
      const reach = deck.half + deck.rim;
      for (let from = 0; from < segments; from += DECK_SPAN) {
        const to = Math.min(segments, from + DECK_SPAN);
        const ready: Ready = {
          platform: null,
          deck: floor,
          from,
          to,
          ux: 0,
          uy: 0,
          length: 1,
          x0: Infinity,
          y0: Infinity,
          x1: -Infinity,
          y1: -Infinity,
        };
        for (let k = from; k <= to; k++) {
          ready.x0 = Math.min(ready.x0, deck.line[k][0] - reach);
          ready.y0 = Math.min(ready.y0, deck.line[k][1] - reach);
          ready.x1 = Math.max(ready.x1, deck.line[k][0] + reach);
          ready.y1 = Math.max(ready.y1, deck.line[k][1] + reach);
        }
        this.grow(ready);
        this.ready.push(ready);
      }
      const post = postReach(
        deck.style === "helix" || deck.style === "minehelix"
          ? DECK_PIER.column
          : DECK_PIER.leg
      );
      for (const [n, pier] of deck.piers.entries()) {
        if (deck.columns?.includes(n)) {
          const reach = postReach(DECK_PIER.pillar);
          this.post(pier[3], pier[4], pier[2], reach);
          this.post(pier[6], pier[7], pier[2], reach);
          continue;
        }
        if (deck.style === "stone") {
          this.shafts.push(pier[3], pier[4], pier[6], pier[7], pier[2]);
          for (const k of [3, 6]) {
            const reach = DECK_PIER.post;
            this.grow({
              x0: pier[k] - reach,
              y0: pier[k + 1] - reach,
              x1: pier[k] + reach,
              y1: pier[k + 1] + reach,
            });
          }
          continue;
        }
        this.post(pier[3], pier[4], pier[2], post);
        this.post(pier[6], pier[7], pier[2], post);
      }
      if (deck.mast) {
        const [x, y, top, , side] = deck.mast;
        this.post(x, y, top, postReach(side));
      }
    }
  }

  /**
   * A straight post (a leg's foot, a column, a mast) at (x, y) under a deck at the
   * height `top`, stopping a kart within `reach` px; the box grown round it (a rope
   * bridge's portals' posts, a helix's columns: beyond its rims)
   */
  private post(x: number, y: number, top: number, reach: number) {
    this.posts.push(x, y, top, reach);
    this.grow({ x0: x - reach, y0: y - reach, x1: x + reach, y1: y + reach });
  }

  private grow(ready: Pick<Ready, "x0" | "y0" | "x1" | "y1">) {
    this.box[0] = Math.min(this.box[0], ready.x0);
    this.box[1] = Math.min(this.box[1], ready.y0);
    this.box[2] = Math.max(this.box[2], ready.x1);
    this.box[3] = Math.max(this.box[3], ready.y1);
  }

  /**
   * A deck's span's height at (x, y), NaN off it. Each segment's ground is the
   * quadrilateral between the mitres at its two points (the lines across the deck
   * there, square to the line's way at the point): they tile the deck without gap
   * nor overlap whatever its curve, and the share along a segment (from one mitre to
   * the next) is continuous from a segment to the next, on the inside of a hairpin
   * as on its outside: no step in height. Across: within its half width (its rail's
   * beyond: `rimmed`; an open side: off it). Its two ends: square, DECK_END beyond
   * (a lip: none, the kart leaves it on its slope).
   */
  private onDeck(ready: Ready, x: number, y: number): number {
    const { deck, rails, tx, ty } = ready.deck;
    const line = deck.line;
    const reach = deck.half + deck.rim;
    const last = line.length - 2;
    const back = deck.bothWays ? deck.catch : undefined;
    const first =
      deck.lip === "start" || back === "start" ? -MITRE_EDGE : -DECK_END;
    const end = deck.lip === "end" || back === "end" ? -MITRE_EDGE : -DECK_END;
    let best = Infinity;
    let at = -1;
    let share = 0;
    for (let k = ready.from; k < ready.to; k++) {
      const a = line[k];
      const b = line[k + 1];
      const from = (x - a[0]) * tx[k] + (y - a[1]) * ty[k];
      const to = (b[0] - x) * tx[k + 1] + (b[1] - y) * ty[k + 1];
      if (
        from < (k === 0 ? first : -MITRE_EDGE) ||
        to < (k === last ? end : -MITRE_EDGE)
      ) {
        continue;
      }
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      // (across: from the segment's line, the left of its way positive)
      const off = ((x - a[0]) * dy - (y - a[1]) * dx) / Math.hypot(dx, dy);
      if (Math.abs(off) < Math.abs(best)) {
        best = off;
        at = k;
        share = Math.max(0, Math.min(1, from / (from + to || 1)));
      }
    }
    if (at < 0 || Math.abs(best) > reach) {
      return Number.NaN;
    }
    if (Math.abs(best) > deck.half) {
      const railed = (rails[at] & (best > 0 ? 1 : 2)) !== 0;
      if (!railed && !deck.flush) {
        return Number.NaN;
      }
      this.rimmed = railed;
    }
    const bank = deck.bank
      ? deck.bank[at] + (deck.bank[at + 1] - deck.bank[at]) * share
      : 0;
    return deckHeight(line, at, share) + bank * best;
  }

  /**
   * Is (x, y) in a deck's pier, for a kart at the height `level` under that deck: in
   * one of a bent's two legs (the kart passes between them, under its braces), in a
   * stone pier's shaft (DECK_PIER: what hub-decks.ts draws)
   */
  pier(x: number, y: number, level: number): boolean {
    const { posts, shafts } = this;
    if (
      posts.length + shafts.length === 0 ||
      Number.isNaN(level) ||
      this.outside(x, y)
    ) {
      return false;
    }
    for (let k = 0; k < posts.length; k += 4) {
      const ox = x - posts[k];
      const oy = y - posts[k + 1];
      const reach = posts[k + 3];
      if (
        ox * ox + oy * oy <= reach * reach &&
        level <= posts[k + 2] - PLATFORM_STEP
      ) {
        return true;
      }
    }
    for (let k = 0; k < shafts.length; k += 5) {
      if (level > shafts[k + 4] - PLATFORM_STEP) {
        continue;
      }
      const dx = shafts[k + 2] - shafts[k];
      const dy = shafts[k + 3] - shafts[k + 1];
      const length = Math.hypot(dx, dy) || 1;
      const ox = x - shafts[k];
      const oy = y - shafts[k + 1];
      const t = (ox * dx + oy * dy) / length;
      if (
        t >= -DECK_PIER.beyond &&
        t <= length + DECK_PIER.beyond &&
        Math.abs(oy * dx - ox * dy) / length <= DECK_PIER.shaft / 2
      ) {
        return true;
      }
    }
    return false;
  }

  private outside(x: number, y: number): boolean {
    const box = this.box;
    return x < box[0] || y < box[1] || x > box[2] || y > box[3];
  }

  /** A platform's height at (x, y), NaN off it; `rimmed`: on a strip's rim there */
  private at(ready: Ready, x: number, y: number): number {
    this.rimmed = false;
    if (x < ready.x0 || y < ready.y0 || x > ready.x1 || y > ready.y1) {
      return Number.NaN;
    }
    const { platform } = ready;
    if (platform === null) {
      return this.onDeck(ready, x, y);
    }
    if (isSurface(platform)) {
      return surfaceAt(platform, x, y);
    }
    if (platform.only && platform.only !== this.playing) {
      return Number.NaN;
    }
    const ox = x - platform.a[0];
    const oy = y - platform.a[1];
    const t = ox * ready.ux + oy * ready.uy;
    if (t < 0 || t > ready.length) {
      return Number.NaN;
    }
    const s = oy * ready.ux - ox * ready.uy;
    const off = Math.abs(s);
    if (off > platform.half + (platform.rims?.[s < 0 ? 0 : 1] ?? 0)) {
      return Number.NaN;
    }
    this.rimmed = off > platform.half;
    return platform.a[2] + ((platform.b[2] - platform.a[2]) * t) / ready.length;
  }

  /**
   * The platform a kart at the height `level` stands on at (x, y): the highest one at
   * most PLATFORM_STEP over it, its lane before its rim (the same object each call);
   * null: none (the island)
   */
  floor(x: number, y: number, level: number): PlatformFloor | null {
    if (Number.isNaN(level) || this.outside(x, y)) {
      return null;
    }
    let lane = -1;
    let laneH = -Infinity;
    let rim = -1;
    let rimH = -Infinity;
    for (let k = 0; k < this.ready.length; k++) {
      const h = this.at(this.ready[k], x, y);
      if (Number.isNaN(h) || h > level + PLATFORM_STEP) {
        continue;
      }
      if (!this.rimmed) {
        if (h > laneH) {
          lane = k;
          laneH = h;
        }
      } else if (h > rimH) {
        rim = k;
        rimH = h;
      }
    }
    if (lane < 0 && rim < 0) {
      return null;
    }
    const found = this.found;
    // (a rim under another platform's lane, where two meet: the lane)
    found.rim = lane < 0 || rimH > laneH + RIM_SAME;
    found.platform = found.rim ? rim : lane;
    found.h = found.rim ? rimH : laneH;
    return found;
  }

  /** The lowest platform over the height `level` at (x, y): its height, else Infinity */
  over(x: number, y: number, level: number): number {
    let lowest = Infinity;
    if (Number.isNaN(level) || this.outside(x, y)) {
      return lowest;
    }
    for (const ready of this.ready) {
      const h = this.at(ready, x, y);
      if (h > level + PLATFORM_STEP && h < lowest) {
        lowest = h;
      }
    }
    return lowest;
  }

  /**
   * Is a surface under the island's ground (its height `ground`) at (x, y): its prop
   * buried there (a half tunnel's rock in the slope), nothing of it in the way
   */
  buried(x: number, y: number, ground: number): boolean {
    if (this.outside(x, y)) {
      return false;
    }
    for (const ready of this.ready) {
      if (
        ready.platform !== null &&
        ready.length === 0 &&
        this.at(ready, x, y) < ground
      ) {
        return true;
      }
    }
    return false;
  }

  /** The strip of this index, if it is one (its boost, its launch) */
  strip(platform: number): IslandStrip | undefined {
    const found = this.platforms[platform];
    return found && !isSurface(found) ? found : undefined;
  }

  /** What the platform of this index is made of, a deck's (IslandDeck.style), else null */
  deckStyle(platform: number): IslandDeck["style"] | null {
    return this.ready[platform]?.deck?.deck.style ?? null;
  }

  /** Has the kart at (x, y) left the strip by its end b (beyond it, along its axis) */
  leftByEnd(platform: number, x: number, y: number): boolean {
    const ready = this.ready[platform];
    const strip = this.strip(platform);
    if (!ready || !strip) {
      return false;
    }
    const t = (x - strip.a[0]) * ready.ux + (y - strip.a[1]) * ready.uy;
    return t > ready.length;
  }
}

/** The chevrons over a strip (world units), their speed (map px per second) */
const CHEVRON_LIFT = 0.6;
const CHEVRON_SPEED = 150;
/** Their band's share of the strip's width */
const CHEVRON_SHARE = 0.8;
/** Their paint under the arrows */
const CHEVRON_BACKGROUND = "#1c2a4a";
/** Their glow at night: never darker than this share */
const MIN_LIGHT = 0.85;

/**
 * The platforms' own drawing: the chevrons running up the boosting strips (the
 * races' belt, as the boost pads': one mesh for all); the rest is their models'
 */
export class HubPlatforms {
  private readonly texture: CanvasTexture;
  private readonly material: MeshBasicMaterial;
  private mesh: Mesh | null = null;

  constructor(
    private readonly scene: Scene,
    platforms: readonly IslandPlatform[]
  ) {
    this.texture = Belts.arrowTexture(CHEVRON_BACKGROUND);
    this.material = new MeshBasicMaterial({
      map: this.texture,
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const position: number[] = [];
    const uv: number[] = [];
    for (const platform of platforms) {
      if (!isSurface(platform) && platform.boost) {
        HubPlatforms.chevrons(platform, position, uv);
      }
    }
    if (position.length > 0) {
      const geometry = new BufferGeometry();
      geometry.setAttribute(
        "position",
        new Float32BufferAttribute(position, 3)
      );
      geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
      geometry.computeBoundingSphere();
      this.mesh = new Mesh(geometry, this.material);
      scene.add(this.mesh);
    }
  }

  /** A boosting strip's chevrons: a band along its middle, an arrow each PERIOD px */
  private static chevrons(
    strip: IslandStrip,
    position: number[],
    uv: number[]
  ) {
    const dx = strip.b[0] - strip.a[0];
    const dy = strip.b[1] - strip.a[1];
    const flat = Math.hypot(dx, dy) || 1;
    const length = Math.hypot(flat, strip.b[2] - strip.a[2]);
    const nx = (-dy / flat) * strip.half * CHEVRON_SHARE;
    const ny = (dx / flat) * strip.half * CHEVRON_SHARE;
    const corner = (end: readonly number[], side: number) => [
      end[0] + nx * side,
      -(end[1] + ny * side),
      end[2] + CHEVRON_LIFT,
    ];
    const corners = [
      corner(strip.a, 1),
      corner(strip.b, 1),
      corner(strip.b, -1),
      corner(strip.a, -1),
    ];
    const uvs = [
      [1, 0],
      [1, length / PERIOD],
      [0, length / PERIOD],
      [0, 0],
    ];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      position.push(...corners[k]);
      uv.push(...uvs[k]);
    }
  }

  /** Every frame: the chevrons run (never darker than MIN_LIGHT: seen at night) */
  render(now: number, share: number) {
    this.texture.offset.y = -((((now / 1000) * CHEVRON_SPEED) / PERIOD) % 1);
    this.material.color.setScalar(Math.max(MIN_LIGHT, share));
  }

  dispose() {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh = null;
    }
    this.material.dispose();
    this.texture.dispose();
  }
}
