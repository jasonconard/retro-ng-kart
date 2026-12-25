import {
  type BufferGeometry,
  Color,
  type InstancedMesh,
  Mesh,
  type MeshBasicMaterial,
  Object3D,
  type Quaternion,
  type Scene,
} from "three";
import { WARM_HALO, haloDisc } from "../brumevase/brumevase-models";
import { HUB_LIGHT } from "../hub-light";
import { villagerModel } from "../hub-props";
import { lowPoly } from "../progression/climb-models";
import { airMaterial, airMesh } from "../progression/draft-view";
import { tinyMaterial } from "../tiny/tiny-village-view";
import type { Bells } from "./bells";
import { STROLLERS, strollerAt } from "./torii-folk";
import {
  BELLS,
  GREAT,
  type Lamp,
  PAGODA,
  TORII_HOME,
  toriiBeacons,
  toriiLamps,
} from "./torii-layout";
import {
  STRETCHES,
  bellModel,
  greatModel,
  hookUp,
  keepersModel,
  pagodaModel,
  shoreModel,
  stretchModel,
} from "./torii-models";

/**
 * L'Allée des Mille Toriis, dessinée : chaque tronçon de près, ou sa silhouette dans la
 * scène lointaine ; la nuit, un halo autour de chaque lanterne, et ceux de la pagode et du
 * torii géant qu'on voit de très loin. La matière des îlots et celle de l'air, tout dans
 * les scènes dès le chargement : rien à compiler en jeu, rien d'alloué par image.
 */

/** Les promeneurs, les cloches, les petits halos : d'aussi près (px) */
const FOLK_SEEN = 900;
const HALOS_SEEN = 1900;
/** Les halos s'allument à partir de là (la nuit, 0..1) */
const DUSK = 0.05;
/** De loin, les grands feux sont plus larges : ils restent lisibles */
const FAR_GLOW = 1.8;
const RED_HALO = new Color("#ff7a4a");
const GOLD_HALO = new Color("#ffe08a");

interface Shown {
  x: number;
  y: number;
  reach: number;
  near: Mesh;
  far: Mesh;
}

export class ToriiView {
  private readonly material: MeshBasicMaterial = tinyMaterial();
  private readonly glow = airMaterial();
  /** Les cloches qui ont sonné : de jour aussi */
  private readonly spark = airMaterial();
  private readonly geometries: BufferGeometry[] = [];
  private readonly shown: Shown[] = [];
  private readonly lamps = toriiLamps();
  private readonly beacons = toriiBeacons();
  private readonly halos: InstancedMesh;
  private readonly fires: InstancedMesh;
  private readonly farFires: InstancedMesh;
  private readonly sparks: InstancedMesh;
  private readonly bellMeshes: Mesh[];
  private readonly keepers: Mesh;
  private readonly strollers: Mesh[];
  private readonly spot = new Object3D();
  private time = 0;

  constructor(
    private readonly scene: Scene,
    private readonly farScene: Scene,
    private readonly reach: number,
    private readonly bells: Bells
  ) {
    STRETCHES.forEach((one, k) =>
      this.put(`allee-${k}`, one, one.reach, (far) => stretchModel(one, far))
    );
    this.put("geant", GREAT, 110, greatModel);
    this.put("pagode", PAGODA, 60, pagodaModel);
    this.put("baie", { x: 7400, y: 1870 }, 620, (far) => shoreModel(true, far));
    this.put("plage", { x: 8800, y: 1400 }, 1080, (far) =>
      shoreModel(false, far)
    );
    this.bellMeshes = BELLS.map((bell) => {
      const mesh = this.mesh(bellModel(bell), "toriis-cloche");
      mesh.position.set(bell.x, -bell.y, bell.z + hookUp(bell));
      mesh.rotation.order = "ZXY";
      mesh.rotation.z = bell.way;
      scene.add(mesh);
      return mesh;
    });
    this.keepers = this.mesh(keepersModel(), "toriis-gardiens");
    this.keepers.position.set(TORII_HOME.x, -TORII_HOME.y, 0);
    this.strollers = STROLLERS.map(({ look, size }) =>
      this.mesh(
        lowPoly((b) => {
          villagerModel(b, look);
          b.resize(0, size);
        }),
        "toriis-promeneur"
      )
    );
    scene.add(this.keepers, ...this.strollers);

    const disc = this.keep(haloDisc());
    const lit = (lamps: readonly Lamp[], name: string) => {
      const mesh = airMesh(disc, this.glow, lamps.length, name);
      lamps.forEach(({ red }, k) =>
        mesh.setColorAt(k, red ? RED_HALO : WARM_HALO)
      );
      mesh.renderOrder = 5;
      return mesh;
    };
    this.halos = lit(this.lamps, "toriis-halos");
    this.fires = lit(this.beacons, "toriis-feux");
    this.farFires = lit(this.beacons, "toriis-feux-loin");
    this.sparks = airMesh(disc, this.spark, BELLS.length + 1, "toriis-eclats");
    for (let k = 0; k <= BELLS.length; k++) {
      this.sparks.setColorAt(k, GOLD_HALO);
    }
    this.sparks.renderOrder = 6;
    scene.add(this.halos, this.fires, this.sparks);
    farScene.add(this.farFires);
  }

  private keep(geometry: BufferGeometry): BufferGeometry {
    this.geometries.push(geometry);
    return geometry;
  }

