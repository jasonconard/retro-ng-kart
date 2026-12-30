import type { PerspectiveCamera, Quaternion, Scene, Vector3 } from "three";
import { LoopRide } from "../rides/loop-ride";
import type { RideHost } from "../rides/ride";
import { RideCamera } from "../rides/ride-camera";
import type { GameShot } from "../sounds/game-sounds";
import { noteRate } from "../sounds/site-sounds";
import { GEDEON } from "./bayou-folk";
import { RACE_FROM } from "./bayou-catalog";
import { CHANNEL, LEVEL, MID, inBayou, polar } from "./bayou-layout";
import type { BayouPlay } from "./bayou-rules";
import { BayouView } from "./bayou-view";
import { BOAT_PLAN, BOAT_SHOT } from "./boat-ride";
import { Denture } from "./denture";

/** Où s'accroche le dentier : devant le museau de Gédéon */
const FACE = 8.6;
const mouth = {
  x: GEDEON.x - Math.sin(GEDEON.turn) * FACE,
  y: GEDEON.y - Math.cos(GEDEON.turn) * FACE,
  h: LEVEL + 5.2,
  turn: GEDEON.turn,
};

/** Le Bayou aux lanternes, branché d'un bloc (HubService : des appels courts) */
export class Bayou implements RideHost {
  readonly tour = new LoopRide(BOAT_PLAN);
  /** Le dentier de l'alligator (quests/quest.service.ts) */
  readonly denture = new Denture(mouth);
  play: BayouPlay | null = null;
  private heard = 0;
  private missed = 0;
  private readonly camera = new RideCamera(BOAT_SHOT);
  private view: BayouView | null = null;

  build(scene: Scene, farScene: Scene, reach: number) {
    this.view = new BayouView(scene, farScene, reach, this.denture, this.tour);
  }

  get on(): boolean {
    return this.view !== null;
  }

  dispose() {
    this.view?.dispose();
    this.view = null;
  }

  inside(x: number, y: number, h: number): boolean {
    return this.on && inBayou(x, y, h);
  }

  /** Le défi tel qu'il est maintenant (null : fini) ; ce qu'il fait entendre */
  follow(play: BayouPlay | null): GameShot | null {
    const now = play ?? this.play;
    let shot: GameShot | null = null;
    if (now && now.caught > this.heard) {
      shot = now.lit
        ? // (seize fois de suite : jamais deux fois pareil)
          { id: "bayou-lanterne", rate: 0.94 + 0.04 * ((now.caught - 1) % 4) }
        : {
            id: "cratere-passage",
            rate: noteRate("cratere-passage", (now.caught - 1) % 8),
          };
    } else if (now && now.missed > this.missed) {
      shot = { id: "cratere-casse" };
    }
    this.heard = play?.caught ?? 0;
    this.missed = play?.missed ?? 0;
    this.play = play;
    return shot;
  }

  /** L'hydroglisseur en course (son moteur) ; null : à quai */
  rival(): { x: number; y: number } | null {
    const gone = this.play?.boat ?? -1;
    if (gone < 0) {
      return null;
    }
    const [x, y] = polar(RACE_FROM + (gone * 180) / Math.PI, CHANNEL);
    return { x, y };
  }

  tick(dt: number) {
    if (this.on) {
      this.tour.roll(dt);
    }
  }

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
    this.camera.film(camera, target, this.tour, alpha, dt);
    return true;
  }

  render(
    dt: number,
    alpha: number,
    x: number,
    y: number,
    facing: Quaternion,
    kart: { x: number; y: number; h: number; rotation: number } | null
  ) {
    const { view } = this;
    if (!view) {
      return;
    }
    if (kart) {
      this.denture.move(dt, kart.x, kart.y, kart.h, kart.rotation);
    }
    view.play = this.play;
    view.render(dt, x, y, facing);
    view.voyage(alpha, Math.hypot(x - MID.x, y - MID.y) < 2200, dt);
  }
}
