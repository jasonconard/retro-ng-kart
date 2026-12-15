import {
  BufferAttribute,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  MathUtils,
  MeshBasicMaterial,
  Object3D,
  Vector3,
  Vector4,
} from "three";
import {
  ATTR_BIOME,
  ATTR_BRIDGE,
  ATTR_LAVA,
  ATTR_PORTAL,
  ATTR_ROAD,
  ATTR_WATER,
  IslandField,
} from "./island";
import {
  HUB_GLOW,
  HUB_GLOW_GLSL,
  HUB_LIGHT,
  hubBiomeSlots,
  hubWetGlsl,
} from "./hub-light";
import { HUB_WIND, WIND_GLSL } from "./hub-wind";
import { HUB_TRAMPLE, TRAMPLE_GLSL } from "./hub-trample";
import { hubDecalBare, hubDecalsVersion } from "./hub-decals";
import { GrassIsland, generator, hash2 } from "./hub-grass";
import { hubNodes } from "./hub-node-materials";

/**
 * The farms' crops in relief: tufts of stalks grown along the rows painted on their
 * fields' decals (tools/hub/farms.py: island.json's "fields"), near the kart only (the
 * decal alone further away). One kind of tuft, its variants by crop: golden wheat in
 * ears, rapeseed's yellow flowers on tall green stems, lavender's mauve spikes in round
 * bushes (the ploughed earth stays bare, the greens have their `croprow`s). And the
 * tall crops, in a mesh of their own (`tall`: a stalk or two per tuft, their leaves, a
 * head of a disc and petals, a cob): maize, taller than the kart (a green maze, its
 * thin tassels over the camera, a yellow cob in its green husk on each stalk),
 * sunflowers, their heads following the island's sun (east in the morning, south at
 * noon, west at dusk: sunflowerFacing), bowed to the ground at night (their backs
 * green). Bending with the wind and away from the kart, which drives through them (the
 * maize laid down along its trail); lit as the grass.
 *
 * Built per field (its tufts drawn from a hash of its index and row: the same ones when
 * coming back) and cached; one draw for all of them (an instanced geometry, a few
 * floats per tuft), thinned with the distance (each tuft a random rank) and shrunk to
 * nothing at the radius as the grass is (hub-grass.ts). Never on a road, the water, a
 * solid: only where the field's decal is painted (the roads' edges, the yards kept
 * clear by farms.py), a point of two plots the first one's (as the decal paints it).
 *
 * Map coordinates in, world ones in the shader (x east, y = -map y, z up).
 */

export interface HubCropsOptions {
  /** The tall crops (maize, sunflowers: their own mesh), the others if not */
  tall?: boolean;
  /** Crops drawn within this distance of their center (map px) */
  radius: number;
  /** 0..: the tufts along a row, a share of the full count (the phones fewer) */
  density: number;
  /** New fields built per frame stop after this long (ms; at least one per frame) */
  budget?: number;
}

export interface HubCropsStats {
  /** Fields in range, built and drawn / waiting (their regions not loaded yet) */
  fields: number;
  pending: number;
  /** Tufts sent to the GPU, their triangles */
  instances: number;
  triangles: number;
}

/** How a crop grows: its tufts (map px, world colors) */
interface CropKind {
  /** The stalks' mean height (px) */
  height: number;
  /** Px between two tufts along a row (at density 1) */
  step: number;
  /** The tuft's stalks' feet within this radius (px) */
  spread: number;
  /** A head's half width, a stem's (px) */
  head: number;
  stem: number;
  /** The share of the stalk's height its head takes (from its top) */
  headShare: number;
  /** The stem's colors at the foot and the top, the head's (as written: linear) */
  foot: string;
  top: string;
  ear: string;
  /** The field's painted rows (farms.py CROPS): the far tufts melt into them */
  ground: [number, number, number];
  /**
   * A tall crop (its own mesh, tallGeometry): its leaves' length (px), its heads'
   * heart (as written), following the sun (all its heads the same side, not the
   * tuft's), its disc's width (a share of the head's), its cob: length, the kernels'
   * half width, the husk's (px; none if 0)
   */
  tall?: {
    leaf: number;
    heart: string;
    sun: boolean;
    disc: number;
    cob: [number, number, number];
  };
}

/** The crops grown in relief, by their farms.py name (the others: none) */
const CROP_KINDS: Record<string, CropKind> = {
  wheat: {
    height: 4.6,
    step: 2.5,
    spread: 1.3,
    head: 0.3,
    stem: 0.14,
    headShare: 0.3,
    foot: "#a08c3c",
    top: "#e0c56a",
    ear: "#e6b252",
    ground: [224, 194, 116],
  },
  rapeseed: {
    height: 5.2,
    step: 3.6,
    spread: 1.5,
    head: 0.6,
    stem: 0.14,
    headShare: 0.22,
    foot: "#5f8a36",
    top: "#9cbc4c",
    ear: "#f2e04a",
    ground: [234, 222, 128],
  },
  lavender: {
    height: 3.6,
    step: 3.8,
    spread: 2,
    head: 0.28,
    stem: 0.14,
    headShare: 0.45,
    foot: "#5e7a58",
    top: "#8ea488",
    ear: "#9a72c8",
    ground: [168, 150, 180],
  },
  maize: {
    height: 13,
    step: 4.4,
    spread: 1.4,
    head: 0.3,
    stem: 0.32,
    headShare: 0.15,
    foot: "#4f7e2c",
    top: "#86b444",
    ear: "#dcc278",
    ground: [122, 158, 74],
    tall: {
      leaf: 3.6,
      heart: "#c4a95c",
      sun: false,
      // (the tassel: a thin spike, its branches; the cob a hand long)
      disc: 0.3,
      cob: [1.3, 0.3, 0.42],
    },
  },
  sunflower: {
    height: 10,
    step: 4.6,
    spread: 1.1,
    head: 1.55,
    stem: 0.26,
    headShare: 0.3,
    foot: "#4a7a2c",
    top: "#7ca43e",
    ear: "#f4c42c",
    ground: [204, 184, 76],
    tall: { leaf: 2.3, heart: "#6a3e1c", sun: true, disc: 1, cob: [0, 0, 0] },
  },
};
/** The crops of the low mesh, of the tall one */
const LOW_NAMES = Object.keys(CROP_KINDS).filter((k) => !CROP_KINDS[k].tall);
const TALL_NAMES = Object.keys(CROP_KINDS).filter((k) => CROP_KINDS[k].tall);

