import {
  BufferAttribute,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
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
  Island,
  IslandBiome,
} from "./island";
import {
  HUB_GLOW,
  HUB_GLOW_GLSL,
  HUB_HEADLIGHT_GLSL,
  HUB_LIGHT,
  hubBiomeSlots,
  hubWetGlsl,
  setHubBiomeCount,
} from "./hub-light";
import { HUB_WIND, WIND_GLSL } from "./hub-wind";
import { HUB_TRAMPLE, TRAMPLE_GLSL } from "./hub-trample";
import { hubDecalBare, hubDecalLush, hubDecalsVersion } from "./hub-decals";
import { hubNodes } from "./hub-node-materials";

/**
 * The island's grass: lots of little clumps of blades on the grassy grounds around the
 * kart, bending with the wind (HUB_WIND) and lit by the hour like the ground below
 * (HUB_LIGHT: its sun, moon, ambient, the weather's wet ground and snow cover).
 *
 * Placed in square tiles (TILE map px), each one's clumps drawn from a hash of its
 * coordinates (the same ones when coming back) and cached; one draw for all of them
 * (an instanced geometry, a few floats per clump). Thinned with the distance in the
 * shader (each clump has a random rank: the far ones keep the low ranks only) and
 * shrunk to nothing at the radius: no popping.
 *
 * Map coordinates in, world ones in the shader (x east, y = -map y, z up).
 */

/** The terrain the grass needs (an Island) */
export type GrassIsland = Pick<
  Island,
  | "info"
  | "width"
  | "height"
  | "heightAt"
  | "attrAt"
  | "solidAt"
  | "floorAt"
  | "pointLoaded"
  | "ensureRegion"
>;

export interface HubGrassOptions {
  /** Grass drawn within this distance of its center (map px) */
  radius: number;
  /** Clumps per 32 × 32 px where the grass is the thickest (a meadow, near the kart) */
  density: number;
  /** New tiles built per frame stop after this long (ms; at least one per frame) */
  budget?: number;
}

export interface HubGrassStats {
  /** Tiles in range, built and drawn / waiting (their regions not loaded yet) */
  tiles: number;
  pending: number;
  /** Tiles kept in the cache */
  cached: number;
  /** Clumps sent to the GPU, their triangles */
  instances: number;
  triangles: number;
}

/** A tile's side (map px) */
export const GRASS_TILE = 128;
/** The tiles in range are listed again when the center has moved this far (map px) */
const REFRESH = 40;
/** The center goes this share of the radius ahead of the kart (in its direction) */
const AHEAD = 0.3;
/** Full density within this share of the radius, then thinned down to FAR_KEEP */
const INNER = 0.3;
const FAR_KEEP = 0.3;
/** The band of ranks fading out at the thinning's edge */
const THIN_BAND = 0.1;
/** The road ribbons' half width (chunks.ts) plus the clean margin (map px) */
const ROAD_HALF = 26;
const ROAD_CLEAR = ROAD_HALF + 10;
/** The road segments in buckets of this size (map px) */
const ROAD_BUCKET = 256;
/** No clump this close to water, lava, a road's or a bridge's point (map px) */
const EDGE_CLEAR = 10;
/** Steeper than this (height per px) and no grass */
const MAX_SLOPE = 1.1;
/** The clumps' foot sinks this much into the ground (map px) */
const SINK = 0.4;
/**
 * The farms' fields (bare decals, hub-decals.ts): no grass where they cover half the
 * ground; within this many px of one (the verges between their plots), mown short to
 * this share of its height
 */
const VERGE_REACH = 12;
const VERGE_TRIM = 0.35;
/**
 * The joins between two biomes: the grass's density, height and kind (its colors)
 * blend over a band about this wide on each side (map px: ~2.5 cells, as the ground's,
 * chunks.ts MIX_REACH), its edge wobbling by this much (map px)
 */
const JOIN_REACH = 40;
const JOIN_WOBBLE = 22;
/** Where the biomes around a clump are read (share of JOIN_REACH, weight): 4 first */
const JOIN_SAMPLES: [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [0.707, 0.707, 1],
  [-0.707, 0.707, 1],
  [0.707, -0.707, 1],
  [-0.707, -0.707, 1],
  [0.5, 0, 1],
  [-0.5, 0, 1],
  [0, 0.5, 1],
  [0, -0.5, 1],
  [0, 0, 2],
];
/** Floats per clump: x, y (world), z, angle, height, rank, tint, biome, nx, ny */
export const GRASS_STRIDE = 10;
/** Blades per clump, triangles per blade */
const BLADES = 4;
const BLADE_TRIS = 3;
export const GRASS_CLUMP_TRIANGLES = BLADES * BLADE_TRIS;
/** The clump's model is drawn for this height (px), scaled per clump */
const MODEL_HEIGHT = 12;
/**
 * The biomes' heights scaled by this: the camera is only 8 px above the ground, the
 * kart about as tall (the grass must not hide it)
 */
