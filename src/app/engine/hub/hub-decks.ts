import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Scene,
} from "three";
import { DECK_LOOK } from "./hub-deck-look";
import { GLOW, litByHub } from "./hub-light";
import { hubNodes } from "./hub-node-materials";
import { DECK_PIER, PLATFORM_HEADROOM } from "./hub-platforms";
import type { IslandDeck } from "./hub-platforms";
import type { BowlLevel } from "./hub-crater-cull";
import { NO_BIOME } from "./island";
import { bendOnRibbon, RibbonTrack } from "../world/antigravity";

/**
 * The decks' drawing (tools/hub/decks.py, island.json's `decks`; their ground:
 * hub-platforms.ts): a roadway meshed along its curved line, in its style:
 *
 * - `trestle`: a deck of planks, wooden guard rails (posts, a hand rail, a board)
 *   where it has them, and a trestle bent at each pier: two leaning legs down to the
 *   ground under each of them (whatever the height: each foot at its own), a cap
 *   beam, girts and cross braces every TIER px;
 * - `iron`: the same shapes, its bents, rails and beams of dark riveted iron under
 *   a roadway of planks;
 * - `stone`: slabs, parapets, an arch between two piers (its spandrels and soffit)
 *   and the piers' shafts; brass string courses, keystones, lanterns on the
 *   parapets. Nothing drawn where a kart drives: no face across the roadway at its
 *   ends, no haunch through the way under it (`ground`);
 * - `suspended`: a rope bridge. Loose planks across two stringers, each a hair
 *   askew (the roadway as driven: its droop is the tool's, `sag`), two rope hand
 *   rails a side, two carrying cables from portal to portal sagging down to the hand
 *   rails at mid-span, a hanger from the cable to the planks' end at each point; at
 *   each end a portal (its piers: two posts on the ground, a lintel over the way far
 *   over the kart) and its cables' backstays down to a stake behind it;
 * - `helix`: a spiral ramp of steel, the look of a works. Steel plates, a low steel
 *   wall a side (yellow and black bands facing the way, a thin neon strip along its
 *   top's inner edge, glowing at night, its top sloping down outward to the plates'
 *   underside, dark steel banded yellow and black: a barrier's profile, not a
 *   block), its floors carried by brackets from straight columns beside
 *   them (never under the roadway: the kart on a floor never meets them), yellow and
 *   black at their feet, and a mast at its centre, a red beacon on its top.
 *
 * A lip or a reception (`lip`, `catch`: an end in the air) has yellow and black
 * bands across its roadway at that end.
 *
 * A wooden or iron roadway is one plain colour here: its planks, its riveted plates,
 * its wear and its edge band are drawn per pixel (hub-deck-look.ts, tsl/hub-deck.tsl.ts:
 * the `hubDeck` attribute, no triangle more).
 *
 * One merged geometry a deck (vertex colours, the hub's light: no texture, one shader
 * for all of them), so one draw call a deck; a second mesh of the same geometry in the
 * far pass while part of it is beyond the near one's reach (seen from afar, as the
 * landmarks). Built once; only a suspended deck sways, seen (SWAY: its vertices moved
 * across its way while it is near, by their share of the way from portal to portal;
 * the kart's ground stays still).
 */

type Vec3 = [number, number, number];

/** px: the deck's thickness under its roadway (trestle, stone) */
const THICK = { trestle: 5, stone: 6 };
/**
 * px: a wooden guard rail's height over the deck, its post's and rail's section; low
 * (about a kart's height) and closed under its hand rail: a wall for the kart where
 * it stands (decks.py RIM), never one it seems to pass under
 */
const RAIL_HEIGHT = 6.5;
const RAIL_POST = 3;
const RAIL_BOARD: [number, number] = [0.5, 5];
/** px: a stone parapet's height */
const PARAPET = 9;
/** A trestle bent: its legs' and cap's section (px), its tiers' height */
const LEG = DECK_PIER.leg;
const CAP = 7;
const GIRT = 4;
const BRACE = 3;
const TIER = 44;
/** px: a leg's top this far inside the deck's edge (decks.py LEG_INSET) */
const LEG_INSET = 8;
/** px: a pier's foot sunk this far in the ground */
const SUNK = 3;
/** A stone pier's thickness along the deck (px); an arch's rise: this share of its span */
const SHAFT = DECK_PIER.shaft;
/** Le chapeau d'une pile sur deux colonnes (px de haut) */
const PILLAR_CAP = 7;
const ARCH_RISE = 0.45;

/** A colour as it is drawn: its sRGB values, 0..1 (the hub's colours are not managed) */
interface Rgb {
  r: number;
  g: number;
  b: number;
}

function rgb(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return {
    r: ((value >> 16) & 255) / 255,
    g: ((value >> 8) & 255) / 255,
    b: (value & 255) / 255,
  };
}

interface Look {
  planks: Rgb[];
  under: Rgb;
  rail: Rgb;
  post: Rgb;
  beam: Rgb;
  brace: Rgb;
}
const WOOD: Look = {
  planks: [rgb("#a27f58")],
  under: rgb("#6e4d2c"),
  rail: rgb("#8a6238"),
  post: rgb("#6f4c2a"),
  beam: rgb("#77532f"),
  brace: rgb("#8b673d"),
};
/** Riveted iron (a trestle's shapes): its roadway of steel plates */
const IRON: Look = {
  planks: [rgb("#666c75")],
  under: rgb("#3b3a3c"),
  rail: rgb("#55514d"),
  post: rgb("#3f3c3a"),
  beam: rgb("#4a4744"),
  brace: rgb("#6a5a48"),
};
/** The iron decks' plates by circuit: warm in the gorge, burnt in the volcano */
const IRON_PLATES = { gorge: rgb("#6e6157"), lava: rgb("#6d5f5c") };
/** The volcano's planks: charred */
const LAVA_WOOD: Look = { ...WOOD, planks: [rgb("#86694f")] };
/**
 * The volcano's bends told by boards standing on their outer rail (`bendBoards`): one
 * every other segment where the way turns by this much over 2 × `reach` segments
 * (rad), their bottom and top (px over the deck), their chevrons' half depth along (a
 * share of a segment) and thickness
 */
const BEND = {
  turn: 0.2,
  reach: 3,
  z: [RAIL_HEIGHT + 1.5, RAIL_HEIGHT + 10.5],
  chevron: 0.13,
  bar: 0.16,
};
const BEND_LOOK = { board: rgb("#2a2422"), chevron: rgb("#f2dcae") };
/** A glowing colour: lit at night (hub-light.ts GLOW, decoded by the shader) */
function glowing(hex: string): Rgb {
  const color = rgb(hex);
  return { r: color.r + GLOW, g: color.g, b: color.b };
}

/**
 * Les pistes construites (archipel/), par style : ce que porte leur identifiant, leur
 * bande de bord et la ligne de leur milieu (sans elles : des planches)
 */
interface BuiltLook extends Look {
  edge?: Rgb[];
  middle?: Rgb;
}
const BUILT_LOOKS: Record<string, BuiltLook> = {
  wood: {
    planks: [rgb("#c08a52"), rgb("#b58049")],
    under: rgb("#6e4d2c"),
    rail: rgb("#9a6b3a"),
    post: rgb("#7b5430"),
    beam: rgb("#8f5a2c"),
    brace: rgb("#8b673d"),
  },
  earth: {
    ...WOOD,
    planks: [rgb("#a8703f"), rgb("#a16a3a")],
    beam: rgb("#7a4f2b"),
    edge: [rgb("#d9c69c")],
  },
  road: {
    ...IRON,
    planks: [rgb("#565d68")],
    under: rgb("#4a4f57"),
    rail: rgb("#c9ced6"),
    post: rgb("#7d848f"),
    beam: rgb("#70767f"),
    brace: rgb("#7d848f"),
    edge: [rgb("#d8453a"), rgb("#ecebe6")],
    middle: rgb("#e8e6dc"),
  },
  snow: {
    ...WOOD,
    planks: [rgb("#dbe7f2"), rgb("#d2e0ee")],
    under: rgb("#8a99ab"),
    beam: rgb("#9fb4c9"),
    edge: [rgb("#5aa7e8")],
  },
  neon: {
    ...IRON,
    planks: [rgb("#2b2f55")],
    under: rgb("#1c1f3a"),
    beam: rgb("#23264a"),
    rail: glowing("#35d6ff"),
    post: rgb("#3a3f70"),
    brace: rgb("#3a3f70"),
    edge: [glowing("#35d6ff")],
    middle: glowing("#ff4fa0"),
  },
};