  private mesh(geometry: BufferGeometry, name: string): Mesh {
    const mesh = new Mesh(this.keep(geometry), this.material);
    mesh.name = name;
    return mesh;
  }

  /** Tous ses modèles ont la même origine ; (x, y) : d'où compter la distance */
  private put(
    name: string,
    { x, y }: { x: number; y: number },
    reach: number,
    model: (far: boolean) => BufferGeometry
  ) {
    const near = this.mesh(model(false), `toriis-${name}`);
    const far = this.mesh(model(true), `toriis-${name}-loin`);
    for (const one of [near, far]) {
      one.position.set(TORII_HOME.x, -TORII_HOME.y, 0);
    }
    this.scene.add(near);
    this.farScene.add(far);
    this.shown.push({ x, y, reach, near, far });
  }

  /** Une image : la caméra (sa place sur la carte, son orientation : les halos lui font face) */
  render(
    dt: number,
    cameraX: number,
    cameraY: number,
    facing: Quaternion | null = null
  ) {
    this.time += dt;
    let away = Infinity;
    for (const { x, y, reach, near, far } of this.shown) {
      const d = Math.hypot(cameraX - x, cameraY - y);
      near.visible = d < this.reach - reach;
      far.visible = !near.visible;
      away = Math.min(away, d - reach);
    }
    const folk = away < Math.min(FOLK_SEEN, this.reach);
    this.keepers.visible = folk;
    this.strollers.forEach((mesh, k) => {
      mesh.visible = folk;
      if (folk) {
        const { x, y, z, way } = strollerAt(STROLLERS[k], this.time);
        const step = this.time * STROLLERS[k].speed * 0.9;
        mesh.position.set(x, -y, z + Math.abs(Math.sin(step)) * 0.35);
        mesh.rotation.z = way;
      }
    });
    this.bellMeshes.forEach((mesh, k) => {
      mesh.visible = folk;
      mesh.rotation.x = this.bells.swing(k) / (k === 5 ? 2 : 1);
    });
    const { spot } = this;
    if (facing) {
      spot.quaternion.copy(facing);
    } else {
      spot.quaternion.identity();
    }
    this.shine(away);
    this.sparkle(folk);
  }

  private shine(away: number) {
    const night = Math.min(1, Math.max(0, HUB_LIGHT.uNight.value));
    this.glow.opacity = Math.min(1, night * 1.15);
    const lit = night > DUSK;
    this.halos.visible = lit && away < Math.min(HALOS_SEEN, this.reach);
    this.fires.visible = lit && away < this.reach;
    this.farFires.visible = lit && !this.fires.visible;
    if (this.halos.visible) {
      this.light(this.halos, this.lamps, 1);
    }
    if (this.fires.visible) {
      this.light(this.fires, this.beacons, 1);
    }
    if (this.farFires.visible) {
      this.light(this.farFires, this.beacons, FAR_GLOW);
    }
  }

  /** Un souffle de flamme à chaque lanterne ; au carillon, les grands feux gonflent */
  private light(mesh: InstancedMesh, lamps: readonly Lamp[], wide: number) {
    const { spot, time } = this;
    const more =
      lamps === this.beacons && this.bells.chime > 0
        ? 1.35 + 0.2 * Math.sin(time * 4)
        : 1;
    for (const [k, { x, y, z, size }] of lamps.entries()) {
      spot.position.set(x, -y, z);
      spot.scale.setScalar(
        size *
          wide *
          more *
          (1 +
            0.06 * Math.sin(time * 3.1 + k * 1.7) +
            0.03 * Math.sin(time * 7.3 + k))
      );
      spot.updateMatrix();
      mesh.setMatrixAt(k, spot.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** L'or des cloches qui ont sonné ; au carillon, le torii géant aussi */
  private sparkle(near: boolean) {
    const { spot, bells, time } = this;
    this.sparks.visible = near && (bells.count > 0 || bells.chime > 0);
    if (!this.sparks.visible) {
      return;
    }
    this.spark.opacity = 0.75;
    for (let k = 0; k <= BELLS.length; k++) {
      const bell = BELLS[Math.min(k, BELLS.length - 1)];
      let size = 0;
      if (k === BELLS.length) {
        size = bells.chime > 0 ? 120 + 12 * Math.sin(time * 3) : 0;
        spot.position.set(GREAT.x, -GREAT.y, 80);
      } else {
        const flash = Math.exp(-bells.since[k] * 1.6);
        size = bells.lit[k]
          ? bell.size * (9 + 14 * flash + Math.sin(time * 2 + k))
          : 0;
        spot.position.set(
          bell.x,
          -bell.y,
          bell.z + hookUp(bell) - 5 * bell.size
        );
      }
      spot.scale.setScalar(Math.max(0.001, size));
      spot.updateMatrix();
      this.sparks.setMatrixAt(k, spot.matrix);
    }
    this.sparks.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const { near, far } of this.shown) {
      near.removeFromParent();
      far.removeFromParent();
    }
    for (const mesh of [this.keepers, ...this.strollers, ...this.bellMeshes]) {
      mesh.removeFromParent();
    }
    for (const mesh of [this.halos, this.fires, this.farFires, this.sparks]) {
      mesh.removeFromParent();
      mesh.dispose();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.glow.dispose();
    this.spark.dispose();
    this.material.dispose();
  }
}
