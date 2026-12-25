import type { Quaternion, Scene } from "three";
import type { Racer } from "../../models/racer";
import { damBlocks, damClear, inDam } from "./dam-layout";
import {
  FLUME_PACE,
  FLUME_PULL,
  type SlideEvent,
  SlideRun,
  flumes,
} from "./dam-run";
import { DamView } from "./dam-view";

/** Le Grand Barrage des castors, branché d'un bloc (HubService : des appels courts) */
export class Dam {
  readonly run = new SlideRun();
  private view: DamView | null = null;

  build(scene: Scene, farScene: Scene, reach: number) {
    this.view = new DamView(scene, farScene, reach, this.run);
  }

  get on(): boolean {
    return this.view !== null;
  }

  dispose() {
    this.view?.dispose();
    this.view = null;
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return this.on && damBlocks(racer, x, y);
  }

  inside(x: number, y: number, h: number): boolean {
    return this.on && inDam(x, y, h);
  }

  /** Un pas : la gouttière entraîne le kart (`top` : sa vitesse de pointe), la glissade */
  tick(racer: Racer, top: number): SlideEvent {
    if (flumes(racer) && racer.accelerationLevel < top * FLUME_PACE) {
      racer.accelerationLevel += top * FLUME_PULL;
    }
    return this.run.tick(racer);
  }

  /** La caméra ramenée hors des murs : (x, y) monde, y au nord */
  keepCamera(
    kart: { x: number; y: number; h: number },
    at: { x: number; y: number }
  ) {
    const k = this.on ? damClear(kart, at.x, -at.y) : 1;
    if (k < 1) {
      at.x = kart.x + (at.x - kart.x) * k;
      at.y = -kart.y + (at.y + kart.y) * k;
    }
  }

  render(dt: number, x: number, y: number, facing: Quaternion) {
    this.view?.render(dt, x, y, facing);
  }
}
