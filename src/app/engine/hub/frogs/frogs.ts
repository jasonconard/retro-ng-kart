import type { Quaternion, Scene } from "three";
import type { Racer } from "../../models/racer";
import { frogsBlocks, frogsClear, inFrogs } from "./frogs-layout";
import { type DrumEvent, DrumRound } from "./frogs-round";
import { FrogsView } from "./frogs-view";

/** Le Grand Orchestre des Grenouilles, branché d'un bloc (HubService : des appels courts) */
export class Frogs {
  readonly round = new DrumRound();
  private view: FrogsView | null = null;

  build(scene: Scene, farScene: Scene, reach: number) {
    this.view = new FrogsView(scene, farScene, reach, this.round);
  }

  get on(): boolean {
    return this.view !== null;
  }

  dispose() {
    this.view?.dispose();
    this.view = null;
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return this.on && frogsBlocks(racer, x, y);
  }

  inside(x: number, y: number, h: number): boolean {
    return this.on && inFrogs(x, y, h);
  }

  /** Un pas : le rebond et le cap du vol ; `pace`, l'allure donnée au moins. Le reste : `round` */
  tick(
    racer: Racer,
    pace: number
  ): { event: DrumEvent; dx: number; dy: number } {
    const step = this.round.tick(racer);
    if (step.launch) {
      racer.airborne = true;
      racer.airTicks = 0;
      racer.vz = step.launch;
      racer.accelerationLevel = Math.max(racer.accelerationLevel, pace);
    }
    if (step.turn) {
      racer.rotation = (racer.rotation + step.turn + 360) % 360;
    }
    this.view?.under(racer);
    return step;
  }

  /** La caméra ramenée hors des corps : (x, y) monde, y au nord */
  keepCamera(
    kart: { x: number; y: number; h: number },
    at: { x: number; y: number }
  ) {
    const k = this.on ? frogsClear(kart, at.x, -at.y) : 1;
    if (k < 1) {
      at.x = kart.x + (at.x - kart.x) * k;
      at.y = -kart.y + (at.y + kart.y) * k;
    }
  }

  render(dt: number, x: number, y: number, facing: Quaternion) {
    this.view?.render(dt, x, y, facing);
  }
}