const STONE = {
  slabs: [rgb("#b3ada1"), rgb("#a59f93")],
  side: rgb("#8f897e"),
  under: rgb("#6f6a62"),
  parapet: rgb("#9c968a"),
  shaft: rgb("#878176"),
  // (the gorge's dress: brass, dark keystones, iron lantern posts, amber glass)
  brass: rgb("#b08a3a"),
  keystone: rgb("#6b5a45"),
  iron: rgb("#3a3836"),
  lamp: glowing("#ffc978"),
};
type StoneLook = typeof STONE & {
  /** La hauteur de son parapet (px) */
  height?: number;
  /** Au ras du sol, son parapet est un muret de course, une couleur sur deux */
  barrier?: Rgb[];
};
/** Le Grand Prix Riviera : l'asphalte entre des balustrades de pierre claire */
const RIVIERA_STONE: StoneLook = {
  ...STONE,
  slabs: [rgb("#50555f"), rgb("#535862")],
  parapet: rgb("#f3e8d0"),
  side: rgb("#e6d5b4"),
  under: rgb("#a8967a"),
  shaft: rgb("#dcc9a6"),
  brass: rgb("#d08a5a"),
  keystone: rgb("#f7efdc"),
  iron: rgb("#2f4a52"),
  lamp: glowing("#ffe2a8"),
  height: 6,
  barrier: [rgb("#d8453a"), rgb("#f4f0e6")],
};
/** Ses vibreurs rouges et blancs, sa ligne pointillée */
const RIVIERA_ROAD: BuiltLook = {
  ...IRON,
  edge: [rgb("#d8453a"), rgb("#f4f0e6")],
  middle: rgb("#e8e6dc"),
};
/** Les deux ponts vers le port : la même pierre, sans muret de course ni vibreurs */
const RIVIERA_BRIDGE: StoneLook = { ...RIVIERA_STONE, barrier: undefined };
const RIVIERA_WAY: BuiltLook = { ...IRON, middle: rgb("#e8e6dc") };
/** px: a stone deck's soffit this far over the ground where a kart drives under it */
const UNDER_CLEAR = 20;
/** px: the slabs' edge lifted this much at most over a ground a hair above them */
const SLAB_LIFT = 1.5;
/** A lantern every this many segments or so (decks.py LANTERN_EVERY) */
const LANTERN_EVERY = 6;
/** px: a parapet's lantern's post, its glass */
const LANTERN = { post: 7, glass: 3.6 };

/** A rope bridge (`suspended`): its planks (px), their gaps (a share of a segment) */
const PLANK = { thick: 1.6, gap: 0.14, perSegment: 4 };
/** px: its stringers' section, inside its edge by this much */
const STRINGER = { size: 2.2, inset: 3 };
/** px: its hand ropes' heights over the planks, their section */
const ROPES = { heights: [6, 12], size: 1.1 };
/**
 * Its carrying cables: their section, their height over the planks at mid-span (px;
 * at the portals: PORTAL, decks.py's), drawn in along the way from the posts to over
 * the hand rails; a hanger's section
 */
const CABLE = { size: 1.5, low: 16, hanger: 0.7 };
/** px: a portal's top over the deck, its posts beyond the rims (decks.py PORTAL, PORTAL_OUT) */
const PORTAL = 34;
const PORTAL_OUT = 5;
/** px: a portal's posts' and lintel's section, its backstays' stake behind it */
const POST = { size: 4, lintel: 3.6, stake: 26 };
/**
 * A suspended deck's sway (seen only): px across its way at mid-span at most, its
 * period (s); its heave (px), at twice its pace
 */
export const SWAY = { amplitude: 1, period: 3.2, heave: 0.25 };

const ROPE = {
  planks: [rgb("#a77a48"), rgb("#8d6337"), rgb("#b88b55"), rgb("#7c5631")],
  under: rgb("#5d4127"),
  rope: rgb("#cdb07a"),
  cable: rgb("#8f7448"),
  post: rgb("#6a4828"),
  lintel: rgb("#7a5532"),
};

/**
 * A helix (`helix`): its plates' thickness, its walls' height and thickness (px: a
 * wall for the kart, decks.py RIM), the neon strip's width along their top's inner
 * edge, its columns' (DECK_PIER.column) and brackets' sections, the columns' tops
 * over the highest floor, their banded feet's height (px), the mast's beacon (px)
 */
const HELIX = {
  thick: 4,
  wall: 7,
  neon: 2.5,
  column: DECK_PIER.column,
  bracket: 5,
  cap: 10,
  band: 14,
  beacon: 6,
};
const STEEL_LOOK = {
  plates: [rgb("#5d6168"), rgb("#545860")],
  under: rgb("#2f3135"),
  edge: rgb("#3c3f44"),
  wall: rgb("#474b51"),
  hazard: [rgb("#f2c230"), rgb("#1f1f21")],
  neon: glowing("#ff8a2a"),
  column: rgb("#4d4f54"),
  bracket: rgb("#3b3d42"),
  mast: rgb("#6a3a2c"),
  beacon: glowing("#ff3b2a"),
};
/** The volcano's spiral: its plates lighter, its walls banded cream and ember */
const LAVA_STEEL: typeof STEEL_LOOK = {
  ...STEEL_LOOK,
  plates: [rgb("#8b8583"), rgb("#7f7977")],
  hazard: [rgb("#f2dcae"), rgb("#b8401c")],
};
/**
 * La Mine de cristaux's decks (`mine`: a trestle's shapes in old dark wood, two mine
 * tracks of rails on its planks, a lantern on its rail every few points, glowing;
 * `minehelix`: its spiral, a helix's shapes in wood, its walls' top strip a lantern's
 * amber): tools/hub/crystal_mine.py
 */
const MINE_WOOD: Look = {
  planks: [rgb("#8a6440"), rgb("#74522f"), rgb("#9a7048")],
  under: rgb("#3e2a18"),
  rail: rgb("#5e4026"),
  post: rgb("#4a321c"),
  beam: rgb("#553a22"),
  brace: rgb("#62452a"),
};
const MINE_HELIX: typeof STEEL_LOOK = {
  plates: [rgb("#8a6440"), rgb("#7a5634")],
  under: rgb("#3e2a18"),
  edge: rgb("#553a22"),
  wall: rgb("#62452a"),
  hazard: [rgb("#7a5634"), rgb("#4a321c")],
  neon: glowing("#ffb44a"),
  column: rgb("#5a3e24"),
  bracket: rgb("#4a321c"),
  mast: rgb("#4a321c"),
  beacon: glowing("#ffc46a"),
};
/**
 * Le Vaisseau alien's deck (`alien`: a helix's shapes, in the air, no column): dark
 * plates, its low walls banded violet and dark toward the way, their neon strip cyan
 * (tools/hub/alien_mothership.py)
 */
const ALIEN_LOOK: typeof STEEL_LOOK = {
  plates: [rgb("#3a3f52"), rgb("#33384a")],
  under: rgb("#1c1f2a"),
  edge: rgb("#2a2e3c"),
  wall: rgb("#2c3042"),
  hazard: [rgb("#6a4bd8"), rgb("#22253a")],
  neon: glowing("#4ff3ff"),
  column: rgb("#2c3042"),
  bracket: rgb("#22253a"),
  mast: rgb("#22253a"),
  beacon: glowing("#4ff3ff"),
};
/**
 * La Station orbitale's deck (`orbital`: a helix's shapes, in the air, no column):
 * light grey plates, white low walls banded blue toward the way, their neon strip
 * blue, magenta bands (tools/hub/orbital_station.py)
 */
const ORBITAL_LOOK: typeof STEEL_LOOK = {
  plates: [rgb("#8d93a3"), rgb("#858b9b")],
  under: rgb("#3c4150"),
  edge: rgb("#5a6070"),
  wall: rgb("#d9dde6"),
  hazard: [rgb("#e8ebf2"), rgb("#3a78d8")],
  neon: glowing("#5ad8ff"),
  column: rgb("#5a6070"),
  bracket: rgb("#3c4150"),
  mast: rgb("#3c4150"),
  beacon: glowing("#ff5ad8"),
};
/**
 * The mine's rails on its planks: two tracks this far off the axis (px), their
 * gauge's half, a rail's width and lift, a sleeper every other point; its lanterns
 * (on its rails' posts, a side in turn: their post over the hand rail, their glass)
 */
const MINE_RAILS = {
  tracks: 16,
  gauge: 5,
  width: 1.3,
  lift: 0.5,
  iron: rgb("#4a4a50"),
  shine: rgb("#7c7c84"),
  sleeper: rgb("#4a321c"),
};
const MINE_LANTERN = { post: 6, glass: 3.2, lamp: glowing("#ffc46a") };
/** A lip's bands across its roadway: how many, their length along it (px), lift */
const LIP_BANDS = { count: 6, length: 10, lift: 0.4 };

