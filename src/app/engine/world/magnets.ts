import {
  BufferGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Scene,
  Vector3,
} from "three";
import { LowPolyBuilder } from "./lowpoly";

/**
 * Too long off the road: a magnet comes down from the sky, grabs the kart, carries it
 * over the decor and puts it down in the middle of the road. Its timeline (ms):
 * coming down, grabbing (the kart is lifted a little), carrying, putting down; then
 * the kart is free and the magnet goes back up.
 */
export const CARRY_DESCEND = 650;
export const CARRY_GRAB = 300;
export const CARRY_FLIGHT = 1400;
export const CARRY_LOWER = 450;
/** The kart is put down then (free again) */
export const CARRY_RELEASE =
  CARRY_DESCEND + CARRY_GRAB + CARRY_FLIGHT + CARRY_LOWER;
const CARRY_RISE = 650;
/** The magnet's tips above the kart's middle (on the driver's head); far up before */
const HOLD_GAP = 1.4;
const FAR_UP = 70;
/** Lifted while grabbed; at least this above the ground flown over */
const LIFT = 5;
const FLIGHT_CLEARANCE = 14;

/** Where a carried kart is (map pixels, world height) */
export interface CarryPose {
  x: number;
  y: number;
  z: number;
  /** 0..1: how far it has been carried (to turn it the way of the race) */
  progress: number;
}

export interface CarryPath {
  from: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
  /** Highest ground under the way (world units) */
  top: number;
}

const ease = (t: number) => t * t * (3 - 2 * t);

/** The kart's place at `t` ms after the magnet was called */
export function carryPose(path: CarryPath, t: number): CarryPose {
  const { from, to } = path;
  const flightStart = CARRY_DESCEND + CARRY_GRAB;
  const lowerStart = flightStart + CARRY_FLIGHT;
  if (t < CARRY_DESCEND) {
    return { x: from.x, y: from.y, z: from.z, progress: 0 };
  }
  if (t < flightStart) {
    const lift = ease((t - CARRY_DESCEND) / CARRY_GRAB) * LIFT;
    return { x: from.x, y: from.y, z: from.z + lift, progress: 0 };
  }
  if (t < lowerStart) {
    const u = ease((t - flightStart) / CARRY_FLIGHT);
    const cruise = Math.max(from.z, to.z, path.top) + FLIGHT_CLEARANCE;
    // Up first, over the decor, then down to just above the road
    const z0 = from.z + LIFT;
    const z1 = to.z + LIFT;
    const arc = Math.sin(u * Math.PI);
    const base = z0 + (z1 - z0) * u;
    return {
      x: from.x + (to.x - from.x) * u,
      y: from.y + (to.y - from.y) * u,
      z: base + Math.max(0, cruise - base) * arc,
      progress: u,
    };
  }
  const v = ease(Math.min(1, (t - lowerStart) / CARRY_LOWER));
  return { x: to.x, y: to.y, z: to.z + LIFT * (1 - v), progress: 1 };
}

interface Carry {
  kart: Object3D;
  start: number;
  magnet: Mesh;
  spark: Mesh;
  /** Where it let the kart go (it goes up from there) */
  released: Vector3 | null;
}

/** The magnets drawn: above the karts they carry */
export class Magnets {
  private readonly geometry: BufferGeometry;
  private readonly sparkGeometry: BufferGeometry;
  private readonly material = new MeshBasicMaterial({
    vertexColors: true,
    side: DoubleSide,
  });
  private readonly carries: Carry[] = [];

  constructor(private readonly scene: Scene) {
    this.geometry = Magnets.build();
    const spark = new LowPolyBuilder(() => 0, 11);
    spark.blob([0, 0, 0], 0.5, 0.5, "#fff27a", 0.4, true);
    this.sparkGeometry = spark.mesh()?.geometry ?? new BufferGeometry();
  }

