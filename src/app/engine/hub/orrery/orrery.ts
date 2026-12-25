import type { Quaternion, Scene } from "three";
import type { Racer } from "../../models/racer";
import { inOrrery, orreryBlocks, planetPush } from "./orrery-layout";
import { StarRound } from "./orrery-round";
import { OrreryView } from "./orrery-view";

/** Le Grand Planétaire, branché d'un bloc (HubService : des appels courts) */
export class Orrery {
  readonly round = new StarRound();
  /** L'heure du planétaire (s) : la même pour les roues et pour le dessin */
  time = 0;
  private view: OrreryView | null = null;

  build(scene: Scene, farScene: Scene, reach: number) {
    this.view = new OrreryView(scene, farScene, reach, this.round);
  }

  get on(): boolean {
    return this.view !== null;
  }

  dispose() {
    this.view?.dispose();
    this.view = null;
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return this.on && orreryBlocks(racer, x, y, this.time);
  }

  inside(x: number, y: number, h: number): boolean {
    return this.on && inOrrery(x, y, h);
  }

  /** Un pas : les planètes avancent ; ce que l'une pousse le kart (null : rien) */
  turn(racer: Racer): { dx: number; dy: number } | null {
    this.time += 1 / 60;
    return this.on ? planetPush(racer, this.time) : null;
  }

  render(dt: number, x: number, y: number, facing: Quaternion) {
    this.view?.render(dt, this.time, x, y, facing);
  }
}