const HEIGHT_SCALE = 0.32;
/** The cache keeps this many tiles more than in range */
const CACHE_EXTRA = 64;

/** How the grass grows on a biome (by its id) */
interface GrassBiome {
  /** 0..1: share of the candidate clumps kept (before the meadows' noise) */
  density: number;
  /** The blades' mean height (px) */
  height: number;
  /** Colors at the foot and at the tip (as written: linear) */
  foot: string;
  tip: string;
  /** 0..1: how much the meadows' noise opens clearings */
  patchy: number;
  /**
   * A share of the clumps lighter (as written: linear), their tips most (the sakura
   * hills' petals)
   */
  speck?: string;
  speckShare?: number;
}

const GRASS_BIOMES: Record<string, GrassBiome> = {
  meadow: {
    density: 1,
    height: 11,
    foot: "#4f8f33",
    tip: "#b3dc6c",
    patchy: 0.55,
  },
  forest: {
    density: 0.7,
    height: 12,
    foot: "#2c6631",
    tip: "#78b450",
    patchy: 0.75,
  },
  // (pink, as the hills' ground and the cherry trees, about twice as thick as it was;
  // a clump in five paler, its tips as fallen petals)
  sakura: {
    density: 0.8,
    height: 11,
    foot: "#c06688",
    tip: "#ffc8dc",
    patchy: 0.62,
    speck: "#fff2f7",
    speckShare: 0.2,
  },
  taiga: {
    density: 0.5,
    height: 9,
    foot: "#2b4d40",
    tip: "#74a06c",
    patchy: 0.8,
  },
  jungle: {
    density: 0.85,
    height: 16,
    foot: "#1c6436",
    tip: "#66c25c",
    patchy: 0.6,
  },
  swamp: {
    density: 0.7,
    height: 15,
    foot: "#465a30",
    tip: "#9cad62",
    patchy: 0.7,
  },
  wasteland: {
    density: 0.35,
    height: 10,
    foot: "#857f4e",
    tip: "#dccd8e",
    patchy: 0.85,
  },
  // (a short moss, blue-green)
  mushroom: {
    density: 0.55,
    height: 7,
    foot: "#1d3a3e",
    tip: "#4f9a86",
    patchy: 0.7,
  },
  // (the red canyon's: dry tufts, sparse)
  redcanyon: {
    density: 0.16,
    height: 8,
    foot: "#7a6a3a",
    tip: "#d8c486",
    patchy: 0.92,
  },
  // (Gorge rouage's plateaus and terraces: a short green grass, a little dry)
  gorge: {
    density: 0.6,
    height: 10,
    foot: "#55803a",
    tip: "#b4cf74",
    patchy: 0.7,
  },
  beach: {
    density: 0.06,
    height: 9,
    foot: "#8f9c58",
    tip: "#ddd69c",
    patchy: 1,
  },
};

// ---- Deterministic randomness ----

/** A 32-bit hash of two integers */
export function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 0x27_d4_eb_2d) ^ Math.imul(y, 0x16_56_67_b1) ^ seed;
  h = Math.imul(h ^ (h >>> 15), 0x85_eb_ca_6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2_b2_ae_35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** A small seeded generator (mulberry32): 0..1 */
export function generator(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d_2b_79_f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** A smooth value noise, 0..1 */
function noise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let fx = x - ix;
  let fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const k = 1 / 4_294_967_296;
  const a = hash2(ix, iy, seed) * k;
  const b = hash2(ix + 1, iy, seed) * k;
  const c = hash2(ix, iy + 1, seed) * k;
  const d = hash2(ix + 1, iy + 1, seed) * k;
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** The share of the clumps kept at this share of the radius (as the shader does) */
export function grassKeep(t: number): number {
  const u = Math.min(1, Math.max(0, (t - INNER) / (1 - INNER)));
  return 1 + (FAR_KEEP - 1) * u;
}

// ---- The clump's model ----

/**
 * BLADES thin tapered blades around the foot, leaning out, each in two segments (it
 * bends): 5 points, 3 triangles. Its attributes: position (px, for MODEL_HEIGHT; z up),
 * aBlade (the flex: 0 at the foot .. 1 at the tip; a shade -1..1 per blade).
 */
function clumpGeometry(): InstancedBufferGeometry {
  const positions: number[] = [];
  const blades: number[] = [];
  const index: number[] = [];
  const random = generator(91);
  for (let k = 0; k < BLADES; k++) {
    const around = (k / BLADES) * Math.PI * 2 + random() * 0.8;
    const r = 0.8 + random() * 2.4;
    const fx = Math.cos(around) * r;
    const fy = Math.sin(around) * r;
    const h = MODEL_HEIGHT * (0.65 + random() * 0.35);
    // (the blade's face turned a random way, its tip leaning outwards)
    const face = random() * Math.PI;
    const wx = Math.cos(face);
    const wy = Math.sin(face);
    const lean = h * (0.15 + random() * 0.25);
    const lx = Math.cos(around) * lean;
    const ly = Math.sin(around) * lean;
    const width = 0.75 + random() * 0.35;
    const shade = random() * 2 - 1;
    const base = positions.length / 3;
    const rows: [number, number][] = [
      // (height share, half width share)
      [0, 1],
      [0.5, 0.62],
    ];
    for (const [s, w] of rows) {
      // (the lean grows with the square of the height: a curve)
      const ox = fx + lx * s * s;
      const oy = fy + ly * s * s;
      for (const side of [-1, 1]) {
        positions.push(
          ox + wx * width * w * side,
          oy + wy * width * w * side,
          h * s
        );
        blades.push(s, shade);
      }
    }
    positions.push(fx + lx, fy + ly, h);
    blades.push(1, shade);
    index.push(
      base,
      base + 1,
      base + 3,
      base,
      base + 3,
      base + 2,
      base + 2,
      base + 3,
      base + 4
    );
  }
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(positions), 3)
  );
  geometry.setAttribute(
    "aBlade",
    new BufferAttribute(new Float32Array(blades), 2)
  );
  geometry.instanceCount = 0;
  return geometry;
}

