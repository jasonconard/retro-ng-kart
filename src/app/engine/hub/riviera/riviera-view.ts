import {
  type BufferGeometry,
  Group,
  InstancedMesh,
  Mesh,
  type MeshBasicMaterial,
  Object3D,
  type Quaternion,
  type Scene,
} from "three";
import { DynamicDrawUsage } from "three";
import { haloDisc } from "../brumevase/brumevase-models";
import { HUB_LIGHT } from "../hub-light";
import { airMaterial, airMesh } from "../progression/draft-view";
import { tinyMaterial } from "../tiny/tiny-village-view";
import { boatModel, farBoats, yachtModel } from "./riviera-boats";
import { beamModel, wakeModel } from "./riviera-air";
import { galleryAt, galleryModel } from "./riviera-gallery";
import {
  type BoatKind,
  LIGHT,
  type Facing,
  LAMP_TALL,
  MOORED,
  PALACE,
  PAVE,
  SEA,
  type Spot,
  YACHT,
  YACHT_LAP,
  yachtAt,
} from "./riviera-layout";
import { palaceModel } from "./riviera-palace";
import type { RivieraPlan } from "./riviera-plan";
import { CELLS, LANTERN_Z, cellMiddle, cellModel } from "./riviera-quay";
import { crowdModel, standsMiddle, standsModel } from "./riviera-race";

/**
 * Le Grand Prix Riviera, dessiné : chaque morceau de près, ou sa silhouette dans la scène
 * lointaine. Une seule matière (celle des îlots) et l'air des halos ; tout est dans les
 * scènes dès le chargement, rien à compiler ni à allouer en jeu.
 */

/** Le milieu du port, son rayon */
const PORT: Spot = [2915, 11_200];
const PORT_REACH = 230;
/** Le public s'agite d'aussi près (px) */
const CROWD_SEEN = 520;
/** Les halos et le faisceau s'allument à partir de là (la nuit, 0..1) */
const DUSK = 0.05;
/** Un tour du phare (s), son faisceau (px) */
const SWEEP = 11;

interface Shown {
  x: number;
  y: number;
  reach: number;
  near: Group;
  far: Mesh;
}

export class RivieraView {
  private readonly material: MeshBasicMaterial;
  private readonly glow = airMaterial();
  private readonly foam = airMaterial();
  private readonly geometries: BufferGeometry[] = [];
  private readonly instanced: InstancedMesh[] = [];
  private readonly shown: Shown[] = [];
  private readonly port: Shown;
  private readonly fleet: { mesh: InstancedMesh; berths: readonly Facing[] }[];
  private readonly yachts: { near: Mesh; far: Mesh }[];
  private readonly stands: Shown;
  private readonly crowd: readonly Mesh[];
  private readonly halos: InstancedMesh;
  private readonly lamps: readonly Spot[];
  private readonly beam: Mesh;
  private readonly spot = new Object3D();
  private readonly at: Facing = { x: 0, y: 0, way: 0 };
  private time = 0;

  constructor(
    private readonly scene: Scene,
    private readonly farScene: Scene,
    private readonly reach: number,
    plan: RivieraPlan
  ) {
    this.material = tinyMaterial();
    for (const cell of CELLS) {
      this.put(cell.id, cellMiddle(cell), 300, (far) =>
        cellModel(plan, cell, far)
      );
    }
    this.put("palace", [PALACE.x, PALACE.y], 120, palaceModel);
    this.put("galerie", galleryAt(plan), 170, (far) => galleryModel(plan, far));
    this.stands = this.put("tribunes", standsMiddle(), 210, standsModel);
    this.crowd = ([0, 1] as const).map((part) =>
      this.mesh(crowdModel(part), "public")
    );
    this.stands.near.add(...this.crowd);

    // Les bateaux amarrés : un maillage par sorte ; de loin, un seul pour tous
    const near = new Group();
    near.name = "riviera-port";
    const kinds = [...new Set(MOORED.map((one) => one.kind))];
    this.fleet = kinds.map((kind) => this.moor(kind, near));
    const far = this.mesh(farBoats(PORT), "port-far");
    far.position.set(PORT[0], -PORT[1], 0);
    scene.add(near);
    farScene.add(far);
    this.port = { x: PORT[0], y: PORT[1], reach: PORT_REACH, near, far };
    this.shown.push(this.port);

    const [hull, shape, wake] = [yachtModel(), yachtModel(true), wakeModel()];
    this.geometries.push(hull, shape, wake);
    this.yachts = Array.from({ length: YACHT.count }, () => {
      const one = {
        near: new Mesh(hull, this.material),
        far: new Mesh(shape, this.material),
      };
      const trail = new Mesh(wake, this.foam);
      trail.renderOrder = 3;
      trail.name = "riviera-sillage";
      one.near.add(trail);
      one.near.name = "riviera-yacht";
      one.far.name = "riviera-yacht-far";
      scene.add(one.near);
      farScene.add(one.far);
      return one;
    });

    // La nuit : un halo par réverbère, le faisceau du phare
    this.lamps = plan.lamps;
    const disc = haloDisc();
    this.geometries.push(disc);
    this.halos = airMesh(
      disc,
      this.glow,
      this.lamps.length + 1,
      "riviera-halos"
    );
    this.halos.renderOrder = 5;
    this.instanced.push(this.halos);
    this.beam = new Mesh(beamModel(), this.glow);
    this.geometries.push(this.beam.geometry);
    this.beam.name = "riviera-faisceau";
    this.beam.renderOrder = 5;
    this.beam.position.set(LIGHT.x, -LIGHT.y, LANTERN_Z);
    scene.add(this.halos, this.beam);
    this.sail();
    this.rock();
  }

