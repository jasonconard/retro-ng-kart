import {
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
  Vector4,
  WebGLProgramParametersWithUniforms,
} from "three";
import { decalPatch, hubDecalsKey } from "./hub-decals";
import { hubNodes } from "./hub-node-materials";
import { IslandBiome } from "./island";
import {
  hubBiomeSlotGlsl,
  hubBiomeSlots,
  hubHasBiomeGlsl,
  setHubBiomeCount,
} from "./hub-light";

/**
 * The island's natural ground: the biome color of each facet (its vertex color) varied
 * in the fragment shader by a small tiling noise texture sampled at three scales
 * (large patches ~1300 px, mid ~300 px, fine ~20-40 px, each rotated and offset: no
 * tiling seen), per biome: dry and lush patches, a grain, specks (dirt, litter, petals,
 * cinders), ripples and dunes on the sands, and rock on the steep facets (strata);
 * the red canyon's color bands by height (Gorge rouage's on its cliffs' rock alone:
 * its level ground is grass), the crystal waste's dark rock cracked in polygons
 * (black cracks).
 * The texture is mipmapped: the fine scales fade by themselves far away (no shimmer).
 *
 * A patch for `litByHub` (its `// HUB_ALBEDO` hook, kept for the others): modulates the
 * albedo before the weather's ground and the light. Water, lava (NO_BIOME) and glowing
 * fragments are left as they are. Modes:
 * - "terrain": the near chunks; the facets with `hubPlain` = 1 (painted roads, bridges,
 *   ice) only get a slight wear, those with `hubBank` = 1 (low banks by a river or a
 *   lake) no rock; the joins between two biomes blended (`hubMix`, below);
 * - "road": the road ribbons: their painted color with a slight wear;
 * - "far": the far island, cheaper (two fetches, no specks nor ripples).
 */

/**
 * The joins between two natural biomes ("terrain" mode): each vertex carries `hubMix`,
 * the facet's second biome (its integer part, the same at its 3 vertices) and how much
 * of it is around the vertex (its fraction: HUB_MIX_BASE + share * HUB_MIX_SPAN,
 * interpolated over the facet), from the biomes of the points around it (chunks.ts).
 * In a band of a few cells along the join, each fragment takes one biome or the other
 * by a threshold broken by the ground's noise (a jagged toon edge, no blur): its base
 * color, its look, its weather. One look evaluated per fragment; no texture fetch
 * more (the noise already read), ~12 ALU ops, a float attribute (4 bytes a vertex)
 * and a varying; the biomes' colors as a uniform array (a vector per biome).
 */
export const HUB_MIX_BASE = 0.02;

/**
 * A facet of ice's `hubPlain` (chunks.ts): painted as a road (a slight wear), and
 * mostly swept of the weather's snow (ICE_SWEPT): seen as the ice the kart rolls on
 */
export const ICE_PLAIN = 2;

/** The ice's facets: how much of the weather's cover is kept off */
export const ICE_SWEPT = 0.8;
export const HUB_MIX_SPAN = 0.96;

/** A vertex's `hubMix`: its facet's second biome, that biome's share around it (0..1) */
export function hubMix(biome2: number, share: number): number {
  return biome2 + HUB_MIX_BASE + Math.min(1, Math.max(0, share)) * HUB_MIX_SPAN;
}

export type HubGroundMode = "terrain" | "road" | "far";

interface GroundLook {
  /** Multiplies the color in the dry / light patches */
  dry: [number, number, number];
  /** Multiplies the color in the lush / dark patches */
  lush: [number, number, number];
  /** Patches' strength, grain's strength, ripples (sands), specks' density (0..1) */
  patches: number;
  grain: number;
  ripples: number;
  specks: number;
  speck: [number, number, number];
  /** The rock on the steep facets, its strata's strength */
  rock: [number, number, number];
  strata: number;
  /**
   * The crust cracked in polygons (0..1), color bands by height (the red canyon's
   * layers; under 0: on the steep facets' rock alone, Gorge rouage's cliffs)
   */
  cracks: number;
  bands: number;
  /** The cracks darker (0..1: the crystal waste's dark rock, black cracks) */
  deep: number;
}

