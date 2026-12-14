import { MathUtils, Vector2 } from "three";

/**
 * The island's wind: a direction and a speed changing over time (slow drift, gusts),
 * stronger with the weather (sandstorm, blizzard, storm). Shared by everything it moves:
 * the grass, the trees' leaves, the bushes, the weather's particles. The shaders read it
 * from HUB_WIND (uniforms, merged into a material's) and WIND_GLSL (helpers).
 *
 * World coordinates: x east, y north (y = -map y), z up.
 */

export const HUB_WIND = {
  /** The wind's direction (world xy, unit vector: where it blows to) */
  uWindDir: { value: new Vector2(1, 0) },
  /** Its strength: 0 calm, 1 strong wind, up to ~1.6 in a storm */
  uWindStrength: { value: 0.3 },
  /** Grows with time, faster with the wind: the swaying's phase (never jumps) */
  uWindPhase: { value: 0 },
  /** How far the gusts' waves have travelled along the direction (world px) */
  uWindTravel: { value: 0 },
};

/**
 * The hub's own clock (s, wrapped every TIME_WRAP s), for the animations that do not
 * follow the wind (the traffic lights' cycle): advanced by the hub's service each frame.
 * `uHubHour`: the island's hour (0..24, the one shown at the top of the screen,
 * forced or not: Gorge rouage's clock's hands), set by the hub's service each frame
 */
export const HUB_TIME = {
  uHubTime: { value: 0 },
  uHubHour: { value: 9 },
};
/** HUB_TIME wraps after this long (s: a multiple of the animations' periods) */
const TIME_WRAP = 3600;

/** Advances HUB_TIME (s), the island's hour (0..24) set */
export function advanceHubTime(dt: number, hour: number) {
  HUB_TIME.uHubTime.value = (HUB_TIME.uHubTime.value + dt) % TIME_WRAP;
  HUB_TIME.uHubHour.value = hour;
}

/**
 * GLSL helpers (declare the uniforms too): paste before main() in a vertex shader.
 *
 * - hubWindOffset(world, flex, amount): the displacement (world xy) of a vertex at
 *   `world` (world position), `flex` 0 at the foot (never moves) .. 1 at the tip,
 *   `amount` the bend at full strength (world px). A steady bend downwind growing with
 *   the strength, waves of gusts rolling across, a sway and a little flutter.
 * - hubWindGust(xy): 0..1, the gust passing over a point now.
 */
export const WIND_GLSL = /* glsl */ `
uniform vec2 uWindDir;
uniform float uWindStrength;
uniform float uWindPhase;
uniform float uWindTravel;

float hubWindHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float hubWindNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hubWindHash(i);
  float b = hubWindHash(i + vec2(1.0, 0.0));
  float c = hubWindHash(i + vec2(0.0, 1.0));
  float d = hubWindHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float hubWindGust(vec2 xy) {
  // (the field moving downwind: along the direction, minus the distance travelled)
  vec2 side = vec2(-uWindDir.y, uWindDir.x);
  vec2 p = vec2(dot(xy, uWindDir) - uWindTravel, dot(xy, side));
  float n = hubWindNoise(p * vec2(0.0045, 0.0025)) * 0.65
    + hubWindNoise(p * vec2(0.014, 0.009) + 17.0) * 0.35;
  return smoothstep(0.3, 0.85, n);
}
vec2 hubWindOffset(vec3 world, float flex, float amount) {
  float strength = uWindStrength;
  float gust = hubWindGust(world.xy);
  float phase = hubWindHash(floor(world.xy * 0.05)) * 6.2831;
  float bend = strength * (0.45 + 0.75 * gust);
  float sway = sin(uWindPhase * 2.3 + phase + dot(world.xy, uWindDir) * 0.02)
    * (0.12 + 0.3 * strength);
  float flutter = sin(uWindPhase * 7.1 + phase * 3.0) * 0.06 * (0.3 + strength);
  vec2 side = vec2(-uWindDir.y, uWindDir.x);
  float f = flex * flex;
  return (uWindDir * (bend + sway) + side * flutter) * f * amount;
}
`;

/** The calm wind's strength, and how much the weather's wind (0..1+) adds */
const CALM = 0.18;
const WEATHER_GAIN = 1.1;
/** Gusts: how often their strength changes (per s), how much they add */
const GUST_RATE = 0.35;
const GUST_GAIN = 0.35;
/** The waves' speed (world px per s at strength 1) */
const TRAVEL_SPEED = 260;

function hash1(n: number): number {
  const s = Math.sin(n * 127.1) * 43_758.5453;
  return s - Math.floor(s);
}

/** A smooth 1D noise, 0..1 */
function noise1(t: number): number {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  return hash1(i) * (1 - u) + hash1(i + 1) * u;
}

export class HubWind {
  /** Where it blows to (world angle, rad: 0 east, π/2 north) */
  angle = 0;
  /** 0 calm .. ~1.6 */
  strength = CALM;
  private time = 0;
  private phase = 0;
  private travel = 0;

  /**
   * Each frame: the weather's wind around the kart (0..1, more for the storms), the
   * island's hours gone by (the direction drifts over the days)
   */
  update(dt: number, weatherWind: number, hours: number) {
    this.time += dt;
    // The direction: a slow drift over the hours, wandering a little minute by minute
    this.angle =
      (noise1(hours / 5) - 0.5) * Math.PI * 4 +
      (noise1(this.time / 20 + 40) - 0.5) * 0.7;
    const gust = noise1(this.time * GUST_RATE + 7);
    const target =
      CALM +
      Math.max(0, weatherWind) *
        WEATHER_GAIN *
        (0.75 + 0.25 * noise1(this.time / 9)) +
      gust * gust * GUST_GAIN * (0.3 + weatherWind);
    this.strength += (target - this.strength) * (1 - Math.exp(-dt / 0.8));
    this.phase += dt * (0.6 + this.strength * 1.4);
    this.travel += dt * TRAVEL_SPEED * (0.25 + this.strength);

    HUB_WIND.uWindDir.value.set(Math.cos(this.angle), Math.sin(this.angle));
    HUB_WIND.uWindStrength.value = MathUtils.clamp(this.strength, 0, 1.8);
    HUB_WIND.uWindPhase.value = this.phase;
    HUB_WIND.uWindTravel.value = this.travel;
  }
}