/** Floats per tuft: x, y (world), z, angle | height, rank, tint, kind | nx, ny, biome, - */
export const CROP_STRIDE = 12;
/** Stalks per tuft, triangles per stalk (a stem, a diamond head) */
const STALKS = 5;
export const CROP_TUFT_TRIANGLES = STALKS * 3;
/**
 * A tall tuft's stalks, its leaves per stalk; triangles per stalk: a stem, 2 per leaf,
 * the head's disc (4) and petals (HEAD_PETALS), the cob (its kernels and husk: 2 each;
 * collapsed on the sunflowers)
 */
const TALL_STALKS = 2;
const TALL_LEAVES = 3;
const HEAD_PETALS = 6;
const COB_TRIANGLES = 4;
export const CROP_TALL_TRIANGLES =
  TALL_STALKS * (1 + TALL_LEAVES * 2 + 4 + HEAD_PETALS + COB_TRIANGLES);
/** The cob's kernels, its husk (as written: linear) */
const COB_KERNEL = "#f8dc5c";
const COB_HUSK = "#b2d26c";
/** The sunflowers' heads: raised toward the sun up to this (rad), bowed this low at
 * night (rad, under the horizon) */
const SUN_RISE = 0.6;
const SUN_BOW = -1.05;
/** The fields in range are listed again when the center has moved this far (map px) */
const REFRESH = 40;
/** The center goes this share of the radius ahead of the kart (in its direction) */
const AHEAD = 0.3;
/** Full density within this share of the radius, then thinned down to FAR_KEEP */
const INNER = 0.35;
const FAR_KEEP = 0.4;
const THIN_BAND = 0.1;
/** The rows' ends and the plot's sides kept this clear (px) */
const ROW_MARGIN = 3;
/** Steeper than this (height per px) and no crop */
const MAX_SLOPE = 1.1;
/** The tufts' foot sinks this much into the ground (map px) */
const SINK = 0.3;
/** The cache keeps this many fields more than in range */
const CACHE_EXTRA = 24;

/**
 * Where the sunflowers' heads face (world: x east, y north, z up), from the sun's
 * direction (time-of-day.ts sunDirection): toward it, raised with it (up to SUN_RISE),
 * bowed to the ground as it sets (SUN_BOW), turning back east under it through the
 * night as the real ones do. `w`: how bowed (0 by day, 1 at night).
 */
export function sunflowerFacing(sunDir: Vector3, out: Vector4): Vector4 {
  const flat = Math.hypot(sunDir.x, sunDir.y);
  const ax = flat > 1e-6 ? sunDir.x / flat : 1;
  const ay = flat > 1e-6 ? sunDir.y / flat : 0;
  const bow = 1 - MathUtils.smoothstep(sunDir.z, -0.06, 0.14);
  const rise = MathUtils.clamp(
    Math.asin(MathUtils.clamp(sunDir.z, -1, 1)),
    0,
    SUN_RISE
  );
  const tilt = rise + (SUN_BOW - rise) * bow;
  return out.set(Math.cos(tilt) * ax, Math.cos(tilt) * ay, Math.sin(tilt), bow);
}

/** The share of the tufts kept at this share of the radius (as the shader does) */
export function cropKeep(t: number): number {
  const u = Math.min(1, Math.max(0, (t - INNER) / (1 - INNER)));
  return 1 + (FAR_KEEP - 1) * u;
}

/** A field read: its frame, its box (map px), the earlier ones it overlaps */
interface Field {
  index: number;
  kind: number;
  ox: number;
  oy: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  a0: number;
  a1: number;
  b0: number;
  b1: number;
  period: number;
  row: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  before: Field[];
}

function readField(
  entry: IslandField,
  index: number,
  names: readonly string[]
): Field {
  const [crop, ox, oy, ax, ay, bx, by, a0, a1, b0, b1, period, row] = entry;
  const xs: number[] = [];
  const ys: number[] = [];
  for (const a of [a0, a1]) {
    for (const b of [b0, b1]) {
      xs.push(ox + a * ax + b * bx);
      ys.push(oy + a * ay + b * by);
    }
  }
  return {
    index,
    kind: names.indexOf(crop),
    ox,
    oy,
    ax,
    ay,
    bx,
    by,
    a0,
    a1,
    b0,
    b1,
    period,
    row,
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
    before: [],
  };
}

/** Is a map point inside a field's plot */
function inField(field: Field, x: number, y: number): boolean {
  const dx = x - field.ox;
  const dy = y - field.oy;
  const a = dx * field.ax + dy * field.ay;
  const b = dx * field.bx + dy * field.by;
  return a >= field.a0 && a <= field.a1 && b >= field.b0 && b <= field.b1;
}