/**
 * The wind the desert's dunes face (tools/hub/island1_map.py DUNE_WIND: 20° on the
 * map, 0 east, 90 south), world (y = -map y): the sand's ripples run across it, the
 * dunes' slip faces look along it
 */
const DUNE_WIND = (20 * Math.PI) / 180;
const SAND_WIND = `vec2(${Math.cos(DUNE_WIND).toFixed(4)}, ${(-Math.sin(DUNE_WIND)).toFixed(4)})`;
/** The same as numbers, rounded as the GLSL writes them (its TSL twin) */
export const SAND_WIND_XY: readonly [number, number] = [
  Number(Math.cos(DUNE_WIND).toFixed(4)),
  Number((-Math.sin(DUNE_WIND)).toFixed(4)),
];

const NEUTRAL: GroundLook = {
  dry: [1.05, 1.04, 1],
  lush: [0.92, 0.92, 0.92],
  patches: 0.6,
  grain: 0.08,
  ripples: 0,
  specks: 0,
  speck: [0.5, 0.5, 0.5],
  rock: [0.52, 0.5, 0.47],
  strata: 0.05,
  cracks: 0,
  bands: 0,
  deep: 0,
};

/** The looks by biome id (the island's biomes; others: neutral) */
const LOOKS: Record<string, Partial<GroundLook>> = {
  sea: { dry: [1.04, 1.03, 1], lush: [0.9, 0.9, 0.86], ripples: 0.5 },
  beach: {
    dry: [1.0, 0.97, 0.9],
    lush: [0.88, 0.83, 0.74],
    patches: 0.8,
    grain: 0.05,
    ripples: 1,
    specks: 0.025,
    speck: [0.98, 0.95, 0.9],
    rock: [0.72, 0.64, 0.52],
    strata: 0.08,
  },
  city: {
    dry: [1.03, 1.03, 1.03],
    lush: [0.92, 0.92, 0.94],
    patches: 0.4,
    grain: 0.06,
    specks: 0.02,
    speck: [0.42, 0.4, 0.42],
    rock: [0.55, 0.53, 0.55],
  },
  meadow: {
    dry: [1.18, 1.05, 0.62],
    lush: [0.78, 0.88, 0.72],
    patches: 1,
    grain: 0.1,
    specks: 0.035,
    speck: [0.48, 0.38, 0.25],
    rock: [0.52, 0.5, 0.46],
  },
  forest: {
    dry: [1.15, 0.95, 0.7],
    lush: [0.75, 0.85, 0.75],
    patches: 1,
    grain: 0.12,
    specks: 0.06,
    speck: [0.36, 0.27, 0.16],
    rock: [0.42, 0.4, 0.36],
  },
  sakura: {
    dry: [1.06, 1.0, 1.02],
    lush: [0.6, 1.05, 0.55],
    patches: 0.7,
    grain: 0.08,
    specks: 0.05,
    speck: [1.0, 0.86, 0.92],
    rock: [0.55, 0.5, 0.5],
  },
  taiga: {
    dry: [1.35, 1.0, 0.7],
    lush: [0.95, 1.15, 0.8],
    patches: 1,
    grain: 0.12,
    specks: 0.05,
    speck: [0.22, 0.18, 0.12],
    rock: [0.45, 0.46, 0.46],
  },
  rock: {
    dry: [1.08, 1.05, 1.0],
    lush: [0.85, 0.86, 0.88],
    patches: 0.8,
    grain: 0.12,
    specks: 0.03,
    speck: [0.6, 0.62, 0.45],
    rock: [0.5, 0.47, 0.44],
    strata: 0.1,
  },
  snow: {
    dry: [1, 1, 1],
    lush: [0.84, 0.9, 1.0],
    patches: 0.8,
    grain: 0.03,
    rock: [0.45, 0.46, 0.5],
    strata: 0.06,
  },
  jungle: {
    dry: [1.05, 1.12, 0.8],
    lush: [0.7, 0.8, 0.75],
    patches: 1,
    grain: 0.12,
    specks: 0.04,
    speck: [0.3, 0.22, 0.12],
    rock: [0.38, 0.4, 0.33],
  },
  volcano: {
    dry: [1.25, 0.9, 0.8],
    lush: [0.6, 0.6, 0.62],
    patches: 1,
    grain: 0.12,
    specks: 0.06,
    speck: [0.18, 0.17, 0.17],
    rock: [0.28, 0.25, 0.25],
    strata: 0.1,
  },
  desert: {
    dry: [1.0, 0.95, 0.88],
    lush: [0.9, 0.8, 0.68],
    patches: 0.9,
    grain: 0.05,
    ripples: 1.4,
    specks: 0.015,
    speck: [0.6, 0.45, 0.3],
    rock: [0.78, 0.52, 0.36],
    strata: 0.12,
  },
  swamp: {
    dry: [1.1, 1.05, 0.75],
    lush: [0.62, 0.6, 0.55],
    patches: 1,
    grain: 0.1,
    specks: 0.05,
    speck: [0.25, 0.3, 0.15],
    rock: [0.35, 0.34, 0.3],
  },
  // The glowing mushroom forest: dark moss, violet and teal patches, spores' specks
  mushroom: {
    dry: [0.95, 0.9, 1.15],
    lush: [0.55, 0.75, 0.8],
    patches: 1.1,
    grain: 0.12,
    specks: 0.08,
    speck: [0.55, 0.32, 0.75],
    rock: [0.3, 0.32, 0.38],
  },
  // Gorge rouage: the grass of its plateaus and terraces (dry and lush patches), its
  // cliffs an ochre red rock in thick strata, banded by height
  gorge: {
    dry: [1.16, 1.04, 0.7],
    lush: [0.8, 0.9, 0.74],
    patches: 0.9,
    grain: 0.1,
    specks: 0.03,
    speck: [0.5, 0.36, 0.24],
    rock: [0.66, 0.37, 0.24],
    strata: 0.16,
    bands: -1,
  },
  // The red canyon: red-brown sandstone in thin layers by height, a little sand
  redcanyon: {
    dry: [0.84, 0.83, 0.86],
    lush: [0.74, 0.72, 0.74],
    patches: 0.7,
    grain: 0.07,
    ripples: 0.25,
    specks: 0.03,
    speck: [0.42, 0.29, 0.23],
    rock: [0.56, 0.4, 0.34],
    strata: 0.08,
    bands: 1,
  },
  // The crystal waste: dark violet grey rock cracked in polygons (black cracks), pale
  // shards and crystal grit glinting
  crystalwaste: {
    dry: [1.06, 1.02, 1.1],
    lush: [0.82, 0.8, 0.88],
    patches: 0.7,
    grain: 0.1,
    specks: 0.07,
    speck: [0.8, 0.76, 0.92],
    rock: [0.28, 0.26, 0.32],
    strata: 0.07,
    cracks: 1,
    deep: 0.7,
  },
  // Lava Works' valley of forges: black cinders and slag, its crust cracked (black
  // cracks), rusty specks
  forgevalley: {
    dry: [1.12, 0.94, 0.92],
    lush: [0.7, 0.64, 0.66],
    patches: 0.9,
    grain: 0.12,
    specks: 0.06,
    speck: [0.56, 0.24, 0.14],
    rock: [0.26, 0.22, 0.23],
    strata: 0.06,
    cracks: 0.7,
    deep: 0.6,
  },
  // Valhalla's crater: dark slate, cracked, frost in its hollows; its cliffs darker
  // still, in thick layers
  helcrater: {
    dry: [1.1, 1.1, 1.16],
    lush: [0.78, 0.8, 0.88],
    patches: 0.8,
    grain: 0.12,
    specks: 0.06,
    speck: [0.78, 0.86, 0.92],
    rock: [0.17, 0.18, 0.23],
    strata: 0.09,
    cracks: 0.8,
    deep: 0.6,
  },
  wasteland: {
    dry: [1.08, 1.04, 0.9],
    lush: [0.85, 0.92, 0.75],
    patches: 0.9,
    grain: 0.1,
    specks: 0.05,
    speck: [0.45, 0.4, 0.32],
    rock: [0.55, 0.5, 0.44],
  },
};

