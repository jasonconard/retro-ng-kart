import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  FrontSide,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Texture,
  TextureLoader,
  Vector2,
  Vector4,
} from "three";
import { HUB_GLOW, HUB_GLOW_GLSL, HUB_LIGHT } from "./hub-light";
import { hubNodes } from "./hub-node-materials";
import { HUB_WIND } from "./hub-wind";
import { IslandInfo } from "./island";

/**
 * The island's water, toon-shaded: flat bands of color (deep, open, shallow by the
 * shore), white foam lapping on the shores (a steady line and a wave line coming and
 * going), foam patterns drifting on the open water, and low-poly waves on the sea
 * (rolling with the wind, foam on their crests), lit by the hour in two flat tones
 * with the sun's glints.
 *
 * The shallows the kart wades through (tools/hub/shallows.py: the shores' rings, the
 * brooks, the big rivers' fords from bank to bank, tools/hub/fords.py), told from the
 * deep water by their color: a light turquoise, the bed's pebbles showing through,
 * the lighter the shallower (the shore map's green: their depth level), easing into
 * the deep water's blue over a texel or so of the map (~32 px, a little wobble on it).
 *
 * The shore: the island's shore map (the water's signed distance to the land, made by
 * the island's tool), sampled by world position. Three users: the sea's waves (a grid
 * around the camera), the sea beyond (a plane), the rivers and lakes (the chunks'
 * water facets: near their shores, their own distance to the waterline the chunks cut,
 * the `hubShore` attribute, so the foam follows the drawn shore).
 */

/** How many tinted waters' boxes the shaders read (a loop of that many) */
export const WATER_TINTS = 3;

/** Toon colors (linear): deep sea, open water, shallows, foam */
const DEEP_RGB = [0.015, 0.13, 0.36] as const;
const OPEN_RGB = [0.03, 0.27, 0.58] as const;
const SHALLOW_RGB = [0.1, 0.55, 0.68] as const;
const glslVec3 = (rgb: readonly number[]) => `vec3(${rgb.join(", ")})`;
const DEEP = glslVec3(DEEP_RGB);
const OPEN = glslVec3(OPEN_RGB);
const SHALLOW = glslVec3(SHALLOW_RGB);
/**
 * The rivers and lakes far away (hub-far.ts): their facets' own color (linear), the
 * open water's; the far ground's shader paints over it (`FAR_WATER`)
 */
export const FAR_RIVER: [number, number, number] = [0.03, 0.27, 0.58];
/** The shallows (linear): at their shallowest (the shore's edge), at their deepest */
const FORD_EDGE_RGB = [0.4, 0.82, 0.72] as const;
const FORD_LIMIT_RGB = [0.19, 0.66, 0.7] as const;
const FORD_EDGE = glslVec3(FORD_EDGE_RGB);
const FORD_LIMIT = glslVec3(FORD_LIMIT_RGB);
/**
 * The shore map's green (0..1, island1_map.py SHORE_WADE: 0 deep, 150 / 205 / 255
 * the levels 1..3): the shallows' color from FORD_IN[0] to FORD_IN[1] (all of it at
 * the deepest level's 0.59; none halfway to a deep texel: where the kart falls in),
 * their deepest tone at FORD_TONE[0], their lightest at FORD_TONE[1]
 */
const FORD_IN = [0.37, 0.57];
const FORD_TONE = [0.58, 1];
/** The bed's pebbles seen through the shallows: how much darker (share) */
const FORD_PEBBLES = 0.07;
/**
 * The bands' distances to the shore (px). The shore's own band a thin rim: the deep
 * water blue up to the banks, the light water is the one the kart wades through
 */
const SHALLOW_BAND = 14;
const OPEN_BAND = 420;
/** The waves: their height at a strong wind (px), faded beyond this (px) */
const WAVE_HEIGHT = 5.5;
/**
 * Calmed around the kart out at sea (HubWater.calm): none within WAVE_CALM[0] px of
 * it, all of them from WAVE_CALM[1] px on (the camera is close behind it, low: a
 * crest there would hide it, the kart sinking into the sea as into a river)
 */