// ---- The tuft's model ----

/**
 * STALKS stalks around the foot, leaning out a little: a thin stem (a triangle) up to
 * its head, a diamond (2 triangles) above. Its attributes, scaled per crop in the
 * shader (CropKind): aFoot (the foot, a share of the spread; the lean, a share of the
 * height), aSide (the face's direction, the side: -1..1), aPart (0 the stem, 1 the
 * head; the share along it; a shade -1..1 per stalk).
 */
function tuftGeometry(): InstancedBufferGeometry {
  const feet: number[] = [];
  const sides: number[] = [];
  const parts: number[] = [];
  const positions: number[] = [];
  const index: number[] = [];
  const random = generator(173);
  const vertex = (
    foot: number[],
    face: number[],
    side: number,
    part: number,
    along: number,
    shade: number
  ) => {
    feet.push(...foot);
    sides.push(face[0], face[1], side);
    parts.push(part, along, shade);
    positions.push(0, 0, 0);
    return positions.length / 3 - 1;
  };
  for (let k = 0; k < STALKS; k++) {
    const around = (k / STALKS) * Math.PI * 2 + random() * 0.9;
    const r = k === 0 ? 0.1 : 0.45 + random() * 0.55;
    const lean = 0.08 + random() * 0.14;
    const foot = [
      Math.cos(around) * r,
      Math.sin(around) * r,
      Math.cos(around) * lean,
      Math.sin(around) * lean,
    ];
    const turn = random() * Math.PI;
    const face = [Math.cos(turn), Math.sin(turn)];
    const shade = random() * 2 - 1;
    // (the stem: its foot's two sides, its top at the head's foot)
    const s0 = vertex(foot, face, -1, 0, 0, shade);
    const s1 = vertex(foot, face, 1, 0, 0, shade);
    const s2 = vertex(foot, face, 0, 0, 1, shade);
    index.push(s0, s1, s2);
    // (the head: a diamond, widest a third of the way up)
    const h0 = vertex(foot, face, 0, 1, 0, shade);
    const h1 = vertex(foot, face, -1, 1, 0.35, shade);
    const h2 = vertex(foot, face, 1, 1, 0.35, shade);
    const h3 = vertex(foot, face, 0, 1, 1, shade);
    index.push(h0, h2, h1, h1, h2, h3);
  }
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(positions), 3)
  );
  geometry.setAttribute(
    "aFoot",
    new BufferAttribute(new Float32Array(feet), 4)
  );
  geometry.setAttribute(
    "aSide",
    new BufferAttribute(new Float32Array(sides), 3)
  );
  geometry.setAttribute(
    "aPart",
    new BufferAttribute(new Float32Array(parts), 3)
  );
  geometry.instanceCount = 0;
  return geometry;
}

/**
 * A tall tuft (maize, sunflowers): TALL_STALKS stalks, nearly upright, each a stem (a
 * triangle up to its head), TALL_LEAVES leaves (2 triangles each, out of the stem and
 * drooping: aPart.x 2, aPart.y their height's share of the stalk's, aSide.z how far
 * out, a share of the crop's leaf), its head: a disc (a hexagon, aPart.x 1.25: the
 * crop's heart) ringed by petals (aPart.x 1: its ear; aSide.z across, aPart.y along
 * the head as tuftGeometry's), its cob: two crossed diamonds out of the stem, leaning
 * out along aSide.xy (aPart.x 3 + the share of the stalk it grows at: the kernels;
 * 4 + it: the husk, across them; aSide.z across, aPart.y along)
 */