  private mesh(geometry: BufferGeometry, name: string): Mesh {
    this.geometries.push(geometry);
    const mesh = new Mesh(geometry, this.material);
    mesh.name = `riviera-${name}`;
    return mesh;
  }

  private put(
    name: string,
    [x, y]: Spot,
    reach: number,
    shape: (far: boolean) => BufferGeometry
  ): Shown {
    const near = new Group();
    near.name = `riviera-${name}`;
    near.add(this.mesh(shape(false), name));
    const far = this.mesh(shape(true), `${name}-far`);
    for (const one of [near, far]) {
      one.position.set(x, -y, 0);
    }
    this.scene.add(near);
    this.farScene.add(far);
    const shown = { x, y, reach, near, far };
    this.shown.push(shown);
    return shown;
  }

  private moor(kind: BoatKind, port: Group) {
    const berths = MOORED.filter((one) => one.kind === kind);
    const geometry = boatModel(kind);
    this.geometries.push(geometry);
    const mesh = new InstancedMesh(geometry, this.material, berths.length);
    mesh.name = `riviera-${kind}`;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    // (ils bougent à peine : le port entier, vu ou pas)
    mesh.frustumCulled = false;
    this.instanced.push(mesh);
    port.add(mesh);
    return { mesh, berths };
  }

  /** Les bateaux amarrés se balancent, chacun à son heure */
  private rock() {
    const { spot, time } = this;
    let n = 0;
    for (const { mesh, berths } of this.fleet) {
      for (const [k, { x, y, way }] of berths.entries()) {
        const t = time + ++n * 2.3;
        spot.position.set(x, -y, SEA + Math.sin(t * 0.9) * 0.35);
        spot.rotation.set(
          Math.sin(t * 0.75) * 0.045,
          Math.sin(t * 0.55 + 1) * 0.016,
          -way
        );
        spot.scale.setScalar(1);
        spot.updateMatrix();
        mesh.setMatrixAt(k, spot.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Les deux yachts, à un demi-tour l'un de l'autre */
  private sail() {
    const { at, time } = this;
    for (let k = 0; k < this.yachts.length; k++) {
      yachtAt(time * YACHT.speed + (k * YACHT_LAP) / this.yachts.length, at);
      const { near, far } = this.yachts[k];
      const t = time + k * 3;
      near.position.set(at.x, -at.y, SEA + Math.sin(t * 0.6) * 0.3);
      near.rotation.set(
        Math.sin(t * 0.5) * 0.018,
        Math.sin(t * 0.7) * 0.007,
        -at.way
      );
      far.position.copy(near.position);
      far.rotation.copy(near.rotation);
    }
  }

  render(dt: number, cameraX: number, cameraY: number, facing: Quaternion) {
    this.time += dt;
    for (const { x, y, reach, near, far } of this.shown) {
      near.visible = Math.hypot(cameraX - x, cameraY - y) < this.reach - reach;
      far.visible = !near.visible;
    }
    this.sail();
    for (const { near, far } of this.yachts) {
      const away = Math.hypot(
        cameraX - near.position.x,
        cameraY + near.position.y
      );
      near.visible = away < this.reach - YACHT.long;
      far.visible = !near.visible;
    }
    if (this.port.near.visible) {
      this.rock();
    }
    const { stands, crowd } = this;
    const close =
      Math.hypot(cameraX - stands.x, cameraY - stands.y) < CROWD_SEEN;
    for (const [k, element] of crowd.entries()) {
      // (une moitié saute pendant que l'autre retombe)
      element.position.z = close
        ? Math.max(0, Math.sin(this.time * 5 + k * Math.PI)) * 1.3
        : 0;
    }
    this.light(facing);
  }

  private light(facing: Quaternion) {
    const night = Math.min(1, Math.max(0, HUB_LIGHT.uNight.value));
    this.foam.color.setScalar(1 - 0.65 * night);
    this.glow.opacity = night;
    const on = night > DUSK;
    this.halos.visible = on;
    this.beam.visible = on;
    if (!on) {
      return;
    }
    this.beam.rotation.z = (this.time * Math.PI * 2) / SWEEP;
    const { spot, halos, lamps } = this;
    spot.quaternion.copy(facing);
    for (let k = 0; k <= lamps.length; k++) {
      if (k < lamps.length) {
        spot.position.set(lamps[k][0], -lamps[k][1], PAVE + LAMP_TALL - 1.6);
        spot.scale.setScalar(15);
      } else {
        spot.position.set(LIGHT.x, -LIGHT.y, LANTERN_Z);
        spot.scale.setScalar(34);
      }
      spot.updateMatrix();
      halos.setMatrixAt(k, spot.matrix);
    }
    halos.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const { near, far } of [...this.shown, ...this.yachts]) {
      near.removeFromParent();
      far.removeFromParent();
    }
    this.halos.removeFromParent();
    this.beam.removeFromParent();
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    for (const mesh of this.instanced) {
      mesh.dispose();
    }
    this.glow.dispose();
    this.foam.dispose();
    this.material.dispose();
  }
}
