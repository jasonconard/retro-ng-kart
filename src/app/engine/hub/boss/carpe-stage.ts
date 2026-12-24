import type { Scene, Vector3 } from "three";
import type { Racer } from "../../models/racer";
import type { KartClimb } from "../progression/kart-climb";
import type { Carpe, CarpeEvents } from "./carpe";
import { carpeShots, CarpeShot } from "./carpe-sounds";
import { CarpeModels, CarpeView } from "./carpe-view";

/**
 * Le combat de la Carpe céleste branché sur l'île (hub.service.ts n'a que quelques
 * appels) : son dessin, et le mur d'eau de sa cascade, donné au grimpeur le temps de sa
 * dernière phase. Les griffes prêtées : `Carpe.lendsClaws`.
 */
export class CarpeStage {
  readonly view: CarpeView;

  constructor(
    scene: Scene,
    readonly foe: Carpe,
    models: CarpeModels,
    private readonly climb: KartClimb
  ) {
    this.view = new CarpeView(scene, foe, models, foe.arena.floor ?? 0);
  }

  /** Avant chaque pas */
  tick() {
    this.climb.setFight(this.foe.wall);
  }

  /** Ce qui vient d'arriver : ses gerbes ; rend ce qu'on entend */
  moved(events: CarpeEvents, now: number): CarpeShot[] {
    this.view.moved(events, now);
    return carpeShots(events, this.foe);
  }

  render(now: number, camera: Vector3 | null, kart: Racer | null) {
    this.view.render(now, camera, kart);
  }

  dispose() {
    this.climb.setFight(null);
    this.view.dispose();
  }
}