export const WAVE_CALM: readonly [number, number] = [24, 120];

export interface HubWaterGridOptions {
  /** The waves' grid: half its side (px), its cell (px) */
  half: number;
  cell: number;
}

const WATER_UNIFORMS = {
  uWaterTime: { value: 0 },
  uShore: { value: null as Texture | null },
  /** Map xy -> the shore map's uv: scale, offset (half a texel: a texel is a point) */
  uShoreScale: { value: new Vector2(1, 1) },
  uShoreOffset: { value: new Vector2(0, 0) },
  /** Shore map value per px of distance */
  uShoreUnit: { value: 1 },
  /** Where the waves fade out (px from the camera) */
  uWaveFar: { value: 1500 },
  /** The waves calmed around the kart: its world xy, how much (0..1), unused */
  uWaveCalm: { value: new Vector4(0, 0, 0, 0) },
  /**
   * The waters of another tint (island.json's `waterTints`, the first WATER_TINTS:
   * Valhalla's crater's spectral green, Gorge rouage's torrent's clear blue green):
   * their boxes (map px: x0, y0, x1, y1; all 0: none), their colours (linear, their
   * shallows'; their open water darker; w: glowing a little at night, 0 or 1)
   */
  uWaterTintBox: {
    value: Array.from({ length: WATER_TINTS }, () => new Vector4(0, 0, 0, 0)),
  },
  uWaterTint: {
    value: Array.from({ length: WATER_TINTS }, () => new Vector4(0, 0, 0, 0)),
  },
};
/** The tinted waters' boxes and colours for the shaders (island.json's waterTints) */
export function setWaterTints(tints: NonNullable<IslandInfo["waterTints"]>) {
  const color = new Color();
  for (let k = 0; k < WATER_TINTS; k++) {
    const tint = tints[k];
    const box = WATER_UNIFORMS.uWaterTintBox.value[k];
    const value = WATER_UNIFORMS.uWaterTint.value[k];
    if (!tint) {
      box.set(0, 0, 0, 0);
      value.set(0, 0, 0, 0);
      continue;
    }
    box.set(tint.x, tint.y, tint.x + tint.width, tint.y + tint.height);
    color
      .setRGB(tint.color[0] / 255, tint.color[1] / 255, tint.color[2] / 255)
      .convertSRGBToLinear();
    value.set(color.r, color.g, color.b, tint.glow ? 1 : 0);
  }
}

/** A tinted lake's box eased in over this far inside its sides (px) */
const TINT_EDGE = 24;
/** Its open water: this share of its colour; its glow at night (a share of it) */
const TINT_OPEN = 0.42;
const TINT_GLOW = 0.3;

/**
 * The far island's water (hub-far.ts, in the ground's shader: no water material
 * there), the same tones as up close so that a river keeps its colors as the kart
 * comes to it: the bands by the shore map's distance (the shore's rim, the open water,
 * the deep), a tinted lake's box, the shallows and the fords lighter (the shore map's
 * green, the pebbles' share evened out). No foam, no wobble, no waves: one texture
 * read. FAR_GAIN: the water material's light over the ground's on a flat facet
 * (its 1.15, its flat tone 0.9 on the sun)
 */