// ---- The shader ----

/** The vertex shader's head (`slots`: the biome slots, hubBiomeSlots) */
const vertexHead = (slots: number) => /* glsl */ `
${WIND_GLSL}
${TRAMPLE_GLSL}
attribute vec2 aBlade;
attribute vec4 iPos;
attribute vec4 iShape;
attribute vec2 iNormal;
uniform vec3 uGrassCenter;
uniform vec3 uGrassFoot[${slots}];
uniform vec3 uGrassTip[${slots}];
uniform vec3 uGrassGround[${slots}];
uniform vec4 uGrassSpeck[${slots}];
uniform vec4 uHubCover[${slots}];
${hubWetGlsl(slots)}
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uMoonDir;
uniform vec3 uMoonColor;
uniform vec3 uAmbient;
uniform float uNight;
${HUB_GLOW_GLSL}
${HUB_HEADLIGHT_GLSL}
varying vec3 vGrassColor;
void main() {`;

const VERTEX_BODY = /* glsl */ `
  // The distance to the grass's center: thinned (by rank), shrunk at the radius
  float gDist = length(iPos.xy - uGrassCenter.xy);
  float gT = gDist / max(uGrassCenter.z, 1.0);
  float gKeep = mix(1.0, ${FAR_KEEP.toFixed(3)},
    clamp((gT - ${INNER.toFixed(3)}) / ${(1 - INNER).toFixed(3)}, 0.0, 1.0));
  float gLimit = gKeep * ${(1 + THIN_BAND).toFixed(3)};
  float gScale = (1.0 - smoothstep(gLimit - ${THIN_BAND.toFixed(3)}, gLimit, iShape.y))
    * (1.0 - smoothstep(0.8, 1.0, gT));
  int gB = int(iShape.w + 0.5);
  vec4 gCover = uHubCover[gB];
  // (snow on it: shorter)
  float gHeight = iShape.x * gScale * (1.0 - 0.5 * gCover.a);
  // (the far clumps, fewer, a little wider)
  float gWide = iShape.x / ${MODEL_HEIGHT.toFixed(1)} * gScale
    * (1.0 + 0.6 * smoothstep(0.3, 1.0, gT));
  vec3 gLocal = vec3(position.xy * gWide, position.z / ${MODEL_HEIGHT.toFixed(1)} * gHeight);
  float gC = cos(iPos.w);
  float gS = sin(iPos.w);
  vec3 gWorld = vec3(
    iPos.x + gC * gLocal.x - gS * gLocal.y,
    iPos.y + gS * gLocal.x + gC * gLocal.y,
    iPos.z);
  // The wind (the clump's foot for its gusts: the blades sway together), the kart
  // pushing the blades aside and laying them down along its trail (hub-trample.ts)
  float gFlex = aBlade.x;
  vec2 gBend = hubWindOffset(iPos.xyz, gFlex, gHeight * 0.8);
  gBend += hubTrample(iPos.xy) * gFlex * gFlex * gHeight * 0.9;
  // (the blade keeps its length: bent, its tip comes down; never lies flat)
  float gUp = gLocal.z;
  float gLen = length(gBend);
  float gMax = gUp * 0.9 + 0.001;
  gBend *= min(1.0, gMax / max(gLen, 0.001));
  gLen = min(gLen, gMax);
  gWorld.xy += gBend;
  gWorld.z += sqrt(max(gUp * gUp - gLen * gLen, 0.0));
  vec3 transformed = gWorld;

  // The color: darker at the foot, lighter at the tip, a tint per clump and per blade
  vec3 gAlbedo = mix(uGrassFoot[gB], uGrassTip[gB], gFlex)
    * (0.86 + 0.28 * iShape.z) * (1.0 + 0.08 * aBlade.y);
  // (the biome's lighter clumps: the last of the tints, their tips most)
  vec4 gSpeck = uGrassSpeck[gB];
  gAlbedo = mix(gAlbedo, gSpeck.rgb,
    step(1.0 - gSpeck.a, iShape.z) * step(0.001, gSpeck.a) * (0.35 + 0.65 * gFlex));
  float gWet = hubWetAt(gB);
  gAlbedo *= 1.0 - 0.3 * gWet;
  // (the cover on the tips first)
  gAlbedo = mix(gAlbedo, gCover.rgb, clamp(gCover.a * (0.3 + 0.9 * gFlex), 0.0, 1.0));
  // (far away, the ground's color: they melt into it)
  vec3 gGround = mix(uGrassGround[gB] * (1.0 - 0.32 * gWet), gCover.rgb, gCover.a * 0.6);
  gAlbedo = mix(gAlbedo, gGround, smoothstep(0.5, 1.0, gT) * 0.55);
  // Lit like the ground below (its normal), the sun shining through when facing it
  vec3 gNormal = vec3(iNormal, sqrt(max(1.0 - dot(iNormal, iNormal), 0.0)));
  vec3 gLight = uAmbient
    + uSunColor * max(dot(gNormal, uSunDir), 0.0)
    + uMoonColor * max(dot(gNormal, uMoonDir), 0.0)
    + hubGlowAt(gWorld, uNight);
  vec3 gView = normalize(gWorld - cameraPosition);
  float gThrough = pow(max(dot(gView, uSunDir), 0.0), 3.0) * gFlex
    * step(0.0, uSunDir.z);
  // (the kart's headlights, as on the ground under the clump: hub-light.ts)
  vGrassColor = (gAlbedo * (gLight + uSunColor * gThrough * 0.45)
    + hubHeadlit(gAlbedo, gWorld, gNormal)) * (0.82 + 0.18 * gFlex);
`;