function tallGeometry(): InstancedBufferGeometry {
  const feet: number[] = [];
  const sides: number[] = [];
  const parts: number[] = [];
  const index: number[] = [];
  const random = generator(311);
  // (the cobs their own draws: the stalks and leaves the same as without them)
  const cobRandom = generator(523);
  const vertex = (
    foot: number[],
    face: number[],
    side: number,
    part: number,
    along: number,
    shade: number
  ) => {
    feet.push(...foot);
    sides.push(face[0], face[1], side);
    parts.push(part, along, shade);
    return feet.length / 4 - 1;
  };
  for (let k = 0; k < TALL_STALKS; k++) {
    const around = (k / TALL_STALKS) * Math.PI * 2 + random() * 1.2;
    const r = k === 0 ? 0.15 : 0.6 + random() * 0.4;
    const lean = 0.02 + random() * 0.05;
    const foot = [
      Math.cos(around) * r,
      Math.sin(around) * r,
      Math.cos(around) * lean,
      Math.sin(around) * lean,
    ];
    const turn = random() * Math.PI;
    const face = [Math.cos(turn), Math.sin(turn)];
    const shade = random() * 2 - 1;
    index.push(
      vertex(foot, face, -1, 0, 0, shade),
      vertex(foot, face, 1, 0, 0, shade),
      vertex(foot, face, 0, 0, 1, shade)
    );
    // (the leaves, round the stem, each out of it and drooping at its tip)
    for (let n = 0; n < TALL_LEAVES; n++) {
      const at = 0.22 + (n / TALL_LEAVES) * 0.5 + random() * 0.06;
      const out = around + n * 2.3 + random() * 0.8;
      const dir = [Math.cos(out), Math.sin(out)];
      const l = 0.8 + random() * 0.2;
      const b0 = vertex(foot, dir, 0, 2, at - 0.03, shade);
      const b1 = vertex(foot, dir, 0, 2, at + 0.04, shade);
      const m = vertex(foot, dir, 0.5 * l, 2, at + 0.04, shade);
      const tip = vertex(foot, dir, l, 2, at - 0.06, shade);
      index.push(b0, b1, m, b0, m, tip);
    }
    // (the head: its disc, its petals round it)
    const disc: number[] = [];
    const ring: [number, number][] = [];
    for (let n = 0; n < HEAD_PETALS; n++) {
      const t = (n / HEAD_PETALS) * Math.PI * 2;
      ring.push([Math.cos(t) * 0.5, 0.5 + Math.sin(t) * 0.25]);
      disc.push(vertex(foot, face, ring[n][0], 1.25, ring[n][1], shade));
    }
    for (let n = 1; n + 1 < HEAD_PETALS; n++) {
      index.push(disc[0], disc[n], disc[n + 1]);
    }
    for (let n = 0; n < HEAD_PETALS; n++) {
      const [ax, ay] = ring[n];
      const [bx, by] = ring[(n + 1) % HEAD_PETALS];
      const t = ((n + 0.5) / HEAD_PETALS) * Math.PI * 2;
      index.push(
        vertex(foot, face, ax, 1, ay, shade),
        vertex(foot, face, bx, 1, by, shade),
        vertex(foot, face, Math.cos(t), 1, 0.5 + Math.sin(t) * 0.5, shade)
      );
    }
    // (the cob: its kernels a diamond, the husk across them, wider, opened at the top)
    const at = 0.42 + cobRandom() * 0.12;
    const outward = around + 1.1 + cobRandom() * 0.8;
    const dir = [Math.cos(outward), Math.sin(outward)];
    const kernel = 3 + at;
    const husk = 4 + at;
    const k0 = vertex(foot, dir, 0, kernel, 0, shade);
    const k1 = vertex(foot, dir, -1, kernel, 0.4, shade);
    const k2 = vertex(foot, dir, 1, kernel, 0.4, shade);
    const k3 = vertex(foot, dir, 0, kernel, 1, shade);
    index.push(k0, k2, k1, k1, k2, k3);
    const h0 = vertex(foot, dir, 0, husk, -0.08, shade);
    const h1 = vertex(foot, dir, -1, husk, 0.3, shade);
    const h2 = vertex(foot, dir, 1, husk, 0.3, shade);
    const h3 = vertex(foot, dir, 0, husk, 0.78, shade);
    index.push(h0, h2, h1, h1, h2, h3);
  }
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(index);
  const count = feet.length / 4;
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(count * 3), 3)
  );
  geometry.setAttribute(
    "aFoot",
    new BufferAttribute(new Float32Array(feet), 4)
  );
  geometry.setAttribute(
    "aSide",
    new BufferAttribute(new Float32Array(sides), 3)
  );
  geometry.setAttribute(
    "aPart",
    new BufferAttribute(new Float32Array(parts), 3)
  );
  geometry.instanceCount = 0;
  return geometry;
}

// ---- The shader ----

/** A color's components (as written: linear) */
function rgb(hex: string): [number, number, number] {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
}

/**
 * The cob's colors for the TSL twin, read when the GLSL below is written (at the
 * module's load: the same numbers, whatever the color management does later)
 */
const COB_HUSK_RGB = rgb(COB_HUSK);
const COB_KERNEL_RGB = rgb(COB_KERNEL);

/** A color as a GLSL vec3 (as written: linear) */
function glslColor(hex: string): string {
  const c = new Color(hex);
  return `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`;
}

const vertexHead = (slots: number, kinds: number) => /* glsl */ `
${WIND_GLSL}
${TRAMPLE_GLSL}
attribute vec4 aFoot;
attribute vec3 aSide;
attribute vec3 aPart;
attribute vec4 iPos;
attribute vec4 iShape;
attribute vec4 iNormal;
uniform vec3 uCropCenter;
uniform vec4 uCropShape[${kinds}];
uniform vec3 uCropFoot[${kinds}];
uniform vec3 uCropTop[${kinds}];
uniform vec3 uCropEar[${kinds}];
uniform vec3 uCropGround[${kinds}];
uniform vec3 uCropHeart[${kinds}];
uniform vec4 uCropTall[${kinds}];
uniform vec3 uCropCob[${kinds}];
uniform vec4 uCropSun;
uniform vec4 uHubCover[${slots}];
${hubWetGlsl(slots)}
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uMoonDir;
uniform vec3 uMoonColor;
uniform vec3 uAmbient;
uniform float uNight;
${HUB_GLOW_GLSL}
varying vec3 vCropColor;
void main() {`;

