import { type PerspectiveCamera, Vector3 } from "three";
import type { Mover } from "./air-traffic";
import { LEVEL, PLANE_SIZES } from "./airport-layout";
import { planePose } from "./flight-path";

/**
 * La caméra du Grand Tour : derrière l'avion, un peu plus haut que sa rampe. Gauche et
 * droite tournent autour de lui. Quand on saute, elle rejoint le kart en douceur.
 */
const BACK = 176;
const UP = 34;
const OVER = 34;
/** Le temps de rejoindre le kart (s) */
const EASE = 1.1;

export class TourCamera {
  private readonly pose = planePose();
  private readonly eye = new Vector3();
  private readonly aim = new Vector3();
  private left = 0;
  private yaw = Number.NaN;

  /** Une image, à bord */
  film(
    camera: PerspectiveCamera,
    target: Vector3,
    plane: Mover,
    look: number,
    alpha: number,
    dt: number
  ) {
    const pose = plane.drawn(alpha, this.pose);
    // (elle suit ses virages avec un léger retard : on le voit se pencher)
    this.yaw = Number.isNaN(this.yaw)
      ? pose.turn
      : this.yaw + (pose.turn - this.yaw) * (1 - Math.exp(-dt * 3));
    if (Math.abs(this.yaw - pose.turn) > 1.2) {
      this.yaw = pose.turn;
    }
    const way = this.yaw + look;
    const high = PLANE_SIZES.tour.axis;
    this.aim.set(pose.x, -pose.y, pose.z + high * 0.75);
    this.eye.set(
      pose.x + Math.sin(way) * BACK,
      -pose.y - Math.cos(way) * BACK,
      Math.max(
        LEVEL + 14,
        pose.z + high * 0.6 + UP + OVER * Math.abs(look) * 0.4
      )
    );
    camera.position.copy(this.eye);
    target.copy(this.aim);
    camera.lookAt(target);
    this.left = EASE;
  }

  /** La caméra du kart est posée : elle y vient depuis l'avion */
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

  /** Emmené ailleurs : rien à rejoindre */
  cut() {
    this.left = 0;
    this.yaw = Number.NaN;
  }
}