/** A deck's triangles: positions (world: x, -y, z) and colours, three a vertex */
export interface DeckMesh {
  position: number[];
  color: number[];
  /** Four a vertex: its roadway's look (hub-deck-look.ts), 0 off a roadway */
  look: number[];
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function unit(a: Vec3): Vec3 {
  const length = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
}

function mix(a: Vec3, b: Vec3, t: number): Vec3 {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

/** Builds a deck's triangles */
class DeckBuilder {
  readonly mesh: DeckMesh = { position: [], color: [], look: [] };
  /** Each point's left normal (map x, y: the left of the deck's way) */
  private readonly normals: [number, number][];
  /** Each point's distance along the line (px) */
  readonly along: number[];

  constructor(private readonly deck: IslandDeck) {
    const line = deck.line;
    this.normals = line.map((_, k) => {
      const a = line[Math.max(0, k - 1)];
      const b = line[Math.min(line.length - 1, k + 1)];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[1] - a[1]) / length, -(b[0] - a[0]) / length];
    });
    this.along = [0];
    for (let k = 1; k < line.length; k++) {
      this.along.push(
        this.along[k - 1] +
          Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1])
      );
    }
  }

  /**
   * The deck's point `k` (a share `t` toward the next), `off` px to the left of its
   * way, `dz` px over its roadway: in the world
   */
  at(k: number, off: number, dz: number, t = 0): Vec3 {
    const { line, bank } = this.deck;
    const j = Math.min(line.length - 1, k + 1);
    const x = line[k][0] + (line[j][0] - line[k][0]) * t;
    const y = line[k][1] + (line[j][1] - line[k][1]) * t;
    const z = line[k][2] + (line[j][2] - line[k][2]) * t;
    const nx =
      this.normals[k][0] + (this.normals[j][0] - this.normals[k][0]) * t;
    const ny =
      this.normals[k][1] + (this.normals[j][1] - this.normals[k][1]) * t;
    const tilt = bank ? bank[k] + (bank[j] - bank[k]) * t : 0;
    return [x + nx * off, -(y + ny * off), z + tilt * off + dz];
  }

  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, color: Rgb) {
    for (const p of [a, b, c, a, c, d]) {
      this.mesh.position.push(p[0], p[1], p[2]);
      this.mesh.color.push(color.r, color.g, color.b);
      this.mesh.look.push(0, 0, 0, 0);
    }
  }

  /**
   * A piece of roadway from the left `from` to the right `to` (px off its axis),
   * from the point `k` (its shares `t0` to `t1` toward the next), drawn in a look
   * (DECK_LOOK: planks, plates)
   */
  roadway(
    k: number,
    [t0, t1]: [number, number],
    [from, to]: [number, number],
    color: Rgb,
    look: number
  ) {
    this.quad(
      this.at(k, from, 0, t0),
      this.at(k, from, 0, t1),
      this.at(k, to, 0, t1),
      this.at(k, to, 0, t0),
      color
    );
    if (look === 0) {
      return;
    }
    const looks = this.mesh.look;
    const span = (this.along[k + 1] ?? this.along[k]) - this.along[k];
    const [s0, s1] = [this.along[k] + span * t0, this.along[k] + span * t1];
    // (une route tordue : le milieu de sa plaque, sa normale lue là une fois courbée)
    const middle = this.at(k, 0, 0, (t0 + t1) / 2);
    [
      [s0, from],
      [s1, from],
      [s1, to],
      [s0, from],
      [s1, to],
      [s0, to],
    ].forEach(([s, off], n) => {
      const v = looks.length - 24 + n * 4;
      const row = look === DECK_LOOK.bent ? middle : [s, off, this.deck.half];
      [looks[v], looks[v + 1], looks[v + 2]] = row;
      looks[v + 3] = look;
    });
  }

  /**
   * A beam from p to q: `wide` across (along `across`, or level and square to it),
   * `high` the other way; its four sides
   */
  beam(
    p: Vec3,
    q: Vec3,
    wide: number,
    high: number,
    color: Rgb,
    across?: Vec3
  ) {
    const dir = unit(sub(q, p));
    const side = unit(across ?? cross(dir, [0, 0, 1]));
    const up = unit(cross(side, dir));
    const corner = (end: Vec3, s: number, u: number): Vec3 => [
      end[0] + (side[0] * s * wide + up[0] * u * high) / 2,
      end[1] + (side[1] * s * wide + up[1] * u * high) / 2,
      end[2] + (side[2] * s * wide + up[2] * u * high) / 2,
    ];
    const ring: [number, number][] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    for (let k = 0; k < 4; k++) {
      const [s0, u0] = ring[k];
      const [s1, u1] = ring[(k + 1) % 4];
      this.quad(
        corner(p, s0, u0),
        corner(p, s1, u1),
        corner(q, s1, u1),
        corner(q, s0, u0),
        color
      );
    }
  }

  /** The point of the line nearest (x, y): its index */
  nearest(x: number, y: number): number {
    let best = 0;
    let apart = Infinity;
    this.deck.line.forEach((p, k) => {
      const d = Math.hypot(p[0] - x, p[1] - y);
      if (d < apart) {
        apart = d;
        best = k;
      }
    });
    return best;
  }

  /** Each segment's rails (bit 1: the left of its way, 2: the right) */
  railed(): Uint8Array {
    const rails = new Uint8Array(this.deck.line.length - 1);
    for (const [from, to, sides] of this.deck.rails) {
      rails.fill(sides, from, Math.min(to, rails.length));
    }
    return rails;
  }
}

/** La bande de bord d'une piste construite, la ligne de son milieu (px, points) */
const BUILT_LINES = { edge: 7, middle: 1.3, dash: 2, lift: 0.35 };
/** Son arrivée : un damier sur un segment, ses cases en long et en travers */
const FINISH = {
  rows: 2,
  columns: 12,
  lift: 0.6,
  colors: [rgb("#f4f2ea"), rgb("#1d1f24")],
};

/** Une piste construite : sa bande de bord, sa ligne pointillée, sur sa chaussée */
function builtLines(deck: IslandDeck, b: DeckBuilder, look: BuiltLook) {
  // (entre des parapets de pierre : jusqu'à leur pied)
  const wide = deck.half + (deck.style === "stone" ? 0 : deck.rim);
  const { edge, middle, dash, lift } = BUILT_LINES;
  const strip = (k: number, from: number, to: number, color: Rgb) =>
    b.quad(
      b.at(k, from, lift),
      b.at(k + 1, from, lift),
      b.at(k + 1, to, lift),
      b.at(k, to, lift),
      color
    );
  for (let k = 0; k < deck.line.length - 1; k++) {
    if (look.edge) {
      const color = look.edge[(k >> 1) % look.edge.length];
      const open =
        deck.open?.find(([from, to]) => k >= from && k < to)?.[2] ?? 0;
      if (!(open & 1)) {
        strip(k, wide, wide - edge, color);
      }
      if (!(open & 2)) {
        strip(k, edge - wide, -wide, color);
      }
    }
    if (look.middle && (k / dash) % 2 < 1) {
      strip(k, middle, -middle, look.middle);
    }
  }
}

function finishLine(deck: IslandDeck, b: DeckBuilder, k: number) {
  const { rows, columns, lift, colors } = FINISH;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const [left, right] = [column, column + 1].map(
        (c) => deck.half - (2 * deck.half * c) / columns
      );
      const [from, to] = [row / rows, (row + 1) / rows];
      b.quad(
        b.at(k, left, lift, from),
        b.at(k, left, lift, to),
        b.at(k, right, lift, to),
        b.at(k, right, lift, from),
        colors[(row + column) % 2]
      );
    }
  }
}

/** A wooden deck on trestle bents */
function trestle(
  deck: IslandDeck,
  b: DeckBuilder,
  look: Look,
  roadway = 0,
  ribbons: readonly RibbonTrack[] = []
) {
  const wide = deck.half + deck.rim;
  const thick = THICK.trestle;
  const segments = deck.line.length - 1;
  const rails = b.railed();
  for (let k = 0; k < segments; k++) {
    // (two pieces a segment, across the deck: a shade in turn, or a look of its own)
    const strips = bentStrips(b, k, wide, ribbons);
    for (let half = 0; half < 2; half++) {
      for (let n = 0; n < strips; n++) {
        b.roadway(
          k,
          [half / 2, (half + 1) / 2],
          [
            wide - (2 * wide * n) / strips,
            wide - (2 * wide * (n + 1)) / strips,
          ],
          look.planks[(k * 7 + half * 3 + (k >> 2)) % look.planks.length],
          strips > 1 ? DECK_LOOK.bent : roadway
        );
      }
    }
    // (its underside too: one flat piece would come through a bent roadway)
    for (let n = 0; n < strips; n++) {
      const [left, right] = [n, n + 1].map(
        (m) => wide - (2 * wide * m) / strips
      );
      b.quad(
        b.at(k, left, -thick),
        b.at(k + 1, left, -thick),
        b.at(k + 1, right, -thick),
        b.at(k, right, -thick),
        look.under
      );
    }
    for (const side of [1, -1]) {
      b.quad(
        b.at(k, side * wide, 0),
        b.at(k + 1, side * wide, 0),
        b.at(k + 1, side * wide, -thick),
        b.at(k, side * wide, -thick),
        look.beam
      );
      if ((rails[k] & (side > 0 ? 1 : 2)) === 0) {
        continue;
      }
      // (the guard rail: a hand rail, a board, a post every other point and at the
      // rail's two ends)
      const off = side * (deck.half + deck.rim / 2);
      b.beam(
        b.at(k, off, RAIL_HEIGHT),
        b.at(k + 1, off, RAIL_HEIGHT),
        RAIL_POST,
        RAIL_POST,
        look.rail
      );
      b.quad(
        b.at(k, off, RAIL_BOARD[0]),
        b.at(k + 1, off, RAIL_BOARD[0]),
        b.at(k + 1, off, RAIL_BOARD[1]),
        b.at(k, off, RAIL_BOARD[1]),
        look.rail
      );
      const bit = side > 0 ? 1 : 2;
      const first = k === 0 || (rails[k - 1] & bit) === 0;
      const last = k === segments - 1 || (rails[k + 1] & bit) === 0;
      for (const end of [0, 1]) {
        if (end === 0 ? first || k % 2 === 0 : last) {
          b.beam(
            b.at(k + end, off, -thick),
            b.at(k + end, off, RAIL_HEIGHT + 1.5),
            RAIL_POST,
            RAIL_POST,
            look.post,
            sub(b.at(k + end, off + 1, 0), b.at(k + end, off, 0))
          );
        }
      }
    }
  }
  for (const k of [0, segments]) {
    b.quad(
      b.at(k, wide, 0),
      b.at(k, -wide, 0),
      b.at(k, -wide, -thick),
      b.at(k, wide, -thick),
      look.beam
    );
  }
  // The trestle bents
  for (const pier of deck.piers) {
    const k = b.nearest(pier[0], pier[1]);
    const across = unit(sub(b.at(k, 1, 0), b.at(k, 0, 0)));
    const under = -thick - CAP / 2;
    b.beam(
      b.at(k, wide + 2, under),
      b.at(k, -wide - 2, under),
      CAP,
      CAP,
      look.beam,
      cross(across, [0, 0, 1])
    );
    const top = -thick - CAP;
    const legs: [Vec3, Vec3][] = [
      [
        b.at(k, deck.half - LEG_INSET, top),
        [pier[3], -pier[4], pier[5] - SUNK],
      ],
      [
        b.at(k, -(deck.half - LEG_INSET), top),
        [pier[6], -pier[7], pier[8] - SUNK],
      ],
    ];
    const along = cross(across, [0, 0, 1]);
    for (const [head, foot] of legs) {
      b.beam(head, foot, LEG, LEG, look.beam, along);
    }
    // (its tiers: a girt and two cross braces each, down to the higher foot)
    const high = Math.min(legs[0][0][2], legs[1][0][2]);
    // (the lowest girt over a kart on the higher foot's ground: it drives between
    // the two legs, the only things that stop it, hub-platforms.ts DECK_PIER)
    const low = Math.max(pier[5], pier[8]) + DECK_PIER.clear;
    const tiers = Math.round((high - low) / TIER);
    const onLeg = ([head, foot]: [Vec3, Vec3], z: number): Vec3 =>
      mix(head, foot, Math.min(1, (head[2] - z) / (head[2] - foot[2] || 1)));
    for (let n = 1; n <= tiers; n++) {
      const z0 = high - ((high - low) * (n - 1)) / tiers - 2;
      const z1 = high - ((high - low) * n) / tiers;
      b.beam(
        onLeg(legs[0], z1),
        onLeg(legs[1], z1),
        GIRT,
        GIRT,
        look.beam,
        along
      );
      b.beam(
        onLeg(legs[0], z0),
        onLeg(legs[1], z1),
        BRACE,
        BRACE,
        look.brace,
        along
      );
      b.beam(
        onLeg(legs[1], z0),
        onLeg(legs[0], z1),
        BRACE,
        BRACE,
        look.brace,
        along
      );
    }
  }
}