const VERTEX_BODY = /* glsl */ `
  // The distance to the crops' center: thinned (by rank), shrunk at the radius
  float cDist = length(iPos.xy - uCropCenter.xy);
  float cT = cDist / max(uCropCenter.z, 1.0);
  float cKeep = mix(1.0, ${FAR_KEEP.toFixed(3)},
    clamp((cT - ${INNER.toFixed(3)}) / ${(1 - INNER).toFixed(3)}, 0.0, 1.0));
  float cLimit = cKeep * ${(1 + THIN_BAND).toFixed(3)};
  float cScale = (1.0 - smoothstep(cLimit - ${THIN_BAND.toFixed(3)}, cLimit, iShape.y))
    * (1.0 - smoothstep(0.8, 1.0, cT));
  int cK = int(iShape.w + 0.5);
  int cB = int(iNormal.z + 0.5);
  vec4 cShape = uCropShape[cK];
  vec4 cCover = uHubCover[cB];
  float cHeight = iShape.x * cScale * (1.0 - 0.4 * cCover.a);
  vec4 cTall = uCropTall[cK];
  vec3 cCob = uCropCob[cK];
  // (the share of the stalk's height: its stem up to the head, the head above; a
  // leaf's its own, a cob's where it grows)
  bool cIsHead = aPart.x > 0.5 && aPart.x < 1.5;
  bool cIsLeaf = aPart.x > 1.5 && aPart.x < 2.5;
  bool cIsCob = aPart.x > 2.5;
  bool cIsHusk = aPart.x > 3.95;
  float cHead = 1.0 - cShape.z;
  float cUp = cIsLeaf ? aPart.y
    : (cIsCob ? fract(aPart.x)
    : (cIsHead ? cHead + aPart.y * cShape.z : aPart.y * cHead));
  float cWidth = (cIsHead ? cShape.y * (aPart.x > 1.1 ? cTall.z : 1.0)
    : (cIsLeaf ? cTall.x : cShape.w * (1.0 - 0.7 * aPart.y)))
    * cScale * (1.0 + 0.5 * smoothstep(0.3, 1.0, cT));
  // (the heads following the sun, all the same side whatever the tuft's turn: a little
  // apart from each other; hinged at the stem's top, lowered as they bow)
  bool cSun = cIsHead && cTall.y > 0.5;
  vec3 cFace = vec3(1.0, 0.0, 0.0);
  vec3 cOffset = vec3(0.0);
  vec3 cWorldOffset = vec3(0.0);
  if (cSun) {
    float cJ = (iShape.z - 0.5) * 0.5;
    cFace = uCropSun.xyz;
    cFace.xy = vec2(cos(cJ) * cFace.x - sin(cJ) * cFace.y,
      sin(cJ) * cFace.x + cos(cJ) * cFace.y);
    vec3 cAcross = normalize(vec3(-cFace.y, cFace.x, 0.0));
    vec3 cAlong = cross(cFace, cAcross);
    cWorldOffset = cAcross * aSide.z * cWidth
      + cAlong * aPart.y * cShape.z * cHeight;
    cUp = cHead - 0.08 * uCropSun.w;
  }
  // (a cob out of the stem, leaning out: its kernels across the lean, the husk along)
  if (cIsCob) {
    vec3 cAxis = normalize(vec3(aSide.xy * 0.55, 0.85));
    vec3 cSide = vec3(-aSide.y, aSide.x, 0.0);
    if (cIsHusk) {
      cSide = normalize(cross(cAxis, cSide));
    }
    cOffset = (cAxis * aPart.y * cCob.x
      + cSide * aSide.z * (cIsHusk ? cCob.z : cCob.y)) * cScale;
  }
  vec2 cLocal = aFoot.xy * cShape.x * cScale + aFoot.zw * cHeight * cUp * cUp
    + cOffset.xy + (cSun || cIsCob ? vec2(0.0) : aSide.xy * aSide.z * cWidth);
  float cZ = cUp * cHeight;
  float cC = cos(iPos.w);
  float cS = sin(iPos.w);
  vec3 cWorld = vec3(
    iPos.x + cC * cLocal.x - cS * cLocal.y + cWorldOffset.x,
    iPos.y + cS * cLocal.x + cC * cLocal.y + cWorldOffset.y,
    iPos.z);
  // The wind (the tuft's foot for its gusts), the kart pushing the stalks aside
  vec2 cBend = hubWindOffset(iPos.xyz, cUp, cHeight * 0.55);
  cBend += hubTrample(iPos.xy) * cUp * cUp * cHeight * 0.6;
  float cLen = length(cBend);
  float cMax = cZ * 0.9 + 0.001;
  cBend *= min(1.0, cMax / max(cLen, 0.001));
  cLen = min(cLen, cMax);
  cWorld.xy += cBend;
  cWorld.z += sqrt(max(cZ * cZ - cLen * cLen, 0.0)) + cOffset.z + cWorldOffset.z;
  vec3 transformed = cWorld;

  // The color: the stem darker at the foot, the head its own; a tint per tuft, a
  // shade per stalk
  // (a head's disc its heart, its back green when turned away from the camera; a
  // cob's kernels yellow in its green husk)
  vec3 cAlbedo = cIsHead
    ? (aPart.x > 1.1 ? uCropHeart[cK] : uCropEar[cK] * (0.9 + 0.2 * aPart.y))
    : (cIsCob
      ? (cIsHusk ? ${glslColor(COB_HUSK)} : ${glslColor(COB_KERNEL)})
        * (0.85 + 0.25 * aPart.y)
      : mix(uCropFoot[cK], uCropTop[cK], cIsLeaf ? cUp : aPart.y)
        * (cIsLeaf ? 1.08 : 1.0));
  if (cSun && dot(cameraPosition - cWorld, cFace) < 0.0) {
    cAlbedo = uCropFoot[cK] * 1.1;
  }
  cAlbedo *= (0.88 + 0.24 * iShape.z) * (1.0 + 0.07 * aPart.z);
  float cWet = hubWetAt(cB);
  cAlbedo *= 1.0 - 0.3 * cWet;
  cAlbedo = mix(cAlbedo, cCover.rgb, clamp(cCover.a * (0.2 + 0.9 * cUp), 0.0, 1.0));
  // (far away, the field's rows: they melt into them)
  vec3 cGround = mix(uCropGround[cK] * (1.0 - 0.3 * cWet), cCover.rgb, cCover.a * 0.6);
  cAlbedo = mix(cAlbedo, cGround, smoothstep(0.55, 1.0, cT) * 0.5);
  vec3 cNormal = vec3(iNormal.xy, sqrt(max(1.0 - dot(iNormal.xy, iNormal.xy), 0.0)));
  vec3 cLight = uAmbient
    + uSunColor * max(dot(cNormal, uSunDir), 0.0)
    + uMoonColor * max(dot(cNormal, uMoonDir), 0.0)
    + hubGlowAt(cWorld, uNight);
  vec3 cView = normalize(cWorld - cameraPosition);
  float cThrough = pow(max(dot(cView, uSunDir), 0.0), 3.0) * cUp
    * step(0.0, uSunDir.z);
  vCropColor = cAlbedo * (cLight + uSunColor * cThrough * 0.4) * (0.8 + 0.2 * cUp);
`;

