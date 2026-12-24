import {
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Scene,
} from "three";
import { litByHub } from "../hub-light";
import { chestBox, chestLid } from "../islets/islet-models";
import { candleLit, nookModel } from "./nook-models";
import { Nook, nookSlope } from "./nooks";
import { TINY_LIFT } from "./kart-shrink";
import { TINY_WORLD } from "./shrink";

const CHEST_SCALE = 0.44;

/**
 * Les passages du kart rapetissé, dessinés (nook-models.ts) : présents dès le chargement,
 * dans la matière des îlots (rien de plus à préparer) ; au loin, le même bloc.
 */
export class NookView {
  private readonly material: MeshBasicMaterial;
  private readonly shown: {
    nook: Nook;
    near: Group;
    far: Mesh;
    lid: Mesh | null;
  }[] = [];
  private readonly geometries: BufferGeometry[] = [];

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number,
    nooks: readonly Nook[],
    private readonly found: (id: string) => boolean
  ) {
    this.material = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.material.name = "islets";
    const box = this.keep(candleLit(chestBox()));
    const cover = this.keep(candleLit(chestLid()));
    for (const nook of nooks) {
      const geometry = this.keep(nookModel(nook));
      const near = new Group();
      const far = new Mesh(geometry, this.material);
      for (const one of [near, far]) {
        one.name = "nook-" + nook.id;
        one.position.set(nook.x, -nook.y, nook.base + TINY_LIFT);
        one.scale.setScalar(TINY_WORLD);
        one.rotation.z = ((nook.way + 180) * Math.PI) / 180;
      }
      near.add(new Mesh(geometry, this.material));
      let lid: Mesh | null = null;
      if (nook.treasure) {
        const { u, v } = nook.treasure;
        const chest = new Group();
        chest.position.set(-u, v, nookSlope(nook, u, v) + 1.3);
        // (sa serrure vers l'entrée)
        chest.rotation.z = Math.PI / 2;
        chest.scale.setScalar(CHEST_SCALE);
        lid = new Mesh(cover, this.material);
        lid.position.set(6.5, 0, 8);
        chest.add(new Mesh(box, this.material), lid);
        near.add(chest);
      }
      scene.add(near);
      farScene.add(far);
      this.shown.push({ nook, near, far, lid });
    }
  }

  render(dt: number, cameraX: number, cameraY: number) {
    for (const { nook, near, far, lid } of this.shown) {
      near.visible =
        Math.hypot(cameraX - nook.x, cameraY - nook.y) < this.reach - nook.long;
      far.visible = !near.visible;
      if (lid && near.visible) {
        const open = this.found(nook.id) ? 1.9 : 0;
        lid.rotation.y += (open - lid.rotation.y) * (1 - Math.exp(-dt * 5));
      }
    }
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
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.material.dispose();
  }
}