/** How much the deck's line turns round segment k (rad, positive: to its left) */
function bendAt(line: IslandDeck["line"], k: number): number {
  const heading = (i: number) => {
    const at = Math.min(Math.max(i, 0), line.length - 2);
    return Math.atan2(
      -(line[at + 1][1] - line[at][1]),
      line[at + 1][0] - line[at][0]
    );
  };
  const turn = heading(k + BEND.reach) - heading(k - BEND.reach);
  return Math.atan2(Math.sin(turn), Math.cos(turn));
}

/** The boards of a deck's bends, on its outer rail: two chevrons each, the lap's way */
function bendBoards(deck: IslandDeck, b: DeckBuilder) {
  const rails = b.railed();
  const [z0, z1] = BEND.z;
  for (let k = 0; k < rails.length; k += 2) {
    const turn = bendAt(deck.line, k);
    if (Math.abs(turn) < BEND.turn) {
      continue;
    }
    const side = turn > 0 ? -1 : 1;
    if ((rails[k] & (side > 0 ? 1 : 2)) === 0) {
      continue;
    }
    const off = side * (deck.half + deck.rim / 2);
    const face = off - side * 0.4;
    const at = (t: number, z: number, across = off) => b.at(k, across, z, t);
    b.quad(
      at(0.06, z0),
      at(0.94, z0),
      at(0.94, z1),
      at(0.06, z1),
      BEND_LOOK.board
    );
    const [low, mid, high] = [z0 + 1, (z0 + z1) / 2, z1 - 1];
    for (const t of [0.26, 0.64]) {
      const [back, tip] = [t - BEND.chevron, t + BEND.chevron];
      for (const end of [low, high]) {
        b.quad(
          at(back, end, face),
          at(back + BEND.bar, end, face),
          at(tip + BEND.bar, mid, face),
          at(tip, mid, face),
          BEND_LOOK.chevron
        );
      }
    }
  }
}

/** A trestle's or an iron deck's colours and its roadway's look, by its circuit */
function trestleLook(deck: IslandDeck): {
  look: BuiltLook;
  roadway: number;
} {
  if (deck.id.startsWith("archipel-")) {
    const look = BUILT_LOOKS[deck.id.split("-")[1]] ?? BUILT_LOOKS["wood"];
    return { look, roadway: look.edge ? 0 : DECK_LOOK.planks };
  }
  const lava = deck.id.startsWith("lw-");
  if (deck.style !== "iron") {
    return lava
      ? { look: LAVA_WOOD, roadway: DECK_LOOK.lavaPlanks }
      : { look: WOOD, roadway: DECK_LOOK.planks };
  }
  if (lava) {
    const look = { ...IRON, planks: [IRON_PLATES.lava] };
    return { look, roadway: DECK_LOOK.lavaPlates };
  }
  if (deck.id.startsWith("gorge-")) {
    const look = { ...IRON, planks: [IRON_PLATES.gorge] };
    return { look, roadway: DECK_LOOK.brass };
  }
  return { look: IRON, roadway: DECK_LOOK.factory };
}

/**
 * The points of a deck of `segments` segments that carry a lantern on each parapet:
 * its second and its last but one, and between them every LANTERN_EVERY segments
 * or so (decks.py lantern_points: the same, their light on the glow map)
 */
export function lanternPoints(segments: number): number[] {
  if (segments < 4) {
    return [];
  }
  const n = Math.max(1, Math.ceil((segments - 2) / LANTERN_EVERY));
  const points = new Set<number>();
  for (let i = 0; i <= n; i++) {
    points.add(Math.floor(1 + (i * (segments - 2)) / n + 0.5));
  }
  return [...points].sort((a, b) => a - b);
}

/**
 * A stone deck on piers and arches. With the ground under its two edges
 * (`deck.ground`), what is drawn under its roadway is what a kart meets there
 * (hub-tunnels.ts: under PLATFORM_HEADROOM px between the ground and the roadway,
 * a wall): its sides come down to the ground where a kart cannot pass, and its
 * soffit stays UNDER_CLEAR px over the ground where it can (no haunch of an arch
 * drawn through the kart's way: a low bridge is a flat lintel, a high viaduct keeps
 * its arches). Dressed in the gorge's brass: a string course under the parapets, a
 * keystone at each arch's crown, a collar and a medallion at each pier, amber
 * lanterns on the parapets (glowing: lit at night).
 */
