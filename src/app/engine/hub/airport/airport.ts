import type { RideHost } from "../rides/ride";
import type { PerspectiveCamera, Quaternion, Scene, Vector3 } from "three";
import type { AirPlay } from "./air-rules";
import { AirTraffic, type Spot } from "./air-traffic";
import { CASE_HOME } from "./airport-folk";
import { inAirport } from "./airport-layout";
import { AirportView } from "./airport-view";
import { GrandTour } from "./grand-tour";
import { PlanesView } from "./planes-view";
import { Suitcase } from "./suitcase";
import { TourCamera } from "./tour-camera";

/** L'aéroport de Retro City, branché d'un bloc (HubService : des appels courts) */
export class Airport implements RideHost {
  readonly traffic = new AirTraffic();
  readonly tour = new GrandTour(this.traffic.tour);
  /** La valise fugueuse (quests/quest.service.ts) */
  readonly suitcase = new Suitcase(CASE_HOME);
  /** Un défi de l'aéroport en cours ; null : aucun */
  private play: AirPlay | null = null;
  private flight = 0;
  private readonly camera = new TourCamera();
  private view: AirportView | null = null;
  private planes: PlanesView | null = null;

  build(scene: Scene, farScene: Scene, reach: number) {
    this.view = new AirportView(scene, farScene, reach, this.suitcase);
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

  /** Le défi tel qu'il est maintenant (null : fini) ; vrai : le kart part en avion */
  follow(play: AirPlay | null): boolean {
    const { traffic } = this;
    if (play && !this.play) {
      traffic.clear();
      this.flight = 0;
    }
    if (!play && this.play) {
      traffic.still = false;
    }
    this.play = play;
    traffic.led = play?.plane ?? null;
    const flight = play?.flight ?? 0;
    const off = flight > this.flight;
    this.flight = flight;
    return off;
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
    hour: number,
    kart: { x: number; y: number; h: number; rotation: number } | null
  ) {
    if (this.view) {
      this.view.hour = hour;
      const { games } = this.view;
      games.play = this.play;
      if (kart) {
        Object.assign(games.kart, kart);
        this.suitcase.move(dt, kart.x, kart.y, kart.h, kart.rotation);
      }
      this.view.render(dt, x, y, facing);
    }
    this.planes?.render(dt, alpha, x, y);
  }
}
