import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineSegments,
  Object3D,
  Points,
  PointsMaterial,
  Texture,
  Vector3,
} from "three";
import { HubWeatherParams } from "./hub-weather-types";

/**
 * The weather's particles around the camera (rain, snow, sand, leaves, fireflies...):
 * each style is a pool of points (or streaks for the drops) living in a box that follows
 * the camera (wrapped around it: never respawned), moved on the CPU each frame. The
 * density param of the weather says how many of the pool are drawn. Plus the fireworks
 * (rockets bursting far away at night).
 */

type Kind = "streak" | "point";

interface ParticleStyle {
  /** The weather's density param (0..1, more allowed for a few) */
  key: keyof HubWeatherParams;
  kind: Kind;
  /** Particles at density 1 (scaled by the quality) */
  max: number;
  /** One color or a few (picked per particle) */
  colors: number[];
  /** Point size / streak length (px) */
  size: number;
  opacity: number;
  /** Falling speed (px/s, negative: rising), and its spread (0..1) */
  fall: number;
  spread?: number;
  /** Swaying (px amplitude, rad/s) */
  sway?: number;
  swaySpeed?: number;
  /** How much the wind carries them (1: the wind's speed) */
  wind?: number;
  /** The box: half its width, its height above the ground (px), lowest height */
  half: number;
  height: number;
  low?: number;
  /** Glowing (additive), twinkling */
  glow?: boolean;
  twinkle?: boolean;
  /** Only at night / by day (scaled by the night / the daylight) */
  night?: boolean;
  day?: boolean;
  /** A round soft dot (else a hard round flake) */
  soft?: boolean;
  /** More of them with the wind's strength (fewer when calm) */
  windy?: boolean;
  /** A streak no longer than this (px) */
  trail?: number;
}

/** Points closer to the camera are not drawn (px) */
const NEAR_HIDE = 70;
/** Capped streaks (blown sand) closer to the camera are not drawn (px) */
const TRAIL_HIDE = 60;
/** Wind speed (px/s) at wind 1 */
const WIND_SPEED = 420;