function stone(deck: IslandDeck, b: DeckBuilder, look: StoneLook = STONE) {
  const parapet = look.height ?? PARAPET;
  const wide = deck.half + deck.rim;
  const thick = THICK.stone;
  const segments = deck.line.length - 1;
  const rails = b.railed();
  // Its supports along the line: its two ends, its piers (their room under the deck)
  const supports = deck.piers
    .map((pier) => ({
      s: b.along[b.nearest(pier[0], pier[1])],
      room: pier[2] - Math.max(pier[5], pier[8]),
    }))
    .sort((p, q) => p.s - q.s);
  const stations = [
    { s: 0, room: supports[0]?.room ?? 0 },
    ...supports,
    { s: b.along[segments], room: supports.at(-1)?.room ?? 0 },
  ];
  /** The arch's underside at a point: this far under the roadway (px) */
  const arch = (k: number): number => {
    const s = b.along[k];
    let n = 0;
    while (n + 2 < stations.length && stations[n + 1].s <= s) {
      n++;
    }
    const [from, to] = [stations[n], stations[n + 1]];
    const span = to.s - from.s || 1;
    const rise = Math.min(
      span * ARCH_RISE,
      Math.min(from.room, to.room) - thick - 8
    );
    if (rise < 4) {
      return thick;
    }
    const u = (2 * (s - from.s)) / span - 1;
    return thick + rise * (1 - Math.sqrt(Math.max(0, 1 - u * u)));
  };
  /**
   * The underside under an edge (`side` 1: the left of its way): the arch's, but
   * down to the ground where a kart cannot pass, and over a kart where it can
   */
  const drop = (k: number, side: number): number => {
    const ground = deck.ground?.[k]?.[side > 0 ? 0 : 1];
    if (ground === undefined) {
      return arch(k);
    }
    const room = b.at(k, side * wide, 0)[2] - ground;
    return room < PLATFORM_HEADROOM
      ? Math.max(thick, room + SUNK)
      : Math.max(thick, Math.min(arch(k), room - UNDER_CLEAR));
  };
  /**
   * The slabs' edge lifted over the ground where it stands a hair over the roadway
   * (an abutment on a plateau a pixel higher on one side: the grass showed through
   * the slabs there); SLAB_LIFT px at most, nothing a kart feels
   */
  const lift = (k: number, side: number): number => {
    const ground = deck.ground?.[k]?.[side > 0 ? 0 : 1];
    if (ground === undefined) {
      return 0;
    }
    const over = ground + 0.4 - b.at(k, side * wide, 0)[2];
    return over > 0 && over <= SLAB_LIFT ? over : 0;
  };
  /** Au ras du sol de ce côté : personne ne passe dessous */
  const low = (k: number, side: number): boolean => {
    const ground = deck.ground?.[k]?.[side > 0 ? 0 : 1];
    return (
      ground !== undefined &&
      b.at(k, side * wide, 0)[2] - ground < PLATFORM_HEADROOM
    );
  };
  for (let k = 0; k < segments; k++) {
    b.quad(
      b.at(k, wide, lift(k, 1)),
      b.at(k + 1, wide, lift(k + 1, 1)),
      b.at(k + 1, -wide, lift(k + 1, -1)),
      b.at(k, -wide, lift(k, -1)),
      look.slabs[(k >> 1) % 2]
    );
    b.quad(
      b.at(k, wide, -drop(k, 1)),
      b.at(k + 1, wide, -drop(k + 1, 1)),
      b.at(k + 1, -wide, -drop(k + 1, -1)),
      b.at(k, -wide, -drop(k, -1)),
      look.under
    );
    for (const side of [1, -1]) {
      b.quad(
        b.at(k, side * wide, 0),
        b.at(k + 1, side * wide, 0),
        b.at(k + 1, side * wide, -drop(k + 1, side)),
        b.at(k, side * wide, -drop(k, side)),
        look.side
      );
      // (the string course: a band of brass along the side, under the parapet)
      const proud = side * (wide + 0.4);
      b.quad(
        b.at(k, proud, -1),
        b.at(k + 1, proud, -1),
        b.at(k + 1, proud, -2.6),
        b.at(k, proud, -2.6),
        look.brass
      );
      if ((rails[k] & (side > 0 ? 1 : 2)) === 0) {
        continue;
      }
      const inner = side * deck.half;
      const outer = side * wide;
      b.quad(
        b.at(k, inner, 0),
        b.at(k + 1, inner, 0),
        b.at(k + 1, inner, parapet),
        b.at(k, inner, parapet),
        look.barrier && low(k, side)
          ? look.barrier[(k >> 1) % look.barrier.length]
          : look.parapet
      );
      b.quad(
        b.at(k, inner, parapet),
        b.at(k + 1, inner, parapet),
        b.at(k + 1, outer, parapet),
        b.at(k, outer, parapet),
        look.barrier ? look.keystone : look.slabs[0]
      );
      b.quad(
        b.at(k, outer, 0),
        b.at(k + 1, outer, 0),
        b.at(k + 1, outer, parapet),
        b.at(k, outer, parapet),
        look.side
      );
    }
  }
  // A parapet's own end where it stops along the way (an opening: the paddock's)
  for (let k = 1; k < segments; k++) {
    for (const side of [1, -1]) {
      if (((rails[k - 1] ^ rails[k]) & (side > 0 ? 1 : 2)) !== 0) {
        b.quad(
          b.at(k, side * deck.half, 0),
          b.at(k, side * wide, 0),
          b.at(k, side * wide, parapet),
          b.at(k, side * deck.half, parapet),
          look.side
        );
      }
    }
  }
  // Its two ends: the deck's section under the roadway, and each parapet's own end.
  // Nothing across the roadway (what is drawn there would be a wall driven through)
  for (const k of [0, segments]) {
    b.quad(
      b.at(k, wide, 0),
      b.at(k, -wide, 0),
      b.at(k, -wide, -drop(k, -1)),
      b.at(k, wide, -drop(k, 1)),
      look.side
    );
    const sides = rails[Math.min(k, segments - 1)];
    for (const side of [1, -1]) {
      if ((sides & (side > 0 ? 1 : 2)) === 0) {
        continue;
      }
      b.quad(
        b.at(k, side * deck.half, 0),
        b.at(k, side * wide, 0),
        b.at(k, side * wide, parapet),
        b.at(k, side * deck.half, parapet),
        look.side
      );
    }
  }
  /** The deck's way at a point (world, unit, level) */
  const way = (k: number): Vec3 =>
    unit(
      sub(b.at(Math.min(segments, k + 1), 0, 0), b.at(Math.max(0, k - 1), 0, 0))
    );
  // A keystone at each arch's crown, proud of both sides
  for (let n = 0; n + 1 < stations.length; n++) {
    const middle = (stations[n].s + stations[n + 1].s) / 2;
    let k = 0;
    while (k < segments && b.along[k] < middle) {
      k++;
    }
    for (const side of [1, -1]) {
      const proud = side * (wide + 0.9);
      b.beam(
        b.at(k, proud, 1.5),
        b.at(k, proud, -Math.min(drop(k, side), thick + 2) - 1),
        7,
        1.8,
        look.keystone,
        way(k)
      );
    }
  }
  for (const [n, pier] of deck.piers.entries()) {
    const k = b.nearest(pier[0], pier[1]);
    const across = unit(sub(b.at(k, 1, 0), b.at(k, 0, 0)));
    const along = cross(across, [0, 0, 1]);
    const mid: Vec3 = [
      (pier[3] + pier[6]) / 2,
      -(pier[4] + pier[7]) / 2,
      Math.min(pier[5], pier[8]) - SUNK,
    ];
    const length =
      Math.hypot(pier[6] - pier[3], pier[7] - pier[4]) + 2 * DECK_PIER.beyond;
    const top = pier[2] - thick - 1;
    const open = deck.columns?.includes(n) ?? false;
    if (open) {
      // (deux colonnes, un chapeau sous le tablier : la rue passe entre elles)
      const side = DECK_PIER.pillar;
      const cap = top - PILLAR_CAP;
      for (const foot of [3, 6]) {
        const [x, y] = [pier[foot], -pier[foot + 1]];
        const low = pier[foot + 2] - SUNK;
        b.beam([x, y, low], [x, y, cap], side, side, look.shaft, along);
        b.beam(
          [x, y, low],
          [x, y, low + SUNK + 3],
          side + 3,
          side + 3,
          look.brass,
          along
        );
        b.beam(
          [x, y, cap - 3],
          [x, y, cap],
          side + 3,
          side + 3,
          look.brass,
          along
        );
      }
      b.beam(
        [mid[0], mid[1], cap],
        [mid[0], mid[1], top],
        SHAFT,
        length + 4,
        look.shaft,
        along
      );
    } else {
      b.beam(mid, [mid[0], mid[1], top], SHAFT, length, look.shaft, along);
    }
    // (a collar of brass under the deck; a medallion on each side over the pier)
    if (!open && top - mid[2] > 14) {
      b.beam(
        [mid[0], mid[1], top - 5],
        [mid[0], mid[1], top - 2.5],
        SHAFT + 1.6,
        length + 1.6,
        look.brass,
        along
      );
    }
    for (const side of [1, -1]) {
      const ring = Array.from({ length: 8 }, (_, n): Vec3 => {
        const a = ((n + 0.5) / 8) * Math.PI * 2;
        const at = b.at(k, side * (wide + 0.6), 3.4 + Math.sin(a) * 4.2);
        const w = way(k);
        return [
          at[0] + w[0] * Math.cos(a) * 4.2,
          at[1] + w[1] * Math.cos(a) * 4.2,
          at[2],
        ];
      });
      b.quad(ring[0], ring[1], ring[2], ring[3], look.brass);
      b.quad(ring[0], ring[3], ring[4], ring[7], look.brass);
      b.quad(ring[4], ring[5], ring[6], ring[7], look.brass);
    }
  }
  // The lanterns on the parapets: an iron post, an amber glass (glowing), a cap
  for (const k of lanternPoints(segments)) {
    for (const side of [1, -1]) {
      if ((rails[Math.min(k, segments - 1)] & (side > 0 ? 1 : 2)) === 0) {
        continue;
      }
      const off = side * (deck.half + deck.rim / 2);
      const w = way(k);
      b.beam(
        b.at(k, off, parapet),
        b.at(k, off, parapet + LANTERN.post),
        1.3,
        1.3,
        look.iron,
        w
      );
      b.beam(
        b.at(k, off, parapet + LANTERN.post),
        b.at(k, off, parapet + LANTERN.post + LANTERN.glass),
        3.2,
        3.2,
        look.lamp,
        w
      );
      const lid = parapet + LANTERN.post + LANTERN.glass;
      b.beam(
        b.at(k, off, lid),
        b.at(k, off, lid + 1.4),
        4.4,
        4.4,
        look.brass,
        w
      );
      // (the cap's top: seen from the kart's camera, over it)
      const corner = (across: number, ahead: number): Vec3 => {
        const at = b.at(k, off + across * 2.2, lid + 1.4);
        return [at[0] + w[0] * ahead * 2.2, at[1] + w[1] * ahead * 2.2, at[2]];
      };
      b.quad(
        corner(-1, -1),
        corner(1, -1),
        corner(1, 1),
        corner(-1, 1),
        look.brass
      );
    }
  }
}

/** A small number in [0, 1) from an integer (a plank's own askew) */
function jitter(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43_758.5453;
  return v - Math.floor(v);
}

/**
 * A rope bridge (see the module): its planks, stringers, hand ropes, carrying cables
 * and hangers between its two portals (its piers, decks.py `_portals`), their
 * backstays
 */