/** The island's grass near the kart */
export class HubGrass {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicMaterial>;
  private readonly geometry: InstancedBufferGeometry;
  private readonly material: MeshBasicMaterial;
  private readonly uniforms = {
    /** World x, y of the grass's center, its radius */
    uGrassCenter: { value: new Vector3() },
    uGrassFoot: { value: [] as Vector3[] },
    uGrassTip: { value: [] as Vector3[] },
    uGrassGround: { value: [] as Vector3[] },
    uGrassSpeck: { value: [] as Vector4[] },
  };
  /** Per biome index: how the grass grows (null: none) */
  private readonly biomes: (GrassBiome | null)[];
  /** The road segments by bucket: ax, ay, bx, by... */
  private readonly roads = new Map<number, number[]>();
  /** The biomes' weights around a clump (joinAt), per biome slot */
  private readonly joinWeights: Float32Array;

  private options: Required<HubGrassOptions>;
  /** Built tiles (rank-sorted clumps), most recently used last */
  private readonly cache = new Map<number, Float32Array>();
  /** The tiles in range: key, tile x, y, the share of their clumps drawn */
  private wanted: { key: number; tx: number; ty: number; share: number }[] = [];
  /** Where the center was when the tiles in range were listed (map px) */
  private listedX = Number.NaN;
  private listedY = Number.NaN;
  private dirty = true;
  /** The fields' masks the tiles were built with (hubDecalsVersion) */
  private decals = hubDecalsVersion();
  private missing = 0;
  private retryIn = 0;
  private data: Float32Array;
  private buffer: InstancedInterleavedBuffer;
  private count = 0;

