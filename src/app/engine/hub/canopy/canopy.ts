import type { Quaternion, Scene } from "three";
import type { Racer } from "../../models/racer";
import { canopyBlocks, inCanopy } from "./canopy-layout";
import {
  CanopyRound,
  type ChimeEvent,
  SLIDE_PACE,
  SLIDE_PULL,
  slides,
} from "./canopy-round";
import { CanopyView } from "./canopy-view";

/** Hautebranche, le village perché, branché d'un bloc (HubService : des appels courts) */
export class Canopy {
  readonly round = new CanopyRound();
  private view: CanopyView | null = null;

  build(scene: Scene, farScene: Scene, reach: number) {
    this.view = new CanopyView(scene, farScene, reach, this.round);
  }

  get on(): boolean {
    return this.view !== null;
  }

  dispose() {
    this.view?.dispose();
    this.view = null;
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return this.on && canopyBlocks(racer, x, y);
  }

  inside(x: number, y: number, h: number): boolean {
    return this.on && inCanopy(x, y, h);
  }

  /** Un pas : le toboggan entraîne le kart (`top` : sa vitesse de pointe), une cloche sonne */
  tick(racer: Racer, top: number): ChimeEvent {
    if (slides(racer) && racer.accelerationLevel < top * SLIDE_PACE) {
      racer.accelerationLevel += top * SLIDE_PULL;
    }
    return this.round.tick(racer);
  }

  render(dt: number, x: number, y: number, facing: Quaternion) {
    this.view?.render(dt, x, y, facing);
  }
}