function suspended(deck: IslandDeck, b: DeckBuilder) {
  const wide = deck.half + deck.rim;
  const segments = deck.line.length - 1;
  const length = b.along[segments] || 1;
  const rails = b.railed();
  // The planks: loose, a gap between them, each a hair askew and of its own length
  for (let k = 0; k < segments; k++) {
    for (let n = 0; n < PLANK.perSegment; n++) {
      const id = k * PLANK.perSegment + n;
      const t0 = (n + PLANK.gap / 2) / PLANK.perSegment;
      const t1 = (n + 1 - PLANK.gap / 2) / PLANK.perSegment;
      const left = wide - 1 - jitter(id) * 2;
      const right = -(wide - 1 - jitter(id + 0.5) * 2);
      // (askew: one end a little higher, the whole a little up or down)
      const lift = (jitter(id + 0.25) - 0.5) * 0.7;
      const tilt = (jitter(id + 0.75) - 0.5) * 0.5;
      const shade = ROPE.planks[Math.floor(jitter(id + 0.4) * 4)];
      const top = (off: number, t: number): Vec3 =>
        b.at(k, off, lift + (tilt * off) / wide, t);
      const low = (off: number, t: number): Vec3 => {
        const p = top(off, t);
        return [p[0], p[1], p[2] - PLANK.thick];
      };
      b.quad(
        top(left, t0),
        top(left, t1),
        top(right, t1),
        top(right, t0),
        shade
      );
      b.quad(
        low(left, t0),
        low(left, t1),
        low(right, t1),
        low(right, t0),
        ROPE.under
      );
      for (const t of [t0, t1]) {
        b.quad(top(left, t), top(right, t), low(right, t), low(left, t), shade);
      }
    }
    // (the two stringers under them)
    for (const side of [1, -1]) {
      const off = side * (deck.half - STRINGER.inset);
      const dz = -PLANK.thick - STRINGER.size / 2;
      b.beam(
        b.at(k, off, dz),
        b.at(k + 1, off, dz),
        STRINGER.size,
        STRINGER.size,
        ROPE.under
      );
    }
  }
  /** A cable's place at a point: off its way (px), over the planks */
  const cable = (k: number, side: number): Vec3 => {
    const u = (2 * b.along[k]) / length - 1;
    const off =
      deck.half + deck.rim / 2 + 1 + (deck.rim / 2 + PORTAL_OUT) * u * u;
    return b.at(k, side * off, CABLE.low + (PORTAL - CABLE.low) * u * u);
  };
  for (const side of [1, -1]) {
    const bit = side > 0 ? 1 : 2;
    const rope = side * (deck.half + deck.rim / 2);
    for (let k = 0; k < segments; k++) {
      // (the hand ropes, where it is railed)
      if (rails[k] & bit) {
        for (const height of ROPES.heights) {
          b.beam(
            b.at(k, rope, height),
            b.at(k + 1, rope, height),
            ROPES.size,
            ROPES.size,
            ROPE.rope
          );
        }
      }
      b.beam(
        cable(k, side),
        cable(k + 1, side),
        CABLE.size,
        CABLE.size,
        ROPE.cable
      );
    }
    // (a hanger at each inner point: from the cable down to the planks' end)
    for (let k = 1; k < segments; k++) {
      b.beam(
        cable(k, side),
        b.at(k, rope, -PLANK.thick),
        CABLE.hanger,
        CABLE.hanger,
        ROPE.rope
      );
    }
  }
  // The portals: two posts on the ground, a lintel over the way, a cap on each post;
  // the cables' backstays down to a stake behind
  const ends = [0, segments];
  deck.piers.forEach((pier, n) => {
    const k = ends[Math.min(n, 1)];
    const out = n === 0 ? -1 : 1;
    const way = unit(
      sub(b.at(Math.min(segments, k + 1), 0, 0), b.at(Math.max(0, k - 1), 0, 0))
    );
    const top = pier[2];
    const feet: Vec3[] = [
      [pier[3], -pier[4], pier[5] - SUNK],
      [pier[6], -pier[7], pier[8] - SUNK],
    ];
    for (const foot of feet) {
      b.beam(
        foot,
        [foot[0], foot[1], top + 2],
        POST.size,
        POST.size,
        ROPE.post,
        way
      );
      // (the backstay: from the post's top out behind the portal to its stake)
      const stake: Vec3 = [
        foot[0] + way[0] * out * POST.stake,
        foot[1] + way[1] * out * POST.stake,
        foot[2],
      ];
      b.beam(
        [foot[0], foot[1], top - 1],
        [stake[0], stake[1], stake[2] + 4],
        CABLE.size,
        CABLE.size,
        ROPE.cable
      );
      b.beam(
        [stake[0], stake[1], stake[2] - 1],
        [stake[0], stake[1], stake[2] + 6],
        2.6,
        2.6,
        ROPE.post,
        way
      );
    }
    const [a, c] = feet;
    const across = unit([c[0] - a[0], c[1] - a[1], 0]);
    const reach = POST.size;
    b.beam(
      [a[0] - across[0] * reach, a[1] - across[1] * reach, top],
      [c[0] + across[0] * reach, c[1] + across[1] * reach, top],
      POST.lintel,
      POST.lintel,
      ROPE.lintel,
      cross(across, [0, 0, 1])
    );
    // (a second, thinner bar under the lintel)
    b.beam(
      [a[0], a[1], top - 7],
      [c[0], c[1], top - 7],
      2,
      2,
      ROPE.lintel,
      cross(across, [0, 0, 1])
    );
  });
}

/**
 * Each pass of a helix's line at an angle round its centre (radians, the map's): its
 * point k and its share t toward the next
 */
export function helixPasses(
  deck: IslandDeck,
  angle: number
): { k: number; t: number }[] {
  const [cx, cy] = deck.mast;
  const line = deck.line;
  const out: { k: number; t: number }[] = [];
  let prev = Math.atan2(line[0][1] - cy, line[0][0] - cx);
  for (let k = 0; k + 1 < line.length; k++) {
    // (the next point's angle, unwrapped from this one's)
    let next = Math.atan2(line[k + 1][1] - cy, line[k + 1][0] - cx);
    next = prev + Math.atan2(Math.sin(next - prev), Math.cos(next - prev));
    const turns = Math.ceil((Math.min(prev, next) - angle) / (2 * Math.PI));
    const at = angle + turns * 2 * Math.PI;
    if (at <= Math.max(prev, next) && next !== prev) {
      const t = (at - prev) / (next - prev);
      if (t >= 0 && (t < 1 || k + 2 === line.length)) {
        out.push({ k, t: Math.min(1, t) });
      }
    }
    prev = next;
  }
  return out;
}

/**
 * A segment of roadway bent by a ribbon (`warpDeckMesh`): a flat face's two triangles
 * leave the twisted surface the karts are drawn on (by up to 2 px: their wheels sank
 * in it). Cut across in as many strips as it takes to stay within this (px)
 */
const BENT_GAP = 0.25;
const BENT_STRIPS = 12;

/** The strips across a deck's segment `k`, drawn bent by the ribbons (1: flat) */
function bentStrips(
  b: DeckBuilder,
  k: number,
  wide: number,
  ribbons: readonly RibbonTrack[]
): number {
  if (ribbons.length === 0) {
    return 1;
  }
  const corners = [b.at(k, wide, 0), b.at(k + 1, wide, 0)];
  corners.push(b.at(k + 1, -wide, 0), b.at(k, -wide, 0));
  const flat = corners.flat();
  if (!warpDeckMesh(flat, ribbons)) {
    return 1;
  }
  // (how far apart the middles of its two diagonals are drawn: twice the gap)
  const apart = Math.hypot(
    ...[0, 1, 2].map((c) => flat[c] + flat[6 + c] - flat[3 + c] - flat[9 + c])
  );
  return Math.min(BENT_STRIPS, Math.max(1, Math.ceil(apart / 4 / BENT_GAP)));
}