  constructor(
    private readonly island: GrassIsland,
    parent: Object3D,
    options: HubGrassOptions
  ) {
    this.options = { budget: 1.5, ...options };
    const info = island.info;
    // (the shaders' biome slots: the island's biomes, then none)
    setHubBiomeCount(info.biomes.length);
    const slots = hubBiomeSlots();
    this.biomes = Array.from({ length: slots }, (_, b) => {
      const biome: IslandBiome | undefined = info.biomes[b];
      return (biome && GRASS_BIOMES[biome.id]) || null;
    });
    const color = new Color();
    for (let b = 0; b < slots; b++) {
      const grass = this.biomes[b];
      color.set(grass?.foot ?? "#4f8f33");
      this.uniforms.uGrassFoot.value.push(
        new Vector3(color.r, color.g, color.b)
      );
      color.set(grass?.tip ?? "#b3dc6c");
      this.uniforms.uGrassTip.value.push(
        new Vector3(color.r, color.g, color.b)
      );
      color.set(grass?.speck ?? "#ffffff");
      this.uniforms.uGrassSpeck.value.push(
        new Vector4(color.r, color.g, color.b, grass?.speckShare ?? 0)
      );
      const ground = info.biomes[b]?.color ?? [128, 160, 90];
      this.uniforms.uGrassGround.value.push(
        new Vector3(ground[0] / 255, ground[1] / 255, ground[2] / 255)
      );
    }
    this.joinWeights = new Float32Array(slots);
    this.bucketRoads();

    this.geometry = clumpGeometry();
    this.data = new Float32Array(0);
    this.buffer = this.allocate(this.estimate());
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
        .replace("void main() {", vertexHead(slots))
        .replace("#include <begin_vertex>", VERTEX_BODY);
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "void main() {",
          `varying vec3 vGrassColor;
          void main() {`
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          diffuseColor.rgb *= vGrassColor;`
        );
    };
    this.material.customProgramCacheKey = () => `hub-grass${slots}`;
    // (its TSL twin on a node renderer, which ignores onBeforeCompile)
    hubNodes()?.grass(this.material, {
      uniforms: this.uniforms,
      farKeep: FAR_KEEP,
      inner: INNER,
      thinBand: THIN_BAND,
      modelHeight: MODEL_HEIGHT,
    });
    this.mesh = new Mesh(this.geometry, this.material);
    // (placed in world coordinates by the shader, everywhere around: never culled)
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
    this.mesh.name = "hub-grass";
    parent.add(this.mesh);
  }

  /** A new radius, density or budget (the cache is cleared if they change the clumps) */
  setOptions(options: Partial<HubGrassOptions>) {
    const next = { ...this.options, ...options };
    if (
      next.radius === this.options.radius &&
      next.density === this.options.density
    ) {
      this.options = next;
      return;
    }
    if (next.density !== this.options.density) {
      this.cache.clear();
    }
    this.options = next;
    this.dirty = true;
  }

  /**
   * Each frame: the kart's map position, its direction (map, any length: the grass's
   * center goes a little ahead, where the camera looks; none: centered on the kart).
   * Cheap when no tile changes.
   */
  update(x: number, y: number, dirX = 0, dirY = 0) {
    const radius = this.options.radius;
    const length = Math.hypot(dirX, dirY);
    const ahead = length > 1e-6 ? (AHEAD * radius) / length : 0;
    const cx = x + dirX * ahead;
    const cy = y + dirY * ahead;
    this.uniforms.uGrassCenter.value.set(cx, -cy, radius);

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

  /** Built again (new regions loaded, the island changed) */
  invalidate() {
    this.cache.clear();
    this.dirty = true;
  }

  get stats(): HubGrassStats {
    return {
      tiles: this.wanted.length - this.missing,
      pending: this.missing,
      cached: this.cache.size,
      instances: this.count,
      triangles: this.count * GRASS_CLUMP_TRIANGLES,
    };
  }

  dispose() {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
    this.cache.clear();
  }

  // ---- The tiles ----

  private static key(tx: number, ty: number): number {
    return (ty + 1024) * 4096 + (tx + 1024);
  }

  /**
   * The tiles within the radius of the center, wherever it goes until listed again
   * (REFRESH px away at most along x and y)
   */
  private inRange(cx: number, cy: number) {
    const radius = this.options.radius;
    const slack = REFRESH * Math.SQRT2;
    const ctx = Math.floor(cx / GRASS_TILE);
    const cty = Math.floor(cy / GRASS_TILE);
    const reach = Math.ceil((radius + slack) / GRASS_TILE) + 1;
    const maxX = Math.ceil(this.island.width / GRASS_TILE);
    const maxY = Math.ceil(this.island.height / GRASS_TILE);
    const wanted: typeof this.wanted = [];
    const distances: number[] = [];
    for (let ty = cty - reach; ty <= cty + reach; ty++) {
      for (let tx = ctx - reach; tx <= ctx + reach; tx++) {
        if (tx < 0 || ty < 0 || tx >= maxX || ty >= maxY) {
          continue;
        }
        // (the nearest the center may come to this tile)
        const gx = Math.max(
          0,
          tx * GRASS_TILE - cx,
          cx - (tx + 1) * GRASS_TILE
        );
        const gy = Math.max(
          0,
          ty * GRASS_TILE - cy,
          cy - (ty + 1) * GRASS_TILE
        );
        const gap = Math.max(0, Math.hypot(gx, gy) - slack);
        if (gap >= radius) {
          continue;
        }
        const share = Math.min(1, grassKeep(gap / radius) * (1 + THIN_BAND));
        wanted.push({ key: HubGrass.key(tx, ty), tx, ty, share });
        distances.push(gap);
      }
    }
    // (the nearest first: built first)
    const order = wanted
      .map((_, i) => i)
      .sort((a, b) => distances[a] - distances[b]);
    this.wanted = order.map((i) => wanted[i]);
    this.missing = this.wanted.filter(
      (tile) => !this.cache.has(tile.key)
    ).length;
    // (the cache: the least recently used ones go)
    for (const tile of this.wanted) {
      const built = this.cache.get(tile.key);
      if (built) {
        this.cache.delete(tile.key);
        this.cache.set(tile.key, built);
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

  /** Builds the missing tiles in range, within the budget: whether any was */
  private buildMissing(): boolean {
    const start = performance.now();
    let built = false;
    let waiting = false;
    this.missing = 0;
    for (const tile of this.wanted) {
      if (this.cache.has(tile.key)) {
        continue;
      }
      if (built && performance.now() - start > this.options.budget) {
        this.missing++;
        continue;
      }
      const clumps = this.buildTile(tile.tx, tile.ty);
      if (clumps) {
        this.cache.set(tile.key, clumps);
        built = true;
      } else {
        this.missing++;
        waiting = true;
      }
    }
    // (regions loading: checked again a little later)
    this.retryIn = waiting && !built ? 15 : 0;
    return built;
  }

  /**
   * A tile's clumps (GRASS_STRIDE floats each, sorted by rank), or null while its
   * regions aren't loaded
   */
  buildTile(tx: number, ty: number): Float32Array | null {
    const island = this.island;
    const cell = island.info.cell;
    const x0 = tx * GRASS_TILE;
    const y0 = ty * GRASS_TILE;
    const i0 = Math.floor((x0 - EDGE_CLEAR) / cell) - 1;
    const j0 = Math.floor((y0 - EDGE_CLEAR) / cell) - 1;
    const i1 = Math.ceil((x0 + GRASS_TILE + EDGE_CLEAR) / cell) + 1;
    const j1 = Math.ceil((y0 + GRASS_TILE + EDGE_CLEAR) / cell) + 1;
    for (const [i, j] of [
      [i0, j0],
      [i1, j0],
      [i0, j1],
      [i1, j1],
    ]) {
      if (!island.pointLoaded(i, j)) {
        const size = island.info.region;
        void island.ensureRegion(
          Math.floor(Math.max(0, i) / size),
          Math.floor(Math.max(0, j) / size)
        );
        return null;
      }
    }

    // Candidates on a jittered grid (even, never in rows), each kept or not
    const spacing = Math.sqrt(1024 / Math.max(0.01, this.options.density));
    const side = Math.max(1, Math.round(GRASS_TILE / spacing));
    const step = GRASS_TILE / side;
    const random = generator(hash2(tx, ty, 0x9e_37_79_b9));
    const roads = this.roads.get(
      Math.floor((y0 + GRASS_TILE / 2) / ROAD_BUCKET) * 4096 +
        Math.floor((x0 + GRASS_TILE / 2) / ROAD_BUCKET)
    );
    const out: number[] = [];
    const blocked =
      ATTR_WATER | ATTR_LAVA | ATTR_ROAD | ATTR_BRIDGE | ATTR_PORTAL;
    for (let gy = 0; gy < side; gy++) {
      for (let gx = 0; gx < side; gx++) {
        // (always as many draws: the same clumps whatever is rejected)
        const x = x0 + (gx + random()) * step;
        const y = y0 + (gy + random()) * step;
        const keep = random();
        const rank = random();
        const angle = random() * Math.PI * 2;
        const size = random();
        const tint = random();

        const attr = island.attrAt(x, y);
        if (attr & blocked) {
          continue;
        }
        let biome = attr & ATTR_BIOME;
        let grass = this.biomes[biome];
        // The meadows and the clearings
        const n =
          noise(x / 640, y / 640, 7) * 0.65 +
          noise(x / 160, y / 160, 13) * 0.35;
        const open = smoothstep(0.2, 0.62, n);
        const thick = (g: GrassBiome) =>
          g.density * (1 - g.patchy + g.patchy * open);
        let chance = grass ? thick(grass) : 0;
        let tall = grass?.height ?? 0;
        // (on a join between two biomes: density and height weighed by the biomes
        // around, the clump's kind drawn by them; a hash, the draws unchanged)
        const weights = this.joinAt(x, y, biome);
        if (weights) {
          chance = 0;
          tall = 0;
          for (const [b, weight] of weights.entries()) {
            const g = this.biomes[b];
            if (weight > 0 && g) {
              const c = weight * thick(g);
              chance += c;
              tall += c * g.height;
            }
          }
          if (chance <= 0) {
            continue;
          }
          tall /= chance;
          let pick =
            (hash2(Math.round(x * 8), Math.round(y * 8), 0x5b_d1_e9_95) /
              4_294_967_296) *
            chance;
          for (const [b, weight] of weights.entries()) {
            const g = this.biomes[b];
            if (weight > 0 && g) {
              pick -= weight * thick(g);
              biome = b;
              grass = g;
              if (pick < 0) {
                break;
              }
            }
          }
        }
        // (thick on a lush decal and round it, Forêt Potage's circuit: its clearings
        // and its woods alike)
        if (grass) {
          chance = Math.max(chance, hubDecalLush(x, y));
        }
        if (!grass || keep >= chance) {
          continue;
        }
        // (none on the fields, short in the verges between their plots)
        const bare = hubDecalBare(x, y);
        if (bare >= 0.5) {
          continue;
        }
        const mown =
          bare > 0 ||
          hubDecalBare(x - VERGE_REACH, y) > 0 ||
          hubDecalBare(x + VERGE_REACH, y) > 0 ||
          hubDecalBare(x, y - VERGE_REACH) > 0 ||
          hubDecalBare(x, y + VERGE_REACH) > 0;
        if (
          (island.attrAt(x - EDGE_CLEAR, y) & blocked) !== 0 ||
          (island.attrAt(x + EDGE_CLEAR, y) & blocked) !== 0 ||
          (island.attrAt(x, y - EDGE_CLEAR) & blocked) !== 0 ||
          (island.attrAt(x, y + EDGE_CLEAR) & blocked) !== 0
        ) {
          continue;
        }
        if (roads && HubGrass.nearRoad(roads, x, y)) {
          continue;
        }
        const h = island.heightAt(x, y);
        const dx = (island.heightAt(x + 1, y) - island.heightAt(x - 1, y)) / 2;
        const dy = (island.heightAt(x, y + 1) - island.heightAt(x, y - 1)) / 2;
        if (dx * dx + dy * dy > MAX_SLOPE * MAX_SLOPE) {
          continue;
        }
        // (none in a solid, nor on a flat prop the kart drives on: island.ts FLOOR_PROPS)
        if (island.solidAt(x, y) || island.floorAt(x, y)) {
          continue;
        }
        // (the ground's normal, world: y = -map y)
        const inv = 1 / Math.hypot(dx, dy, 1);
        // (taller in the thick of the meadows)
        const height =
          tall *
          HEIGHT_SCALE *
          (0.7 + 0.6 * size) *
          (0.8 + 0.3 * open) *
          (mown ? VERGE_TRIM : 1);
        out.push(
          x,
          -y,
          h - SINK,
          angle,
          height,
          rank,
          tint,
          biome,
          -dx * inv,
          dy * inv
        );
      }
    }
    // Sorted by rank: the share drawn far away is the start of the list
    const count = out.length / GRASS_STRIDE;
    const order = Array.from({ length: count }, (_, i) => i).sort(
      (a, b) => out[a * GRASS_STRIDE + 5] - out[b * GRASS_STRIDE + 5]
    );
    const clumps = new Float32Array(out.length);
    order.forEach((from, to) => {
      for (let k = 0; k < GRASS_STRIDE; k++) {
        clumps[to * GRASS_STRIDE + k] = out[from * GRASS_STRIDE + k];
      }
    });
    return clumps;
  }

  /**
   * The biomes' weights around a point (its biome `own`), its edge wobbling with a
   * noise; null when all around are of its biome (or water, a road...: not counted)
   */
  private joinAt(x: number, y: number, own: number): Float32Array | null {
    const island = this.island;
    const blocked =
      ATTR_WATER | ATTR_LAVA | ATTR_ROAD | ATTR_BRIDGE | ATTR_PORTAL;
    const qx = x + (noise(x / 96, y / 96, 29) - 0.5) * 2 * JOIN_WOBBLE;
    const qy = y + (noise(x / 96, y / 96, 31) - 0.5) * 2 * JOIN_WOBBLE;
    const weights = this.joinWeights;
    weights.fill(0);
    let mixed = false;
    for (const [s, [sx, sy, w]] of JOIN_SAMPLES.entries()) {
      const t = island.attrAt(qx + sx * JOIN_REACH, qy + sy * JOIN_REACH);
      const b = t & ATTR_BIOME;
      if ((t & blocked) === 0 && b < weights.length) {
        weights[b] += w;
        mixed ||= b !== own;
      }
      // (the 4 first all of its biome: none near, the common case)
      if (s === 3 && !mixed) {
        return null;
      }
    }
    return mixed ? weights : null;
  }

  /**
   * Is a point within its road's clear band of one of the segments (ax, ay, bx, by,
   * clear...)
   */
  private static nearRoad(segments: number[], x: number, y: number): boolean {
    for (let k = 0; k < segments.length; k += 5) {
      const clear2 = segments[k + 4] * segments[k + 4];
      const ax = segments[k];
      const ay = segments[k + 1];
      const vx = segments[k + 2] - ax;
      const vy = segments[k + 3] - ay;
      const wx = x - ax;
      const wy = y - ay;
      const l2 = vx * vx + vy * vy;
      const t = l2 > 0 ? Math.min(1, Math.max(0, (wx * vx + wy * vy) / l2)) : 0;
      const ex = wx - vx * t;
      const ey = wy - vy * t;
      if (ex * ex + ey * ey < clear2) {
        return true;
      }
    }
    return false;
  }

  /**
   * The roads' segments in every bucket their clear band reaches (a tile looks in the
   * bucket of its center: the band widened by a tile)
   */
  private bucketRoads() {
    const info = this.island.info;
    (info.roads ?? []).forEach((road, r) => {
      // (the circuits' roads are wider)
      const clear =
        ROAD_CLEAR + (info.roadHalves?.[r] ?? ROAD_HALF) - ROAD_HALF;
      const reach = clear + GRASS_TILE;
      for (let k = 0; k < road.length - 1; k++) {
        const [ax, ay] = road[k];
        const [bx, by] = road[k + 1];
        for (
          let by0 = Math.floor((Math.min(ay, by) - reach) / ROAD_BUCKET);
          by0 <= Math.floor((Math.max(ay, by) + reach) / ROAD_BUCKET);
          by0++
        ) {
          for (
            let bx0 = Math.floor((Math.min(ax, bx) - reach) / ROAD_BUCKET);
            bx0 <= Math.floor((Math.max(ax, bx) + reach) / ROAD_BUCKET);
            bx0++
          ) {
            const key = by0 * 4096 + bx0;
            let list = this.roads.get(key);
            if (!list) {
              list = [];
              this.roads.set(key, list);
            }
            list.push(ax, ay, bx, by, clear);
          }
        }
      }
    });
  }

  // ---- The GPU's buffer ----

  /** The clumps in range at most (a meadow everywhere) */
  private estimate(): number {
    const r = this.options.radius + GRASS_TILE * 1.5;
    return Math.max(
      256,
      Math.ceil((Math.PI * r * r * this.options.density) / 1024)
    );
  }

  /** A bigger buffer (the clumps already in it kept) */
  private grow(floats: number) {
    const old = this.data;
    this.allocate(Math.ceil((floats / GRASS_STRIDE) * 1.3));
    this.data.set(old.subarray(0, Math.min(old.length, this.data.length)));
  }

  private allocate(capacity: number): InstancedInterleavedBuffer {
    // (the old buffers deleted on the GPU: the geometry's dispose)
    this.geometry.dispose();
    this.data = new Float32Array(capacity * GRASS_STRIDE);
    const buffer = new InstancedInterleavedBuffer(this.data, GRASS_STRIDE, 1);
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
      new InterleavedBufferAttribute(buffer, 2, 8)
    );
    this.buffer = buffer;
    return buffer;
  }

  /**
   * The built tiles' clumps the shader may show into the buffer: within the radius of
   * the center and not thinned out, wherever it goes until listed again
   */
  private fill() {
    const radius = this.options.radius;
    const slack = REFRESH * Math.SQRT2;
    const cx = this.listedX;
    const cy = -this.listedY;
    const reach2 = (radius + slack) * (radius + slack);
    let total = 0;
    for (const tile of this.wanted) {
      const clumps = this.cache.get(tile.key);
      if (!clumps) {
        continue;
      }
      if (total * GRASS_STRIDE + clumps.length > this.data.length) {
        this.grow(total * GRASS_STRIDE + clumps.length);
      }
      const data = this.data;
      // (sorted by rank: stops past the tile's share)
      for (let i = 0; i < clumps.length; i += GRASS_STRIDE) {
        const rank = clumps[i + 5];
        if (rank >= tile.share) {
          break;
        }
        const dx = clumps[i] - cx;
        const dy = clumps[i + 1] - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 >= reach2) {
          continue;
        }
        const near = Math.max(0, Math.sqrt(d2) - slack);
        if (rank >= grassKeep(near / radius) * (1 + THIN_BAND)) {
          continue;
        }
        const at = total * GRASS_STRIDE;
        for (let k = 0; k < GRASS_STRIDE; k++) {
          data[at + k] = clumps[i + k];
        }
        total++;
      }
    }
    this.count = total;
    this.geometry.instanceCount = total;
    this.buffer.clearUpdateRanges();
    if (total > 0) {
      this.buffer.addUpdateRange(0, total * GRASS_STRIDE);
    }
    this.buffer.needsUpdate = true;
    this.mesh.visible = total > 0;
  }
}
