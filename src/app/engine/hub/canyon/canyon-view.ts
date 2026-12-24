import {
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Scene,
} from "three";
import { litByHub } from "../hub-light";
import { chestBox, chestLid } from "../islets/islet-models";
import { airMaterial, airMesh, leafGeometry } from "../progression/draft-view";
import type { Updraft } from "../progression/glider";
import {
  CABIN,
  CANYON_ARCHES,
  CANYON_DRAFTS,
  CANYON_FLOOR,
  CANYON_RIM,
  LEDGE,
  MAST,
  NEEDLE,
  NEEDLE_CHEST,
} from "./canyon-layout";
import {
  ROTOR_AT,
  archMiddle,
  archModel,
  draftModel,
  falconModel,
  mastModel,
  needleModel,
  refugeModel,
  rotorModel,
} from "./canyon-models";

/**
 * Le Grand Canyon des Vents, dessiné : chaque pièce de près, ou sa silhouette dans la
 * scène lointaine ; au-dessus des courants, des faucons qui tournent et la poussière qui
 * monte (la colonne d'air elle-même : draft-view.ts). La matière des îlots et celle de
 * l'air, tout dans les scènes dès le chargement : rien à compiler en jeu.
 */

/** Ce qui bouge ne se voit que d'ici là (px) */
const DETAIL = 1300;
const CHEST_SCALE = 0.62;
/** Par courant ; leur tour (rad par s), leur montée lente (px par s) */
const FALCONS = 2;
const WHEEL = 0.42;
const SOAR = 9;
/** La poussière du courant le plus proche : ses grains, leur montée (px par s) */
const DUST = 30;
const DUST_RISE = 46;
const DUST_TINTS = ["#e2b184", "#d39a6a", "#f0cda6"];

interface Shown {
  x: number;
  y: number;
  reach: number;
  near: Group;
  far: Mesh;
}