const slots = <T>(make: () => T) =>
  Array.from({ length: hubBiomeSlots() }, make);

/** The ground's uniforms (the GLSL patch's; its TSL twin reads the same objects) */
export const HUB_GROUND = {
  uHubGroundNoise: { value: makeNoise(256) },
  uGroundDry: { value: slots(() => new Color(1, 1, 1)) },
  uGroundLush: { value: slots(() => new Color(1, 1, 1)) },
  /** Patches, grain, ripples, specks */
  uGroundP: { value: slots(() => new Vector4(0, 0, 0, 0)) },
  uGroundSpeck: { value: slots(() => new Color(0.5, 0.5, 0.5)) },
  /** Rock (rgb), strata (a) */
  uGroundRock: { value: slots(() => new Vector4(0.5, 0.5, 0.5, 0)) },
  /** Cracks, bands (under 0: on the rock alone), unused, the cracks' darkness */
  uGroundQ: { value: slots(() => new Vector4(0, 0, 0, 0)) },
  /** The biomes' own colors (linear): a join's other side */
  uGroundBase: { value: slots(() => new Color(1, 1, 1)) },
};

/**
 * The looks of the island's biomes, by their slot (the island's biome order); sizes the
 * shaders' biome slots to them (before the materials compile)
 */
export function setHubGroundBiomes(biomes: IslandBiome[]) {
  setHubBiomeCount(biomes.length);
  if (HUB_GROUND.uGroundDry.value.length !== hubBiomeSlots()) {
    HUB_GROUND.uGroundDry.value = slots(() => new Color(1, 1, 1));
    HUB_GROUND.uGroundLush.value = slots(() => new Color(1, 1, 1));
    HUB_GROUND.uGroundP.value = slots(() => new Vector4(0, 0, 0, 0));
    HUB_GROUND.uGroundSpeck.value = slots(() => new Color(0.5, 0.5, 0.5));
    HUB_GROUND.uGroundRock.value = slots(() => new Vector4(0.5, 0.5, 0.5, 0));
    HUB_GROUND.uGroundQ.value = slots(() => new Vector4(0, 0, 0, 0));
    HUB_GROUND.uGroundBase.value = slots(() => new Color(1, 1, 1));
  }
  biomes.forEach(({ id, color }, slot) => {
    const look: GroundLook = { ...NEUTRAL, ...LOOKS[id] };
    // (as the chunks' vertex colors: written as they are)
    HUB_GROUND.uGroundBase.value[slot].setRGB(
      color[0] / 255,
      color[1] / 255,
      color[2] / 255
    );
    HUB_GROUND.uGroundDry.value[slot].setRGB(...look.dry);
    HUB_GROUND.uGroundLush.value[slot].setRGB(...look.lush);
    HUB_GROUND.uGroundP.value[slot].set(
      look.patches,
      look.grain,
      look.ripples,
      look.specks
    );
    HUB_GROUND.uGroundSpeck.value[slot].setRGB(...look.speck);
    HUB_GROUND.uGroundRock.value[slot].set(...look.rock, look.strata);
    HUB_GROUND.uGroundQ.value[slot].set(look.cracks, look.bands, 0, look.deep);
  });
}

