import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Scene,
} from "three";
import { litByHub } from "./hub-light";
import { DECK_PIER } from "./hub-platforms";
import type { IslandDeck } from "./hub-platforms";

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
 *   and the piers' shafts.
 *
 * One merged geometry a deck (vertex colours, the hub's light: no texture, no shader
 * of its own), so one draw call a deck; a second mesh of the same geometry in the
 * far pass while part of it is beyond the near one's reach (seen from afar, as the
 * landmarks). Nothing moves: built once.
 */

type Vec3 = [number, number, number];

/** px: the deck's thickness under its roadway (trestle, stone) */
const THICK = { trestle: 5, stone: 6 };
/** px: a wooden guard rail's height over the deck, its post's and rail's section */
const RAIL_HEIGHT = 13;
const RAIL_POST = 3;
const RAIL_BOARD: [number, number] = [4.5, 8.5];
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

const WOOD = {
  planks: [rgb("#bd8d56"), rgb("#9f7140"), rgb("#cda066")],
  under: rgb("#6e4d2c"),
  rail: rgb("#8a6238"),
  post: rgb("#6f4c2a"),
  beam: rgb("#77532f"),
  brace: rgb("#8b673d"),
};
/** Riveted iron under a wooden roadway (a trestle's shapes) */
const IRON: typeof WOOD = {
  planks: WOOD.planks,
  under: rgb("#3b3a3c"),
  rail: rgb("#55514d"),
  post: rgb("#3f3c3a"),
  beam: rgb("#4a4744"),
  brace: rgb("#6a5a48"),
};
const STONE = {
  slabs: [rgb("#b3ada1"), rgb("#a59f93")],
  side: rgb("#8f897e"),
  under: rgb("#6f6a62"),
  parapet: rgb("#9c968a"),
  shaft: rgb("#878176"),
};

/** A deck's triangles: positions (world: x, -y, z) and colours, three a vertex */
export interface DeckMesh {
  position: number[];
  color: number[];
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
  readonly mesh: DeckMesh = { position: [], color: [] };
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
    }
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

