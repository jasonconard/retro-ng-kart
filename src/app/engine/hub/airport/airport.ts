import { heardAt } from "../animal-sounds";
import type { RideHost } from "../rides/ride";
import type { GameShot } from "../sounds/game-sounds";
import type { PerspectiveCamera, Quaternion, Scene, Vector3 } from "three";
import type { AirPlay } from "./air-rules";
import { AirTraffic, type Mover, type Spot } from "./air-traffic";
import { CASE_HOME } from "./airport-folk";
import { inAirport } from "./airport-layout";
import { AirportView } from "./airport-view";
import { JUMP_ROUTE } from "./flight-path";
import { GrandTour } from "./grand-tour";
import { PlanesView } from "./planes-view";
import { Suitcase } from "./suitcase";
import { TourCamera } from "./tour-camera";

/** Un décollage s'entend d'aussi loin (px) */
const ROAR = 1700;

/** L'aéroport de Retro City, branché d'un bloc (HubService : des appels courts) */
export class Airport implements RideHost {
  readonly traffic = new AirTraffic();
  readonly tour = new GrandTour(this.traffic.tour);
  /** La valise fugueuse (quests/quest.service.ts) */
  readonly suitcase = new Suitcase(CASE_HOME);
  /** Un défi de l'aéroport en cours ; null : aucun */
  private play: AirPlay | null = null;
  private flight = 0;
  /** Ceux qui volent, du Grand Tour aux autres : leur décollage s'entend une fois */
  private readonly flyers: readonly Mover[] = [
    this.traffic.tour,
    ...this.traffic.others,
  ];
  private readonly aloft = this.flyers.map(() => false);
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

  /** Un pas (s) : les avions, la rampe ; le décollage à faire entendre */
  tick(dt: number, player: Spot): GameShot | null {
    if (!this.on) {
      return null;
    }
    this.traffic.tick(dt, player, this.tour.aboard);
    this.tour.rampTick(dt);
    return this.takeOff(player);
  }

  /** Un avion quitte la piste (pas celui qu'un défi met d'un coup en l'air, ni un retour) */
  takeOff(player: Spot): GameShot | null {
    let shot: GameShot | null = null;
    for (const [k, plane] of this.flyers.entries()) {
      const up = !!plane.route && !plane.gone && !plane.grounded;
      if (up && !this.aloft[k] && this.climbs(plane)) {
        const { x, y } = plane.pose;
        const mine = this.tour.aboard && plane === this.traffic.tour;
        const volume = mine
          ? 1
          : heardAt(Math.hypot(x - player.x, y - player.y), ROAR);
        if (volume > 0.02) {
          shot = { id: "air-decolle", volume };
        }
      }
      this.aloft[k] = up;
    }
    return shot;
  }

  /** Il vient de la piste : il y a roulé avant (un retour commence en l'air) */
  private climbs({ route, s }: Mover): boolean {
    return !!route && route !== JUMP_ROUTE && route.hold >= 0 && s > route.hold;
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
