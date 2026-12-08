import {
  BufferAttribute,
  BufferGeometry,
  Points,
  PointsMaterial,
  Scene,
} from "three";

const DROPLETS = 28;
const LIFE = 0.7;
const GRAVITY = 40;

/** How the droplets look and move (the races' by default) */
export interface SplashStyle {
  color: number;
  /** The droplets' size (world px, shrinking with the distance) */
  size: number;
  opacity: number;
  /** Seconds a droplet lives at most */
  life: number;
  gravity: number;
  /** Share of their horizontal speed the droplets lose per second (the air) */
  drag: number;
}

const RACE_STYLE: SplashStyle = {
  color: 0xb8_d4_ff,
  size: 0.28,
  opacity: 0.9,
  life: LIFE,
  gravity: GRAVITY,
  drag: 0,
};

/**
 * Splashes of the karts falling into the water (and wading through the hub's
 * shallows, hub-wade.ts: a spray thrown along with the kart): square droplets
 * (pixel-art points) thrown up and falling back. A few splashes at a time, recycled.
 */
export class Splashes {
  private readonly points: Points;
  private readonly positions: Float32Array;
  private readonly velocities: Float32Array;
  private readonly ages: Float32Array;
  /** Height where each droplet vanishes (the water it fell from) */
  private readonly floors: Float32Array;
  private readonly capacity: number;
  private readonly style: SplashStyle;
  private next = 0;

  constructor(scene: Scene, maxSplashes = 4, style: Partial<SplashStyle> = {}) {
    this.style = { ...RACE_STYLE, ...style };
    this.capacity = maxSplashes * DROPLETS;
    this.positions = new Float32Array(this.capacity * 3);
    this.velocities = new Float32Array(this.capacity * 3);
    this.ages = new Float32Array(this.capacity).fill(this.style.life);
    this.floors = new Float32Array(this.capacity);
    // Hidden far below the ground until used
    for (let i = 0; i < this.capacity; i++) {
      this.positions[i * 3 + 2] = -1000;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(this.positions, 3));
    const material = new PointsMaterial({
      color: this.style.color,
      size: this.style.size,
      transparent: true,
      opacity: this.style.opacity,
      depthWrite: false,
    });
    this.points = new Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    scene.add(this.points);
  }

  /**
   * A splash at a world position (world x = map x, world y = -map y), on the water z:
   * `droplets` of them (a full splash by default), thrown `power` times as high and far
   */
  splash(x: number, y: number, z = 0, droplets = DROPLETS, power = 1) {
    for (let k = 0; k < droplets; k++) {
      const angle = Math.random() * Math.PI * 2;
      const spread = (3 + Math.random() * 6) * power;
      this.throw(
        x,
        y,
        z,
        Math.cos(angle) * spread,
        Math.sin(angle) * spread,
        (10 + Math.random() * 12) * power
      );
    }
  }

  /**
   * One droplet from a world position on the water z, at a world velocity (px per
   * second; z up)
   */
  throw(x: number, y: number, z: number, vx: number, vy: number, vz: number) {
    const i = this.next;
    this.next = (this.next + 1) % this.capacity;
    this.positions[i * 3] = x;
    this.positions[i * 3 + 1] = y;
    this.positions[i * 3 + 2] = z + 0.5;
    this.floors[i] = z;
    this.velocities[i * 3] = vx;
    this.velocities[i * 3 + 1] = vy;
    this.velocities[i * 3 + 2] = vz;
    this.ages[i] = 0;
  }

  dispose() {
    this.points.removeFromParent();
    this.points.geometry.dispose();
    (this.points.material as PointsMaterial).dispose();
  }

  update(dt: number) {
    const { life, gravity, drag } = this.style;
    const keep = drag > 0 ? Math.max(0, 1 - drag * dt) : 1;
    for (let i = 0; i < this.capacity; i++) {
      if (this.ages[i] >= life) {
        continue;
      }
      this.ages[i] += dt;
      this.velocities[i * 3] *= keep;
      this.velocities[i * 3 + 1] *= keep;
      this.velocities[i * 3 + 2] -= gravity * dt;
      this.positions[i * 3] += this.velocities[i * 3] * dt;
      this.positions[i * 3 + 1] += this.velocities[i * 3 + 1] * dt;
      this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * dt;
      if (this.ages[i] >= life || this.positions[i * 3 + 2] < this.floors[i]) {
        this.ages[i] = life;
        this.positions[i * 3 + 2] = -1000;
      }
    }
    this.points.geometry.getAttribute("position").needsUpdate = true;
  }
}
