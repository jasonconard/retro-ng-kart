import {
  Color,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Scene,
  TorusGeometry,
  Vector3,
} from "three";

/**
 * A jump's glowing rings (Lava Works' rings over the lava ravine: tools/hub/decks.py
 * `rings`, island.json's decks): low-poly tori standing square to the jump's way,
 * centred on its flight at full speed. Going through one boosts the kart a little
 * (RING_BOOST: its speed factor grows with each ring of the same flight, the third a
 * boost pad's, and a little lift: the flight lengthened, its landing still reached:
 * decks.py lip_faults checks it), the ring flashing.
 * All of them one instanced mesh (one draw call), unlit neon (bright at any hour),
 * turning slowly round their axis (their stripes show it) and breathing.
 */

/** A ring: its centre x, y (map px), z (px), its radius (px), its way (degrees, atan2(dy, dx)), its colour */
export type JumpRing = [number, number, number, number, number, string];

/**
 * The boost through a ring (platforms.py RING_STEP, RING_LIFT, RING_TIME, RING_TOP):
 * its speed factor 1 + step for each ring through in this flight (the stronger boost
 * kept), its duration (ms), the vertical speed added (px a tick); a kart faster than
 * `top` (px a tick) boosted as if it flew at `top`: its flight never faster than
 * top × 1.5 by the rings (the landing reached at 200cc too, the player's word)
 */
export const RING_BOOST = { step: 1 / 6, time: 1500, lift: 0.1, top: 2 };
/** px: the kart's middle over its wheels, the point going through (platforms.py RING_KART) */
export const RING_KART = 5;
/** The tube's thickness (a share of the radius), its facets round it and along it */
const TUBE = 0.1;
const TUBE_SIDES = 4;
const SEGMENTS = 16;
/** The stripes: two segments each, the dim ones this bright */
const STRIPE = 2;
const DIM = 0.55;
/** The turn (radians a second), the breath (a second's turns, a share of the size) */
const SPIN = 0.6;
const BREATH = 1.2;
const BREATH_DEPTH = 0.04;
/** The flash through one: how long (ms), how much bigger at once, how white */
export const FLASH_TIME = 320;
const FLASH_GROW = 0.3;
const FLASH_WHITE = 0.8;
/** Hidden beyond this (px from the camera) */
const SEEN = 5000;

/** What a ring needs of a kart: where it was a tick ago, where it is now */
export interface RingKart {
  x: number;
  y: number;
  h: number;
  prevX: number;
  prevY: number;
  prevH: number;
  airborne: boolean;
}

/** Has a kart's middle gone through the ring from (x0, y0, z0) to (x1, y1, z1) (either way) */
export function throughRing(
  ring: JumpRing,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number
): boolean {
  const way = (ring[4] * Math.PI) / 180;
  const ux = Math.cos(way);
  const uy = Math.sin(way);
  const s0 = (x0 - ring[0]) * ux + (y0 - ring[1]) * uy;
  const s1 = (x1 - ring[0]) * ux + (y1 - ring[1]) * uy;
  if (s0 < 0 === s1 < 0 || s0 === s1) {
    return false;
  }
  const t = s0 / (s0 - s1);
  return (
    Math.hypot(
      x0 + (x1 - x0) * t - ring[0],
      y0 + (y1 - y0) * t - ring[1],
      z0 + (z1 - z0) * t - ring[2]
    ) < ring[3]
  );
}

/**
 * The speed factor after `count` rings of one flight, `bonus` the kart's own;
 * `speed`: the kart's speed without its boost (px a tick), over RING_BOOST.top
 * boosted only up to top × the rings' factor (platforms.py simulate, the same)
 */
export function ringBonus(bonus: number, count: number, speed = 0): number {
  const factor = 1 + RING_BOOST.step * count;
  const capped =
    speed > RING_BOOST.top
      ? Math.max(1, (RING_BOOST.top * factor) / speed)
      : factor;
  return Math.max(bonus, capped);
}

export class HubRings {
  private readonly material = new MeshBasicMaterial({ vertexColors: true });
  private readonly mesh: InstancedMesh | null = null;
  /** Each kart's rings gone through in this flight (bits: their indexes) */
  private readonly through = new WeakMap<object, number>();
  /** Each ring's last flash's start (ms; -Infinity: none) */
  private readonly flashes: number[];
  private readonly colors: Color[];
  /** Each ring turned to face its way (its axis along it) */
  private readonly facing: Quaternion[];
  private readonly matrix = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly at = new Vector3();
  private readonly size = new Vector3();
  private readonly tint = new Color();
  private static readonly AXIS = new Vector3(0, 0, 1);
  private static readonly WHITE = new Color(1, 1, 1);

