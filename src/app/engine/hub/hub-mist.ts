import {
  Box3,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LinearFilter,
  MathUtils,
  Mesh,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
  Sphere,
  Uint32BufferAttribute,
  UnsignedByteType,
  Vector2,
  Vector3,
} from "three";
import {
  HubShaderMaterial,
  MistUniforms,
  glslMaterial,
  hubNodes,
} from "./hub-node-materials";
import { HUB_TIME } from "./hub-wind";
import { ATTR_BIOME, ATTR_PORTAL, ATTR_TUNNEL } from "./island";

/**
 * Gorge rouage's morning mist: low sheets filling the canyon's floor at dawn, rising
 * and thinning through the morning, gone by ten (a faint return at dusk). A few wide
 * horizontal sheets (cut in pieces, a draw each in view), each a grid over the gorge's box that
 * follows the canyon's floor (the lowest ground round each point, smoothed) at its own
 * height in the mist; its alpha fades to nothing before the rock it would cut (the
 * highest ground round each point), at the gorge's biome's edges, over the plateaus,
 * near the camera (the kart and the road stay clear), in the scene's fog and toward the
 * profile's range (the far pieces coarser, those beyond it not drawn). Its edges
 * torn by a small noise texture drifting down the canyon. Built from the island's
 * points the first time it is wanted (no data exported), hidden the rest of the day.
 */
export const GORGE_MIST = {
  /** The gorge's biome */
  biome: "gorge",
  /** The grid's box (map px: the biome's points and a margin), its step (px) */
  box: [17_152, 16_128, 22_272, 19_200] as const,
  step: 32,
  /**
   * Cut in square pieces this wide (px, an even count of steps), each with its own
   * bounds: the camera draws those in view and within the profile's range only
   */
  piece: 1024,
  /** Built and drawn when the camera is this close to the box (px) */
  reach: 1500,
  /** The floor: the lowest ground within this reach (px), then smoothed this much */
  floorReach: 192,
  floorBlur: 96,
  /** The rock: the highest ground within this reach (px), the sheets fading before it */
  rockReach: 32,
  /** The sheet fades in over this much air over the rock (px) */
  rockSoft: [4, 34] as const,
  /** The biome's edge: its mask smoothed this much (px, two passes) */
  edgeBlur: 128,
  /** Over a floor this high, no mist (px: the plateaus at 270, the terrace at 120) */
  low: [150, 215] as const,
  /** Near the camera: none, then full (px) */
  near: [30, 240] as const,
  /** The noise texture's side (texels), its two scales (map px a tile) */
  noise: 64,
  scales: [520, 190] as const,
  /** The drift down the canyon (map px/s: the river runs south) */
  drift: [1.5, 7] as const,
  /**
   * A sheet's alpha at full mist with `sheets` of them (fewer sheets: each one more
   * opaque, the same mist through them all), the top one's share of it
   */
  alpha: 0.85,
  sheets: 5,
  top: 0.3,
  /** The mist's strength at most (each sheet's alpha times it, kept under 0.9) */
  most: 3,
} as const;

/** The mist at an hour, in a weather: how thick, how high, how deep */
export interface MistState {
  /** 0..GORGE_MIST.most: its strength (0: none, the mesh hidden) */
  amount: number;
  /** Its bottom over the canyon's floor (px) */
  lift: number;
  /** From its bottom to its top (px) */
  thick: number;
}

/** The weather's knobs the mist reads */
export interface MistWeather {
  clouds: number;
  fog: number;
  rain: number;
  drizzle: number;
  wind: number;
}

const bell = (h: number, from: number, to: number) =>
  h > from && h < to ? Math.sin((Math.PI * (h - from)) / (to - from)) : 0;

/**
 * The mist of the hour (0..24): it gathers before dawn (thick from 5 to 7), rises and
 * thins after 7 and is gone by 10 (later in rain or fog); a thin layer at dusk.
 * Denser in fog, rain and under clouds, lighter under a clear sky and in the wind.
 */