/**
 * The `extra` of `litByHub` for a ground material, composed with another one. On a
 * node renderer, its TSL twin too (`nodes`: the ground's look and the decals,
 * hub/tsl/hub-ground.tsl.ts; another extension chained after them by the caller)
 */
export function withHubGround(
  mode: HubGroundMode,
  extra?: {
    key: string;
    patch: (shader: WebGLProgramParametersWithUniforms) => void;
  }
) {
  return {
    nodes: hubNodes()?.ground(mode),
    key: `-ground-${mode}${hubDecalsKey()}${extra?.key ?? ""}`,
    patch: (shader: WebGLProgramParametersWithUniforms) => {
      groundPatch(shader, mode);
      // (the circuits' own ground over it)
      decalPatch(shader);
      extra?.patch(shader);
    },
  };
}

function groundPatch(
  shader: WebGLProgramParametersWithUniforms,
  mode: HubGroundMode
) {
  Object.assign(shader.uniforms, HUB_GROUND);
  const plain = mode === "terrain";
  if (plain) {
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        "attribute float hubPlain;\nattribute float hubBank;\nattribute float hubMix;\nflat varying float vHubPlain;\nvarying float vHubBank;\nvarying float vHubMix;\nvoid main() {"
      )
      .replace(
        "// HUB_VERTEX",
        "vHubPlain = hubPlain;\nvHubBank = hubBank;\nvHubMix = hubMix;\n// HUB_VERTEX"
      );
  }
  const n = hubBiomeSlots();
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "void main() {",
      `uniform sampler2D uHubGroundNoise;
      uniform vec3 uGroundDry[${n}];
      uniform vec3 uGroundLush[${n}];
      uniform vec4 uGroundP[${n}];
      uniform vec3 uGroundSpeck[${n}];
      uniform vec4 uGroundRock[${n}];
      uniform vec4 uGroundQ[${n}];
      uniform vec3 uGroundBase[${n}];
      ${plain ? "flat varying float vHubPlain;\nvarying float vHubBank;\nvarying float vHubMix;" : ""}
      void main() {`
    )
    .replace("// HUB_ALBEDO", `${albedo(mode)}\n// HUB_ALBEDO`);
}

