import {
  AdditiveBlending,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  RingGeometry,
  Vector3,
} from "three";
import type { HubWeatherParams } from "./hub-weather-types";

/*
 * The rain's drops hitting the ground around the kart: a small bluish white ring that
 * widens and fades in IMPACT_LIFE, a wider thinner one on the water. One instanced
 * mesh (a flat ring, classic material: no shader of its own), a fixed pool of
 * instances recycled on the CPU without any allocation; as many alive as the rain is
 * heavy. The ground under each new drop comes from `spot` (the island's height, its
 * water, its shelters: none under a vault, a roof, a rock).
 */

/** An impact's life (s) */
export const IMPACT_LIFE = 0.3;
/** Impacts drawn within this distance of the kart (px) */
export const IMPACT_RADIUS = 90;
/** A ring's radius at its end (px): on the ground, on the water */
const GROUND_SIZE = 1.4;
const WATER_SIZE = 2.2;
/** Its height over the ground (over the roads, lifted up to 1.7) */
const LIFT = 1.8;
const IMPACT_COLOR = new Color(0xc8_dc_ff);
/** The drops' disc: its center this far ahead of the kart, away from the camera (px) */
const AHEAD = IMPACT_RADIUS * 0.35;
/**
 * The rings flat on the ground (rad toward the camera: 0). A tilt kept them readable from
 * the low chase camera but looked odd (player's feedback): flat, a thicker ring instead
 */
const TILT = 0;
const UP = new Vector3(0, 0, 1);
const RISE = Math.sin(TILT) * 0.85;

/** What `spot` says of the ground at a point */
export const SPOT_NONE = 0;
export const SPOT_GROUND = 1;
export const SPOT_WATER = 2;

/**
 * The ground at (x, y) (the scene's own coordinates): SPOT_NONE (sheltered, no
 * impact), SPOT_GROUND or SPOT_WATER, its height in `out[0]`
 */
export type ImpactSpot = (x: number, y: number, out: [number]) => number;

/** The rain's strength for its impacts (0..1): the weather's rains, the drizzle less */
export function rainImpactIntensity(weather: HubWeatherParams): number {
  return Math.min(
    1,
    Math.max(
      weather.rain,
      weather.acidRain,
      weather.poisonRain,
      weather.sunRain * 0.7,
      weather.drizzle * 0.45
    )
  );
}

/** The pool's instances alive for a rain's strength (0..1) */
export function impactsAlive(pool: number, intensity: number): number {
  return Math.round(pool * Math.min(1, Math.max(0, intensity)));
}

export class HubRainImpacts {
  readonly mesh: InstancedMesh | null;
  /** Per instance: its age (s; >= IMPACT_LIFE: free), x, y, z, its end radius */
  private readonly age: Float32Array;
  private readonly at: Float32Array;
  private readonly colors: Float32Array;
  private readonly matrix = new Matrix4();
  private readonly turn = new Matrix4();
  private readonly quaternion = new Quaternion();
  private readonly normal = new Vector3();
  private readonly size = new Vector3();
  private readonly height: [number] = [0];
  /** Instances alive now (the rain's strength) */
  alive = 0;

  constructor(
    /** The pool's size (the profile's, 0: none) */
    readonly pool: number,
    private readonly spot: ImpactSpot,
    private readonly random: () => number = Math.random
  ) {
    this.age = new Float32Array(pool).fill(IMPACT_LIFE);
    this.at = new Float32Array(pool * 4);
    this.colors = new Float32Array(pool * 3);
    if (pool === 0) {
      this.mesh = null;
      return;
    }
    // (a ring in the ground's plane, z up)
    const geometry = new RingGeometry(0.45, 1, 16);
    const material = new MeshBasicMaterial({
      color: 0xff_ff_ff,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      fog: false,
      // (seen from above whatever its winding)
      side: DoubleSide,
    });
    const mesh = new InstancedMesh(geometry, material, pool);
    mesh.instanceColor = new InstancedBufferAttribute(this.colors, 3);
    mesh.frustumCulled = false;
    // (after the roads, drawn as see-through layers over the ground)
    mesh.renderOrder = 10;
    mesh.count = 0;
    mesh.visible = false;
    this.mesh = mesh;
  }