/** A spiral ramp of steel on its columns and its mast */
function helix(
  deck: IslandDeck,
  b: DeckBuilder,
  look: typeof STEEL_LOOK,
  roadway = 0,
  ribbons: readonly RibbonTrack[] = []
) {
  const wide = deck.half + deck.rim;
  const thick = HELIX.thick;
  const segments = deck.line.length - 1;
  const rails = b.railed();
  for (let k = 0; k < segments; k++) {
    const strips = bentStrips(b, k, wide, ribbons);
    for (let n = 0; n < strips; n++) {
      b.roadway(
        k,
        [0, 1],
        [wide - (2 * wide * n) / strips, wide - (2 * wide * (n + 1)) / strips],
        look.plates[roadway > 0 ? 0 : (k >> 1) % 2],
        strips > 1 ? DECK_LOOK.bent : roadway
      );
    }
    b.quad(
      b.at(k, wide, -thick),
      b.at(k + 1, wide, -thick),
      b.at(k + 1, -wide, -thick),
      b.at(k, -wide, -thick),
      look.under
    );
    for (const side of [1, -1]) {
      if ((rails[k] & (side > 0 ? 1 : 2)) === 0) {
        b.quad(
          b.at(k, side * wide, 0),
          b.at(k + 1, side * wide, 0),
          b.at(k + 1, side * wide, -thick),
          b.at(k, side * wide, -thick),
          look.edge
        );
        continue;
      }
      // (its wall: banded toward the way, a thin neon strip along its top's inner
      // edge, the rest of its top sloping down outward to the plates' underside,
      // dark steel banded yellow and black: as many faces as a flat top and an
      // upright outer side)
      const inner = side * (deck.half + 1);
      const lit = inner + side * HELIX.neon;
      b.quad(
        b.at(k, inner, 0),
        b.at(k + 1, inner, 0),
        b.at(k + 1, inner, HELIX.wall),
        b.at(k, inner, HELIX.wall),
        look.hazard[k % 2]
      );
      b.quad(
        b.at(k, inner, HELIX.wall),
        b.at(k + 1, inner, HELIX.wall),
        b.at(k + 1, lit, HELIX.wall),
        b.at(k, lit, HELIX.wall),
        look.neon
      );
      b.quad(
        b.at(k, lit, HELIX.wall),
        b.at(k + 1, lit, HELIX.wall),
        b.at(k + 1, side * wide, -thick),
        b.at(k, side * wide, -thick),
        k % 4 < 2 ? look.hazard[k % 2] : look.wall
      );
    }
  }
  for (const k of [0, segments]) {
    b.quad(
      b.at(k, wide, 0),
      b.at(k, -wide, 0),
      b.at(k, -wide, -thick),
      b.at(k, wide, -thick),
      look.edge
    );
  }
  if (!deck.mast) {
    return;
  }
  // Its columns: straight, from under the ground to over the highest floor at their
  // angle, banded at their feet; a bracket under each floor passing them
  const [cx, cy, mastTop, mastGround, mastSide] = deck.mast;
  for (const pier of deck.piers) {
    for (const [k, side] of [
      [3, 1],
      [6, -1],
    ]) {
      const [fx, fy, fz] = [pier[k], pier[k + 1], pier[k + 2]];
      const angle = Math.atan2(fy - cy, fx - cx);
      // (square to its radius, in the world: y turned over)
      const radial: Vec3 = [Math.cos(angle), -Math.sin(angle), 0];
      const band = fz + HELIX.band;
      b.beam(
        [fx, -fy, fz - SUNK],
        [fx, -fy, band],
        HELIX.column,
        HELIX.column,
        look.hazard[0],
        radial
      );
      b.beam(
        [fx, -fy, band],
        [fx, -fy, pier[2] + HELIX.cap],
        HELIX.column,
        HELIX.column,
        look.column,
        radial
      );
      for (const { k: at, t } of helixPasses(deck, angle)) {
        const edge = b.at(at, side * wide, -thick - HELIX.bracket / 2, t);
        b.beam(
          [fx, -fy, edge[2]],
          edge,
          HELIX.bracket,
          HELIX.bracket,
          look.bracket
        );
      }
    }
  }
  b.beam(
    [cx, -cy, mastGround - SUNK],
    [cx, -cy, mastGround + HELIX.band],
    mastSide,
    mastSide,
    look.hazard[0],
    [1, 0, 0]
  );
  b.beam(
    [cx, -cy, mastGround + HELIX.band],
    [cx, -cy, mastTop],
    mastSide,
    mastSide,
    look.mast,
    [1, 0, 0]
  );
  b.beam(
    [cx, -cy, mastTop],
    [cx, -cy, mastTop + HELIX.beacon],
    HELIX.beacon,
    HELIX.beacon,
    look.beacon,
    [1, 0, 0]
  );
}

/**
 * The lanterns of a mine's deck (`mine`): their glass' middle (world x, y, z), on its
 * rails' posts at lanternPoints, a side in turn (the left first), where railed
 * (hub-lamps.ts hangs its lights there)
 */
export function mineLanterns(deck: IslandDeck): Vec3[] {
  const b = new DeckBuilder(deck);
  const segments = deck.line.length - 1;
  const rails = b.railed();
  const out: Vec3[] = [];
  lanternPoints(segments).forEach((k, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    if ((rails[Math.min(k, segments - 1)] & (side > 0 ? 1 : 2)) === 0) {
      return;
    }
    const off = side * (deck.half + deck.rim / 2);
    out.push(
      b.at(k, off, RAIL_HEIGHT + MINE_LANTERN.post + MINE_LANTERN.glass / 2)
    );
  });
  return out;
}

/**
 * A mine's deck's dress (`mine`): its two tracks of rails on its planks (flat iron
 * strips, a sleeper every other point), its lanterns on its rails' posts
 */
function mineRails(deck: IslandDeck, b: DeckBuilder) {
  const segments = deck.line.length - 1;
  const { tracks, gauge, width, lift } = MINE_RAILS;
  for (let k = 0; k < segments; k++) {
    for (const track of [-tracks, tracks]) {
      for (const rail of [-gauge, gauge]) {
        const off = track + rail;
        b.quad(
          b.at(k, off - width / 2, lift),
          b.at(k + 1, off - width / 2, lift),
          b.at(k + 1, off + width / 2, lift),
          b.at(k, off + width / 2, lift),
          (k + (rail > 0 ? 1 : 0)) % 3 === 0
            ? MINE_RAILS.shine
            : MINE_RAILS.iron
        );
      }
      if (k % 2 === 0) {
        const t0 = 0.35;
        const t1 = 0.65;
        b.quad(
          b.at(k, track - gauge - 2.5, lift / 2, t0),
          b.at(k, track - gauge - 2.5, lift / 2, t1),
          b.at(k, track + gauge + 2.5, lift / 2, t1),
          b.at(k, track + gauge + 2.5, lift / 2, t0),
          MINE_RAILS.sleeper
        );
      }
    }
  }
  const rails = b.railed();
  lanternPoints(segments).forEach((k, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    if ((rails[Math.min(k, segments - 1)] & (side > 0 ? 1 : 2)) === 0) {
      return;
    }
    const off = side * (deck.half + deck.rim / 2);
    const top = RAIL_HEIGHT + MINE_LANTERN.post;
    b.beam(
      b.at(k, off, RAIL_HEIGHT),
      b.at(k, off, top),
      1.1,
      1.1,
      MINE_WOOD.post
    );
    b.beam(
      b.at(k, off, top),
      b.at(k, off, top + MINE_LANTERN.glass),
      2.6,
      2.6,
      MINE_LANTERN.lamp
    );
  });
}

/**
 * A lip's or a reception's bands: yellow and black across its roadway, the last
 * LIP_BANDS.length px before that end
 */
function lipBands(deck: IslandDeck, b: DeckBuilder) {
  const segments = deck.line.length - 1;
  const half = deck.half;
  for (const end of [deck.lip, deck.catch]) {
    if (!end) {
      continue;
    }
    const k = end === "start" ? 0 : segments - 1;
    const length = b.along[k + 1] - b.along[k] || 1;
    const share = Math.min(1, LIP_BANDS.length / length);
    const [t0, t1] = end === "start" ? [0, share] : [1 - share, 1];
    for (let n = 0; n < LIP_BANDS.count; n++) {
      const o0 = half - (2 * half * n) / LIP_BANDS.count;
      const o1 = half - (2 * half * (n + 1)) / LIP_BANDS.count;
      b.quad(
        b.at(k, o0, LIP_BANDS.lift, t0),
        b.at(k, o0, LIP_BANDS.lift, t1),
        b.at(k, o1, LIP_BANDS.lift, t1),
        b.at(k, o1, LIP_BANDS.lift, t0),
        STEEL_LOOK.hazard[n % 2]
      );
    }
  }
}

/**
 * A deck's triangles, in its style, flat; `ribbons`: those that will bend it
 * (`warpDeckMesh`), its roadway cut finer where they twist it
 */
export function deckMesh(
  deck: IslandDeck,
  ribbons: readonly RibbonTrack[] = []
): DeckMesh {
  const builder = new DeckBuilder(deck);
  switch (deck.style) {
    case "stone": {
      if (deck.id.startsWith("riviera-")) {
        const bridge = deck.id.startsWith("riviera-pont");
        stone(deck, builder, bridge ? RIVIERA_BRIDGE : RIVIERA_STONE);
        builtLines(deck, builder, bridge ? RIVIERA_WAY : RIVIERA_ROAD);
        if (deck.finish !== undefined) {
          finishLine(deck, builder, deck.finish);
        }
      } else {
        stone(deck, builder);
      }

      break;
    }
    case "suspended": {
      suspended(deck, builder);

      break;
    }
    case "helix": {
      // (dans le volcan, des plaques plus claires que les murs et la brume du cratère)
      const look = deck.id.startsWith("lw-") ? LAVA_STEEL : STEEL_LOOK;
      helix(deck, builder, look, DECK_LOOK.bare);

      break;
    }
    case "minehelix": {
      helix(deck, builder, MINE_HELIX);

      break;
    }
    case "alien": {
      helix(deck, builder, ALIEN_LOOK);

      break;
    }
    case "orbital": {
      helix(deck, builder, ORBITAL_LOOK, 0, ribbons);

      break;
    }
    case "mine": {
      trestle(deck, builder, MINE_WOOD);
      mineRails(deck, builder);

      break;
    }
    default: {
      const { look, roadway } = trestleLook(deck);
      trestle(deck, builder, look, roadway, ribbons);
      builtLines(deck, builder, look);
      if (deck.finish !== undefined) {
        finishLine(deck, builder, deck.finish);
      }
      if (deck.id.startsWith("lw-")) {
        bendBoards(deck, builder);
      }
    }
  }
  lipBands(deck, builder);
  return builder.mesh;
}

interface Drawn {
  near: Mesh;
  far: Mesh;
  /** Its middle (world x, y), its reach round it (px) */
  x: number;
  y: number;
  radius: number;
  /** A suspended deck's sway (`swayOf`); none: it never moves */
  sway: Sway | null;
  /** How far out of sight with Lava Works' bowl (hub-crater-cull.ts BowlLevel) */
  bowl: BowlLevel;
  /**
   * Shut in (le Vaisseau alien's, in its hull: hub-mothership.ts): never drawn in the
   * far pass, the hull's far model hiding it
   */
  enclosed: boolean;
  /** In a volume apart (la Station orbitale's): drawn only while `apartShown` */
  apart: boolean;
}