// (the rains light: fewer, shorter, fainter streaks; the landscape stays readable)
const STYLES: ParticleStyle[] = [
  {
    key: "rain",
    kind: "streak",
    max: 1100,
    colors: [0xd4_e0_f4],
    size: 30,
    opacity: 0.42,
    fall: 1500,
    spread: 0.2,
    wind: 0.6,
    half: 420,
    height: 360,
  },
  {
    key: "drizzle",
    kind: "streak",
    max: 650,
    colors: [0xd0_d8_e4],
    size: 16,
    opacity: 0.3,
    fall: 700,
    spread: 0.2,
    wind: 0.6,
    half: 380,
    height: 300,
  },
  {
    key: "sunRain",
    kind: "streak",
    max: 550,
    colors: [0xff_e0_90],
    size: 24,
    opacity: 0.4,
    fall: 1100,
    spread: 0.2,
    wind: 0.5,
    half: 400,
    height: 320,
  },
  {
    key: "acidRain",
    kind: "streak",
    max: 800,
    colors: [0x9c_ff_3a],
    size: 30,
    opacity: 0.42,
    fall: 1300,
    spread: 0.2,
    wind: 0.5,
    half: 420,
    height: 360,
  },
  {
    key: "poisonRain",
    kind: "streak",
    max: 800,
    colors: [0xb0_50_ff],
    size: 30,
    opacity: 0.42,
    fall: 1300,
    spread: 0.2,
    wind: 0.5,
    half: 420,
    height: 360,
  },
  {
    key: "hail",
    kind: "point",
    max: 900,
    colors: [0xf0_f6_ff],
    size: 5,
    opacity: 0.95,
    fall: 1400,
    spread: 0.3,
    wind: 0.3,
    half: 550,
    height: 450,
  },
  {
    key: "snow",
    kind: "point",
    max: 2400,
    colors: [0xff_ff_ff],
    size: 6,
    opacity: 0.95,
    fall: 110,
    spread: 0.4,
    sway: 18,
    swaySpeed: 1.3,
    wind: 1,
    half: 650,
    height: 420,
  },
  {
    key: "sand",
    kind: "point",
    max: 2600,
    colors: [0xd8_b0_70, 0xc0_94_58, 0xe6_c8_90],
    size: 4,
    opacity: 0.8,
    fall: 20,
    spread: 1,
    sway: 30,
    swaySpeed: 2,
    wind: 2.2,
    half: 650,
    height: 160,
  },
  // Sand blown low over the ground: thin streaks skimming it, and dust motes
  {
    key: "drift",
    kind: "streak",
    max: 1500,
    colors: [0xff_f0_d0, 0xf4_dc_a8],
    size: 0.9,
    trail: 22,
    opacity: 0.5,
    fall: 6,
    spread: 0.6,
    wind: 1.7,
    half: 380,
    height: 22,
    low: -4,
    windy: true,
  },
  {
    key: "drift",
    kind: "point",
    max: 2000,
    colors: [0xf0_d8_a8, 0xe6_c8_90, 0xff_ec_c8],
    size: 3,
    opacity: 0.8,
    fall: 4,
    spread: 1,
    sway: 6,
    swaySpeed: 3,
    wind: 1.4,
    half: 420,
    height: 45,
    low: -4,
    windy: true,
  },
  {
    key: "ash",
    kind: "point",
    max: 1600,
    colors: [0x6a_66_64, 0x8a_84_80, 0x4a_46_44],
    size: 5,
    opacity: 0.85,
    fall: 60,
    spread: 0.5,
    sway: 22,
    swaySpeed: 0.9,
    wind: 0.8,
    half: 650,
    height: 420,
  },
  {
    key: "leaves",
    kind: "point",
    max: 420,
    colors: [0xd0_6a_20, 0xe0_a0_30, 0xa8_40_18, 0xc8_88_28],
    size: 9,
    opacity: 1,
    fall: 70,
    spread: 0.5,
    sway: 40,
    swaySpeed: 1.6,
    wind: 0.9,
    half: 600,
    height: 320,
  },
  {
    key: "petals",
    kind: "point",
    max: 700,
    colors: [0xff_b8_d0, 0xff_d0_e0, 0xf8_a0_c0, 0xff_ff_ff],
    size: 7,
    opacity: 1,
    fall: 50,
    spread: 0.5,
    sway: 46,
    swaySpeed: 1.8,
    wind: 1.1,
    half: 600,
    height: 320,
  },
  {
    key: "fireflies",
    kind: "point",
    max: 260,
    colors: [0xd8_ff_60, 0xb8_ff_40],
    size: 7,
    opacity: 1,
    fall: 0,
    sway: 30,
    swaySpeed: 0.7,
    wind: 0.05,
    half: 700,
    height: 90,
    low: 8,
    glow: true,
    twinkle: true,
    night: true,
    soft: true,
  },
  {
    key: "spores",
    kind: "point",
    max: 600,
    colors: [0x90_ff_c0, 0xc0_a0_ff, 0x70_e0_ff, 0xff_e0_60, 0xff_70_d0],
    size: 6,
    opacity: 0.9,
    fall: -12,
    spread: 0.6,
    sway: 26,
    swaySpeed: 0.6,
    wind: 0.2,
    half: 600,
    height: 260,
    glow: true,
    twinkle: true,
    soft: true,
  },
  {
    key: "pollen",
    kind: "point",
    max: 500,
    colors: [0xff_e8_90, 0xff_f4_c0],
    size: 4,
    opacity: 0.8,
    fall: 4,
    spread: 1,
    sway: 20,
    swaySpeed: 0.5,
    wind: 0.3,
    half: 550,
    height: 220,
    glow: true,
    day: true,
    soft: true,
  },
  {
    key: "embers",
    kind: "point",
    max: 700,
    colors: [0xff_70_20, 0xff_a0_30, 0xff_40_10],
    size: 6,
    opacity: 1,
    fall: -90,
    spread: 0.6,
    sway: 24,
    swaySpeed: 1.5,
    wind: 0.5,
    half: 650,
    height: 420,
    glow: true,
    twinkle: true,
    soft: true,
  },
  {
    key: "magicSnow",
    kind: "point",
    max: 900,
    colors: [0x80_d0_ff, 0xc0_e8_ff, 0xa0_a0_ff],
    size: 7,
    opacity: 1,
    fall: 70,
    spread: 0.4,
    sway: 24,
    swaySpeed: 1.1,
    wind: 0.6,
    half: 600,
    height: 400,
    glow: true,
    twinkle: true,
    soft: true,
  },
  {
    key: "stardust",
    kind: "point",
    max: 700,
    colors: [0xff_d8_70, 0xc8_90_ff, 0xff_f0_c0],
    size: 6,
    opacity: 1,
    fall: 8,
    spread: 1,
    sway: 30,
    swaySpeed: 0.5,
    wind: 0.2,
    half: 600,
    height: 380,
    glow: true,
    twinkle: true,
    soft: true,
  },
  {
    key: "crystals",
    kind: "point",
    max: 700,
    colors: [0xe0_f4_ff, 0xb0_e0_ff, 0xff_ff_ff],
    size: 5,
    opacity: 1,
    fall: 10,
    spread: 1,
    sway: 16,
    swaySpeed: 0.4,
    wind: 0.4,
    half: 550,
    height: 300,
    glow: true,
    twinkle: true,
    soft: true,
  },
  {
    key: "marsDust",
    kind: "point",
    max: 900,
    colors: [0xc8_70_48, 0xe0_90_60, 0xa0_58_38],
    size: 5,
    opacity: 0.75,
    fall: 6,
    spread: 1,
    sway: 34,
    swaySpeed: 0.3,
    wind: 0.8,
    half: 650,
    height: 260,
  },
  {
    key: "steam",
    kind: "point",
    max: 260,
    colors: [0xe8_ec_f0, 0xd0_d4_d8],
    size: 34,
    opacity: 0.22,
    fall: -60,
    spread: 0.6,
    sway: 20,
    swaySpeed: 0.4,
    wind: 0.6,
    half: 700,
    height: 360,
    soft: true,
  },
  {
    key: "energy",
    kind: "point",
    max: 700,
    colors: [0x40_ff_e0, 0x80_ff_ff],
    size: 5,
    opacity: 1,
    fall: -160,
    spread: 0.6,
    sway: 8,
    swaySpeed: 2,
    wind: 0,
    half: 600,
    height: 480,
    glow: true,
    twinkle: true,
    soft: true,
  },
  {
    key: "plankton",
    kind: "point",
    max: 700,
    colors: [0x30_e0_ff, 0x50_ff_d0],
    size: 6,
    opacity: 1,
    fall: 0,
    sway: 14,
    swaySpeed: 0.4,
    wind: 0.05,
    half: 750,
    height: 20,
    low: 2,
    glow: true,
    twinkle: true,
    night: true,
    soft: true,
  },
  {
    key: "fairy",
    kind: "point",
    max: 360,
    colors: [0xff_80_d0, 0xff_b0_f0, 0xe0_90_ff],
    size: 8,
    opacity: 1,
    fall: 0,
    sway: 40,
    swaySpeed: 0.6,
    wind: 0.05,
    half: 600,
    height: 160,
    low: 10,
    glow: true,
    twinkle: true,
    soft: true,
  },
];