  constructor(
    private readonly scene: Scene,
    private readonly rings: readonly JumpRing[]
  ) {
    this.flashes = rings.map(() => -Infinity);
    this.colors = rings.map((ring) => new Color(ring[5]));
    this.facing = rings.map((ring) => {
      const way = (ring[4] * Math.PI) / 180;
      // (the torus's axis, z, turned to the way in the world: (dx, -dy, 0))
      return new Quaternion().setFromUnitVectors(
        HubRings.AXIS,
        new Vector3(Math.cos(way), -Math.sin(way), 0)
      );
    });
    if (rings.length === 0) {
      return;
    }
    const mesh = new InstancedMesh(ringGeometry(), this.material, rings.length);
    rings.forEach((_, n) => mesh.setColorAt(n, this.colors[n]));
    this.mesh = mesh;
    this.place(0);
    mesh.computeBoundingSphere();
    // (room for the flash's growth)
    if (mesh.boundingSphere) {
      mesh.boundingSphere.radius *= 1 + FLASH_GROW;
    }
    scene.add(mesh);
  }

  /**
   * A physics step of a kart (after its height's): the number of rings it has gone
   * through in this flight if it has just gone through one, else 0. Landed: none
   * counted any more
   */
  tick(kart: RingKart, now: number): number {
    let mask = this.through.get(kart) ?? 0;
    let count = 0;
    for (const [n, ring] of this.rings.entries()) {
      if (
        (mask & (1 << n)) === 0 &&
        Math.abs(kart.x - ring[0]) < ring[3] + 40 &&
        Math.abs(kart.y - ring[1]) < ring[3] + 40 &&
        throughRing(
          ring,
          kart.prevX,
          kart.prevY,
          kart.prevH + RING_KART,
          kart.x,
          kart.y,
          kart.h + RING_KART
        )
      ) {
        mask |= 1 << n;
        count = bitCount(mask);
        this.flashes[n] = now;
      }
    }
    this.through.set(kart, kart.airborne ? mask : 0);
    return count;
  }

  /**
   * Every frame: the rings turning, breathing, flashing; hidden far from the camera,
   * or out of its sight (`hidden`: Lava Works' bowl, hub-crater-cull.ts)
   */
  render(now: number, cameraX: number, cameraY: number, hidden = false) {
    const mesh = this.mesh;
    if (!mesh) {
      return;
    }
    const [x, y] = this.rings[0];
    mesh.visible = !hidden && Math.hypot(x - cameraX, -y - cameraY) < SEEN;
    if (mesh.visible) {
      this.place(now);
    }
  }

  /** The rings' matrices (and colours while one flashes) at the time `now` (ms) */
  private place(now: number) {
    const mesh = this.mesh;
    if (!mesh) {
      return;
    }
    const breath =
      1 + BREATH_DEPTH * Math.sin((now / 1000) * BREATH * 2 * Math.PI);
    let tinted = false;
    for (const [n, ring] of this.rings.entries()) {
      const flash = Math.max(0, 1 - (now - this.flashes[n]) / FLASH_TIME);
      const scale = ring[3] * (breath + FLASH_GROW * flash);
      this.turn.setFromAxisAngle(HubRings.AXIS, (now / 1000) * SPIN + n);
      this.at.set(ring[0], -ring[1], ring[2]);
      this.size.set(scale, scale, scale);
      mesh.setMatrixAt(
        n,
        this.matrix.compose(
          this.at,
          this.turn.premultiply(this.facing[n]),
          this.size
        )
      );
      if (flash > 0 || now - this.flashes[n] < FLASH_TIME + 100) {
        this.tint
          .copy(this.colors[n])
          .lerp(HubRings.WHITE, FLASH_WHITE * flash);
        mesh.setColorAt(n, this.tint);
        tinted = true;
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (tinted && mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }

  dispose() {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh.dispose();
    }
    this.material.dispose();
  }
}

/** A unit torus round z, low-poly, striped (bright and dim: its turn seen) */
export function ringGeometry(): TorusGeometry {
  const geometry = new TorusGeometry(1, TUBE, TUBE_SIDES, SEGMENTS);
  const colors: number[] = [];
  // (TorusGeometry's vertices: round the tube outer, along the ring inner)
  for (let j = 0; j <= TUBE_SIDES; j++) {
    for (let i = 0; i <= SEGMENTS; i++) {
      const shade = Math.floor(i / STRIPE) % 2 === 0 ? 1 : DIM;
      colors.push(shade, shade, shade);
    }
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return geometry;
}

function bitCount(mask: number): number {
  let count = 0;
  for (let m = mask; m; m &= m - 1) {
    count++;
  }
  return count;
}
