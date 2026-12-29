import type { Quaternion, Scene } from "three";
import type { Racer } from "../../models/racer";
import { type LightEvent, LowGravity } from "./low-gravity";
import { inMeteorite } from "./meteorite-layout";
import { MeteoriteView } from "./meteorite-view";

/** Le Cratère de la météorite, branché d'un bloc (HubService : des appels courts) */
export class Meteorite {
  readonly gravity = new LowGravity();
  private view: MeteoriteView | null = null;

  build(scene: Scene, farScene: Scene, reach: number) {
    this.view = new MeteoriteView(scene, farScene, reach);
  }

  get on(): boolean {
    return this.view !== null;
  }

  dispose() {
    this.view?.dispose();
    this.view = null;
  }

  inside(x: number, y: number, h: number): boolean {
    return this.on && inMeteorite(x, y, h);
  }

  /** Avant les pédales ; `top` : sa vitesse de pointe */
  before(
    racer: Racer,
    may: boolean,
    jump: boolean,
    steer: number,
    top: number
  ): LightEvent {
    return this.gravity.before(racer, may && this.on, jump, steer, top);
  }

  render(dt: number, x: number, y: number, facing: Quaternion) {
    this.view?.render(dt, x, y, facing);
  }
}