/**
 * The fireflies gathered round lights (Forêt Potage's leek lamps and gourd lanterns
 * along its track, hub.service.ts): a firefly within LIGHT_PULL px of a light is
 * drawn nearer to the nearest one (its distance times LIGHT_NEAR at the light, times
 * 1 at LIGHT_PULL and half way to the next nearest light: no jump on the way in nor
 * from a light to the next), and one in LIGHT_ELSE only is drawn away from every
 * light. The pool's own points, moved: no other mesh, a few distances each.
 */
export const LIGHT_PULL = 220;
const LIGHT_NEAR = 0.3;
const LIGHT_ELSE = 3;
const NO_LIGHTS: readonly number[] = [];

/**
 * Where a firefly at (x, y) is drawn among `lights` (their x, y, the particles'
 * world), in `out`; false (and `out` left) if no light is within LIGHT_PULL px
 */
export function gatherAt(
  x: number,
  y: number,
  lights: readonly number[],
  out: [number, number]
): boolean {
  const pull = LIGHT_PULL * LIGHT_PULL;
  let best = pull;
  let next = Infinity;
  let at = -1;
  for (let i = 0; i < lights.length; i += 2) {
    const dx = x - lights[i];
    const dy = y - lights[i + 1];
    const d2 = dx * dx + dy * dy;
    if (d2 < best) {
      next = best < pull ? best : next;
      best = d2;
      at = i;
    } else if (d2 < next) {
      next = d2;
    }
  }
  if (at < 0) {
    return false;
  }
  const between = best / next;
  const near =
    LIGHT_NEAR + (1 - LIGHT_NEAR) * Math.max(best / pull, between * between);
  out[0] = lights[at] + (x - lights[at]) * near;
  out[1] = lights[at + 1] + (y - lights[at + 1]) * near;
  return true;
}