const FAR_GAIN = 1.07;
const FAR_PEBBLES = 1 - FORD_PEBBLES * 0.4;
export const FAR_WATER = {
  uniforms: {
    uShore: WATER_UNIFORMS.uShore,
    uShoreScale: WATER_UNIFORMS.uShoreScale,
    uShoreOffset: WATER_UNIFORMS.uShoreOffset,
    uShoreUnit: WATER_UNIFORMS.uShoreUnit,
    uWaterTintBox: WATER_UNIFORMS.uWaterTintBox,
    uWaterTint: WATER_UNIFORMS.uWaterTint,
  },
  /**
   * Its numbers, as the GLSL writes them (rounded alike: its TSL twin,
   * hub/tsl/hub-ground.tsl.ts farWaterLit)
   */
  tones: {
    deep: DEEP_RGB,
    open: OPEN_RGB,
    shallow: SHALLOW_RGB,
    fordEdge: FORD_EDGE_RGB,
    fordLimit: FORD_LIMIT_RGB,
    shallowBand: SHALLOW_BAND,
    openBand: OPEN_BAND,
    tints: WATER_TINTS,
    tintEdge: TINT_EDGE,
    tintOpen: Number(TINT_OPEN.toFixed(2)),
    fordIn: [Number(FORD_IN[0].toFixed(2)), Number(FORD_IN[1].toFixed(2))],
    fordTone: [
      Number(FORD_TONE[0].toFixed(2)),
      Number(FORD_TONE[1].toFixed(2)),
    ],
    pebbles: Number(FAR_PEBBLES.toFixed(3)),
    gain: Number(FAR_GAIN.toFixed(2)),
  },
  /** Before `main`: `vec3 hubFarWater(vec2 world)` (world x, y; linear) */
  glsl: /* glsl */ `
uniform sampler2D uShore;
uniform vec2 uShoreScale;
uniform vec2 uShoreOffset;
uniform float uShoreUnit;
uniform vec4 uWaterTintBox[${WATER_TINTS}];
uniform vec4 uWaterTint[${WATER_TINTS}];
vec3 hubFarWater(vec2 world) {
  vec2 fMap = vec2(world.x, -world.y);
  vec4 fShore = texture(uShore, fMap * uShoreScale + uShoreOffset);
  float fD = (fShore.r * 255.0 - 128.0) * uShoreUnit;
  float fShallow = smoothstep(${(SHALLOW_BAND - 10).toFixed(1)}, ${(SHALLOW_BAND + 10).toFixed(1)}, fD);
  vec3 fCol = mix(${SHALLOW}, ${OPEN}, fShallow);
  fCol = mix(fCol, ${DEEP}, smoothstep(${(OPEN_BAND - 40).toFixed(1)}, ${(OPEN_BAND + 40).toFixed(1)}, fD));
  for (int k = 0; k < ${WATER_TINTS}; k++) {
    vec2 fBox = smoothstep(vec2(0.0), vec2(${TINT_EDGE.toFixed(1)}), min(fMap - uWaterTintBox[k].xy, uWaterTintBox[k].zw - fMap));
    fCol = mix(fCol, uWaterTint[k].rgb * mix(1.0, ${TINT_OPEN.toFixed(2)}, fShallow), fBox.x * fBox.y);
  }
  vec3 fFord = mix(${FORD_LIMIT}, ${FORD_EDGE}, smoothstep(${FORD_TONE[0].toFixed(2)}, ${FORD_TONE[1].toFixed(2)}, fShore.g));
  fCol = mix(fCol, fFord * ${FAR_PEBBLES.toFixed(3)}, smoothstep(${FORD_IN[0].toFixed(2)}, ${FORD_IN[1].toFixed(2)}, fShore.g));
  return fCol * ${FAR_GAIN.toFixed(2)};
}
`,
};

/**
 * The near water's uniforms and numbers for its TSL twin (hub/tsl/hub-water.tsl.ts
 * waterNodes: the same math as VERTEX and FRAGMENT below, line for line)
 */
export const WATER_TSL = {
  uniforms: WATER_UNIFORMS,
  tones: {
    deep: DEEP_RGB,
    open: OPEN_RGB,
    shallow: SHALLOW_RGB,
    fordEdge: FORD_EDGE_RGB,
    fordLimit: FORD_LIMIT_RGB,
    fordIn: FORD_IN,
    fordTone: FORD_TONE,
    pebbles: FORD_PEBBLES,
    shallowBand: SHALLOW_BAND,
    openBand: OPEN_BAND,
    tints: WATER_TINTS,
    tintEdge: TINT_EDGE,
    tintOpen: TINT_OPEN,
    tintGlow: TINT_GLOW,
    waveHeight: WAVE_HEIGHT,
    waveCalm: WAVE_CALM,
  },
};