  /**
   * Un aimant à préparer au départ d'une course (son matériau compilé avant le premier
   * kart repêché, pas en pleine course) : sa géométrie à part, jetable
   */
  sample(): Mesh {
    return new Mesh(this.geometry.clone(), this.material);
  }

  start(kart: Object3D, now: number) {
    const magnet = new Mesh(this.geometry, this.material);
    const spark = new Mesh(this.sparkGeometry, this.material);
    magnet.add(spark);
    magnet.visible = false;
    this.scene.add(magnet);
    this.carries.push({ kart, start: now, magnet, spark, released: null });
  }

  /** Every frame, after the karts are placed */
  render(now: number) {
    for (let i = this.carries.length - 1; i >= 0; i--) {
      const carry = this.carries[i];
      const t = now - carry.start;
      const { magnet, kart } = carry;
      magnet.visible = true;
      let anchor = kart.position;
      let gap = HOLD_GAP;
      if (t < CARRY_DESCEND) {
        gap = HOLD_GAP + (FAR_UP - HOLD_GAP) * (1 - ease(t / CARRY_DESCEND));
      } else if (t >= CARRY_RELEASE) {
        carry.released ??= kart.position.clone();
        anchor = carry.released;
        const u = (t - CARRY_RELEASE) / CARRY_RISE;
        if (u >= 1) {
          this.scene.remove(magnet);
          this.carries.splice(i, 1);
          continue;
        }
        gap = HOLD_GAP + (FAR_UP - HOLD_GAP) * ease(u);
      }
      magnet.position.set(anchor.x, anchor.y, anchor.z + gap);
      // (swinging a little at the end of its cable)
      magnet.rotation.set(Math.sin(now / 260) * 0.08, 0, now / 1800);
      // Sparks between the tips and the kart while grabbing
      const grabbing =
        t >= CARRY_DESCEND - 120 && t < CARRY_DESCEND + CARRY_GRAB;
      carry.spark.visible = grabbing && Math.floor(now / 45) % 2 === 0;
      carry.spark.position.set(
        (Math.random() - 0.5) * 3,
        0,
        -0.4 - Math.random()
      );
    }
  }

  /** Still drawn (carrying or going back up) */
  get active(): boolean {
    return this.carries.length > 0;
  }

  dispose() {
    for (const carry of this.carries) {
      this.scene.remove(carry.magnet);
    }
    this.carries.length = 0;
    this.geometry.dispose();
    this.sparkGeometry.dispose();
    this.material.dispose();
  }

  /**
   * The magnet, low-poly: a red horseshoe, its legs down with silver tips (z = 0 at
   * their ends), hanging from a cable
   */
  private static build(): BufferGeometry {
    const b = new LowPolyBuilder(() => 0, 21);
    const radius = 1.5;
    const thick = 0.5;
    const top = 1.6;
    // The bend, over the legs
    const steps = 7;
    let previous: [number, number, number] = [radius, 0, top];
    for (let i = 1; i <= steps; i++) {
      const a = (i / steps) * Math.PI;
      const point: [number, number, number] = [
        Math.cos(a) * radius,
        0,
        top + Math.sin(a) * radius,
      ];
      b.prism(previous, point, thick, thick, 6, i % 2 ? "#d8262c" : "#b81e24");
      previous = point;
    }
    for (const side of [-1, 1]) {
      b.prism(
        [side * radius, 0, 0.6],
        [side * radius, 0, top],
        thick,
        thick,
        6,
        "#d8262c"
      );
      b.prism(
        [side * radius, 0, 0],
        [side * radius, 0, 0.6],
        thick,
        thick,
        6,
        "#e4e8ee"
      );
    }
    // The cable, up into the sky
    b.prism(
      [0, 0, top + radius],
      [0, 0, top + radius + 260],
      0.12,
      0.12,
      4,
      "#2a2a30"
    );
    b.box([0, 0, top + radius - 0.3], 0.8, 0.8, 0.5, 0, "#55555e");
    return b.mesh()?.geometry ?? new BufferGeometry();
  }
}
