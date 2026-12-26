import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  CircleGeometry,
  DoubleSide,
  Color,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Points,
  PointsMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import { CloudWeather, HubClouds } from "./hub-clouds";
import { SkyState } from "./time-of-day";

/**
 * The hub's sky, following the camera: a dome from the horizon's color to the top's
 * (warm around the sun at the twilights), the sun and its halo, the moon, the stars, the
 * clouds (hub-clouds.ts).
 */

const STAR_COUNT = 700;
/** The sun's and the moon's size (fraction of the dome's radius) */
const SUN_SIZE = 0.035;
const HALO_SIZE = 0.11;
const MOON_SIZE = 0.028;
const MOON = new Color(0.86, 0.89, 0.96);
const BLOOD_MOON = new Color(0.9, 0.18, 0.12);
/** The aurora: curtains in the north, their columns, their colors (bottom, top) */
const AURORA_CURTAINS = 3;
const AURORA_COLUMNS = 48;
const AURORA_LOW = new Color(0.25, 1, 0.55);
const AURORA_HIGH = new Color(0.55, 0.25, 0.9);
const AURORA_RED_LOW = new Color(1, 0.25, 0.2);
const AURORA_RED_HIGH = new Color(0.9, 0.2, 0.55);

/** The weather's touches on the sky */
export interface SkyWeather {
  /** 0..1 aurora (already scaled by the night), 0..1 red */
  aurora: number;
  auroraRed: number;
  /**
   * 0..1: the aurora drawn high and wide, its ribbons across the sky (in the tundra,
   * hub-weather.ts auroraOverhead); 0: its curtains low in the north. Its same strips
   * moved (no other mesh, no other pipeline)
   */
  auroraHigh?: number;
  /** 0..1 the moon turned red */
  bloodMoon: number;
  clouds?: CloudWeather;
}

export class HubSky {
  readonly group = new Object3D();
  private readonly dome: Mesh;
  private readonly directions: Vector3[] = [];
  private readonly colors: Float32BufferAttribute;
  private readonly sun: Mesh;
  private readonly halo: Mesh;
  private readonly moon: Mesh;
  private readonly stars: Points;
  private readonly color = new Color();
  private readonly glow = new Color();
  private readonly aurora: Mesh;
  private readonly auroraPositions: Float32BufferAttribute;
  private readonly auroraColors: Float32BufferAttribute;
  private readonly clouds: HubClouds;
  private time = 0;