const COMMON_GLSL = /* glsl */ `
uniform float uWaterTime;
uniform sampler2D uShore;
uniform vec2 uShoreScale;
uniform vec2 uShoreOffset;
uniform float uShoreUnit;
uniform float uWaveFar;
uniform vec4 uWaveCalm;
uniform vec4 uWaterTintBox[${WATER_TINTS}];
uniform vec4 uWaterTint[${WATER_TINTS}];
uniform vec2 uWindDir;
uniform float uWindStrength;
uniform float uWindPhase;
float waterHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float waterNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(waterHash(i), waterHash(i + vec2(1.0, 0.0)), f.x),
    mix(waterHash(i + vec2(0.0, 1.0)), waterHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
/** The distance to the shore (px: + in the water) */
float waterShore(vec2 world) {
  vec2 uv = vec2(world.x, -world.y) * uShoreScale + uShoreOffset;
  return (texture(uShore, uv).r * 255.0 - 128.0) * uShoreUnit;
}
/** The shallows there: the shore map's green (0 deep, the more the shallower) */
float waterFord(vec2 world) {
  vec2 uv = vec2(world.x, -world.y) * uShoreScale + uShoreOffset;
  return texture(uShore, uv).g;
}
/** The waves' height (-1..1) and their crest share, rolling with the wind */
float waterWaves(vec2 p, float t) {
  vec2 d0 = uWindDir;
  vec2 d1 = vec2(d0.x * 0.87 - d0.y * 0.5, d0.x * 0.5 + d0.y * 0.87);
  vec2 d2 = vec2(d0.x * 0.82 + d0.y * 0.57, -d0.x * 0.57 + d0.y * 0.82);
  float w = sin(dot(p, d0) * 0.024 - t * 1.5) * 0.55
    + sin(dot(p, d1) * 0.041 - t * 2.1 + 1.3) * 0.3
    + sin(dot(p, d2) * 0.067 - t * 2.7 + 4.1) * 0.15;
  return w;
}
`;

const VERTEX = /* glsl */ `
  vec4 waterWorld = modelMatrix * vec4(transformed, 1.0);
  #ifdef WATER_WAVES
    float waterDepth = smoothstep(10.0, 140.0, waterShore(waterWorld.xy));
    float waterFade = 1.0 - smoothstep(uWaveFar * 0.6, uWaveFar, distance(waterWorld.xy, cameraPosition.xy));
    float waterCalm = 1.0 - uWaveCalm.z * (1.0 - smoothstep(${WAVE_CALM[0].toFixed(1)}, ${WAVE_CALM[1].toFixed(1)}, distance(waterWorld.xy, uWaveCalm.xy)));
    float waterAmp = ${WAVE_HEIGHT.toFixed(1)} * (0.25 + 0.75 * min(uWindStrength, 1.6)) * waterDepth * waterFade * waterCalm;
    float waterH = waterWaves(waterWorld.xy, uWaterTime);
    // (only under the sea's level: never through a lake or a river near sea level)
    waterWorld.z += (waterH - 1.0) * waterAmp;
    vWaterCrest = waterH * step(0.01, waterAmp);
  #else
    vWaterCrest = 0.0;
  #endif
  vWaterWorld = waterWorld.xyz;
  #ifdef WATER_VERTEX_SHORE
    vWaterShore = hubShore;
  #else
    vWaterShore = vec2(0.0);
  #endif
  gl_Position = projectionMatrix * viewMatrix * waterWorld;
`;

