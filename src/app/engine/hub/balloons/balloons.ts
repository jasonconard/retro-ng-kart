import type { PerspectiveCamera, Quaternion, Scene, Vector3 } from "three";
import type { Racer } from "../../models/racer";
import { LoopRide } from "../rides/loop-ride";
import type { RideHost } from "../rides/ride";
import { RideCamera } from "../rides/ride-camera";
import type { GameShot } from "../sounds/game-sounds";
import { noteRate } from "../sounds/site-sounds";
import { BALLOON_PLAN, BALLOON_SHOT } from "./balloon-ride";
import type { BalloonPlay } from "./balloon-rules";
import { MAYOR, MAYOR_NPC } from "./balloon-folk";
import { MID, inBalloons } from "./balloons-layout";
import { BalloonsView } from "./balloons-view";
import { HotAir, type HotAirEvent } from "./hot-air";
import { Sulker } from "./sulker";

/** À portée de personne */
const AWAY = -1e5;

/** Le brûleur : tant qu'on monte aussi vite (px/s), un coup tous les tant (s) */
const RISING = 6;
const BURN_EVERY = 8;

/** Le Camp des Montgolfières, branché d'un bloc (HubService : des appels courts) */
export class Balloons implements RideHost {
  readonly tour = new LoopRide(BALLOON_PLAN);
  readonly air = new HotAir();
  /** Le ballon qui boude (quests/quest.service.ts) */
  readonly sulker = new Sulker();
  /** Un défi du camp en cours ; null : aucun */
  play: BalloonPlay | null = null;
  private heard = 0;
  private burn = 0;
  private readonly camera = new RideCamera(BALLOON_SHOT);
  private view: BalloonsView | null = null;

  build(scene: Scene, farScene: Scene, reach: number) {
    this.view = new BalloonsView(
      scene,
      farScene,
      reach,
      this.air,
      this.sulker,
      this.tour
    );
  }

  get on(): boolean {
    return this.view !== null;
  }

  dispose() {
    this.view?.dispose();
    this.view = null;
  }

  inside(x: number, y: number, h: number): boolean {
    return this.on && inBalloons(x, y, h);
  }

  /** Le défi tel qu'il est maintenant (null : fini) ; ce qu'il fait entendre */
  follow(play: BalloonPlay | null): GameShot | null {
    const now = play ?? this.play;
    let shot: GameShot | null = null;
    if (now && now.caught > this.heard) {
      if (now.lanterns === null) {
        const rate = noteRate("cratere-passage", now.caught - 1);
        shot = { id: "cratere-passage", rate };
      } else if (now.gold) {
        shot = { id: "cratere-dore" };
      } else {
        const rate = noteRate("cratere-eclat", (now.chain ?? 1) - 1);
        shot = { id: "cratere-eclat", rate };
      }
    }
    this.heard = play?.caught ?? 0;
    this.play = play;
    return shot;
  }

  /** Un pas (s) : la promenade ; un coup de brûleur quand elle monte */
  tick(dt: number): GameShot | null {
    if (!this.on) {
      return null;
    }
    const { tour } = this;
    const from = tour.pose.z;
    tour.roll(dt);
    this.burn = Math.max(0, this.burn - dt);
    if (tour.phase !== "riding" || this.burn > 0) {
      return null;
    }
    if (tour.pose.z - from < RISING * dt) {
      return null;
    }
    this.burn = BURN_EVERY;
    return { id: "ballon-bruleur" };
  }

  /** Avant les pédales ; loin du camp : rien */
  before(racer: Racer, may: boolean, steer: number, top: number): HotAirEvent {
    return this.air.before(
      racer,
      may && this.inside(racer.x, racer.y, racer.h),
      steer,
      top
    );
  }

  /** Avant sa hauteur */
  lift(racer: Racer, may: boolean): HotAirEvent {
    return may && this.inside(racer.x, racer.y, racer.h)
      ? this.air.lift(racer)
      : null;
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
    const { view, sulker } = this;
    if (!view) {
      return;
    }
    if (kart) {
      sulker.move(dt, kart.x, kart.y, kart.h, kart.rotation);
    }
    // (à bord, il se tait : les autres doivent pouvoir parler ; en l'air, sa bulle le suit)
    const { hanging, open, left, at } = sulker;
    const riding = open && left === 0 && !hanging;
    const spot = hanging ? at : riding ? sulker.kart : MAYOR;
    MAYOR_NPC.x = riding ? AWAY : spot.x;
    MAYOR_NPC.y = spot.y;
    MAYOR_NPC.h = hanging ? Math.max(MAYOR.h, at.h - 35) : spot.h;
    view.play = this.play;
    view.render(dt, x, y, facing);
    view.voyage(alpha, Math.hypot(x - MID.x, y - MID.y) < 2600);
  }
}