  constructor(private readonly radius: number) {
    this.clouds = new HubClouds(radius);
    const geometry = new SphereGeometry(radius, 32, 16);
    const positions = geometry.getAttribute("position");
    for (let k = 0; k < positions.count; k++) {
      // (the sphere's pole is its y: turned so it is the world's z)
      this.directions.push(
        new Vector3(
          positions.getX(k),
          -positions.getZ(k),
          positions.getY(k)
        ).normalize()
      );
    }
    this.colors = new Float32BufferAttribute(
      new Float32Array(positions.count * 3),
      3
    );
    geometry.setAttribute("color", this.colors);
    this.dome = new Mesh(
      geometry,
      new MeshBasicMaterial({
        vertexColors: true,
        side: BackSide,
        fog: false,
        depthWrite: false,
      })
    );
    this.dome.rotation.x = Math.PI / 2;
    this.dome.renderOrder = -4;

    const disc = (
      size: number,
      color: Color,
      opacity: number,
      order: number,
      soft = false
    ) => {
      const geometry = new CircleGeometry(radius * size, 24);
      if (soft) {
        // (a halo: opaque at the center, fading to the rim)
        const count = geometry.getAttribute("position").count;
        const rgba = new Float32Array(count * 4).fill(1);
        for (let k = 1; k < count; k++) {
          rgba[k * 4 + 3] = 0;
        }
        geometry.setAttribute("color", new Float32BufferAttribute(rgba, 4));
      }
      const mesh = new Mesh(
        geometry,
        new MeshBasicMaterial({
          color,
          vertexColors: soft,
          fog: false,
          depthWrite: false,
          transparent: true,
          opacity,
        })
      );
      mesh.renderOrder = order;
      return mesh;
    };
    this.halo = disc(HALO_SIZE * 1.6, new Color(1, 0.9, 0.7), 0.5, -2, true);
    this.sun = disc(SUN_SIZE, new Color(1, 1, 1), 1, -1);
    this.moon = disc(MOON_SIZE, MOON, 1, -1);

    const starPositions: number[] = [];
    let seed = 7;
    const random = () => {
      seed = (seed * 16_807) % 2_147_483_647;
      return seed / 2_147_483_647;
    };
    for (let k = 0; k < STAR_COUNT; k++) {
      const z = 0.04 + random() * 0.96;
      const a = random() * Math.PI * 2;
      const r = Math.sqrt(1 - z * z);
      starPositions.push(
        Math.cos(a) * r * radius * 0.96,
        Math.sin(a) * r * radius * 0.96,
        z * radius * 0.96
      );
    }
    const starGeometry = new BufferGeometry();
    starGeometry.setAttribute(
      "position",
      new Float32BufferAttribute(starPositions, 3)
    );
    this.stars = new Points(
      starGeometry,
      new PointsMaterial({
        color: 0xff_ff_ff,
        size: 2,
        sizeAttenuation: false,
        fog: false,
        depthWrite: false,
        transparent: true,
        opacity: 0,
      })
    );
    this.stars.renderOrder = -3;
    // The aurora: vertical strips (bottom and top vertex per column), additive
    const columns = AURORA_CURTAINS * AURORA_COLUMNS;
    const auroraGeometry = new BufferGeometry();
    this.auroraPositions = new Float32BufferAttribute(
      new Float32Array(columns * 2 * 3),
      3
    );
    this.auroraColors = new Float32BufferAttribute(
      new Float32Array(columns * 2 * 3),
      3
    );
    auroraGeometry.setAttribute("position", this.auroraPositions);
    auroraGeometry.setAttribute("color", this.auroraColors);
    const indices: number[] = [];
    for (let c = 0; c < AURORA_CURTAINS; c++) {
      for (let k = 0; k < AURORA_COLUMNS - 1; k++) {
        const a = (c * AURORA_COLUMNS + k) * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    auroraGeometry.setIndex(indices);
    this.aurora = new Mesh(
      auroraGeometry,
      new MeshBasicMaterial({
        vertexColors: true,
        side: DoubleSide,
        forceSinglePass: true,
        fog: false,
        depthWrite: false,
        transparent: true,
        blending: AdditiveBlending,
      })
    );
    this.aurora.renderOrder = -3;
    this.aurora.frustumCulled = false;
    this.aurora.visible = false;
    this.group.add(
      this.dome,
      this.stars,
      this.aurora,
      this.halo,
      this.sun,
      this.moon,
      this.clouds.group
    );
  }

  /** The aurora's curtains, waving (level 0..1) */
  private updateAurora(level: number, red: number, lift = 0) {
    this.aurora.visible = level > 0.01;
    if (!this.aurora.visible) {
      return;
    }
    const t = this.time;
    const radius = this.radius * 0.9;
    const positions = this.auroraPositions.array as Float32Array;
    const colors = this.auroraColors.array as Float32Array;
    const low = this.color.copy(AURORA_LOW).lerp(AURORA_RED_LOW, red);
    const high = this.glow.copy(AURORA_HIGH).lerp(AURORA_RED_HIGH, red);
    for (let c = 0; c < AURORA_CURTAINS; c++) {
      for (let k = 0; k < AURORA_COLUMNS; k++) {
        const u = k / (AURORA_COLUMNS - 1);
        // (across the northern sky, waving)
        // (lifted: wider, each ribbon higher up the sky, the last one nearly overhead)
        const azimuth =
          (u - 0.5) * 2.2 * (1 + lift * (0.5 + c * 0.25)) +
          (c - 1) * 0.35 * (1 + lift * 2) +
          Math.sin(u * 7 + t * 0.35 + c * 2) * 0.12 * (1 + lift);
        const bottom =
          0.12 +
          c * 0.05 +
          lift * (0.16 + c * 0.24) +
          Math.sin(u * 11 + t * 0.6 + c) * 0.03 * (1 + lift * 2);
        const top =
          bottom +
          0.22 +
          lift * 0.08 +
          Math.sin(u * 5 - t * 0.4 + c * 3) * 0.08;
        const ripple =
          (0.55 + 0.45 * Math.sin(u * 17 - t * 1.3 + c * 5)) *
          Math.sin(Math.PI * u) *
          level;
        const index = (c * AURORA_COLUMNS + k) * 6;
        const x = Math.sin(azimuth);
        const y = Math.cos(azimuth);
        const place = (offset: number, elevation: number) => {
          const flat = Math.cos(elevation);
          positions[index + offset] = x * flat * radius;
          positions[index + offset + 1] = y * flat * radius;
          positions[index + offset + 2] = Math.sin(elevation) * radius;
        };
        place(0, bottom);
        place(3, top);
        colors[index] = low.r * ripple;
        colors[index + 1] = low.g * ripple;
        colors[index + 2] = low.b * ripple;
        colors[index + 3] = high.r * ripple * 0.15;
        colors[index + 4] = high.g * ripple * 0.15;
        colors[index + 5] = high.b * ripple * 0.15;
      }
    }
    this.auroraPositions.needsUpdate = true;
    this.auroraColors.needsUpdate = true;
  }

  /** The sky of the hour around the camera */
  update(sky: SkyState, camera: Vector3, dt = 0, weather?: SkyWeather) {
    this.time += dt;
    this.group.position.copy(camera);
    this.group.updateMatrixWorld();
    // The dome: horizon to top, warmer toward the sun when it is low
    const lowSun = 1 - Math.min(1, Math.max(0, sky.sunDir.z / 0.35));
    this.glow.copy(sky.sunDisc).multiplyScalar(0.55 * lowSun * sky.sunVisible);
    const array = this.colors.array as Float32Array;
    for (let k = 0; k < this.directions.length; k++) {
      const d = this.directions[k];
      const up = Math.max(0, d.z);
      this.color.copy(sky.skyHorizon).lerp(sky.skyTop, Math.pow(up, 0.55));
      const toward = Math.max(0, d.dot(sky.sunDir));
      const warm = Math.pow(toward, 6) * (1 - up * 0.7);
      array[k * 3] = this.color.r + this.glow.r * warm;
      array[k * 3 + 1] = this.color.g + this.glow.g * warm;
      array[k * 3 + 2] = this.color.b + this.glow.b * warm;
    }
    this.colors.needsUpdate = true;

    this.place(this.sun, sky.sunDir, camera, sky.sunVisible);
    this.place(this.halo, sky.sunDir, camera, sky.sunVisible * 0.55);
    (this.sun.material as MeshBasicMaterial).color.copy(sky.sunDisc);
    (this.halo.material as MeshBasicMaterial).color.copy(sky.sunDisc);
    this.place(this.moon, sky.moonDir, camera, sky.moonVisible);
    (this.moon.material as MeshBasicMaterial).color
      .copy(MOON)
      .lerp(BLOOD_MOON, weather?.bloodMoon ?? 0);
    this.updateAurora(
      weather?.aurora ?? 0,
      weather?.auroraRed ?? 0,
      weather?.auroraHigh ?? 0
    );
    const stars = this.stars.material as PointsMaterial;
    stars.opacity = sky.stars;
    this.stars.visible = sky.stars > 0.01;
    if (weather?.clouds) {
      this.clouds.update(dt, sky, weather.clouds);
    }
  }

  /** A disc on the dome in this direction, facing the camera */
  private place(
    mesh: Mesh,
    direction: Vector3,
    camera: Vector3,
    opacity: number
  ) {
    mesh.visible = opacity > 0.01;
    if (!mesh.visible) {
      return;
    }
    mesh.position.copy(direction).multiplyScalar(this.radius * 0.93);
    mesh.lookAt(camera);
    (mesh.material as MeshBasicMaterial).opacity = opacity;
  }

  dispose() {
    this.clouds.dispose();
    for (const child of [
      this.dome,
      this.sun,
      this.halo,
      this.moon,
      this.aurora,
    ]) {
      child.geometry.dispose();
      (child.material as MeshBasicMaterial).dispose();
    }
    this.stars.geometry.dispose();
    (this.stars.material as PointsMaterial).dispose();
  }
}
