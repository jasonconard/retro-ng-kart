import type { PerspectiveCamera, Quaternion, Scene, Vector3 } from "three";
import { AirTraffic, type Spot } from "./air-traffic";
import { inAirport } from "./airport-layout";
import { AirportView } from "./airport-view";
import { GrandTour } from "./grand-tour";
import { PlanesView } from "./planes-view";
import { TourCamera } from "./tour-camera";

/** L'aéroport de Retro City, branché d'un bloc (HubService : des appels courts) */
export class Airport {
  readonly traffic = new AirTraffic();
  readonly tour = new GrandTour(this.traffic.tour);
  private readonly camera = new TourCamera();
  private view: AirportView | null = null;
  private planes: PlanesView | null = null;

  build(scene: Scene, farScene: Scene, reach: number) {
    this.view = new AirportView(scene, farScene, reach);
    this.planes = new PlanesView(
      scene,
      farScene,
      reach,
      this.traffic,
      this.tour
    );
  }

  get on(): boolean {
    return this.view !== null;
  }

  dispose() {
    this.view?.dispose();
    this.planes?.dispose();
    this.view = this.planes = null;
  }

  inside(x: number, y: number, h: number): boolean {
    return this.on && inAirport(x, y, h);
  }

  /** Un pas (s) : les avions, la rampe */
  tick(dt: number, player: Spot) {
    if (this.on) {
      this.traffic.tick(dt, player, this.tour.aboard);
      this.tour.rampTick(dt);
    }
  }

  /** Emmené ailleurs (la carte, une course) */
  leave() {
    this.tour.leave();
    this.tour.sailing = false;
    this.camera.cut();
  }

  film(camera: PerspectiveCamera, target: Vector3, alpha: number, dt: number) {
    if (!this.tour.aboard) {
      this.camera.join(camera, target, dt);
      return false;
    }
    const { plane, look } = this.tour;
    this.camera.film(camera, target, plane, look, alpha, dt);
    return true;
  }

  /** Une image : la caméra ; l'heure du jeu, pour la grande horloge */
  render(
    dt: number,
    alpha: number,
    x: number,
    y: number,
    facing: Quaternion,
    hour: number
  ) {
    if (this.view) {
      this.view.hour = hour;
      this.view.render(dt, x, y, facing);
    }
    this.planes?.render(dt, alpha, x, y);
  }
}