const FRAGMENT = /* glsl */ `
  vec2 wP = vWaterWorld.xy;
  float wT = uWaterTime;
  // (rivers, lakes: the distance to their drawn waterline near it, the shore map beyond)
  float wD = mix(waterShore(wP), vWaterShore.x, vWaterShore.y);
  float wWob = (waterNoise(wP * 0.012 + wT * 0.05) - 0.5) * 30.0
    + (waterNoise(wP * 0.05 - wT * 0.1) - 0.5) * 8.0;
  float wAa = max(fwidth(wD), 0.5);
  // The bands: shallows by the shore, open water, the deep sea far out
  float wShallow = smoothstep(${SHALLOW_BAND.toFixed(1)} - wAa, ${SHALLOW_BAND.toFixed(1)} + wAa, wD + wWob);
  float wDeep = smoothstep(${OPEN_BAND.toFixed(1)} - wAa * 4.0, ${OPEN_BAND.toFixed(1)} + wAa * 4.0, wD + wWob * 3.0);
  vec3 wCol = mix(${SHALLOW}, ${OPEN}, wShallow);
  wCol = mix(wCol, ${DEEP}, wDeep);
  // (a lake of another tint: inside its box)
  vec2 wMap = vec2(wP.x, -wP.y);
  vec3 wTintGlow = vec3(0.0);
  for (int k = 0; k < ${WATER_TINTS}; k++) {
    vec2 wBox = smoothstep(vec2(0.0), vec2(${TINT_EDGE.toFixed(1)}), min(wMap - uWaterTintBox[k].xy, uWaterTintBox[k].zw - wMap));
    float wTint = wBox.x * wBox.y;
    wCol = mix(wCol, uWaterTint[k].rgb * mix(1.0, ${TINT_OPEN.toFixed(2)}, wShallow), wTint);
    wTintGlow += uWaterTint[k].rgb * (uWaterTint[k].a * wTint);
  }
  // The shallows: lighter the shallower, the bed's pebbles through them, easing
  // into the deep water
  float wFordG = waterFord(wP + vec2(wWob, -wWob) * 0.35);
  float wFord = smoothstep(${FORD_IN[0].toFixed(2)}, ${FORD_IN[1].toFixed(2)}, wFordG);
  vec3 wFordCol = mix(${FORD_LIMIT}, ${FORD_EDGE}, smoothstep(${FORD_TONE[0].toFixed(2)}, ${FORD_TONE[1].toFixed(2)}, wFordG));
  wFordCol *= 1.0 - ${FORD_PEBBLES.toFixed(2)} * step(0.6, waterNoise(wP * 0.09));
  wCol = mix(wCol, wFordCol, wFord);
  // The foam: a line on the shore, a wave line coming in and going back
  float wLap = 0.5 + 0.5 * sin(wT * 1.1 + waterNoise(wP * 0.004) * 6.0);
  float wLine = 11.0 + wLap * 16.0;
  float wFoam = 1.0 - smoothstep(3.5 - wAa, 3.5 + wAa, wD + wWob * 0.15);
  float wRing = 1.0 - smoothstep(1.6 - wAa, 1.6 + wAa, abs(wD + wWob * 0.2 - wLine));
  wRing *= step(0.35, waterNoise(wP * 0.03 + wT * 0.07)) * (1.0 - wLap * 0.6);
  // Foam patterns on the open water: cell edges drifting with the wind, broken
  vec2 wQ = wP * 0.0085 - uWindDir * wT * 0.05;
  vec2 wCell = floor(wQ);
  vec2 wFr = fract(wQ);
  float wF1 = 8.0;
  float wF2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y));
      vec2 h = vec2(waterHash(wCell + o), waterHash(wCell + o + 17.3));
      h = 0.5 + 0.4 * sin(wT * 0.4 + h * 6.2831);
      float d = length(o + h - wFr);
      if (d < wF1) {
        wF2 = wF1;
        wF1 = d;
      } else if (d < wF2) {
        wF2 = d;
      }
    }
  }
  float wEdge = wF2 - wF1;
  float wEdgeAa = max(fwidth(wEdge), 0.01);
  float wPattern = 1.0 - smoothstep(0.035 - wEdgeAa, 0.035 + wEdgeAa, wEdge);
  wPattern *= step(0.55, waterNoise(wP * 0.004 + 3.0)) * 0.45 * smoothstep(30.0, 90.0, wD);
  // Foam on the waves' crests
  float wCrest = smoothstep(0.62, 0.66, vWaterCrest + (waterNoise(wP * 0.04) - 0.5) * 0.3);
  float wAll = max(max(wFoam, wRing), max(wPattern * (1.0 - wDeep * 0.5), wCrest));
  // Two flat tones: the faces toward the sun lighter, a glint where it reflects
  vec3 wN = normalize(cross(dFdx(vWaterWorld), dFdy(vWaterWorld)));
  wN *= sign(wN.z);
  vec2 wSunFlat = normalize(uSunDir.xy + vec2(0.0001));
  float wTone = 0.8 + 0.2 * smoothstep(-0.03, 0.03, dot(wN.xy, wSunFlat));
  vec3 wView = normalize(cameraPosition - vWaterWorld);
  float wGlint = step(0.985, dot(reflect(-uSunDir, wN), wView))
    * step(0.6, waterNoise(wP * 0.08 + wT * 0.6)) * (1.0 - uNight);
  vec3 wLight = uAmbient + uSunColor * max(uSunDir.z, 0.0) * wTone
    + uMoonColor * max(uMoonDir.z, 0.0)
    + hubGlowAt(vWaterWorld, uNight);
  vec3 wOut = wCol * wLight * 1.15;
  vec3 wFoamCol = vec3(0.95, 0.98, 1.0) * max(wLight, vec3(0.25 + 0.15 * uNight));
  wOut = mix(wOut, wFoamCol, wAll);
  wOut += uSunColor * wGlint * 0.9;
  wOut += wTintGlow * (${TINT_GLOW.toFixed(2)} * uNight) * (1.0 - wAll);
  diffuseColor.rgb = wOut;
`;