export function gorgeMistAt(
  hour: number,
  weather: MistWeather,
  out: MistState = { amount: 0, lift: 0, thick: 0 }
): MistState {
  const h = ((hour % 24) + 24) % 24;
  const wet = MathUtils.clamp(
    Math.max(weather.fog, weather.rain, weather.drizzle),
    0,
    1
  );
  // (the morning: in from 3:30, full at 5, lingering longer when wet)
  const end = 10 + wet * 1.2;
  const morning =
    MathUtils.smoothstep(h, 3.5, 5) * (1 - MathUtils.smoothstep(h, 7.6, end));
  const rise = MathUtils.smoothstep(h, 6.4, end);
  // (the dusk: low and thin)
  const dusk = bell(h, 18.6, 22.4) * 0.38;
  const time = Math.max(morning, dusk);
  const sky =
    0.8 +
    0.25 * MathUtils.clamp(weather.clouds, 0, 1) +
    0.5 * wet -
    0.35 * MathUtils.smoothstep(weather.wind, 0.5, 1.3);
  out.amount =
    time > 0.005
      ? Math.min(GORGE_MIST.most, time * Math.max(0.2, sky) * 2.2)
      : 0;
  out.lift = morning >= dusk ? 95 * rise : 6;
  out.thick = morning >= dusk ? 72 + 60 * rise : 46;
  return out;
}

/** What the mist's field reads of the island (fine points, map cells) */
export interface MistSource {
  cell: number;
  /** A point's height (px) and word (biome and flags) */
  height(i: number, j: number): number;
  attr(i: number, j: number): number;
  /** The gorge's biome index */
  biome: number;
}

/** Per grid point: the floor, the rock (px), the zone (0..1: the mist allowed) */
export interface MistField {
  cols: number;
  rows: number;
  floor: Float32Array;
  rock: Float32Array;
  zone: Float32Array;
}

/** Min or max of a grid over a square reach (in grid steps), in place-free passes */
function spread(
  values: Float32Array,
  cols: number,
  rows: number,
  reach: number,
  pick: (a: number, b: number) => number
): Float32Array {
  const pass = (src: Float32Array, across: boolean) => {
    const out = new Float32Array(src.length);
    for (let b = 0; b < rows; b++) {
      for (let a = 0; a < cols; a++) {
        let v = src[b * cols + a];
        for (let k = -reach; k <= reach; k++) {
          const aa = across ? a + k : a;
          const bb = across ? b : b + k;
          if (aa >= 0 && bb >= 0 && aa < cols && bb < rows) {
            v = pick(v, src[bb * cols + aa]);
          }
        }
        out[b * cols + a] = v;
      }
    }
    return out;
  };
  return pass(pass(values, true), false);
}

function blur(
  values: Float32Array,
  cols: number,
  rows: number,
  reach: number
): Float32Array {
  const pass = (src: Float32Array, across: boolean) => {
    const out = new Float32Array(src.length);
    for (let b = 0; b < rows; b++) {
      for (let a = 0; a < cols; a++) {
        let sum = 0;
        let n = 0;
        for (let k = -reach; k <= reach; k++) {
          const aa = MathUtils.clamp(across ? a + k : a, 0, cols - 1);
          const bb = MathUtils.clamp(across ? b : b + k, 0, rows - 1);
          sum += src[bb * cols + aa];
          n++;
        }
        out[b * cols + a] = sum / n;
      }
    }
    return out;
  };
  return pass(pass(values, true), false);
}

/** The mist's field over the gorge's box from the island's points */
export function gorgeMistField(source: MistSource): MistField {
  const { box, step } = GORGE_MIST;
  const cols = Math.round((box[2] - box[0]) / step) + 1;
  const rows = Math.round((box[3] - box[1]) / step) + 1;
  const ground = new Float32Array(cols * rows);
  const peak = new Float32Array(cols * rows);
  const mask = new Float32Array(cols * rows);
  const cell = source.cell;
  const fine = Math.round(GORGE_MIST.rockReach / cell);
  for (let b = 0; b < rows; b++) {
    for (let a = 0; a < cols; a++) {
      const i = Math.round((box[0] + a * step) / cell);
      const j = Math.round((box[1] + b * step) / cell);
      const k = b * cols + a;
      ground[k] = source.height(i, j);
      // (the highest point round it: the mesh's facets are flat between the points)
      let top = -Infinity;
      for (let dj = -fine; dj <= fine; dj++) {
        for (let di = -fine; di <= fine; di++) {
          top = Math.max(top, source.height(i + di, j + dj));
        }
      }
      peak[k] = top;
      const attr = source.attr(i, j);
      mask[k] =
        (attr & ATTR_BIOME) === source.biome &&
        (attr & (ATTR_TUNNEL | ATTR_PORTAL)) === 0
          ? 1
          : 0;
    }
  }
  const floor = blur(
    spread(
      ground,
      cols,
      rows,
      Math.round(GORGE_MIST.floorReach / step),
      Math.min
    ),
    cols,
    rows,
    Math.round(GORGE_MIST.floorBlur / step)
  );
  const edge = Math.round(GORGE_MIST.edgeBlur / step);
  // (the mask shrunk a little before it is smoothed: nothing past the biome's edge)
  const inner = spread(mask, cols, rows, 1, Math.min);
  const zone = blur(blur(inner, cols, rows, edge), cols, rows, edge);
  const [lowFrom, lowTo] = GORGE_MIST.low;
  for (let k = 0; k < zone.length; k++) {
    zone[k] *= 1 - MathUtils.smoothstep(floor[k], lowFrom, lowTo);
  }
  return { cols, rows, floor, rock: peak, zone };
}

