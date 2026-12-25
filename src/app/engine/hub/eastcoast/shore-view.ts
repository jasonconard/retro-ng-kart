import {
  type BufferGeometry,
  Color,
  Group,
  type InstancedMesh,
  Mesh,
  type MeshBasicMaterial,
  Object3D,
  type Quaternion,
  type Scene,
} from "three";
import { haloDisc, mistDisc } from "../brumevase/brumevase-models";
import { HUB_LIGHT } from "../hub-light";
import { airMaterial, airMesh } from "../progression/draft-view";
import { tinyMaterial } from "../tiny/tiny-village-view";

/**
 * Un lieu de la côte est, dessiné : ses gros morceaux de près, ses petites choses de tout
 * près, sa silhouette dans la scène lointaine ; la nuit, un halo à chaque lumière, et les
 * repères jusqu'à l'horizon ; ses fumées et ses vapeurs. La matière des îlots et celle de
 * l'air, tout dans les scènes dès le chargement : rien à compiler en jeu, rien d'alloué par
 * image.
 */

export interface Glow {
  x: number;
  y: number;
  z: number;
  size: number;
  color: string;
  /** Comment elle vit : une flamme, un clignotant (un tour en s), la lave qui respire */
  beat: "feu" | "lave" | { every: number; from: number };
  /** Un repère : vu de loin, jamais plus petit que cette part de sa distance */
  beacon?: number;
}

export interface Plume {
  x: number;
  y: number;
  z: number;
  /** Ses bouffées, leur taille, la hauteur où elles se perdent, leur tour (s) */
  puffs: number;
  size: number;
  high: number;
  every: number;
  color: string;
  /** Son souffle du moment (0..1) : un geyser ; absent : toujours */
  breath?: () => number;
  /** Une colonne droite (geyser), pas une fumée que le vent couche */
  straight?: true;
}

export interface ShorePlace {
  name: string;
  x: number;
  y: number;
  /** Du milieu à ses bords ; ses petites choses se voient jusque-là (px) */
  span: number;
  detail: number;
  near: readonly BufferGeometry[];
  small: readonly BufferGeometry[];
  far: readonly BufferGeometry[];
  glows: readonly Glow[];
  plumes: readonly Plume[];
}

const DUSK = 0.05;
/** Le vent couche les fumées (px par px montés) */
const DRIFT = [0.34, 0.16] as const;

export class ShoreView {
  protected readonly solid: MeshBasicMaterial = tinyMaterial();
  protected readonly glow = airMaterial();
  protected readonly air = airMaterial();
  protected readonly near = new Group();
  protected readonly small = new Group();
  protected readonly far = new Group();
  private readonly geometries: BufferGeometry[] = [];
  private readonly halos: InstancedMesh;
  private readonly farHalos: InstancedMesh;
  private readonly mist: InstancedMesh;
  private readonly beacons: readonly Glow[];
  private readonly spot = new Object3D();
  protected time = 0;
  protected night = 0;

  constructor(
    private readonly scene: Scene,
    private readonly farScene: Scene,
    private readonly reach: number,
    protected readonly place: ShorePlace
  ) {
    const { name, x, y, glows, plumes } = place;
    for (const [group, end, list] of [
      [this.near, "", place.near],
      [this.small, "-detail", place.small],
      [this.far, "-loin", place.far],
    ] as const) {
      group.name = name + end;
      group.position.set(x, -y, 0);
      for (const model of list) {
        group.add(this.mesh(model));
      }
    }
    this.beacons = glows.filter((one) => one.beacon);
    this.halos = this.lights(glows, `${name}-halos`);
    this.farHalos = this.lights(this.beacons, `${name}-reperes`);
    this.mist = airMesh(
      mistDisc(),
      this.air,
      plumes.reduce((sum, one) => sum + one.puffs, 0),
      `${name}-fumees`
    );
    this.mist.renderOrder = 4;
    let k = 0;
    const tint = new Color();
    for (const { puffs, color } of plumes) {
      for (let n = 0; n < puffs; n++) {
        this.mist.setColorAt(k++, tint.set(color));
      }
    }
    scene.add(this.near, this.small, this.halos, this.mist);
    farScene.add(this.far, this.farHalos);
  }

  protected mesh(geometry: BufferGeometry, material = this.solid): Mesh {
    if (!this.geometries.includes(geometry)) {
      this.geometries.push(geometry);
    }
    return new Mesh(geometry, material);
  }

