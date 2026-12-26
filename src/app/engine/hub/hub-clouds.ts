import {
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  MathUtils,
  MeshBasicMaterial,
  Object3D,
} from "three";
import { SkyState } from "./time-of-day";

/**
 * The sky's clouds: flat cartoon ones, their puffs lit, their belly in the shade, drawn
 * as a few triangles (no texture, one material, one draw a shape). They lie on a flat
 * layer over the camera, drift with the wind, take the hour's colors; the more the
 * weather is covered, the more of them grow; before the rain they swell and darken
 * (`front`, weather/hub-weather.ts).
 */

/** Every cloud, on its layer: a square this wide each way (1 = the layer's height) */
const CLOUDS = 72;
const REACH = 6;
/**
 * No cloud nearer than this (layer units), growing over so much, nearer under the rain:
 * high up, a flat cloud leans a lot at the screen's edges as the camera turns
 */
const NEAR = 1.9;
const NEAR_GROW = 1;
const NEAR_RAIN = 0.6;
/** The rays of a shape's outline, from the middle of its flat base */
const RAYS = 40;
/** The belly's shade (times the cloud's color) */
const SHADE = [0.76, 0.83, 0.94] as const;
/** The clouds' cover by fair weather: from, and more or less by the hour */
const FAIR = 0.2;
const FAIR_SWING = 0.18;
/** How fast they drift (layer units a second): calm, more with the wind */
const DRIFT = 0.008;
const DRIFT_WIND = 0.022;

/** A shape: its puffs (circles: x, y, radius), 2 wide at most, its base at y = 0 */
type Puffs = readonly (readonly [number, number, number])[];
export const CLOUD_SHAPES: readonly Puffs[] = [
  [
    [-0.72, 0.1, 0.2],
    [-0.38, 0.24, 0.3],
    [0.04, 0.36, 0.38],
    [0.46, 0.2, 0.28],
    [0.78, 0.08, 0.17],
  ],
  [
    [-0.76, 0.08, 0.18],
    [-0.46, 0.17, 0.24],
    [-0.08, 0.22, 0.28],
    [0.34, 0.38, 0.34],
    [0.72, 0.13, 0.22],
  ],
  [
    [-0.62, 0.16, 0.28],
    [-0.2, 0.46, 0.34],
    [0.2, 0.3, 0.32],
    [0.6, 0.14, 0.24],
  ],
  [
    [-0.84, 0.05, 0.13],
    [-0.52, 0.11, 0.19],
    [-0.12, 0.17, 0.24],
    [0.3, 0.11, 0.2],
    [0.62, 0.09, 0.17],
    [0.88, 0.04, 0.1],
  ],
];

/** How far the outline is from the base's middle, along a ray (angle 0..π) */
export function outline(puffs: Puffs, angle: number, size = 1): number {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  let far = 0.05;
  for (const [x, y, r] of puffs) {
    const along = x * c + y * s;
    const off = r * r * size * size - (x * x + y * y - along * along);
    if (off > 0) {
      far = Math.max(far, along + Math.sqrt(off));
    }
  }
  return far;
}