/**
 * A water material: the waves on (the sea's grid) or off (the plane, rivers, lakes);
 * `vertexShore`: the geometry has the `hubShore` attribute (the chunks' water facets)
 */
function waterMaterial(
  waves: boolean,
  hole?: { center: Vector2; half: { value: number } },
  vertexShore = false
): MeshBasicMaterial {
  // (the chunks' facets wind clockwise seen from above (their y flipped): both sides)
  const material = new MeshBasicMaterial({
    color: 0xff_ff_ff,
    side: vertexShore ? DoubleSide : FrontSide,
  });
  // (a node renderer: the TSL twin in the material's node slots, the GLSL unused)
  hubNodes()?.water(material, { waves, hole, vertexShore });
  material.onBeforeCompile = (shader) => {
    Object.assign(
      shader.uniforms,
      HUB_LIGHT,
      HUB_GLOW,
      HUB_WIND,
      WATER_UNIFORMS
    );
    if (hole) {
      shader.uniforms["uWaterHoleCenter"] = { value: hole.center };
      shader.uniforms["uWaterHoleHalf"] = hole.half;
    }
    const defines =
      (waves ? "#define WATER_WAVES\n" : "") +
      (vertexShore ? "#define WATER_VERTEX_SHORE\n" : "");
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        `${defines}${COMMON_GLSL}
        ${vertexShore ? "attribute vec2 hubShore;" : ""}
        varying vec3 vWaterWorld;
        varying float vWaterCrest;
        varying vec2 vWaterShore;
        void main() {`
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>\n${VERTEX}`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        `${defines}${COMMON_GLSL}
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uMoonDir;
        uniform vec3 uMoonColor;
        uniform vec3 uAmbient;
        uniform float uNight;
        ${HUB_GLOW_GLSL}
        ${hole ? "uniform vec2 uWaterHoleCenter;\nuniform float uWaterHoleHalf;" : ""}
        varying vec3 vWaterWorld;
        varying float vWaterCrest;
        varying vec2 vWaterShore;
        void main() {
        ${
          hole
            ? `vec2 wHole = abs(vWaterWorld.xy - uWaterHoleCenter);
        if (max(wHole.x, wHole.y) < uWaterHoleHalf) discard;`
            : ""
        }`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>\n${FRAGMENT}`
      );
  };
  material.customProgramCacheKey = () =>
    `hub-water${waves ? "-waves" : ""}${hole ? "-hole" : ""}${vertexShore ? "-shore" : ""}`;
  return material;
}