/** The farms' crops near the kart */
export class HubCrops {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicMaterial>;
  private readonly geometry: InstancedBufferGeometry;
  private readonly material: MeshBasicMaterial;
  private readonly uniforms = {
    uCropCenter: { value: new Vector3() },
    uCropShape: { value: [] as Vector4[] },
    uCropFoot: { value: [] as Vector3[] },
    uCropTop: { value: [] as Vector3[] },
    uCropEar: { value: [] as Vector3[] },
    uCropGround: { value: [] as Vector3[] },
    uCropHeart: { value: [] as Vector3[] },
    uCropTall: { value: [] as Vector4[] },
    uCropCob: { value: [] as Vector3[] },
    uCropSun: { value: new Vector4(1, 0, 0, 0) },
  };
  /** The fields with a crop in relief (this mesh's), their crops' names */
  private readonly fields: Field[];
  private readonly names: readonly string[];
  /** Triangles per tuft */
  private readonly triangles: number;
  private options: Required<HubCropsOptions>;
  /** Built fields (rank-sorted tufts), most recently used last */
  private readonly cache = new Map<number, Float32Array>();
  /** The fields in range, the share of their tufts drawn */
  private wanted: { field: Field; share: number }[] = [];
  private listedX = Number.NaN;
  private listedY = Number.NaN;
  private dirty = true;
  private decals = hubDecalsVersion();
  private missing = 0;
  private retryIn = 0;
  private data = new Float32Array(0);
  private buffer: InstancedInterleavedBuffer;
  private count = 0;

