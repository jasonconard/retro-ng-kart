import type { Quaternion, Scene } from "three";
import type { Racer } from "../../models/racer";
import { KERMESSE_SPOTS, inKermesse, kermesseBlocks } from "./kermesse-layout";
import { KermesseView } from "./kermesse-view";

/** La kermesse de Tante Rustine, branchée d'un bloc (HubService : des appels courts) */
export class Kermesse {
  private view: KermesseView | null = null;

  static spots() {
    return KERMESSE_SPOTS;
  }

  build(scene: Scene, farScene: Scene, reach: number) {
    this.view = new KermesseView(scene, farScene, reach);
  }

  get on(): boolean {
    return this.view !== null;
  }

  dispose() {
    this.view?.dispose();
    this.view = null;
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return this.on && kermesseBlocks(racer, x, y);
  }

  inside(x: number, y: number, h: number): boolean {
    return this.on && inKermesse(x, y, h);
  }

  render(dt: number, x: number, y: number, facing: Quaternion) {
    this.view?.render(dt, x, y, facing);
  }
}