/**
 * A deck's triangles (world positions, three numbers a vertex) bent by the ribbons
 * over its strip (world/antigravity.ts: loops, twisted roads), in place: the
 * vertices on a ribbon moved to where the karts are drawn on it. True when any was
 */
export function warpDeckMesh(
  position: number[],
  ribbons: readonly RibbonTrack[]
): boolean {
  if (ribbons.length === 0) {
    return false;
  }
  const point = [0, 0, 0];
  let bent = false;
  for (let v = 0; v < position.length; v += 3) {
    point[0] = position[v];
    point[1] = position[v + 1];
    point[2] = position[v + 2];
    for (const ribbon of ribbons) {
      if (bendOnRibbon(ribbon, point)) {
        position[v] = point[0];
        position[v + 1] = point[1];
        position[v + 2] = point[2];
        bent = true;
        break;
      }
    }
  }
  return bent;
}

/** The twisted plates' looks (DECK_LOOK.bent): their plate's middle to its normal */
export function bendDeckLooks(look: number[], ribbons: readonly RibbonTrack[]) {
  for (let v = 0; v < look.length; v += 4) {
    if (look[v + 3] !== DECK_LOOK.bent) {
      continue;
    }
    const foot = look.slice(v, v + 3);
    const top = [foot[0], foot[1], foot[2] + 1];
    warpDeckMesh(foot, ribbons);
    warpDeckMesh(top, ribbons);
    for (let c = 0; c < 3; c++) {
      look[v + c] = top[c] - foot[c];
    }
  }
}

/** A suspended deck's sway: its vertices at rest, how much each sways, which way */
interface Sway {
  rest: Float32Array;
  /** Each vertex's share (0 at the portals and beyond, 1 at mid-span) */
  share: Float32Array;
  /** Across its way (world x, y: from its first end to its last, to the left) */
  nx: number;
  ny: number;
  /** Its phase (s): no two decks in step */
  phase: number;
}

/**
 * A suspended deck's sway: each vertex's share of it, from its place along the deck's
 * chord between its two ends (sin: none at the portals, whole at mid-span)
 */
export function swayOf(deck: IslandDeck, position: ArrayLike<number>): Sway {
  const a = deck.line[0];
  const b = deck.line.at(-1);
  const dx = b[0] - a[0];
  const dy = -(b[1] - a[1]);
  const length = Math.hypot(dx, dy) || 1;
  const share = new Float32Array(position.length / 3);
  for (let v = 0; v < share.length; v++) {
    const u =
      ((position[v * 3] - a[0]) * dx + (position[v * 3 + 1] + a[1]) * dy) /
      (length * length);
    share[v] = u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0;
  }
  return {
    rest: Float32Array.from(position),
    share,
    nx: -dy / length,
    ny: dx / length,
    phase: (a[0] * 0.013 + a[1] * 0.007) % SWAY.period,
  };
}

/** The island's decks in the scene: a mesh each, and its twin in the far pass */
export class HubDecks {
  // (les tabliers lisent les ombres au sol à chaque pixel, comme le sol)
  private readonly material = litByHub(
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
    { shadow: "pixel" }
  );
  /** The decks' own: the same light, their roadways' look (tsl/hub-deck.tsl.ts) */
  private readonly deckMaterial = litByHub(
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
    hubNodes()?.deck()
  );
  private readonly drawn: Drawn[] = [];
  /** Ensuite, ceux de chaque île construite (`setBuilt`), refaits à chaque pièce posée */
  private readonly lists: Drawn[][] = [this.drawn];
  /**
   * The decks in a volume apart drawn (the camera in it: la Station orbitale's,
   * hub.service.ts), else hidden in both passes
   */
  apartShown = false;
  /**
   * The plain material (no roadway's look), lent to the ship in the air (hub-mothership.ts: the same, no
   * other to compile)
   */
  get look(): MeshBasicMaterial {
    return this.material;
  }
  /** The triangles of all of them (the cost, for the measures) */
  readonly triangles: number;

  constructor(
    private readonly scene: Scene,
    private readonly farScene: Scene,
    decks: readonly IslandDeck[],
    /** A deck's biome (its weather's ground), from a point of its line (map px) */
    private readonly biomeAt: (x: number, y: number) => number,
    /** A deck's mesh's level in Lava Works' bowl (hub-crater-cull.ts), 0: none */
    private readonly inBowl: (mesh: Mesh) => BowlLevel = () => 0,
    /** The ribbons bending the decks over their strips (loops, twisted roads) */
    ribbons: readonly RibbonTrack[] = []
  ) {
    for (const deck of decks) {
      this.drawn.push(this.draw(deck, ribbons));
    }
    this.triangles = this.drawn.reduce(
      (sum, { near }) => sum + near.geometry.attributes.position.count / 3,
      0
    );
  }

  /** Un tablier dessiné, dans les deux passes, avec les matériaux de tous */
  private draw(deck: IslandDeck, ribbons: readonly RibbonTrack[] = []): Drawn {
    const { position, color, look } = deckMesh(deck, ribbons);
    warpDeckMesh(position, ribbons);
    bendDeckLooks(look, ribbons);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(color, 3));
    geometry.setAttribute("hubDeck", new Float32BufferAttribute(look, 4));
    const middle = deck.line[deck.line.length >> 1];
    geometry.setAttribute(
      "hubBiome",
      new Float32BufferAttribute(
        new Float32Array(position.length / 3).fill(
          // (in the air, in the ship: no weather on it)
          deck.style === "alien" || deck.style === "orbital"
            ? NO_BIOME
            : this.biomeAt(middle[0], middle[1])
        ),
        1
      )
    );
    geometry.computeBoundingSphere();
    const near = new Mesh(geometry, this.deckMaterial);
    const far = new Mesh(geometry, this.deckMaterial);
    far.visible = false;
    this.scene.add(near);
    this.farScene.add(far);
    const sphere = geometry.boundingSphere;
    return {
      near,
      far,
      x: sphere.center.x,
      y: sphere.center.y,
      radius: sphere.radius,
      sway: deck.style === "suspended" ? swayOf(deck, position) : null,
      bowl: this.inBowl(near),
      enclosed: deck.style === "alien",
      apart: deck.apart === true,
    };
  }

  /**
   * La piste d'une île construite (archipel/, `at` : son rang) à la place de la
   * précédente : les mêmes matériaux, rien à compiler ; pendant la construction seulement
   */
  setBuilt(
    at: number,
    decks: readonly IslandDeck[],
    /** Ce qui l'enroule : ses loopings, ses parois */
    ribbons: readonly RibbonTrack[] = []
  ) {
    while (this.lists.length <= at + 1) {
      this.lists.push([]);
    }
    for (const { near, far } of this.lists[at + 1]) {
      near.removeFromParent();
      far.removeFromParent();
      near.geometry.dispose();
    }
    this.lists[at + 1] = decks.map((deck) => this.draw(deck, ribbons));
  }

  /**
   * Each frame: a deck is drawn in the near pass while part of it is within
   * `nearRange` px of the camera (world x, y), in the far one while part is beyond
   * and within `farRange` (the profile's landmarks'); neither while out of the
   * camera's sight in Lava Works' bowl (`hides`: its level's, hub-crater-cull.ts); a
   * suspended deck sways while it is in the near one (`time`: s)
   */
  update(
    cameraX: number,
    cameraY: number,
    nearRange: number,
    time = performance.now() / 1000,
    farRange = Infinity,
    hides: (level: BowlLevel) => boolean = () => false
  ) {
    for (const list of this.lists) {
      for (const deck of list) {
        const distance = Math.hypot(deck.x - cameraX, deck.y - cameraY);
        const shown =
          (deck.bowl === 0 || !hides(deck.bowl)) &&
          (!deck.apart || this.apartShown);
        deck.near.visible = shown && distance - deck.radius < nearRange;
        deck.far.visible =
          shown &&
          !deck.enclosed &&
          distance + deck.radius > nearRange &&
          distance - deck.radius < farRange;
        if (deck.sway && deck.near.visible) {
          this.swing(deck.near, deck.sway, time);
        }
      }
    }
  }

  /** A suspended deck's vertices moved by its sway at the time `time` (s) */
  private swing(mesh: Mesh, sway: Sway, time: number) {
    const angle = ((time + sway.phase) / SWAY.period) * Math.PI * 2;
    const across = Math.sin(angle) * SWAY.amplitude;
    const heave = -Math.abs(Math.sin(angle)) * SWAY.heave;
    const attribute = mesh.geometry.getAttribute("position");
    const array = attribute.array as Float32Array;
    const { rest, share, nx, ny } = sway;
    for (const [v, w] of share.entries()) {
      array[v * 3] = rest[v * 3] + nx * across * w;
      array[v * 3 + 1] = rest[v * 3 + 1] + ny * across * w;
      array[v * 3 + 2] = rest[v * 3 + 2] + heave * w;
    }
    attribute.needsUpdate = true;
  }

  dispose() {
    for (const list of this.lists) {
      for (const deck of list) {
        this.scene.remove(deck.near);
        this.farScene.remove(deck.far);
        deck.near.geometry.dispose();
      }
      list.length = 0;
    }
    this.material.dispose();
    this.deckMaterial.dispose();
  }
}