/** A piece of the sheets: its cells (grid steps, from included, to excluded), its stride */
export interface MistCells {
  from: readonly [number, number];
  to: readonly [number, number];
  stride: number;
}

/**
 * The sheets' geometry: `layers` grids (bottom first), only the cells where the mist
 * can be (in its zone, the rock under its highest top). Map px to the scene: x, -y.
 * The whole box by default, else a piece of it (its cells `stride` steps a side: 2, a
 * quarter of the triangles); null when the piece has no mist. Its bounds take in the
 * sheets' heights (the vertex shader lifts them off the floor), so that the camera
 * leaves it out when out of view.
 */
export function gorgeMistGeometry(
  field: MistField,
  layers: number,
  /** The mist's highest top over the floor (px) */
  highest = 240,
  piece: MistCells = {
    from: [0, 0],
    to: [field.cols - 1, field.rows - 1],
    stride: 1,
  }
): BufferGeometry | null {
  const { cols, rows, floor, rock, zone } = field;
  const { box, step } = GORGE_MIST;
  const open = (k: number) =>
    zone[k] > 0.01 && rock[k] < floor[k] + highest - GORGE_MIST.rockSoft[0];
  const s = piece.stride;
  const used = new Map<number, number>();
  const cells: number[][] = [];
  for (let b = piece.from[1]; b < piece.to[1]; b += s) {
    for (let a = piece.from[0]; a < piece.to[0]; a += s) {
      // (a cell of `s` steps, cut at the box's edge: its corners, any point open in it)
      const a1 = Math.min(a + s, cols - 1);
      const b1 = Math.min(b + s, rows - 1);
      let wanted = false;
      for (let bb = b; bb <= b1 && !wanted; bb++) {
        for (let aa = a; aa <= a1 && !wanted; aa++) {
          wanted = open(bb * cols + aa);
        }
      }
      if (wanted) {
        const corners = [
          b * cols + a,
          b * cols + a1,
          b1 * cols + a,
          b1 * cols + a1,
        ];
        cells.push(corners);
        for (const c of corners) {
          used.set(c, 0);
        }
      }
    }
  }
  if (cells.length === 0) {
    return null;
  }
  const points = [...used.keys()].sort((p, q) => p - q);
  points.forEach((k, p) => used.set(k, p));
  const count = points.length;
  const positions = new Float32Array(count * layers * 3);
  const info = new Float32Array(count * layers * 4);
  let low = Infinity;
  let high = -Infinity;
  for (let layer = 0; layer < layers; layer++) {
    const t = (layer + 0.5) / layers;
    for (let p = 0; p < count; p++) {
      const k = points[p];
      const v = layer * count + p;
      positions[v * 3] = box[0] + (k % cols) * step;
      positions[v * 3 + 1] = -(box[1] + Math.floor(k / cols) * step);
      positions[v * 3 + 2] = 0;
      info[v * 4] = floor[k];
      info[v * 4 + 1] = rock[k];
      info[v * 4 + 2] = zone[k];
      info[v * 4 + 3] = t;
      low = Math.min(low, floor[k]);
      high = Math.max(high, floor[k]);
    }
  }
  const index = new Uint32Array(cells.length * layers * 6);
  let n = 0;
  for (let layer = 0; layer < layers; layer++) {
    const base = layer * count;
    for (const [k00, k10, k01, k11] of cells) {
      const p00 = base + used.get(k00)!;
      const p10 = base + used.get(k10)!;
      const p01 = base + used.get(k01)!;
      const p11 = base + used.get(k11)!;
      index.set([p00, p01, p11, p00, p11, p10], n);
      n += 6;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("mistInfo", new Float32BufferAttribute(info, 4));
  geometry.setIndex(new Uint32BufferAttribute(index, 1));
  // (the sheets from the floor to their highest top, give or take their swell)
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox!;
  bounds.min.z = low - 8;
  bounds.max.z = high + highest + 8;
  geometry.boundingSphere = bounds.getBoundingSphere(new Sphere());
  return geometry;
}

/** A piece of the mist: its sheets, finer and coarser (far from the camera), its box */
export interface MistPiece {
  fine: BufferGeometry;
  coarse: BufferGeometry;
  /** Its bounds in the scene (the fine sheets') */
  bounds: Box3;
}

/** The mist cut in square pieces (GORGE_MIST.piece a side), only those with mist */
export function gorgeMistPieces(
  field: MistField,
  layers: number,
  highest = 240
): MistPiece[] {
  const side = Math.round(GORGE_MIST.piece / GORGE_MIST.step);
  const pieces: MistPiece[] = [];
  for (let b = 0; b < field.rows - 1; b += side) {
    for (let a = 0; a < field.cols - 1; a += side) {
      const from = [a, b] as const;
      const to = [
        Math.min(a + side, field.cols - 1),
        Math.min(b + side, field.rows - 1),
      ] as const;
      const fine = gorgeMistGeometry(field, layers, highest, {
        from,
        to,
        stride: 1,
      });
      const coarse = gorgeMistGeometry(field, layers, highest, {
        from,
        to,
        stride: 2,
      });
      if (fine && coarse) {
        pieces.push({ fine, coarse, bounds: fine.boundingBox!.clone() });
      }
    }
  }
  return pieces;
}

/**
 * How a piece is drawn from the camera (scene px): not at all beyond the range,
 * coarser beyond the second distance, else finely
 */
export function mistPieceLevel(
  bounds: Box3,
  camera: Vector3,
  range: number,
  coarse: number
): "none" | "coarse" | "fine" {
  const d = bounds.distanceToPoint(camera);
  if (d >= range) {
    return "none";
  }
  return d >= coarse ? "coarse" : "fine";
}

/** A small tiling value noise (two octaves), one byte a texel */
export function mistNoiseTexture(side: number = GORGE_MIST.noise): DataTexture {
  const hash = (x: number, y: number, s: number) => {
    let h = Math.imul(x ^ 0x27_d4_eb_2f, 0x85_eb_ca_6b) ^ (y + s * 0x9e_37);
    h = Math.imul(h ^ (h >>> 13), 0xc2_b2_ae_35);
    h ^= h >>> 16;
    return (h >>> 0) / 4_294_967_296;
  };
  const octave = (x: number, y: number, period: number, s: number) => {
    const fx = (x / side) * period;
    const fy = (y / side) * period;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = MathUtils.smootherstep(fx - x0, 0, 1);
    const ty = MathUtils.smootherstep(fy - y0, 0, 1);
    const at = (i: number, j: number) =>
      hash(
        ((i % period) + period) % period,
        ((j % period) + period) % period,
        s
      );
    return MathUtils.lerp(
      MathUtils.lerp(at(x0, y0), at(x0 + 1, y0), tx),
      MathUtils.lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), tx),
      ty
    );
  };
  const data = new Uint8Array(side * side);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const v = octave(x, y, 4, 1) * 0.62 + octave(x, y, 8, 2) * 0.38;
      data[y * side + x] = Math.round(v * 255);
    }
  }
  const texture = new DataTexture(
    data,
    side,
    side,
    RedFormat,
    UnsignedByteType
  );
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** A sheet's alpha at full mist with `layers` sheets (the same mist through them all) */
export function mistSheetAlpha(layers: number): number {
  return (
    1 - (1 - GORGE_MIST.alpha) ** (GORGE_MIST.sheets / Math.max(1, layers))
  );
}