/** A square grid of `cells` × `cells` facets of `cell` px, centered on its origin */
function grid(cells: number, cell: number): BufferGeometry {
  const positions: number[] = [];
  const half = (cells * cell) / 2;
  for (let b = 0; b < cells; b++) {
    for (let a = 0; a < cells; a++) {
      const x0 = a * cell - half;
      const y0 = b * cell - half;
      const x1 = x0 + cell;
      const y1 = y0 + cell;
      positions.push(
        x0,
        y0,
        0,
        x1,
        y0,
        0,
        x1,
        y1,
        0,
        x0,
        y0,
        0,
        x1,
        y1,
        0,
        x0,
        y1,
        0
      );
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  return geometry;
}

/**
 * The sea's waves at a point, as its shader draws them (VERTEX, WATER_GLSL's
 * waterWaves; not faded with the distance to the camera: near the kart): how far
 * under the sea's level its surface is there (px, >= 0). `shore`: the point's
 * distance to the shore (px, + in the water), `time`: uWaterTime, the wind's
 * direction (world xy) and strength (HUB_WIND), `calm`: the share of the waves
 * calmed there (0..1, WAVE_CALM)
 */
export function seaWaveDrop(
  x: number,
  y: number,
  shore: number,
  time: number,
  windX: number,
  windY: number,
  windStrength: number,
  calm = 0
): number {
  const t = Math.min(1, Math.max(0, (shore - 10) / 130));
  const depth = t * t * (3 - 2 * t);
  const amp =
    WAVE_HEIGHT *
    (0.25 + 0.75 * Math.min(windStrength, 1.6)) *
    depth *
    (1 - calm);
  if (amp <= 0) {
    return 0;
  }
  // (world xy: y north, the map's -y)
  const px = x;
  const py = -y;
  const d1x = windX * 0.87 - windY * 0.5;
  const d1y = windX * 0.5 + windY * 0.87;
  const d2x = windX * 0.82 + windY * 0.57;
  const d2y = -windX * 0.57 + windY * 0.82;
  const w =
    Math.sin((px * windX + py * windY) * 0.024 - time * 1.5) * 0.55 +
    Math.sin((px * d1x + py * d1y) * 0.041 - time * 2.1 + 1.3) * 0.3 +
    Math.sin((px * d2x + py * d2y) * 0.067 - time * 2.7 + 4.1) * 0.15;
  return (1 - w) * amp;
}

export class HubWater {
  /** For the chunks' river and lake facets (no waves) */
  readonly material = waterMaterial(false, undefined, true);
  private readonly seaMaterial: MeshBasicMaterial;
  private readonly planeMaterial: MeshBasicMaterial;
  private readonly waves: Mesh;
  private readonly plane: Mesh;
  private readonly holeCenter = new Vector2();
  private readonly holeHalf = { value: 0 };
  private readonly cell: number;
  /** The shore map's distances (its red, read back once it has loaded; null before) */
  private shoreRed: Uint8Array | null = null;
  private shoreWidth = 0;
  private shoreHeight = 0;

  constructor(
    info: IslandInfo,
    shoreUrl: string,
    /** The near scene (the waves' grid), the far one (the plane beyond) */
    nearParent: Object3D,
    farParent: Object3D,
    /** The sea's level (px) */
    level: number,
    /** The plane's side (px) */
    planeSize: number,
    options: HubWaterGridOptions
  ) {
    const stride = info.shoreStride ?? 2;
    const scale = info.shoreScale ?? 4;
    const texture = new TextureLoader().load(shoreUrl, (loaded) =>
      this.readShore(loaded.image as CanvasImageSource & { width: number })
    );
    texture.flipY = false;
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearFilter;
    texture.generateMipmaps = false;
    WATER_UNIFORMS.uShore.value = texture;
    // (the image: a pixel every `stride` points, the first on the point 0)
    const width = Math.ceil(info.cols / stride);
    const height = Math.ceil(info.rows / stride);
    WATER_UNIFORMS.uShoreScale.value.set(
      1 / (width * stride * info.cell),
      1 / (height * stride * info.cell)
    );
    WATER_UNIFORMS.uShoreOffset.value.set(0.5 / width, 0.5 / height);
    WATER_UNIFORMS.uShoreUnit.value = info.cell / scale;
    WATER_UNIFORMS.uWaveFar.value = options.half * 0.95;
    setWaterTints(info.waterTints ?? []);

    this.cell = options.cell;
    const cells = Math.ceil((options.half * 2) / options.cell);
    this.seaMaterial = waterMaterial(true);
    this.waves = new Mesh(grid(cells, options.cell), this.seaMaterial);
    this.waves.position.z = level;
    this.waves.frustumCulled = false;
    this.holeHalf.value = options.half - options.cell * 2;
    this.planeMaterial = waterMaterial(false, {
      center: this.holeCenter,
      half: this.holeHalf,
    });
    this.plane = new Mesh(grid(1, planeSize), this.planeMaterial);
    this.plane.position.z = level;
    this.plane.frustumCulled = false;
    nearParent.add(this.waves);
    farParent.add(this.plane);
  }

  /** The shore map's red read back (the kart's sea surface, surfaceDrop) */
  private readShore(image: CanvasImageSource & { width: number }) {
    const width = image.width;
    const height = (image as { height?: number }).height ?? 0;
    const canvas =
      typeof document === "undefined" ? null : document.createElement("canvas");
    const context = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !context || !width || !height) {
      return;
    }
    canvas.width = width;
    canvas.height = height;
    context.drawImage(image, 0, 0);
    const rgba = context.getImageData(0, 0, width, height).data;
    const red = new Uint8Array(width * height);
    for (let k = 0; k < red.length; k++) {
      red[k] = rgba[k * 4];
    }
    this.shoreRed = red;
    this.shoreWidth = width;
    this.shoreHeight = height;
  }

  /**
   * How far under the sea's level its surface is at a map point now (px, >= 0: its
   * waves' troughs, as drawn), 0 before the shore map has loaded
   */
  surfaceDrop(x: number, y: number): number {
    const red = this.shoreRed;
    if (!red) {
      return 0;
    }
    const scale = WATER_UNIFORMS.uShoreScale.value;
    const offset = WATER_UNIFORMS.uShoreOffset.value;
    const i = Math.min(
      this.shoreWidth - 1,
      Math.max(0, Math.floor((x * scale.x + offset.x) * this.shoreWidth))
    );
    const j = Math.min(
      this.shoreHeight - 1,
      Math.max(0, Math.floor((y * scale.y + offset.y) * this.shoreHeight))
    );
    const shore =
      (red[j * this.shoreWidth + i] - 128) * WATER_UNIFORMS.uShoreUnit.value;
    const wind = HUB_WIND.uWindDir.value;
    const c = WATER_UNIFORMS.uWaveCalm.value;
    const span = WAVE_CALM[1] - WAVE_CALM[0];
    const u = Math.min(
      1,
      Math.max(0, (Math.hypot(x - c.x, -y - c.y) - WAVE_CALM[0]) / span)
    );
    return seaWaveDrop(
      x,
      y,
      shore,
      WATER_UNIFORMS.uWaterTime.value,
      wind.x,
      wind.y,
      HUB_WIND.uWindStrength.value,
      c.z * (1 - u * u * (3 - 2 * u))
    );
  }

  /**
   * The waves calmed around the kart at a map point, by `share` (0..1; 0: none):
   * every frame, out at sea
   */
  calm(x: number, y: number, share: number) {
    WATER_UNIFORMS.uWaveCalm.value.set(x, -y, share, 0);
  }

  /** The water's clock set (the debug views: the same waves and foam each capture) */
  setTime(time: number) {
    WATER_UNIFORMS.uWaterTime.value = time;
  }

  /** Each frame: the time goes on, the sea follows the camera (world x, y) */
  update(dt: number, cameraX: number, cameraY: number) {
    WATER_UNIFORMS.uWaterTime.value += dt;
    // (the grid by whole cells: its points stay on the same places of the waves)
    const x = Math.round(cameraX / this.cell) * this.cell;
    const y = Math.round(cameraY / this.cell) * this.cell;
    this.waves.position.x = x;
    this.waves.position.y = y;
    this.holeCenter.set(x, y);
    this.plane.position.x = cameraX;
    this.plane.position.y = cameraY;
  }

  dispose() {
    this.waves.removeFromParent();
    this.plane.removeFromParent();
    this.waves.geometry.dispose();
    this.plane.geometry.dispose();
    this.material.dispose();
    this.seaMaterial.dispose();
    this.planeMaterial.dispose();
    WATER_UNIFORMS.uShore.value?.dispose();
    WATER_UNIFORMS.uShore.value = null;
    WATER_UNIFORMS.uWaveCalm.value.set(0, 0, 0, 0);
  }
}
