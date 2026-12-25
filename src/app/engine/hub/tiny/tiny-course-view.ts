import { Mesh, type MeshBasicMaterial, type Scene } from "three";
import { TINY_LIFT } from "../progression/kart-shrink";
import { TINY_WORLD } from "../progression/shrink";
import { TINY_CIRCUIT, TINY_REACH } from "./tiny-course";
import { TINY_BASE, tinyTrack } from "./tiny-course-models";

/** Le circuit miniature (tiny-course-models.ts), présent dès le chargement, à sa place */
export class TinyCourseView {
  private readonly near: Mesh;
  private readonly far: Mesh;

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number,
    material: MeshBasicMaterial
  ) {
    this.near = new Mesh(tinyTrack(true), material);
    this.far = new Mesh(tinyTrack(false), material);
    for (const one of [this.near, this.far]) {
      one.name = "tiny-course";
      one.position.set(TINY_CIRCUIT.x, -TINY_CIRCUIT.y, TINY_BASE + TINY_LIFT);
      one.scale.setScalar(TINY_WORLD);
    }
    scene.add(this.near);
    farScene.add(this.far);
  }

  render(cameraX: number, cameraY: number) {
    const away = Math.hypot(cameraX - TINY_CIRCUIT.x, cameraY - TINY_CIRCUIT.y);
    this.near.visible = away < this.reach - TINY_REACH.u;
    this.far.visible = !this.near.visible;
  }

  dispose() {
    for (const one of [this.near, this.far]) {
      one.removeFromParent();
      one.geometry.dispose();
    }
  }
}