export class CanyonView {
  private readonly rock: MeshBasicMaterial;
  private readonly air: MeshBasicMaterial;
  private readonly shown: Shown[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly lid: Mesh;
  private readonly rotor: Mesh;
  private readonly falcons: { draft: Updraft; k: number; mesh: Mesh }[] = [];
  private readonly dust: InstancedMesh;
  private readonly spot = new Object3D();
  private time = 0;

  constructor(
    private readonly scene: Scene,
    private readonly farScene: Scene,
    private readonly reach: number,
    private readonly found: () => boolean
  ) {
    this.rock = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.rock.name = "islets";
    for (const arch of CANYON_ARCHES) {
      const { x, y } = archMiddle(arch);
      this.put(`arch-${arch.id}`, [x, y, 0], 240, (far) =>
        archModel(arch, far)
      );
    }
    this.lid = new Mesh(this.keep(chestLid()), this.rock);
    const needle = this.put(
      "needle",
      [NEEDLE.x, NEEDLE.y, CANYON_FLOOR],
      60,
      (far) => needleModel(CANYON_FLOOR, far)
    );
    needle.add(this.chest());
    this.rotor = new Mesh(this.keep(rotorModel()), this.rock);
    this.rotor.position.set(...ROTOR_AT);
    this.put("refuge", [CABIN.x, CABIN.y, LEDGE.z], 170, refugeModel).add(
      this.rotor
    );
    this.put("mast", [MAST.x, MAST.y, CANYON_RIM], 60, mastModel);
    const falcon = this.keep(falconModel());
    for (const draft of CANYON_DRAFTS) {
      const { id, x, y, base } = draft;
      this.put(id, [x, y, base], 90, (far) => draftModel(draft, far));
      for (let k = 0; k < FALCONS; k++) {
        const mesh = new Mesh(falcon, this.rock);
        mesh.name = "canyon-falcon";
        mesh.rotation.order = "ZYX";
        mesh.scale.setScalar(1.25);
        scene.add(mesh);
        this.falcons.push({ draft, k, mesh });
      }
    }
    this.air = airMaterial();
    this.dust = airMesh(leafGeometry(), this.air, DUST, "canyon-dust");
    const tint = new Color();
    for (let k = 0; k < DUST; k++) {
      this.dust.setColorAt(k, tint.set(DUST_TINTS[k % DUST_TINTS.length]));
    }
    scene.add(this.dust);
  }

  private chest(): Group {
    const { x, y, z, way } = NEEDLE_CHEST;
    const chest = new Group();
    chest.position.set(x - NEEDLE.x, NEEDLE.y - y, z - CANYON_FLOOR);
    chest.rotation.z = ((way - 90) * Math.PI) / 180;
    chest.scale.setScalar(CHEST_SCALE);
    this.lid.position.set(6.5, 0, 8);
    chest.add(new Mesh(this.keep(chestBox()), this.rock), this.lid);
    return chest;
  }

  private put(
    name: string,
    [x, y, z]: readonly [number, number, number],
    reach: number,
    model: (far: boolean) => BufferGeometry
  ): Group {
    const near = new Group();
    near.add(new Mesh(this.keep(model(false)), this.rock));
    const far = new Mesh(this.keep(model(true)), this.rock);
    for (const one of [near, far]) {
      one.name = `canyon-${name}`;
      one.position.set(x, -y, z);
    }
    this.scene.add(near);
    this.farScene.add(far);
    this.shown.push({ x, y, reach, near, far });
    return near;
  }

  render(dt: number, cameraX: number, cameraY: number) {
    this.time += dt;
    const { time } = this;
    for (const { x, y, reach, near, far } of this.shown) {
      near.visible = Math.hypot(cameraX - x, cameraY - y) < this.reach - reach;
      far.visible = !near.visible;
    }
    const open = this.found() ? 1.9 : 0;
    this.lid.rotation.y +=
      (open - this.lid.rotation.y) * (1 - Math.exp(-dt * 5));
    this.rotor.rotation.y = time * 3.1;
    let nearest: Updraft | null = null;
    let least = Math.min(DETAIL, this.reach);
    for (const { draft, k, mesh } of this.falcons) {
      const away = Math.hypot(cameraX - draft.x, cameraY - draft.y);
      mesh.visible = away < Math.min(DETAIL, this.reach);
      if (away < least) {
        least = away;
        nearest = draft;
      }
      if (mesh.visible) {
        this.soar(mesh, draft, k);
      }
    }
    this.dust.visible = nearest !== null;
    if (nearest) {
      this.whirl(nearest);
    }
  }

  /** Un faucon tourne dans la colonne, monte sans se presser, puis redescend */
  private soar(mesh: Mesh, draft: Updraft, k: number) {
    const own = draft.x * 0.013 + k * 2.6;
    const tall = Math.min(230, draft.top - draft.base) - 70;
    const rise =
      0.5 - 0.5 * Math.cos(((this.time * SOAR) / tall) * Math.PI + own);
    const a = this.time * WHEEL + own;
    const r = draft.radius * (0.5 + 0.22 * k);
    mesh.position.set(
      draft.x + Math.cos(a) * r,
      -draft.y + Math.sin(a) * r,
      draft.base + 78 + rise * tall
    );
    // (le bec dans le sens du tour, penché vers le milieu)
    mesh.rotation.set(0, -0.42, a);
  }

  /** La poussière du courant le plus proche monte en tournant */
  private whirl(draft: Updraft) {
    const { spot, time } = this;
    const tall = Math.min(170, draft.top - draft.base);
    for (let k = 0; k < DUST; k++) {
      const own = (k * 0.618_034) % 1;
      const t = (own + (time * DUST_RISE * (0.7 + 0.6 * own)) / tall) % 1;
      const a = own * 40 + time * (1.1 - 0.4 * own) + t * 2;
      const r =
        draft.radius * (0.25 + 0.6 * ((k * 0.754_878) % 1)) * (0.7 + 0.4 * t);
      spot.position.set(
        draft.x + Math.cos(a) * r,
        -draft.y + Math.sin(a) * r,
        draft.base + 2 + t * tall
      );
      spot.rotation.set(time * 2 + k, time * 1.4 + k * 2, a);
      spot.scale.setScalar(1.5 * Math.min(1, t * 9 + 0.01, (1 - t) * 3));
      spot.updateMatrix();
      this.dust.setMatrixAt(k, spot.matrix);
    }
    this.dust.instanceMatrix.needsUpdate = true;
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
    for (const { mesh } of this.falcons) {
      mesh.removeFromParent();
    }
    this.dust.removeFromParent();
    this.dust.dispose();
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.dust.geometry.dispose();
    this.air.dispose();
    this.rock.dispose();
  }
}