/** A wooden deck on trestle bents */
function trestle(deck: IslandDeck, b: DeckBuilder, look: typeof WOOD) {
  const wide = deck.half + deck.rim;
  const thick = THICK.trestle;
  const segments = deck.line.length - 1;
  const rails = b.railed();
  for (let k = 0; k < segments; k++) {
    // (two planks a segment, across the deck)
    for (let half = 0; half < 2; half++) {
      const [t0, t1] = [half / 2, (half + 1) / 2];
      const shade = look.planks[(k * 7 + half * 3 + (k >> 2)) % 3];
      b.quad(
        b.at(k, wide, 0, t0),
        b.at(k, wide, 0, t1),
        b.at(k, -wide, 0, t1),
        b.at(k, -wide, 0, t0),
        shade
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

/** A stone deck on piers and arches */
function stone(deck: IslandDeck, b: DeckBuilder) {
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
  const drop = (k: number): number => {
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
  for (let k = 0; k < segments; k++) {
    const [d0, d1] = [drop(k), drop(k + 1)];
    b.quad(
      b.at(k, wide, 0),
      b.at(k + 1, wide, 0),
      b.at(k + 1, -wide, 0),
      b.at(k, -wide, 0),
      STONE.slabs[(k >> 1) % 2]
    );
    b.quad(
      b.at(k, wide, -d0),
      b.at(k + 1, wide, -d1),
      b.at(k + 1, -wide, -d1),
      b.at(k, -wide, -d0),
      STONE.under
    );
    for (const side of [1, -1]) {
      b.quad(
        b.at(k, side * wide, 0),
        b.at(k + 1, side * wide, 0),
        b.at(k + 1, side * wide, -d1),
        b.at(k, side * wide, -d0),
        STONE.side
      );
      if ((rails[k] & (side > 0 ? 1 : 2)) === 0) {
        continue;
      }
      const inner = side * deck.half;
      const outer = side * wide;
      b.quad(
        b.at(k, inner, 0),
        b.at(k + 1, inner, 0),
        b.at(k + 1, inner, PARAPET),
        b.at(k, inner, PARAPET),
        STONE.parapet
      );
      b.quad(
        b.at(k, inner, PARAPET),
        b.at(k + 1, inner, PARAPET),
        b.at(k + 1, outer, PARAPET),
        b.at(k, outer, PARAPET),
        STONE.slabs[0]
      );
      b.quad(
        b.at(k, outer, 0),
        b.at(k + 1, outer, 0),
        b.at(k + 1, outer, PARAPET),
        b.at(k, outer, PARAPET),
        STONE.side
      );
    }
  }
  for (const k of [0, segments]) {
    b.quad(
      b.at(k, wide, PARAPET),
      b.at(k, -wide, PARAPET),
      b.at(k, -wide, -drop(k)),
      b.at(k, wide, -drop(k)),
      STONE.side
    );
  }
  for (const pier of deck.piers) {
    const k = b.nearest(pier[0], pier[1]);
    const across = unit(sub(b.at(k, 1, 0), b.at(k, 0, 0)));
    const along = cross(across, [0, 0, 1]);
    const mid: Vec3 = [
      (pier[3] + pier[6]) / 2,
      -(pier[4] + pier[7]) / 2,
      Math.min(pier[5], pier[8]) - SUNK,
    ];
    b.beam(
      mid,
      [mid[0], mid[1], pier[2] - thick - 1],
      SHAFT,
      Math.hypot(pier[6] - pier[3], pier[7] - pier[4]) + 2 * DECK_PIER.beyond,
      STONE.shaft,
      along
    );
  }
}

/** A deck's triangles, in its style */
export function deckMesh(deck: IslandDeck): DeckMesh {
  const builder = new DeckBuilder(deck);
  if (deck.style === "stone") {
    stone(deck, builder);
  } else {
    trestle(deck, builder, deck.style === "iron" ? IRON : WOOD);
  }
  return builder.mesh;
}

interface Drawn {
  near: Mesh;
  far: Mesh;
  /** Its middle (world x, y), its reach round it (px) */
  x: number;
  y: number;
  radius: number;
}

/** The island's decks in the scene: a mesh each, and its twin in the far pass */
export class HubDecks {
  private readonly material = litByHub(
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
  );
  private readonly drawn: Drawn[] = [];
  /** The triangles of all of them (the cost, for the measures) */
  readonly triangles: number;

  constructor(
    private readonly scene: Scene,
    private readonly farScene: Scene,
    decks: readonly IslandDeck[],
    /** A deck's biome (its weather's ground), from a point of its line (map px) */
    biomeAt: (x: number, y: number) => number
  ) {
    let triangles = 0;
    for (const deck of decks) {
      const { position, color } = deckMesh(deck);
      const geometry = new BufferGeometry();
      geometry.setAttribute(
        "position",
        new Float32BufferAttribute(position, 3)
      );
      geometry.setAttribute("color", new Float32BufferAttribute(color, 3));
      const middle = deck.line[deck.line.length >> 1];
      geometry.setAttribute(
        "hubBiome",
        new Float32BufferAttribute(
          new Float32Array(position.length / 3).fill(
            biomeAt(middle[0], middle[1])
          ),
          1
        )
      );
      geometry.computeBoundingSphere();
      const near = new Mesh(geometry, this.material);
      const far = new Mesh(geometry, this.material);
      far.visible = false;
      scene.add(near);
      farScene.add(far);
      const sphere = geometry.boundingSphere;
      this.drawn.push({
        near,
        far,
        x: sphere.center.x,
        y: sphere.center.y,
        radius: sphere.radius,
      });
      triangles += position.length / 9;
    }
    this.triangles = triangles;
  }

  /**
   * Each frame: a deck is drawn in the near pass while part of it is within
   * `nearRange` px of the camera (world x, y), in the far one while part is beyond
   */
  update(cameraX: number, cameraY: number, nearRange: number) {
    for (const deck of this.drawn) {
      const distance = Math.hypot(deck.x - cameraX, deck.y - cameraY);
      deck.near.visible = distance - deck.radius < nearRange;
      deck.far.visible = distance + deck.radius > nearRange;
    }
  }

  dispose() {
    for (const deck of this.drawn) {
      this.scene.remove(deck.near);
      this.farScene.remove(deck.far);
      deck.near.geometry.dispose();
    }
    this.drawn.length = 0;
    this.material.dispose();
  }
}
