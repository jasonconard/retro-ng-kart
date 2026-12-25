import type { Quaternion, Scene } from "three";
import type { Racer } from "../../models/racer";
import { beachBlocks, beachClear, inBeach } from "./beach-layout";
import { type LeapEvent, ShovelLeap } from "./beach-run";
import { BeachView } from "./beach-view";

/** La Plage du Château de sable, branchée d'un bloc (HubService : des appels courts) */
export class Beach {
  readonly leap = new ShovelLeap();
  private view: BeachView | null = null;

  build(scene: Scene, farScene: Scene, reach: number) {
    this.view = new BeachView(scene, farScene, reach, this.leap);
  }

  get on(): boolean {
    return this.view !== null;
  }

  dispose() {
    this.view?.dispose();
    this.view = null;
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return this.on && beachBlocks(racer, x, y);
  }

  inside(x: number, y: number, h: number): boolean {
    return this.on && inBeach(x, y, h);
  }

  tick(racer: Racer): LeapEvent {
    return this.leap.tick(racer);
  }

  /** La caméra ramenée hors des murs : (x, y) monde, y au nord */
  keepCamera(
    kart: { x: number; y: number; h: number },
    at: { x: number; y: number },
  ) {
    const k = this.on ? beachClear(kart, at.x, -at.y) : 1;
    if (k < 1) {
      at.x = kart.x + (at.x - kart.x) * k;
      at.y = -kart.y + (at.y + kart.y) * k;
    }
  }

  render(dt: number, x: number, y: number, facing: Quaternion) {
    this.view?.render(dt, x, y, facing);
  }
}