interface Layer {
  style: ParticleStyle;
  object: Points | LineSegments;
  positions: Float32Array;
  /** Per particle: x, y, z (world), its phase, its speed factor */
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  phase: Float32Array;
  speed: Float32Array;
  count: number;
}

/** A rocket of the fireworks: going up, then its sparks */
interface Rocket {
  x: number;
  y: number;
  z: number;
  vz: number;
  burstAt: number;
  color: Color;
  sparks: number;
  /** Its sparks' first index in the pool, and the burst's age (s; < 0: rising) */
  first: number;
  age: number;
}

/** Un feu d'artifice donné pour une fête, de jour aussi : sa durée (s) */
const PARTY_TIME = 14;
const ROCKET_SPARKS = 70;
const MAX_ROCKETS = 6;
const FIREWORK_COLORS = [
  0xff_40_60, 0x40_c0_ff, 0xff_e0_40, 0x80_ff_60, 0xff_70_ff, 0xff_ff_ff,
];

let dotTexture: Texture | null = null;
let flakeTexture: Texture | null = null;

/** A round dot drawn on a canvas (soft: a glow) */
function dot(soft: boolean): Texture {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context) {
    const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
    if (soft) {
      gradient.addColorStop(0, "rgba(255,255,255,1)");
      gradient.addColorStop(0.35, "rgba(255,255,255,0.7)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
    } else {
      gradient.addColorStop(0, "rgba(255,255,255,1)");
      gradient.addColorStop(0.7, "rgba(255,255,255,1)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
    }
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  return new CanvasTexture(canvas);
}

export class HubParticles {
  readonly group = new Object3D();
  private readonly layers: Layer[] = [];
  private readonly rockets: Rocket[] = [];
  private readonly sparks: Layer;
  private readonly sparkVelocity: Float32Array;
  private rocketTimer = 1;
  /** La fête : le temps qu'il en reste (s), autour de quoi */
  private party = 0;
  private readonly partyAt = { x: 0, y: 0, z: 0 };
  private time = 0;
  private readonly color = new Color();
  private readonly spot: [number, number] = [0, 0];

  constructor(
    /** 0..1: the share of each pool drawn at most (the performance profile) */
    private readonly quality = 1
  ) {
    dotTexture ??= dot(true);
    flakeTexture ??= dot(false);
    for (const style of STYLES) {
      this.layers.push(this.layer(style, Math.round(style.max * quality)));
    }
    this.sparks = this.layer(
      {
        key: "fireworks",
        kind: "point",
        max: ROCKET_SPARKS * MAX_ROCKETS,
        colors: [0xff_ff_ff],
        size: 26,
        opacity: 1,
        fall: 0,
        half: 0,
        height: 0,
        glow: true,
        soft: true,
      },
      ROCKET_SPARKS * MAX_ROCKETS,
      true
    );
    this.sparkVelocity = new Float32Array(ROCKET_SPARKS * MAX_ROCKETS * 3);
    for (let k = 0; k < MAX_ROCKETS; k++) {
      this.rockets.push({
        x: 0,
        y: 0,
        z: 0,
        vz: 0,
        burstAt: 0,
        color: new Color(),
        sparks: ROCKET_SPARKS,
        first: k * ROCKET_SPARKS,
        age: Number.POSITIVE_INFINITY,
      });
    }
  }

  private layer(
    style: ParticleStyle,
    max: number,
    vertexColors = false
  ): Layer {
    const perParticle = style.kind === "streak" ? 6 : 3;
    const positions = new Float32Array(max * perParticle);
    const geometry = new BufferGeometry();
    // (the array itself: moved in place each frame)
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    const multi = style.colors.length > 1 || vertexColors;
    if (multi) {
      const colors = new Float32Array(max * perParticle);
      for (let k = 0; k < max; k++) {
        this.color.setHex(style.colors[k % style.colors.length]);
        for (let v = 0; v < perParticle / 3; v++) {
          colors.set(
            [this.color.r, this.color.g, this.color.b],
            k * perParticle + v * 3
          );
        }
      }
      geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    }
    geometry.setDrawRange(0, 0);
    const common = {
      transparent: true,
      opacity: style.opacity,
      depthWrite: false,
      vertexColors: multi,
      ...(style.glow ? { blending: AdditiveBlending } : {}),
      fog: !style.glow,
    };
    const object =
      style.kind === "streak"
        ? new LineSegments(
            geometry,
            new LineBasicMaterial({
              ...common,
              color: multi ? 0xff_ff_ff : style.colors[0],
            })
          )
        : new Points(
            geometry,
            new PointsMaterial({
              ...common,
              color: multi ? 0xff_ff_ff : style.colors[0],
              size: style.size,
              sizeAttenuation: true,
              map: style.soft ? dotTexture : flakeTexture,
              alphaTest: style.glow ? 0 : 0.3,
            })
          );
    object.frustumCulled = false;
    object.visible = false;
    this.group.add(object);
    const layer: Layer = {
      style,
      object,
      positions,
      x: new Float32Array(max),
      y: new Float32Array(max),
      z: new Float32Array(max),
      phase: new Float32Array(max),
      speed: new Float32Array(max),
      count: max,
    };
    for (let k = 0; k < max; k++) {
      layer.phase[k] = Math.random() * Math.PI * 2;
      layer.speed[k] = 1 + (Math.random() - 0.5) * 2 * (style.spread ?? 0);
    }
    return layer;
  }

  /**
   * Each frame: the weather around the camera (its ground height), the wind's direction
   * (rad, world angle) and strength (HubWind: 0 calm .. ~1.8), the night and the
   * daylight (0..1), the fireflies of the place whatever the weather (0..1: at least
   * this many at night, Forêt Potage's circuit) and the lights they gather round
   * (their x, y in the scene, gatherAt; none: spread evenly)
   */
  update(
    dt: number,
    weather: HubWeatherParams,
    camera: Vector3,
    ground: number,
    windAngle: number,
    windStrength: number,
    night: number,
    day: number,
    fireflies = 0,
    lights: readonly number[] = NO_LIGHTS
  ) {
    this.time += dt;
    // (the gusts too: the island's wind, at least the weather's)
    const windSpeed = Math.max(weather.wind, windStrength * 0.75) * WIND_SPEED;
    const windX = Math.cos(windAngle) * windSpeed;
    const windY = Math.sin(windAngle) * windSpeed;
    for (const layer of this.layers) {
      const style = layer.style;
      let density = weather[style.key] as number;
      if (style.key === "fireflies") {
        density = Math.max(density, fireflies);
      }
      if (style.night) {
        density *= night;
      }
      if (style.day) {
        density *= day;
      }
      if (style.windy) {
        density *= Math.min(1.6, 0.3 + windStrength);
      }
      const count = Math.min(
        layer.count,
        Math.round(layer.count * Math.min(1, density))
      );
      const visible = count > 0;
      if (visible && !layer.object.visible) {
        this.scatter(layer, camera, ground);
      }
      layer.object.visible = visible;
      if (!visible) {
        continue;
      }
      // (more than 1: blown harder, a blizzard)
      const extra = Math.max(1, density);
      this.move(
        layer,
        count,
        dt,
        camera,
        ground,
        windX * extra,
        windY * extra,
        style.key === "fireflies" ? lights : NO_LIGHTS
      );
      const material = layer.object.material as PointsMaterial;
      material.opacity = style.opacity * Math.min(1, 0.4 + density);
      layer.object.geometry.setDrawRange(
        0,
        count * (style.kind === "streak" ? 2 : 1)
      );
    }
    this.updateFireworks(dt, weather.fireworks * night, camera, ground);
  }

  /** Spreads a layer's particles in its box around the camera */
  private scatter(layer: Layer, camera: Vector3, ground: number) {
    const style = layer.style;
    for (let k = 0; k < layer.count; k++) {
      layer.x[k] = camera.x + (Math.random() * 2 - 1) * style.half;
      layer.y[k] = camera.y + (Math.random() * 2 - 1) * style.half;
      layer.z[k] = ground + (style.low ?? 0) + Math.random() * style.height;
    }
  }

  private move(
    layer: Layer,
    count: number,
    dt: number,
    camera: Vector3,
    ground: number,
    windX: number,
    windY: number,
    lights: readonly number[]
  ) {
    const style = layer.style;
    const half = style.half;
    const width = half * 2;
    const low = ground + (style.low ?? 0) - (style.fall > 0 ? 60 : 0);
    const high = ground + (style.low ?? 0) + style.height;
    const span = high - low;
    const carry = style.wind ?? 0;
    const sway = style.sway ?? 0;
    const swaySpeed = style.swaySpeed ?? 0;
    const positions = layer.positions;
    const t = this.time;
    for (let k = 0; k < count; k++) {
      const speed = layer.speed[k];
      let x = layer.x[k] + windX * carry * dt;
      let y = layer.y[k] + windY * carry * dt;
      let z = layer.z[k] - style.fall * speed * dt;
      // (wrapped around the camera: the box follows it)
      x = camera.x - half + ((((x - camera.x + half) % width) + width) % width);
      y = camera.y - half + ((((y - camera.y + half) % width) + width) % width);
      if (z < low) {
        z += span;
      } else if (z > high) {
        z -= span;
      }
      layer.x[k] = x;
      layer.y[k] = y;
      layer.z[k] = z;
      let sx = x;
      let sy = y;
      if (sway > 0) {
        const phase = layer.phase[k];
        sx += Math.sin(t * swaySpeed * speed + phase) * sway;
        sy += Math.cos(t * swaySpeed * 0.8 + phase * 1.7) * sway;
      }
      if (style.kind === "streak") {
        // (a drop: a short line along its fall, slanted by the wind)
        const fall = style.fall * speed;
        let length = style.size / Math.max(1, fall);
        let hide = false;
        if (style.trail) {
          const reach = Math.hypot(windX, windY, fall) * carry * length;
          length *= Math.min(1, style.trail / Math.max(1, reach));
          // (right before the camera it would cross the screen: hidden)
          const dx = sx - camera.x;
          const dy = sy - camera.y;
          hide = dx * dx + dy * dy < TRAIL_HIDE * TRAIL_HIDE;
        }
        const index = k * 6;
        positions[index] = sx;
        positions[index + 1] = sy;
        positions[index + 2] = z;
        positions[index + 3] = sx + windX * carry * length;
        positions[index + 4] = sy + windY * carry * length;
        positions[index + 5] = z + fall * length;
        if (hide) {
          positions[index + 2] = positions[index + 5] = -1e5;
        }
      } else {
        const index = k * 3;
        // (the fireflies round the lights: nearer to theirs, rare away from all)
        let rare = false;
        if (lights.length > 0) {
          if (gatherAt(x, y, lights, this.spot)) {
            sx += this.spot[0] - x;
            sy += this.spot[1] - y;
          } else {
            rare = k % LIGHT_ELSE !== 0;
          }
        }
        positions[index] = sx;
        positions[index + 1] = sy;
        // (hidden: a twinkling glow for a moment, a point right before the
        // camera: it would fill the screen)
        const dx = sx - camera.x;
        const dy = sy - camera.y;
        const dz = z - camera.z;
        const hidden =
          rare ||
          dx * dx + dy * dy + dz * dz < NEAR_HIDE * NEAR_HIDE ||
          (style.twinkle &&
            Math.sin(t * 2.3 * speed + layer.phase[k] * 3) < -0.85);
        positions[index + 2] = hidden ? -1e5 : z;
      }
    }
    layer.object.geometry.getAttribute("position").needsUpdate = true;
  }

  /** Un feu d'artifice autour de (x, y) (px carte), quel que soit le temps */
  celebrate(x: number, y: number, h: number) {
    this.party = PARTY_TIME;
    this.rocketTimer = 0;
    this.partyAt.x = x;
    this.partyAt.y = -y;
    this.partyAt.z = h;
  }

  private updateFireworks(
    dt: number,
    weather: number,
    camera: Vector3,
    ground: number
  ) {
    const party = this.party > 0;
    this.party = Math.max(0, this.party - dt);
    const level = party ? 1.6 : weather;
    const sparks = this.sparks;
    let active = false;
    if (level > 0.02) {
      this.rocketTimer -= dt * (0.4 + level * 1.2);
      if (this.rocketTimer <= 0) {
        this.rocketTimer = 0.6 + Math.random() * 1.6;
        const rocket = this.rockets.find((r) => r.age > 3);
        if (rocket) {
          const a = Math.random() * Math.PI * 2;
          const distance = 1600 + Math.random() * 1800;
          rocket.x = camera.x + Math.cos(a) * distance;
          rocket.y = camera.y + Math.sin(a) * distance;
          rocket.z = ground;
          rocket.vz = 900 + Math.random() * 300;
          rocket.burstAt = ground + 700 + Math.random() * 500;
          if (party) {
            // (tout près, plus bas : au-dessus des stands)
            const near = 420 + Math.random() * 420;
            rocket.x = this.partyAt.x + Math.cos(a) * near;
            rocket.y = this.partyAt.y + Math.sin(a) * near;
            rocket.z = this.partyAt.z;
            rocket.vz = 420;
            rocket.burstAt = rocket.z + 240 + Math.random() * 160;
          }
          rocket.color.setHex(
            FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)]
          );
          rocket.age = -1;
        }
      }
    }
    const positions = sparks.positions;
    const colors = sparks.object.geometry.getAttribute("color");
    for (const rocket of this.rockets) {
      if (rocket.age > 3) {
        for (let s = 0; s < rocket.sparks; s++) {
          positions[(rocket.first + s) * 3 + 2] = -1e5;
        }
        continue;
      }
      active = true;
      if (rocket.age < 0) {
        // Rising: a single spark
        rocket.z += rocket.vz * dt;
        for (let s = 0; s < rocket.sparks; s++) {
          const index = (rocket.first + s) * 3;
          positions[index] = rocket.x;
          positions[index + 1] = rocket.y;
          positions[index + 2] = s === 0 ? rocket.z : -1e5;
          colors.setXYZ(rocket.first + s, 1, 0.85, 0.6);
        }
        if (rocket.z >= rocket.burstAt) {
          rocket.age = 0;
          for (let s = 0; s < rocket.sparks; s++) {
            // (a sphere of sparks)
            const u = Math.random() * 2 - 1;
            const a = Math.random() * Math.PI * 2;
            const r = Math.sqrt(1 - u * u);
            const speed = 260 + Math.random() * 60;
            const index = (rocket.first + s) * 3;
            this.sparkVelocity[index] = Math.cos(a) * r * speed;
            this.sparkVelocity[index + 1] = Math.sin(a) * r * speed;
            this.sparkVelocity[index + 2] = u * speed;
            positions[index] = rocket.x;
            positions[index + 1] = rocket.y;
            positions[index + 2] = rocket.z;
          }
        }
        continue;
      }
      rocket.age += dt;
      const fade = Math.max(0, 1 - rocket.age / 2.4);
      for (let s = 0; s < rocket.sparks; s++) {
        const index = (rocket.first + s) * 3;
        this.sparkVelocity[index] *= 1 - dt * 1.2;
        this.sparkVelocity[index + 1] *= 1 - dt * 1.2;
        this.sparkVelocity[index + 2] =
          this.sparkVelocity[index + 2] * (1 - dt * 1.2) - 120 * dt;
        positions[index] += this.sparkVelocity[index] * dt;
        positions[index + 1] += this.sparkVelocity[index + 1] * dt;
        positions[index + 2] += this.sparkVelocity[index + 2] * dt;
        colors.setXYZ(
          rocket.first + s,
          rocket.color.r * fade,
          rocket.color.g * fade,
          rocket.color.b * fade
        );
      }
    }
    sparks.object.visible = active;
    if (active) {
      sparks.object.geometry.setDrawRange(0, sparks.count);
      sparks.object.geometry.getAttribute("position").needsUpdate = true;
      colors.needsUpdate = true;
    }
  }

  dispose() {
    for (const layer of [...this.layers, this.sparks]) {
      layer.object.geometry.dispose();
      (layer.object.material as PointsMaterial).dispose();
    }
    this.group.removeFromParent();
  }
}
