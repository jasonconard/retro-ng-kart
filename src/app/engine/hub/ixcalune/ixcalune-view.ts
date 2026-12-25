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
import { WARM_HALO, haloDisc } from "../brumevase/brumevase-models";
import { HUB_LIGHT } from "../hub-light";
import { chestBox, chestLid } from "../islets/islet-models";
import { airMaterial, airMesh } from "../progression/draft-view";
import { tinyMaterial } from "../tiny/tiny-village-view";
import {
  DISC,
  DISC_CHEST,
  type Glow,
  IXCALUNE,
  ixcaluneGlows,
} from "./ixcalune-layout";
import {
  discModel,
  farDiscModel,
  farRuinsModel,
  ledgesModel,
  pyramidModel,
  ruinsModel,
} from "./ixcalune-models";

/**
 * Ixcalune, dessinée : la pyramide, le disque et les ruines de près, ou leur silhouette
 * dans la scène lointaine ; la nuit, un halo autour de chaque feu et de chaque jade, les
 * feux du sommet et les yeux du temple jusqu'au bout de la jungle. La matière des îlots et
 * celle de l'air, tout dans les scènes dès le chargement : rien à compiler en jeu, rien
 * d'alloué par image.
 */

/** Les halos s'allument à partir de là (la nuit, 0..1) */
const DUSK = 0.05;
const CHEST_SCALE = 0.75;
const JADE_HALO = new Color("#4df0d0");

interface Shown {
  x: number;
  y: number;
  reach: number;
  near: Group;
  far: Mesh;
}

export class IxcaluneView {
  private readonly stone: MeshBasicMaterial = tinyMaterial();
  private readonly glow = airMaterial();
  private readonly shown: Shown[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly lights = ixcaluneGlows();
  private readonly beacons = this.lights.filter((one) => one.beacon);
  private readonly halos: InstancedMesh;
  private readonly farHalos: InstancedMesh;
  private readonly lid: Mesh;
  private readonly spot = new Object3D();
  private time = 0;

  constructor(
    private readonly scene: Scene,
    private readonly farScene: Scene,
    private readonly reach: number,
    private readonly found: () => boolean
  ) {
    const { x, y, z } = IXCALUNE;
    this.put(
      "pyramide",
      [x, y, z],
      330,
      [pyramidModel(), ledgesModel()],
      pyramidModel(true)
    );
    this.put("ruines", [x, y, z], 640, [ruinsModel()], farRuinsModel());
    this.lid = new Mesh(this.keep(chestLid()), this.stone);
    this.put(
      "disque",
      [DISC.x, DISC.y, DISC.ground],
      90,
      [discModel()],
      farDiscModel()
    ).add(this.chest());
    this.halos = this.air(this.lights, "ixcalune-halos");
    this.farHalos = this.air(this.beacons, "ixcalune-feux");
    scene.add(this.halos);
    farScene.add(this.farHalos);
  }

  private air(lights: readonly Glow[], name: string): InstancedMesh {
    const mesh = airMesh(haloDisc(), this.glow, lights.length, name);
    for (const [k, { jade }] of lights.entries()) {
      mesh.setColorAt(k, jade ? JADE_HALO : WARM_HALO);
    }
    mesh.renderOrder = 5;
    return mesh;
  }

  private chest(): Group {
    const { x, y, z, way } = DISC_CHEST;
    const chest = new Group();
    chest.position.set(x - DISC.x, DISC.y - y, z - DISC.ground);
    chest.rotation.z = ((way - 90) * Math.PI) / 180;
    chest.scale.setScalar(CHEST_SCALE);
    this.lid.position.set(6.5, 0, 8);
    chest.add(new Mesh(this.keep(chestBox()), this.stone), this.lid);
    return chest;
  }

  private put(
    name: string,
    [x, y, z]: readonly [number, number, number],
    reach: number,
    models: readonly BufferGeometry[],
    away: BufferGeometry
  ): Group {
    const near = new Group();
    for (const model of models) {
      near.add(new Mesh(this.keep(model), this.stone));
    }
    const far = new Mesh(this.keep(away), this.stone);
    for (const one of [near, far]) {
      one.name = `ixcalune-${name}`;
      one.position.set(x, -y, z);
    }
    this.scene.add(near);
    this.farScene.add(far);
    this.shown.push({ x, y, reach, near, far });
    return near;
  }

  /** Une image : la caméra (sa place sur la carte, son orientation : les halos lui font face) */
  render(
    dt: number,
    cameraX: number,
    cameraY: number,
    facing: Quaternion | null = null
  ) {
    this.time += dt;
    for (const { x, y, reach, near, far } of this.shown) {
      near.visible = Math.hypot(cameraX - x, cameraY - y) < this.reach - reach;
      far.visible = !near.visible;
    }
    const open = this.found() ? 1.9 : 0;
    this.lid.rotation.y +=
      (open - this.lid.rotation.y) * (1 - Math.exp(-dt * 5));
    const night = Math.min(1, Math.max(0, HUB_LIGHT.uNight.value));
    const close = this.shown[0].near.visible;
    this.halos.visible = close && night > DUSK;
    this.farHalos.visible = !close && night > DUSK;
    this.glow.opacity = Math.min(1, night * 1.15);
    if (this.halos.visible) {
      this.shine(this.halos, this.lights, facing, false);
    } else if (this.farHalos.visible) {
      this.shine(this.farHalos, this.beacons, facing, true);
    }
  }

  /** Chaque halo : un souffle de flamme, ou le jade qui respire lentement */
  private shine(
    mesh: InstancedMesh,
    lights: readonly Glow[],
    facing: Quaternion | null,
    away: boolean
  ) {
    const { spot, time } = this;
    if (facing) {
      spot.quaternion.copy(facing);
    } else {
      spot.quaternion.identity();
    }
    for (const [k, { x, y, z, size, jade, beacon }] of lights.entries()) {
      const breath = jade
        ? 1 + 0.12 * Math.sin(time * 0.9 + k * 0.6)
        : 1 +
          0.06 * Math.sin(time * 3.1 + k * 1.7) +
          0.03 * Math.sin(time * 7.3 + k);
      spot.position.set(x, -y, z);
      spot.scale.setScalar(size * breath * (away ? (beacon ?? 1) : 1));
      spot.updateMatrix();
      mesh.setMatrixAt(k, spot.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  private keep(geometry: BufferGeometry): BufferGeometry {
    this.geometries.push(geometry);
    return geometry;
  }

  dispose() {
    for (const { near, far } of this.shown) {
      near.removeFromParent();
      far.removeFromParent();
    }
    for (const mesh of [this.halos, this.farHalos]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.dispose();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.glow.dispose();
    this.stone.dispose();
  }
}