  private lights(glows: readonly Glow[], name: string): InstancedMesh {
    const mesh = airMesh(haloDisc(), this.glow, glows.length, name);
    for (const [k, { color }] of glows.entries()) {
      mesh.setColorAt(k, new Color(color));
    }
    mesh.renderOrder = 5;
    return mesh;
  }

  /** Une image : la caméra (sa place sur la carte, son orientation : l'air lui fait face) */
  render(
    dt: number,
    cameraX: number,
    cameraY: number,
    facing: Quaternion | null = null
  ) {
    this.time += dt;
    const { x, y, span, detail, glows } = this.place;
    const away = Math.hypot(cameraX - x, cameraY - y);
    const close = away < Math.max(this.reach - span, span + 200);
    this.near.visible = close;
    this.far.visible = !close;
    this.small.visible = close && away < detail;
    this.night = Math.min(1, Math.max(0, HUB_LIGHT.uNight.value));
    const lit = this.night > DUSK;
    this.halos.visible = close && lit;
    this.farHalos.visible = !close && lit;
    this.glow.opacity = Math.min(1, this.night * 1.15);
    this.mist.visible = this.small.visible;
    if (facing) {
      this.spot.quaternion.copy(facing);
    } else {
      this.spot.quaternion.identity();
    }
    if (this.halos.visible) {
      this.shine(this.halos, glows, cameraX, cameraY);
    } else if (this.farHalos.visible) {
      this.shine(this.farHalos, this.beacons, cameraX, cameraY);
    }
    if (this.mist.visible) {
      this.smoke();
    }
    this.live?.(dt, close);
  }

  /** Ce que le lieu anime lui-même */
  protected live?(dt: number, close: boolean): void;

  /** Une lumière qu'on n'allume plus (un colis ouvert) */
  protected dark?(k: number): boolean;

  private shine(
    mesh: InstancedMesh,
    glows: readonly Glow[],
    cameraX: number,
    cameraY: number
  ) {
    const { spot, time } = this;
    for (const [k, one] of glows.entries()) {
      const { x, y, z, size, beat, beacon } = one;
      let breath = 1;
      if (beat === "feu") {
        breath +=
          0.07 * Math.sin(time * 3.1 + k * 1.7) +
          0.04 * Math.sin(time * 7.3 + k);
      } else if (beat === "lave") {
        breath += 0.16 * Math.sin(time * 0.7 + k * 0.9);
      } else {
        const t = (time + beat.from) % beat.every;
        breath = t < 0.32 ? 1.25 - t : 0.16;
      }
      if (this.dark?.(k)) {
        breath = 0;
      }
      const least = beacon ? Math.hypot(x - cameraX, y - cameraY) * beacon : 0;
      spot.position.set(x, -y, z);
      spot.scale.setScalar(Math.max(size, least) * breath);
      spot.updateMatrix();
      mesh.setMatrixAt(k, spot.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** Chaque bouffée monte, grossit, puis s'efface */
  private smoke() {
    const { spot, time, mist } = this;
    let k = 0;
    for (const one of this.place.plumes) {
      const breath = one.breath ? one.breath() : 1;
      for (let n = 0; n < one.puffs; n++) {
        const share = n / one.puffs;
        const t = (time / one.every + share) % 1;
        const up = one.straight ? t * one.high * breath : t * one.high;
        const lean = one.straight ? 0.05 : 1;
        const sway = Math.sin(time * 0.8 + n * 2.1) * one.size * 0.2;
        spot.position.set(
          one.x + up * DRIFT[0] * lean + sway * lean,
          -one.y + up * DRIFT[1] * lean,
          one.z + up
        );
        const grown = one.straight
          ? 0.6 + 0.7 * t
          : (0.35 + 0.9 * t) * Math.min(1, t * 6, (1 - t) * 3);
        spot.scale.setScalar(one.size * grown * Math.min(1, breath * 1.5));
        spot.updateMatrix();
        mist.setMatrixAt(k++, spot.matrix);
      }
    }
    mist.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const group of [this.near, this.small]) {
      this.scene.remove(group);
    }
    this.farScene.remove(this.far);
    for (const mesh of [this.halos, this.farHalos, this.mist]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.dispose();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    for (const material of [this.solid, this.glow, this.air]) {
      material.dispose();
    }
  }
}
