import type { Quaternion, Scene } from "three";
import { inAirport } from "./airport-layout";
import { AirportView } from "./airport-view";

/** L'aéroport de Retro City, branché d'un bloc (HubService : des appels courts) */
export class Airport {
  private view: AirportView | null = null;

  build(scene: Scene, farScene: Scene, reach: number) {
    this.view = new AirportView(scene, farScene, reach);
  }

  get on(): boolean {
    return this.view !== null;
  }

  dispose() {
    this.view?.dispose();
    this.view = null;
  }

  inside(x: number, y: number, h: number): boolean {
    return this.on && inAirport(x, y, h);
  }

  /** Une image : la caméra ; l'heure du jeu, pour la grande horloge */
  render(dt: number, x: number, y: number, facing: Quaternion, hour: number) {
    if (this.view) {
      this.view.hour = hour;
      this.view.render(dt, x, y, facing);
    }
  }
}