/** The fragment code (diffuseColor.rgb, hubGlow, hubBiomeAt, vHubWorld, vHubBiome) */
function albedo(mode: HubGroundMode): string {
  // (the scales: tiles of 10500, 2300 and 1370 px, rotated; the channels' periods
  // 8, 32, 64, 8 lattice cells over the tile)
  const mid = `texture(uHubGroundNoise, mat2(0.28, -0.96, 0.96, 0.28) * gP * (1.0 / 2300.0) + vec2(0.37, 0.71))`;
  if (mode === "road") {
    return `{
      vec2 gP = vHubWorld.xy;
      vec4 gM = ${mid};
      float gOn = (1.0 - hubGlow) * ${hubHasBiomeGlsl("vHubBiome")};
      diffuseColor.rgb *= 1.0 + gOn * ((gM.r - 0.5) * 0.1 + (gM.b - 0.5) * 0.1);
    }`;
  }
  const far = mode === "far";
  return `{
    vec2 gP = vHubWorld.xy;
    vec4 gL = texture(uHubGroundNoise, mat2(0.8, 0.6, -0.6, 0.8) * gP * (1.0 / 10500.0));
    vec4 gM = ${mid};
    ${
      far
        ? "vec4 gF = vec4(0.5);"
        : "vec4 gF = texture(uHubGroundNoise, mat2(-0.5, 0.866, -0.866, -0.5) * gP * (1.0 / 1370.0) + vec2(0.13, 0.52));"
    }
    vec3 gBase = diffuseColor.rgb;
    float gOn = (1.0 - hubGlow) * ${hubHasBiomeGlsl("vHubBiome")};
    ${mode === "terrain" ? joinGlsl() : ""}
    int gB = ${hubBiomeSlotGlsl("hubBiomeAt")};
    vec4 gPar = uGroundP[gB];
    // Dry / light and lush / dark patches (large, broken by the mid scale)
    float gDry = smoothstep(0.42, 0.72, gL.r * 0.65 + gM.r * 0.35);
    float gLush = smoothstep(0.45, 0.75, gL.a * 0.6 + gL.g * 0.4);
    vec3 gCol = gBase * mix(vec3(1.0), uGroundDry[gB], gDry * gPar.x);
    gCol *= mix(vec3(1.0), uGroundLush[gB], gLush * gPar.x);
    // The grain (mid and fine brightness)
    float gGrain = (gM.r - 0.5) * 0.5 + (gM.b - 0.5) * 0.6 + (gF.g - 0.5) * 0.6;
    gCol *= 1.0 + (gGrain - 0.12) * gPar.y * 1.6;
    ${
      far
        ? ""
        : `// Specks (fade out far away: the mipmaps bring the noise to 0.5)
    float gSpeck = smoothstep(1.0 - gPar.w, 1.0 - gPar.w + 0.05, gF.b) * step(0.001, gPar.w);
    gCol = mix(gCol, uGroundSpeck[gB], gSpeck * 0.8);
    // Ripples and dunes on the sands (faded when the pixel is wider than them)
    float gFoot = length(fwidth(gP));
    float gRip = sin(dot(gP, vec2(0.085, 0.055)) + gM.r * 9.0 + gL.g * 14.0)
      * (1.0 - smoothstep(8.0, 24.0, gFoot));
    float gDune = sin(dot(gP, vec2(0.021, 0.013)) + gL.r * 10.0)
      * (1.0 - smoothstep(30.0, 90.0, gFoot));
    gCol *= 1.0 - gPar.z * ((0.5 + 0.5 * gRip) * 0.09 * (0.5 + gL.a) + (0.5 + 0.5 * gDune) * 0.07);
    // The sand up close: wind ripples (a gentle side, a sharp crest, across the
    // dunes' wind), a grain of light and dark specks, the dunes' slip faces in shade
    float gSand = min(gPar.z, 1.0);
    vec4 gG = texture(uHubGroundNoise, mat2(0.6, -0.8, 0.8, 0.6) * gP * (1.0 / 190.0) + vec2(0.61, 0.27));
    float gRp = dot(gP, ${SAND_WIND}) * (1.0 / 11.0) + gM.g * 7.0 + gF.r * 2.5 + gG.r * 0.6;
    float gSaw = fract(gRp);
    float gCrest = smoothstep(0.0, 0.75, gSaw) * (1.0 - smoothstep(0.75, 1.0, gSaw));
    float gClose = 1.0 - smoothstep(2.0, 5.5, gFoot);
    float gSpecks = (gG.a - 0.5) * 0.7 + (gG.g - 0.5) * 0.5;
    vec3 gSn = normalize(cross(dFdx(vHubWorld), dFdy(vHubWorld)));
    float gLee = smoothstep(0.08, 0.3, dot(gSn.xy, ${SAND_WIND}));
    gCol *= 1.0 - gSand * (
      (1.0 - gCrest) * 0.2 * gClose * (0.6 + 0.4 * gL.b)
      + max(0.0, -gSpecks) * 0.35 * (1.0 - smoothstep(4.0, 10.0, gFoot))
      + gLee * 0.07
    );
    gCol = mix(gCol, gCol * vec3(1.0, 0.93, 0.85), gSand * gLee * 0.6);`
    }
    // Rock on the steep facets, in strata
    vec3 gN = normalize(cross(dFdx(vHubWorld), dFdy(vHubWorld)));
    float gRockAmt = smoothstep(0.25, 0.42, 1.0 - abs(gN.z) + (gM.r - 0.5) * 0.2);
    ${
      mode === "terrain"
        ? `// A low bank by a river or lake: natural ground (no rock), damp
    gRockAmt *= 1.0 - vHubBank;
    gCol *= 1.0 - 0.1 * vHubBank;`
        : ""
    }
    vec4 gRk = uGroundRock[gB];
    float gStrata = sin(vHubWorld.z * 0.09 + gL.g * 8.0 + gM.r * 3.0);
    float gStrataFine = sin(vHubWorld.z * 0.43 + gM.g * 5.0 + gF.r * 2.0);
    vec3 gRock = gRk.rgb * (1.0 + gStrata * gRk.a + gStrataFine * gRk.a * 0.5)
      * (0.84 + gM.b * 0.2 + gF.g * 0.16);
    gCol = mix(gCol, gRock, gRockAmt);
    vec4 gQ = uGroundQ[gB];
    // The red canyon's layers: thin bands by height (wavy, broken by the noise), crisp
    // as the toon shading, pale ones and red-brown ones, a slower beat over them;
    // evened out where a pixel spans a band (no shimmer far away)
    float gZb = vHubWorld.z * (1.0 / 10.0) + gL.g * 1.2 + gM.r * 0.4;
    float gLayer = smoothstep(-0.3, 0.3, sin(gZb * 6.2832)) - 0.5;
    gLayer *= 1.0 - smoothstep(0.25, 0.6, fwidth(gZb));
    vec3 gBand = vec3(1.0) + gLayer * vec3(0.14, 0.17, 0.19)
      + vec3(0.05, 0.04, 0.03) * sin(gZb * 1.9 + 1.3);
    gCol *= mix(vec3(1.0), gBand, gQ.y < 0.0 ? -gQ.y * gRockAmt : gQ.y);
    ${
      far
        ? ""
        : `// A cracked crust: polygons (a hex tiling warped by the noise) parted by
    // raised cracks, each a shade of its own. Up close only (faded when a pixel is wide)
    if (gQ.x > 0.0) {
      vec2 gH = gP * (1.0 / 28.0) + (vec2(gM.g, gF.a) - 0.5) * 0.8 + (gG.ra - 0.5) * 0.12;
      const vec2 gHs = vec2(1.0, 1.7320508);
      vec4 gHc = floor(vec4(gH, gH - vec2(0.5, 1.0)) / gHs.xyxy) + 0.5;
      vec4 gHd = vec4(gH - gHc.xy * gHs, gH - (gHc.zw + 0.5) * gHs);
      bool gNear = dot(gHd.xy, gHd.xy) < dot(gHd.zw, gHd.zw);
      vec2 gHq = abs(gNear ? gHd.xy : gHd.zw);
      float gEdge = 0.5 - max(dot(gHq, gHs * 0.5), gHq.x);
      float gAa = max(gFoot * (1.0 / 28.0), 0.004);
      float gNearK = gQ.x * (1.0 - smoothstep(3.0, 8.0, gFoot));
      float gCrack = (1.0 - smoothstep(0.012, 0.012 + gAa * 1.5, gEdge)) * gNearK;
      float gRim = (1.0 - smoothstep(0.04, 0.09 + gAa, gEdge)) * gNearK - gCrack;
      vec2 gId = gNear ? gHc.xy : gHc.zw + 0.5;
      float gTone = fract(sin(dot(gId, vec2(12.99, 78.23))) * 43758.55) - 0.5;
      gCol *= 1.0 + gTone * 0.06 * gNearK + gRim * 0.05;
      gCol = mix(gCol, gCol * (vec3(0.84, 0.86, 0.9) - gQ.w * 0.5), gCrack);
    }`
    }
    ${
      mode === "terrain"
        ? `// Painted roads, bridges, ice: only a slight wear; the ice (${ICE_PLAIN}) mostly
    // swept of the weather's snow: seen as the ice the kart rolls on
    gCol = mix(gCol, gBase * (1.0 + (gM.r - 0.5) * 0.1 + (gM.b - 0.5) * 0.1), min(vHubPlain, 1.0));
    hubSwept = max(hubSwept, step(1.5, vHubPlain) * ${ICE_SWEPT.toFixed(2)});`
        : ""
    }
    diffuseColor.rgb = mix(gBase, gCol, gOn);
    // (the texture kept under the weather's snow, sand, ash)
    float gLum = dot(gBase, vec3(0.3, 0.5, 0.2));
    hubDetail = mix(1.0, clamp(dot(gCol, vec3(0.3, 0.5, 0.2)) / max(gLum, 0.001), 0.6, 1.3), gOn);
  }`;
}

