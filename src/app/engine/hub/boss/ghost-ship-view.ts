import {
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Scene,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GLOW, litByHub } from "../hub-light";
import type { BossArena } from "./boss-catalog";
import { DECK_END, shipPoint } from "./ghost-ship";

/**
 * Le galion échoué, dessiné (ghost-ship.ts dit où il est) : là dès le chargement, en
 * balade comme au combat. De près, sa coque, ses lueurs vertes, ses voiles qui battent ;
 * de loin, un seul maillage de peu de faces. Le combat éteint ses lumières à la fin
 * (`lit`).
 */

export interface GhostShipModels {
  near: GLTF;
  far: GLTF;
}

const loader = new GLTFLoader();
let LOADING: Promise<GhostShipModels | null> | null = null;

/** Il se voit de loin : on passe au modèle de loin plus tard que pour un arbre (px) */
const NEAR = 1500;
const SAILS = 4;
/** Les teintes de sa coque et de ses voiles, éclaircies d'autant */
const HULL_LIFT = 1.45;

export function loadGhostShip(): Promise<GhostShipModels | null> {
  LOADING ??= Promise.all([
    loader.loadAsync("assets/models/boss-capitaine-galion.glb"),
    loader.loadAsync("assets/models/boss-capitaine-galion-far.glb"),
  ])
    .then(([near, far]) => ({ near, far }))
    .catch((error: unknown) => {
      console.error(error);
      LOADING = null;
      return null;
    });
  return LOADING;
}

/** Un morceau du modèle, haut en z, son origine dans la géométrie ou non */
function piece(gltf: GLTF, name: string, keepPlace: boolean): BufferGeometry {
  const mesh = gltf.scene.getObjectByName(name) as Mesh | undefined;
  const geometry = mesh?.geometry.clone() ?? new BufferGeometry();
  if (mesh && keepPlace) {
    geometry.translate(mesh.position.x, mesh.position.y, mesh.position.z);
  }
  // (la lumière de l'île prend l'orientation des faces à leur dessin)
  geometry.deleteAttribute("normal");
  geometry.rotateX(Math.PI / 2);
  const colors = geometry.getAttribute("color");
  if (name.endsWith("lueur")) {
    for (let v = 0; v < (colors?.count ?? 0); v++) {
      colors.setX(v, Math.min(1, colors.getX(v)) + GLOW);
    }
  } else {
    // (sa coque presque noire : éclaircie, elle se détache aussi la nuit)
    for (let v = 0; v < (colors?.count ?? 0); v++) {
      colors.setXYZ(
        v,
        Math.min(1, colors.getX(v) * HULL_LIFT),
        Math.min(1, colors.getY(v) * HULL_LIFT),
        Math.min(1, colors.getZ(v) * HULL_LIFT)
      );
    }
  }
  return geometry;
}

export class GhostShipView {
  readonly near = new Group();
  readonly far: Mesh;
  private readonly material: MeshBasicMaterial;
  private readonly geometries: BufferGeometry[] = [];
  private readonly glow: Mesh;
  private readonly sails: Mesh[] = [];
  private readonly middle: { x: number; y: number };
  /** Ses lumières (1 : allumées) */
  lit = 1;

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number,
    models: GhostShipModels,
    arena: BossArena
  ) {
    this.material = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.material.name = "islets";
    const part = (gltf: GLTF, name: string, keepPlace = true) => {
      const geometry = piece(gltf, name, keepPlace);
      this.geometries.push(geometry);
      return geometry;
    };
    this.near.add(new Mesh(part(models.near, "Galion"), this.material));
    this.glow = new Mesh(part(models.near, "Galion_lueur"), this.material);
    this.near.add(this.glow);
    for (let k = 0; k < SAILS; k++) {
      const name = `Voile_${k}`;
      const sail = new Mesh(part(models.near, name, false), this.material);
      const at = models.near.scene.getObjectByName(name)?.position;
      sail.position.set(at?.x ?? 0, -(at?.z ?? 0), at?.y ?? 0);
      this.sails.push(sail);
      this.near.add(sail);
    }
    const lot = [
      "Galion",
      "Galion_lueur",
      ...Array.from({ length: SAILS }, (_, k) => `Voile_${k}`),
    ];
    const all = lot.map((name) => piece(models.far, name, true));
    const whole = mergeGeometries(all) ?? new BufferGeometry();
    for (const one of all) {
      one.dispose();
    }
    this.geometries.push(whole);
    this.far = new Mesh(whole, this.material);
    const foot = shipPoint(arena, 0, 0);
    const next = shipPoint(arena, 1, 0);
    for (const one of [this.near, this.far]) {
      one.name = "galion-fantome";
      one.position.set(foot.x, -foot.y, arena.floor ?? 0);
      one.rotation.z = Math.atan2(-(next.y - foot.y), next.x - foot.x);
    }
    this.middle = shipPoint(arena, DECK_END / 2, 0);
    scene.add(this.near);
    farScene.add(this.far);
  }

  render(now: number, cameraX: number, cameraY: number) {
    const away = Math.hypot(cameraX - this.middle.x, cameraY - this.middle.y);
    this.near.visible = away < Math.max(this.reach, NEAR);
    this.far.visible = !this.near.visible;
    if (!this.near.visible) {
      return;
    }
    // (éteintes, elles vacillent une dernière fois)
    this.glow.visible =
      this.lit >= 1 ||
      Math.sin(now / 37) + Math.sin(now / 61) < this.lit * 3 - 1;
    for (const [k, sail] of this.sails.entries()) {
      const wind = Math.sin(now / 1100 + k * 1.7);
      sail.rotation.y = 0.05 * wind + 0.02 * Math.sin(now / 370 + k);
      sail.scale.z = 1 + 0.03 * Math.sin(now / 520 + k * 2.1);
    }
  }

  dispose() {
    this.near.removeFromParent();
    this.far.removeFromParent();
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.material.dispose();
  }
}
