import {
  BackSide,
  BufferGeometry,
  CircleGeometry,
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
import { SkyState } from "./time-of-day";

/**
 * The hub's sky, following the camera: a dome from the horizon's color to the top's
 * (warm around the sun at the twilights), the sun and its halo, the moon, the stars.
 */

const STAR_COUNT = 700;
/** The sun's and the moon's size (fraction of the dome's radius) */
const SUN_SIZE = 0.035;
const HALO_SIZE = 0.11;
const MOON_SIZE = 0.028;
const MOON = new Color(0.86, 0.89, 0.96);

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

  constructor(private readonly radius: number) {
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
    this.group.add(this.dome, this.stars, this.halo, this.sun, this.moon);
  }

  /** The sky of the hour around the camera */
  update(sky: SkyState, camera: Vector3) {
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
    const stars = this.stars.material as PointsMaterial;
    stars.opacity = sky.stars;
    this.stars.visible = sky.stars > 0.01;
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
    for (const child of [this.dome, this.sun, this.halo, this.moon]) {
      child.geometry.dispose();
      (child.material as MeshBasicMaterial).dispose();
    }
    this.stars.geometry.dispose();
    (this.stars.material as PointsMaterial).dispose();
  }
}