  /**
   * Each frame: the rain's strength (0..1, rainImpactIntensity) around the kart at
   * (x, y), the camera at (cx, cy) (the scene's coordinates)
   */
  update(dt: number, intensity: number, x: number, y: number, cx = x, cy = y) {
    const mesh = this.mesh;
    if (!mesh) {
      return;
    }
    this.alive = impactsAlive(this.pool, intensity);
    // (where the camera looks, on the ground)
    let fx = x - cx;
    let fy = y - cy;
    const length = Math.hypot(fx, fy);
    fx = length > 1e-3 ? fx / length : 1;
    fy = length > 1e-3 ? fy / length : 0;
    const centerX = x + fx * AHEAD;
    const centerY = y + fy * AHEAD;
    this.normal
      .set(-fx * Math.sin(TILT), -fy * Math.sin(TILT), Math.cos(TILT))
      .normalize();
    this.turn.makeRotationFromQuaternion(
      this.quaternion.setFromUnitVectors(UP, this.normal)
    );
    let drawn = 0;
    for (let k = 0; k < this.pool; k++) {
      let age = this.age[k] + dt;
      if (age >= IMPACT_LIFE && k < this.alive) {
        // (a new drop, at a staggered start: no wave of rings all together)
        age = this.place(k, centerX, centerY)
          ? -this.random() * IMPACT_LIFE * 0.5
          : IMPACT_LIFE;
      }
      this.age[k] = Math.min(age, IMPACT_LIFE);
      if (age < 0 || age >= IMPACT_LIFE) {
        continue;
      }
      const t = age / IMPACT_LIFE;
      const i = k * 4;
      const radius = this.at[i + 3] * (0.25 + 0.75 * t);
      this.matrix.copy(this.turn).scale(this.size.set(radius, radius, 1));
      // (tilted: its lower edge on the ground, not under it)
      this.matrix.setPosition(
        this.at[i],
        this.at[i + 1],
        this.at[i + 2] + radius * RISE
      );
      mesh.setMatrixAt(drawn, this.matrix);
      // (additive: darker is fainter)
      const fade = (1 - t) * (1 - t);
      this.colors[drawn * 3] = IMPACT_COLOR.r * fade;
      this.colors[drawn * 3 + 1] = IMPACT_COLOR.g * fade;
      this.colors[drawn * 3 + 2] = IMPACT_COLOR.b * fade;
      drawn++;
    }
    mesh.count = drawn;
    mesh.visible = drawn > 0;
    if (drawn > 0) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }

  /** A new drop for instance k near (x, y); false if it fell under a shelter */
  private place(k: number, x: number, y: number): boolean {
    const angle = this.random() * Math.PI * 2;
    // (evenly over the disc)
    const distance = Math.sqrt(this.random()) * IMPACT_RADIUS;
    const px = x + Math.cos(angle) * distance;
    const py = y + Math.sin(angle) * distance;
    const kind = this.spot(px, py, this.height);
    if (kind === SPOT_NONE) {
      return false;
    }
    const i = k * 4;
    this.at[i] = px;
    this.at[i + 1] = py;
    this.at[i + 2] = this.height[0] + LIFT;
    this.at[i + 3] =
      (kind === SPOT_WATER ? WATER_SIZE : GROUND_SIZE) *
      (0.75 + this.random() * 0.5);
    return true;
  }

  dispose() {
    if (this.mesh) {
      this.mesh.geometry.dispose();
      (this.mesh.material as MeshBasicMaterial).dispose();
      this.mesh.dispose();
    }
  }
}

/**
 * The impacts drawn now: the setting's choice (profile: the profile's default), none
 * with the weather off
 */
export function rainImpactsOn(
  setting: "profile" | "on" | "off",
  profileOn: boolean,
  weather: "normal" | "light" | "off"
): boolean {
  if (weather === "off" || setting === "off") {
    return false;
  }
  return setting === "on" || profileOn;
}