/**
 * A join between two biomes: past a threshold (the second biome's share around, broken
 * by the noise at three sizes: a jagged edge), the fragment is of the second biome
 * (its base color, then its look and its weather: hubBiomeAt). Only in the band
 */
function joinGlsl(): string {
  return `float gMixB = floor(vHubMix);
    float gMixT = (vHubMix - gMixB - ${HUB_MIX_BASE.toFixed(2)}) * ${(1 / HUB_MIX_SPAN).toFixed(4)};
    // (A over B: B shows where its share plus the noise passes half; B over A, the
    // same noise subtracted: the two facets of a join agree on the line)
    if (gMixT > 0.08 && gOn > 0.5) {
      float gEdge = gMixT + sign(gMixB - vHubBiome)
        * ((gM.g - 0.5) * 0.36 + (gM.b - 0.5) * 0.26 + (gF.b - 0.5) * 0.2);
      if (gEdge > 0.5) {
        int gA = ${hubBiomeSlotGlsl("vHubBiome")};
        int gA2 = ${hubBiomeSlotGlsl("gMixB")};
        gBase *= uGroundBase[gA2] / max(uGroundBase[gA], vec3(0.01));
        hubBiomeAt = gMixB;
      }
    }`;
}

/**
 * A tiling noise texture: 4 channels of value noise (2 octaves, periods 8, 32, 64, 8
 * lattice cells over the tile, seeded), equalized (uniform values: a threshold is a
 * coverage)
 */