  constructor(
    private readonly island: GrassIsland,
    parent: Object3D,
    options: HubCropsOptions
  ) {
    this.options = { budget: 1.5, tall: false, ...options };
    const tall = this.options.tall;
    const names = (this.names = tall ? TALL_NAMES : LOW_NAMES);
    const all = (island.info.fields ?? []).map((entry, index) =>
      readField(entry, index, names)
    );
    // (a point of two plots is the first one's: each field the earlier ones it overlaps)
    for (const [k, field] of all.entries()) {
      field.before = all
        .slice(0, k)
        .filter(
          (other) =>
            other.minX <= field.maxX &&
            other.maxX >= field.minX &&
            other.minY <= field.maxY &&
            other.maxY >= field.minY
        );
    }
    this.fields = all.filter((field) => field.kind >= 0);

    const color = new Color();
    const push = (list: Vector3[], hex: string) => {
      color.set(hex);
      list.push(new Vector3(color.r, color.g, color.b));
    };
    for (const name of names) {
      const kind = CROP_KINDS[name];
      this.uniforms.uCropShape.value.push(
        // (spread, head, head share, stem)
        new Vector4(kind.spread, kind.head, kind.headShare, kind.stem)
      );
      push(this.uniforms.uCropFoot.value, kind.foot);
      push(this.uniforms.uCropTop.value, kind.top);
      push(this.uniforms.uCropEar.value, kind.ear);
      this.uniforms.uCropGround.value.push(
        new Vector3(...kind.ground.map((c) => c / 255))
      );
      push(this.uniforms.uCropHeart.value, kind.tall?.heart ?? kind.ear);
      this.uniforms.uCropTall.value.push(
        // (leaf, following the sun, disc's width, -)
        new Vector4(
          kind.tall?.leaf ?? 0,
          kind.tall?.sun ? 1 : 0,
          kind.tall?.disc ?? 1,
          0
        )
      );
      this.uniforms.uCropCob.value.push(
        new Vector3(...(kind.tall?.cob ?? [0, 0, 0]))
      );
    }
    const slots = hubBiomeSlots();
    const kinds = names.length;
    this.triangles = tall ? CROP_TALL_TRIANGLES : CROP_TUFT_TRIANGLES;

    this.geometry = tall ? tallGeometry() : tuftGeometry();
    this.buffer = this.allocate(1024);
    this.material = new MeshBasicMaterial({ side: DoubleSide });
    this.material.onBeforeCompile = (shader) => {
      Object.assign(
        shader.uniforms,
        HUB_LIGHT,
        HUB_GLOW,
        HUB_WIND,
        HUB_TRAMPLE,
        this.uniforms
      );
      shader.vertexShader = shader.vertexShader
        .replace("void main() {", vertexHead(slots, kinds))
        .replace("#include <begin_vertex>", VERTEX_BODY);
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "void main() {",
          `varying vec3 vCropColor;
          void main() {`
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          diffuseColor.rgb *= vCropColor;`
        );
    };
    this.material.customProgramCacheKey = () =>
      `hub-crops${slots}-${tall ? "tall" : "low"}`;
    // (its TSL twin on a node renderer, which ignores onBeforeCompile)
    hubNodes()?.crops(this.material, {
      uniforms: this.uniforms,
      farKeep: FAR_KEEP,
      inner: INNER,
      thinBand: THIN_BAND,
      cobHusk: COB_HUSK_RGB,
      cobKernel: COB_KERNEL_RGB,
    });
    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
    this.mesh.name = tall ? "hub-crops-tall" : "hub-crops";
    parent.add(this.mesh);
  }

  /** A new radius, density or budget (the cache is cleared if the density changes) */
  setOptions(options: Partial<HubCropsOptions>) {
    const next = { ...this.options, ...options };
    if (next.density !== this.options.density) {
      this.cache.clear();
    }
    if (
      next.density !== this.options.density ||
      next.radius !== this.options.radius
    ) {
      this.dirty = true;
    }
    this.options = next;
  }

  /** Each frame: the kart's map position, its direction (as HubGrass.update) */
  update(x: number, y: number, dirX = 0, dirY = 0) {
    if (this.fields.length === 0) {
      return;
    }
    const radius = this.options.radius;
    const length = Math.hypot(dirX, dirY);
    const ahead = length > 1e-6 ? (AHEAD * radius) / length : 0;
    const cx = x + dirX * ahead;
    const cy = y + dirY * ahead;
    this.uniforms.uCropCenter.value.set(cx, -cy, radius);
    if (this.options.tall) {
      sunflowerFacing(HUB_LIGHT.uSunDir.value, this.uniforms.uCropSun.value);
    }

    if (this.decals !== hubDecalsVersion()) {
      this.decals = hubDecalsVersion();
      this.invalidate();
    }
    let changed = false;
    if (
      this.dirty ||
      !(
        Math.abs(cx - this.listedX) < REFRESH &&
        Math.abs(cy - this.listedY) < REFRESH
      )
    ) {
      this.listedX = cx;
      this.listedY = cy;
      this.dirty = false;
      this.inRange(cx, cy);
      changed = true;
      this.retryIn = 0;
    }
    if (this.missing > 0 && --this.retryIn <= 0) {
      changed = this.buildMissing() || changed;
    }
    if (changed) {
      this.fill();
    }
  }

  /** Built again (new regions loaded, the decals' masks arrived) */
  invalidate() {
    this.cache.clear();
    this.dirty = true;
  }

  get stats(): HubCropsStats {
    return {
      fields: this.wanted.length - this.missing,
      pending: this.missing,
      instances: this.count,
      triangles: this.count * this.triangles,
    };
  }

  dispose() {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
    this.cache.clear();
  }

  // ---- The fields ----

  private inRange(cx: number, cy: number) {
    const radius = this.options.radius;
    const slack = REFRESH * Math.SQRT2;
    const wanted: { field: Field; share: number; gap: number }[] = [];
    for (const field of this.fields) {
      const gx = Math.max(0, field.minX - cx, cx - field.maxX);
      const gy = Math.max(0, field.minY - cy, cy - field.maxY);
      const gap = Math.max(0, Math.hypot(gx, gy) - slack);
      if (gap >= radius) {
        continue;
      }
      const share = Math.min(1, cropKeep(gap / radius) * (1 + THIN_BAND));
      wanted.push({ field, share, gap });
    }
    wanted.sort((a, b) => a.gap - b.gap);
    this.wanted = wanted.map(({ field, share }) => ({ field, share }));
    this.missing = this.wanted.filter(
      ({ field }) => !this.cache.has(field.index)
    ).length;
    for (const { field } of this.wanted) {
      const built = this.cache.get(field.index);
      if (built) {
        this.cache.delete(field.index);
        this.cache.set(field.index, built);
      }
    }
    const limit = this.wanted.length + CACHE_EXTRA;
    for (const key of this.cache.keys()) {
      if (this.cache.size <= limit) {
        break;
      }
      this.cache.delete(key);
    }
  }

  private buildMissing(): boolean {
    const start = performance.now();
    let built = false;
    let waiting = false;
    this.missing = 0;
    for (const { field } of this.wanted) {
      if (this.cache.has(field.index)) {
        continue;
      }
      if (built && performance.now() - start > this.options.budget) {
        this.missing++;
        continue;
      }
      const tufts = this.buildField(field.index);
      if (tufts) {
        this.cache.set(field.index, tufts);
        built = true;
      } else {
        this.missing++;
        waiting = true;
      }
    }
    this.retryIn = waiting && !built ? 15 : 0;
    return built;
  }

  /**
   * A field's tufts (CROP_STRIDE floats each, sorted by rank; none for a field without
   * a crop in relief), or null while its regions aren't loaded
   */
  buildField(index: number): Float32Array | null {
    const field = this.fields.find((f) => f.index === index);
    if (!field) {
      return new Float32Array(0);
    }
    const island = this.island;
    const cell = island.info.cell;
    for (const [x, y] of [
      [field.minX, field.minY],
      [field.maxX, field.minY],
      [field.minX, field.maxY],
      [field.maxX, field.maxY],
    ]) {
      const i = Math.floor(x / cell);
      const j = Math.floor(y / cell);
      if (!island.pointLoaded(i, j) || !island.pointLoaded(i + 1, j + 1)) {
        const size = island.info.region;
        void island.ensureRegion(
          Math.floor(Math.max(0, i) / size),
          Math.floor(Math.max(0, j) / size)
        );
        return null;
      }
    }
    const kind = CROP_KINDS[this.names[field.kind]];
    // (the tall crops thinned less on the phones: a maze, not a few stalks)
    const density = this.options.tall
      ? Math.sqrt(this.options.density)
      : this.options.density;
    const step = kind.step / Math.max(0.05, density);
    const blocked =
      ATTR_WATER | ATTR_LAVA | ATTR_ROAD | ATTR_BRIDGE | ATTR_PORTAL;
    const out: number[] = [];
    const k0 = Math.ceil(
      (field.b0 + ROW_MARGIN - field.row / 2) / field.period
    );
    const k1 = Math.floor(
      (field.b1 - ROW_MARGIN - field.row / 2) / field.period
    );
    for (let k = k0; k <= k1; k++) {
      // (each row its own draws: the same tufts whatever is rejected)
      const random = generator(hash2(field.index, k, 0x2a_5d_e3_17));
      const across = k * field.period + field.row / 2;
      const offset = random() * step;
      for (
        let along = field.a0 + ROW_MARGIN + offset;
        along < field.a1 - ROW_MARGIN;
        along += step
      ) {
        const a = along + (random() - 0.5) * step * 0.7;
        const b = across + (random() - 0.5) * field.row * 0.45;
        const rank = random();
        const angle = random() * Math.PI * 2;
        const size = random();
        const tint = random();
        const x = field.ox + a * field.ax + b * field.bx;
        const y = field.oy + a * field.ay + b * field.by;
        // (only where its decal is painted: the roads' edges cut off; a point of two
        // plots the first one's)
        if (hubDecalBare(x, y) < 0.5) {
          continue;
        }
        if (field.before.some((other) => inField(other, x, y))) {
          continue;
        }
        const attr = island.attrAt(x, y);
        if (attr & blocked) {
          continue;
        }
        if (island.solidAt(x, y) || island.floorAt(x, y)) {
          continue;
        }
        const h = island.heightAt(x, y);
        const dx = (island.heightAt(x + 1, y) - island.heightAt(x - 1, y)) / 2;
        const dy = (island.heightAt(x, y + 1) - island.heightAt(x, y - 1)) / 2;
        if (dx * dx + dy * dy > MAX_SLOPE * MAX_SLOPE) {
          continue;
        }
        const inv = 1 / Math.hypot(dx, dy, 1);
        out.push(
          x,
          -y,
          h - SINK,
          angle,
          kind.height * (0.8 + 0.4 * size),
          rank,
          tint,
          field.kind,
          -dx * inv,
          dy * inv,
          attr & ATTR_BIOME,
          0
        );
      }
    }
    const count = out.length / CROP_STRIDE;
    const order = Array.from({ length: count }, (_, i) => i).sort(
      (p, q) => out[p * CROP_STRIDE + 5] - out[q * CROP_STRIDE + 5]
    );
    const tufts = new Float32Array(out.length);
    order.forEach((from, to) => {
      for (let n = 0; n < CROP_STRIDE; n++) {
        tufts[to * CROP_STRIDE + n] = out[from * CROP_STRIDE + n];
      }
    });
    return tufts;
  }

  // ---- The GPU's buffer ----

  private allocate(capacity: number): InstancedInterleavedBuffer {
    this.geometry.dispose();
    this.data = new Float32Array(capacity * CROP_STRIDE);
    const buffer = new InstancedInterleavedBuffer(this.data, CROP_STRIDE, 1);
    buffer.setUsage(DynamicDrawUsage);
    this.geometry.setAttribute(
      "iPos",
      new InterleavedBufferAttribute(buffer, 4, 0)
    );
    this.geometry.setAttribute(
      "iShape",
      new InterleavedBufferAttribute(buffer, 4, 4)
    );
    this.geometry.setAttribute(
      "iNormal",
      new InterleavedBufferAttribute(buffer, 4, 8)
    );
    this.buffer = buffer;
    return buffer;
  }

  /** The built fields' tufts the shader may show into the buffer */
  private fill() {
    const radius = this.options.radius;
    const slack = REFRESH * Math.SQRT2;
    const cx = this.listedX;
    const cy = -this.listedY;
    const reach2 = (radius + slack) * (radius + slack);
    let total = 0;
    for (const { field, share } of this.wanted) {
      const tufts = this.cache.get(field.index);
      if (!tufts) {
        continue;
      }
      if (total * CROP_STRIDE + tufts.length > this.data.length) {
        const old = this.data;
        this.allocate(
          Math.ceil(((total * CROP_STRIDE + tufts.length) / CROP_STRIDE) * 1.3)
        );
        this.data.set(old.subarray(0, total * CROP_STRIDE));
      }
      const data = this.data;
      for (let i = 0; i < tufts.length; i += CROP_STRIDE) {
        const rank = tufts[i + 5];
        if (rank >= share) {
          break;
        }
        const dx = tufts[i] - cx;
        const dy = tufts[i + 1] - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 >= reach2) {
          continue;
        }
        const near = Math.max(0, Math.sqrt(d2) - slack);
        if (rank >= cropKeep(near / radius) * (1 + THIN_BAND)) {
          continue;
        }
        const at = total * CROP_STRIDE;
        for (let n = 0; n < CROP_STRIDE; n++) {
          data[at + n] = tufts[i + n];
        }
        total++;
      }
    }
    this.count = total;
    this.geometry.instanceCount = total;
    this.buffer.clearUpdateRanges();
    if (total > 0) {
      this.buffer.addUpdateRange(0, total * CROP_STRIDE);
    }
    this.buffer.needsUpdate = true;
    this.mesh.visible = total > 0;
  }
}