/** The flat shape: its belly (a fan), then its lit puffs over it (a band) */
export function cloudGeometry(puffs: Puffs): BufferGeometry {
  const positions: number[] = [0, 0, 0];
  const colors: number[] = [...SHADE];
  const indices: number[] = [];
  const point = (x: number, y: number, lit: boolean) => {
    // (the base: flat, a little rounded at its ends)
    positions.push(x, y, 0);
    colors.push(...(lit ? [1, 1, 1] : SHADE));
    return positions.length / 3 - 1;
  };
  const middle = puffs.reduce((sum, [, y]) => sum + y, 0) / puffs.length;
  let belly = -1;
  let inner = -1;
  let outer = -1;
  for (let k = 0; k <= RAYS; k++) {
    const angle = (Math.PI * k) / RAYS;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const far = outline(puffs, angle);
    const nextBelly = point(c * far, s * far, false);
    if (k > 0) {
      indices.push(0, belly, nextBelly);
    }
    belly = nextBelly;
    // (the shade's edge: the same puffs, smaller, lower)
    const near = Math.min(
      far,
      outline(puffs, angle, 0.72) * (0.5 + 0.3 * (1 - s)) + middle * 0.2
    );
    const nextInner = point(c * near, s * near, true);
    const nextOuter = point(c * far, s * far, true);
    if (k > 0) {
      indices.push(inner, outer, nextOuter, inner, nextOuter, nextInner);
    }
    inner = nextInner;
    outer = nextOuter;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}

/** How big a cloud is (0..1): born one after the other as the sky covers */
export function cloudGrowth(cover: number, rank: number): number {
  return MathUtils.smoothstep(cover, rank - 0.06, rank + 0.14);
}

/** What the weather does to the clouds */
export interface CloudWeather {
  /** 0..1: the sky covered, the rain there or coming */
  clouds: number;
  front: number;
  /** The clouds' color by day */
  color: Color;
  /** 0..1: the daylight */
  day: number;
  /** 0..1: how much they show (none in space, in a crater's smoke) */
  shown: number;
  /** The wind: where it blows to (rad), how strong */
  windAngle: number;
  windStrength: number;
}

interface Cloud {
  mesh: InstancedMesh;
  index: number;
  x: number;
  y: number;
  height: number;
  size: number;
  flip: number;
  rank: number;
}

const WHITE = new Color(1, 1, 1);

export class HubClouds {
  readonly group = new Object3D();
  private readonly meshes: InstancedMesh[] = [];
  private readonly clouds: Cloud[] = [];
  private readonly material = new MeshBasicMaterial({
    vertexColors: true,
    side: DoubleSide,
    forceSinglePass: true,
    fog: false,
    depthWrite: false,
    // (drawn after the ground and the towers: only where the sky shows)
    transparent: true,
  });
  private readonly lit = new Color();
  private readonly color = new Color();
  private driftX = 0;
  private driftY = 0;
  private time = 0;

  constructor(private readonly radius: number) {
    let seed = 41;
    const random = () => {
      seed = (seed * 16_807) % 2_147_483_647;
      return seed / 2_147_483_647;
    };
    const each = CLOUDS / CLOUD_SHAPES.length;
    for (const puffs of CLOUD_SHAPES) {
      const mesh = new InstancedMesh(cloudGeometry(puffs), this.material, each);
      mesh.instanceColor = new InstancedBufferAttribute(
        new Float32Array(each * 3),
        3
      );
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.instanceColor.setUsage(DynamicDrawUsage);
      mesh.renderOrder = -0.5;
      mesh.frustumCulled = false;
      this.meshes.push(mesh);
      this.group.add(mesh);
    }
    // (spread evenly: a jittered grid; born in a shuffled order)
    const side = Math.ceil(Math.sqrt(CLOUDS));
    for (let k = 0; k < CLOUDS; k++) {
      const cell = (k * 47) % (side * side);
      this.clouds.push({
        mesh: this.meshes[k % CLOUD_SHAPES.length],
        index: Math.floor(k / CLOUD_SHAPES.length),
        x: (((cell % side) + random()) / side) * REACH * 2,
        y: ((Math.floor(cell / side) + random()) / side) * REACH * 2,
        height: 0.9 + random() * 0.35,
        size: 0.38 + random() * 0.45,
        flip: random() < 0.5 ? -1 : 1,
        rank: k / CLOUDS,
      });
    }
  }

  /** Each frame: drifted, grown, tinted (the group follows the sky's) */
  update(dt: number, sky: SkyState, weather: CloudWeather) {
    this.time += dt;
    const speed = (DRIFT + DRIFT_WIND * weather.windStrength) * dt;
    this.driftX += Math.cos(weather.windAngle) * speed;
    this.driftY += Math.sin(weather.windAngle) * speed;
    const { front, day } = weather;
    const cover = Math.min(
      1,
      FAIR +
        FAIR_SWING * Math.sin(this.time / 70) +
        weather.clouds * 0.55 +
        front * 0.6
    );
    // The color: the sun's white by day, the twilight's, the sky's own at night
    const low = 1 - Math.min(1, Math.max(0, sky.sunDir.z / 0.35));
    this.lit
      .copy(sky.skyHorizon)
      .multiplyScalar(1.3)
      .lerp(WHITE, 0.9 * day * day)
      .lerp(sky.sunDisc, 0.55 * low * sky.sunVisible);
    this.color.copy(weather.color).multiplyScalar(0.12 + 0.88 * day);
    this.lit.lerp(this.color, Math.max(weather.clouds * 0.8, front * 0.9));
    this.lit.multiplyScalar(1 - 0.22 * front);

    const span = REACH * 2;
    const near = NEAR - NEAR_RAIN * front;
    for (const cloud of this.clouds) {
      const x = MathUtils.euclideanModulo(cloud.x + this.driftX, span) - REACH;
      const y = MathUtils.euclideanModulo(cloud.y + this.driftY, span) - REACH;
      const flat = Math.hypot(x, y);
      const far = Math.hypot(flat, cloud.height);
      const size =
        cloudGrowth(cover, cloud.rank) *
        weather.shown *
        MathUtils.smoothstep(flat, near, near + NEAR_GROW) *
        (1 - MathUtils.smoothstep(flat, REACH * 0.8, REACH)) *
        cloud.size *
        (1 + 0.5 * front);
      this.place(cloud, x, y, far, (size * this.radius * 0.9) / far);
      // (the far ones in the horizon's haze)
      this.color
        .copy(this.lit)
        .lerp(sky.skyHorizon, 0.65 * MathUtils.smoothstep(flat, 1.5, REACH));
      this.color.toArray(
        cloud.mesh.instanceColor!.array as Float32Array,
        cloud.index * 3
      );
    }
    for (const mesh of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }

  /**
   * A cloud fixed on the dome, turned to its middle: nothing of the camera's look here
   * (flat on the view, they would turn with it)
   */
  private place(
    cloud: Cloud,
    x: number,
    y: number,
    far: number,
    scale: number
  ) {
    const array = cloud.mesh.instanceMatrix.array as Float32Array;
    const at = cloud.index * 16;
    const flat = Math.max(Math.hypot(x, y), 0.001);
    const dx = x / far;
    const dy = y / far;
    const dz = cloud.height / far;
    // (its right, level; its up, toward the zenith)
    const rx = y / flat;
    const ry = -x / flat;
    const wide = scale * cloud.flip;
    const distance = this.radius * 0.9;
    array[at] = rx * wide;
    array[at + 1] = ry * wide;
    array[at + 2] = 0;
    array[at + 4] = ry * dz * scale;
    array[at + 5] = -rx * dz * scale;
    array[at + 6] = (flat / far) * scale;
    array[at + 8] = -dx;
    array[at + 9] = -dy;
    array[at + 10] = -dz;
    array[at + 12] = dx * distance;
    array[at + 13] = dy * distance;
    array[at + 14] = dz * distance;
    array[at + 15] = 1;
  }

  dispose() {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.material.dispose();
  }
}