/** The mist's uniforms (its GLSL material's and its TSL twin's) */
export function gorgeMistUniforms(
  /** Gone at this distance from the camera (px), faded over its last 30 % */
  range = 30_000
): MistUniforms {
  return {
    ...HUB_TIME,
    uNoise: { value: mistNoiseTexture() },
    uAmount: { value: 0 },
    uLift: { value: 0 },
    uThick: { value: 0 },
    uCamera: { value: new Vector3() },
    /** The scene's fog's near and far (px): the mist fades into it */
    uFog: { value: new Vector2(1500, 30_000) },
    /** The profile's range: the mist fading out from x to y (px) */
    uRange: { value: new Vector2(range * 0.7, range) },
    uHorizon: { value: new Color() },
    uAmbient: { value: new Color() },
    uSunColor: { value: new Color() },
    uSunDir: { value: new Vector3(0, 0, 1) },
  };
}

/** The mist's GLSL material (the WebGLRenderer's; its TSL twin: hub-water.tsl.ts) */
export function gorgeMistMaterial(
  layers: number = GORGE_MIST.sheets,
  /** Gone at this distance from the camera (px), faded over its last 30 % */
  range = 30_000,
  uniforms: MistUniforms = gorgeMistUniforms(range)
): ShaderMaterial {
  const glsl = (v: number) => v.toFixed(5);
  const sheet = mistSheetAlpha(layers);
  const [s0, s1] = GORGE_MIST.scales;
  return new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec4 mistInfo;
      uniform float uAmount;
      uniform float uLift;
      uniform float uThick;
      uniform float uHubTime;
      uniform vec3 uCamera;
      uniform vec2 uFog;
      uniform vec2 uRange;
      uniform vec3 uHorizon;
      uniform vec3 uAmbient;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      varying float vAlpha;
      varying vec3 vColor;
      varying vec3 vUv;
      void main() {
        float t = mistInfo.w;
        vec3 w = vec3(position.xy, mistInfo.x + uLift + uThick * t);
        // (a slow swell along the sheet)
        w.z += 5.0 * sin(position.x * 0.0041 + uHubTime * 0.13 + t * 5.0)
          * sin(position.y * 0.0033 - uHubTime * 0.09);
        float alpha = smoothstep(${glsl(GORGE_MIST.rockSoft[0])},
          ${glsl(GORGE_MIST.rockSoft[1])}, w.z - mistInfo.y) * mistInfo.z;
        // (thinner toward its top)
        alpha *= mix(1.0, ${glsl(GORGE_MIST.top)}, t);
        float d = distance(w, uCamera);
        alpha *= smoothstep(${glsl(GORGE_MIST.near[0])},
          ${glsl(GORGE_MIST.near[1])}, d);
        alpha *= 1.0 - smoothstep(uFog.x, max(uFog.x + 1.0, uFog.y * 0.6), d);
        alpha *= 1.0 - smoothstep(uRange.x, uRange.y, d);
        vAlpha = alpha * uAmount * ${glsl(sheet)};
        // (the sky's light: its horizon, the ambient, the sun brighter toward it)
        vec3 view = normalize(w - uCamera);
        float glow = pow(max(dot(view, uSunDir), 0.0), 5.0);
        vColor = min(vec3(1.0), uHorizon * 0.85 + uAmbient * 0.45
          + uSunColor * (0.3 + 0.2 * t + glow * 1.1));
        vUv = vec3(w.xy, t);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uNoise;
      uniform float uHubTime;
      varying float vAlpha;
      varying vec3 vColor;
      varying vec3 vUv;
      void main() {
        // (drifting down the canyon: the scene's y is the map's -y)
        vec2 drift = vec2(${glsl(GORGE_MIST.drift[0])}, -${glsl(GORGE_MIST.drift[1])})
          * uHubTime;
        vec2 p = vUv.xy - drift;
        float n = texture2D(uNoise, p / ${glsl(s0)} + vUv.z * 0.37).r * 0.6
          + texture2D(uNoise, (p - drift * 0.6) / ${glsl(s1)} + vUv.z * 0.71).r * 0.4;
        float alpha = min(0.9, vAlpha * smoothstep(0.22, 0.72, n));
        if (alpha < 0.003) {
          discard;
        }
        gl_FragColor = vec4(vColor, alpha);
      }`,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
    fog: false,
  });
}

/** Where the mist is built from: the island (its points, loaded by regions) */
export interface MistIsland {
  readonly info: {
    cell: number;
    region: number;
    biomes: { id: string }[];
  };
  ensureRegion(rx: number, ry: number): Promise<unknown>;
  pointHeight(i: number, j: number): number;
  pointAttr(i: number, j: number): number;
}

/** The sky's colors the mist takes */
export interface MistSky {
  skyHorizon: Color;
  ambient: Color;
  sun: Color;
  sunDir: Vector3;
}

export class GorgeMist {
  /** Its pieces (each a fine and a coarse mesh), added once built */
  readonly group = new Group();
  readonly state: MistState = { amount: 0, lift: 0, thick: 0 };
  private readonly material: HubShaderMaterial<MistUniforms>;
  private pieces: { bounds: Box3; fine: Mesh; coarse: Mesh }[] = [];
  private building = false;
  private built = false;
  private disposed = false;

  constructor(
    private readonly island: MistIsland,
    /** The sheets (the profile's; 0: no mist) */
    private readonly layers: number,
    /** Drawn within this distance (px), coarser beyond the second (the profile's) */
    private readonly range = 30_000,
    private readonly coarse = 30_000
  ) {
    // (its TSL twin on a node renderer: tsl/hub-water.tsl.ts mistMaterial)
    const nodes = hubNodes();
    this.material = nodes
      ? nodes.mist(gorgeMistUniforms(range), mistSheetAlpha(layers))
      : glslMaterial<MistUniforms>(gorgeMistMaterial(layers, range));
    this.group.visible = false;
  }

  /** Is the camera near the gorge's box (map px) */
  static near(x: number, y: number): boolean {
    const { box, reach } = GORGE_MIST;
    return (
      x > box[0] - reach &&
      x < box[2] + reach &&
      y > box[1] - reach &&
      y < box[3] + reach
    );
  }

  /**
   * The hour's mist: hidden (nothing drawn) when there is none, the camera far from
   * the gorge or under the rock; built the first time it is wanted
   */
  update(
    hour: number,
    weather: MistWeather,
    sky: MistSky,
    camera: Vector3,
    fog: { near: number; far: number },
    underground: boolean
  ) {
    const state = gorgeMistAt(hour, weather, this.state);
    const wanted =
      this.layers > 0 &&
      state.amount > 0 &&
      !underground &&
      GorgeMist.near(camera.x, -camera.y);
    if (wanted && !this.built) {
      this.build();
    }
    this.group.visible = wanted && this.built;
    if (!this.group.visible) {
      return;
    }
    // (each piece: out of range not drawn, far coarser; out of view, three leaves it)
    for (const piece of this.pieces) {
      const level = mistPieceLevel(
        piece.bounds,
        camera,
        this.range,
        this.coarse
      );
      piece.fine.visible = level === "fine";
      piece.coarse.visible = level === "coarse";
    }
    const u = this.material.uniforms;
    u["uAmount"].value = state.amount;
    u["uLift"].value = state.lift;
    u["uThick"].value = state.thick;
    (u["uCamera"].value as Vector3).copy(camera);
    (u["uFog"].value as Vector2).set(fog.near, fog.far);
    (u["uHorizon"].value as Color).copy(sky.skyHorizon);
    (u["uAmbient"].value as Color).copy(sky.ambient);
    (u["uSunColor"].value as Color).copy(sky.sun);
    (u["uSunDir"].value as Vector3).copy(sky.sunDir);
  }

  /** Loads the gorge's regions, then lays the sheets */
  private build() {
    if (this.building) {
      return;
    }
    this.building = true;
    const island = this.island;
    const { box } = GORGE_MIST;
    const size = island.info.region * island.info.cell;
    const jobs: Promise<unknown>[] = [];
    for (
      let ry = Math.floor(box[1] / size);
      ry <= Math.floor(box[3] / size);
      ry++
    ) {
      for (
        let rx = Math.floor(box[0] / size);
        rx <= Math.floor(box[2] / size);
        rx++
      ) {
        jobs.push(island.ensureRegion(rx, ry));
      }
    }
    void Promise.all(jobs).then(() => {
      if (this.built || this.disposed) {
        return;
      }
      const biome = island.info.biomes.findIndex(
        (b) => b.id === GORGE_MIST.biome
      );
      const field = gorgeMistField({
        cell: island.info.cell,
        biome,
        height: (i, j) => island.pointHeight(i, j),
        attr: (i, j) => island.pointAttr(i, j),
      });
      for (const piece of gorgeMistPieces(field, this.layers)) {
        const fine = this.pieceMesh(piece.fine);
        const coarse = this.pieceMesh(piece.coarse);
        this.pieces.push({ bounds: piece.bounds, fine, coarse });
        this.group.add(fine, coarse);
      }
      this.built = true;
    });
  }

  private pieceMesh(geometry: BufferGeometry): Mesh {
    const mesh = new Mesh(geometry, this.material);
    mesh.visible = false;
    // (after the opaque world and the water, before the light effects)
    mesh.renderOrder = 4;
    mesh.matrixAutoUpdate = false;
    return mesh;
  }

  dispose() {
    this.disposed = true;
    this.group.removeFromParent();
    for (const piece of this.pieces) {
      piece.fine.geometry.dispose();
      piece.coarse.geometry.dispose();
    }
    this.pieces = [];
    (this.material.uniforms["uNoise"].value as DataTexture).dispose();
    this.material.dispose();
  }
}
