import { Object3D, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { CAMERA_FOCUS, CAMERA_HEIGHT } from "../../kart.constants";
import { CLIMB_OUT, ClimbWall, wallAxes, wallPoint, wallTop } from "./climber";

/**
 * Le kart couché sur une paroi, et sa caméra. Le jeu dessine toujours un kart à plat (son
 * objet, sa caméra derrière lui) ; ici, le tout bascule autour de l'horizontale de la
 * paroi : le kart d'un quart de tour, la caméra un peu moins (le ciel et le sol restent
 * lisibles), chacun à son rythme, sans à-coup à l'accroche ni sur la corniche.
 */

/** La bascule du kart, celle de la caméra : leur temps (ms) */
const TILT_TIME = 120;
const CAMERA_TIME = 230;
/** De combien la caméra bascule (part d'un quart de tour) */
const CAMERA_TILT = 0.78;
const BACK = -11;
/** Au-dessus du sol, et devant la paroi, au moins (px) */
const CLEAR = 3;
/** La moitié d'un kart : au pied, il ne s'enfonce pas dans le sol en basculant */
const HALF = 4.5;

const QUARTER = Math.PI / 2;

/** L'axe de la bascule : l'horizontale de la paroi (monde : y au nord) */
export function wallAxis(wall: ClimbWall, out: Vector3): Vector3 {
  // (« devant » devient « en haut », « en haut » devient « hors de la paroi »)
  const { fx, fy } = wallAxes(wall);
  return out.set(-fy, -fx, 0);
}

export class ClimbRig {
  /** De combien le kart, la caméra, ont basculé (0 : à plat, 1) */
  tilt = 0;
  lean = 0;
  private readonly axis = new Vector3();
  private readonly turn = new Quaternion();
  private readonly foot = new Vector3();
  private readonly shown = new Vector3(Number.NaN, 0, 0);
  private readonly lag = new Vector3();
  private readonly eye = new Vector3();
  private readonly look = new Vector3();
  private readonly up = new Vector3();
  private readonly ahead = new Vector3();

  get active(): boolean {
    return this.tilt > 0.001 || this.lean > 0.001;
  }

  reset() {
    this.tilt = 0;
    this.lean = 0;
    this.shown.x = Number.NaN;
  }

  /**
   * Après la pose à plat : `obj` et `camera` (leur cible `target`) basculés. (x, y, h) :
   * le kart ; `rotation` : son cap (degrés)
   */
  place(
    wall: ClimbWall | null,
    on: boolean,
    obj: Object3D,
    camera: PerspectiveCamera,
    target: Vector3,
    kart: { x: number; y: number; h: number; rotation: number },
    ground: number,
    delta: number,
    first: boolean
  ) {
    const goal = on && wall ? 1 : 0;
    this.tilt += (goal - this.tilt) * (1 - Math.exp(-delta / TILT_TIME));
    this.lean += (goal - this.lean) * (1 - Math.exp(-delta / CAMERA_TIME));
    if (!wall || (goal === 0 && this.tilt < 0.004 && this.lean < 0.004)) {
      this.reset();
      return;
    }
    const k = wall.scale ?? 1;
    const base = layOnWall(obj, wall, kart, this.tilt, ground, this.foot);
    // (d'une image à l'autre : le saut de l'arête rattrapé en douceur)
    if (Number.isNaN(this.shown.x)) {
      this.lag.set(0, 0, 0);
    } else {
      this.lag.copy(this.shown).sub(base);
      const far = this.lag.length();
      this.lag.multiplyScalar(
        far > 60 * k || far < 3 * k ? 0 : Math.exp(-delta / TILT_TIME)
      );
    }
    obj.position.add(this.lag);
    base.add(this.lag);
    this.shown.copy(base);
    this.camera(wall, camera, target, kart.rotation, base, ground, first);
  }

  private camera(
    wall: ClimbWall,
    camera: PerspectiveCamera,
    target: Vector3,
    rotation: number,
    base: Vector3,
    ground: number,
    first: boolean
  ) {
    const a = (rotation * Math.PI) / 180;
    this.ahead.set(Math.sin(a), -Math.cos(a), 0);
    const share = this.lean * (first ? 1 : CAMERA_TILT);
    this.turn.setFromAxisAngle(wallAxis(wall, this.axis), QUARTER * share);
    const size = wall.scale ?? 1;
    const clear = CLEAR * size;
    const height = (first ? 6 : CAMERA_HEIGHT + 2) * size;
    this.eye
      .copy(this.ahead)
      .multiplyScalar((first ? 0.6 : BACK) * size)
      .setZ(height)
      .applyQuaternion(this.turn)
      .add(base);
    this.look
      .copy(this.ahead)
      .multiplyScalar(CAMERA_FOCUS * size)
      .applyQuaternion(this.turn)
      .add(base);
    const k = Math.min(1, this.lean * 1.15);
    const at = camera.position.lerp(this.eye, k);
    // (ni sous le sol, ni dans la paroi : devant elle, ou au-dessus une fois en haut)
    at.z = Math.max(at.z, ground + clear);
    const { u, d } = wallPoint(wall, at.x, -at.y);
    const top = wallTop(wall) + clear;
    if (
      d > -clear &&
      d < wall.depth &&
      Math.abs(u) < wall.rock / 2 &&
      at.z < top
    ) {
      if (base.z < wallTop(wall) - size) {
        const { fx, fy } = wallAxes(wall);
        at.x -= fx * (d + clear);
        at.y += fy * (d + clear);
      } else {
        at.z = top;
      }
    }
    target.lerp(this.look, k);
    camera.up.copy(this.up.set(0, 0, 1).applyQuaternion(this.turn));
  }
}

const AXIS = new Vector3();
const TURN = new Quaternion();

/**
 * L'objet d'un kart, posé à plat en `kart`, couché sur la paroi de `tilt` (0..1) ; rend
 * le point où ses roues touchent (`out`). Le joueur, et les karts des autres en ligne
 */
export function layOnWall(
  obj: Object3D,
  wall: ClimbWall,
  kart: { x: number; y: number; h: number },
  tilt: number,
  ground: number,
  out: Vector3
): Vector3 {
  const { fx, fy } = wallAxes(wall);
  const k = wall.scale ?? 1;
  const over = Math.max(0, HALF * k * tilt - Math.max(0, kart.h - ground));
  out.set(
    kart.x + fx * CLIMB_OUT * k * tilt,
    -kart.y - fy * CLIMB_OUT * k * tilt,
    kart.h + over
  );
  TURN.setFromAxisAngle(wallAxis(wall, AXIS), QUARTER * tilt);
  obj.position.x -= kart.x;
  obj.position.y += kart.y;
  obj.position.z -= kart.h;
  obj.position.applyQuaternion(TURN).add(out);
  obj.quaternion.copy(TURN);
  return out;
}
