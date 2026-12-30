import { type PerspectiveCamera, Vector3 } from "three";
import { type LoopPose, type LoopRide, loopPose } from "./loop-ride";

/** La caméra d'une promenade : derrière le véhicule ; gauche et droite tournent autour */
export interface RideShot {
  back: number;
  /** Ce qu'elle regarde, où elle se tient, au-dessus du véhicule (px) */
  aim: number;
  up: number;
  /** Jamais plus bas (hauteur de la carte) */
  least: number;
}
const EASE = 1.1;

export class RideCamera {
  private readonly pose: LoopPose = loopPose();
  private readonly eye = new Vector3();
  private readonly aim = new Vector3();
  private left = 0;
  private yaw = Number.NaN;

  constructor(private readonly shot: RideShot) {}

  film(
    camera: PerspectiveCamera,
    target: Vector3,
    ride: LoopRide,
    alpha: number,
    dt: number
  ) {
    const { shot } = this;
    const pose = ride.drawn(alpha, this.pose);
    if (Number.isNaN(this.yaw)) {
      this.yaw = pose.turn;
    }
    const gap = pose.turn - this.yaw;
    this.yaw +=
      Math.atan2(Math.sin(gap), Math.cos(gap)) * (1 - Math.exp(-dt * 2));
    const way = this.yaw + ride.look;
    this.aim.set(pose.x, -pose.y, pose.z + shot.aim);
    this.eye.set(
      pose.x + Math.sin(way) * shot.back,
      -pose.y - Math.cos(way) * shot.back,
      Math.max(shot.least, pose.z + shot.up)
    );
    camera.position.copy(this.eye);
    target.copy(this.aim);
    camera.lookAt(target);
    this.left = EASE;
  }

  /** La caméra du kart est posée : elle y vient depuis le véhicule */
  join(camera: PerspectiveCamera, target: Vector3, dt: number) {
    this.yaw = Number.NaN;
    if (this.left <= 0) {
      return;
    }
    this.left = Math.max(0, this.left - dt);
    const t = this.left / EASE;
    const k = t * t * (3 - 2 * t);
    camera.position.lerp(this.eye, k);
    target.lerp(this.aim, k);
  }

  cut() {
    this.left = 0;
    this.yaw = Number.NaN;
  }
}