function makeNoise(size: number): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const periods = [8, 32, 64, 8];
  periods.forEach((period, channel) => {
    const values = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        values[y * size + x] =
          valueNoise(x, y, size, period, channel * 2 + 1) +
          0.5 * valueNoise(x, y, size, period * 2, channel * 2 + 2);
      }
    }
    const order = [...values.keys()].sort((a, b) => values[a] - values[b]);
    order.forEach((index, rank) => {
      data[index * 4 + channel] = Math.floor((rank * 256) / order.length);
    });
  });
  const texture = new DataTexture(
    data,
    size,
    size,
    RGBAFormat,
    UnsignedByteType
  );
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Tiling value noise at a texel (0..1), `period` lattice cells over `size` texels */
function valueNoise(
  x: number,
  y: number,
  size: number,
  period: number,
  seed: number
): number {
  const fx = (x * period) / size;
  const fy = (y * period) / size;
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const tx = smooth(fx - i);
  const ty = smooth(fy - j);
  const i1 = (i + 1) % period;
  const j1 = (j + 1) % period;
  const a = hash(i, j, seed);
  const b = hash(i1, j, seed);
  const c = hash(i, j1, seed);
  const d = hash(i1, j1, seed);
  return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
}

function smooth(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function hash(i: number, j: number, seed: number): number {
  let h =
    Math.imul(i, 374_761_393) ^
    Math.imul(j, 668_265_263) ^
    Math.imul(seed, 1_013_904_223);
  h = Math.imul(h ^ (h >>> 13), 1_274_126_177);
  return ((h ^ (h >>> 16)) >>> 0) / 4_294_967_296;
}
