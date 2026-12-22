import { Camera, Object3D, Quaternion, Vector3 } from "three";
import { AntiGravity, SurfacePose } from "./antigravity";

/** The camera rolls with the surface smoothly (ms to catch up ~63 %) */
const CAMERA_ROLL_SMOOTHING = 140;

const Z = new Vector3(0, 0, 1);

/**
 * Lays the karts and the camera on an anti-gravity section: their flat places (as on
 * any circuit) turned round the road's way through the kart's flat place on the
 * ground (the pivot) to the surface's normal, and moved to the surface's point. The
 * kart at once, the camera smoothly (no jolt in and out of the section).
 */
export class AntiGravityRig {
  /** The last pose read (placeKart's) */
  readonly pose: SurfacePose = AntiGravity.blank();
  /** The road's pose under the camera (a ribbon: placeCamera) */
  private readonly cameraPose: SurfacePose = AntiGravity.blank();
  private readonly turn = new Quaternion();
  private readonly cameraTurn = new Quaternion();
  private readonly normal = new Vector3();
  private readonly shift = new Vector3();
  private readonly cameraNormal = new Vector3(0, 0, 1);
  private readonly cameraShift = new Vector3();
  private readonly pivot = new Vector3();
  private readonly offset = new Vector3();

  constructor(readonly track: AntiGravity) {}

  /**
   * The kart's object (its flat place already set: over (x, y) on the ground's height
   * `ground`) laid on the surface, turned to its normal. Its pose (this.pose), null off
   * the sections (the object left flat).
   */
  placeKart(
    obj: Object3D,
    x: number,
    y: number,
    ground: number
  ): SurfacePose | null {
    // (the ground's height: an `under` fold holds only the karts at its own)
    if (!this.track.pose(x, y, this.pose, ground)) {
      obj.quaternion.identity();
      return null;
    }
    const pose = this.pose;
    this.normal.set(pose.nx, pose.ny, pose.nz);
    AntiGravityRig.turnOf(pose, this.normal, this.turn);
    this.shift.set(pose.shiftX, -pose.shiftY, pose.lift);
    this.pivot.set(x, -y, ground);
    this.move(obj.position, this.turn, this.shift);
    obj.quaternion.copy(this.turn);
    return pose;
  }

  /**
   * The camera (its flat place set, looking at `target`) rolled with the surface
   * under the player's kart (its pose, null off the sections), smoothly; its up the
   * smoothed normal. The pivot: the kart's flat place on the ground. `follow`: its
   * shift and its roll taken at once, turned with the kart (the island's climbing
   * lanes: their shift runs with the kart up the wall, a smoothed one lagging behind
   * it, into the façade going up, far out from it coming down; a smoothed roll lagging
   * through the quarter pipes, the kart's sprite seen from another angle, growing an
   * instant past its size back on the ground. Their pipes' curve turns it smoothly)
   */
  placeCamera(
    camera: Camera,
    target: Vector3,
    x: number,
    y: number,
    ground: number,
    pose: SurfacePose | null,
    delta: number,
    follow = false
  ) {
    const step = 1 - Math.exp(-delta / CAMERA_ROLL_SMOOTHING);
    if (pose?.rigid) {
      // (a ribbon: the camera turned at once, upside down through a loop; its up the
      // road's normal. The target turned with the kart's frame; the camera with the
      // kart's in a loop, but on a rolled ribbon with the road's frame where it
      // stands behind the kart: turned with the kart's, a banked turn rolling in
      // (the road behind less rolled) rose between them and hid the kart — la
      // Station orbitale's west turn, 0 to −100° over ~75 px of a tight curve)
      const cx = camera.position.x;
      const cy = -camera.position.y;
      this.cameraShift.set(pose.shiftX, -pose.shiftY, pose.lift);
      AntiGravityRig.turnOf(pose, this.normal, this.cameraTurn);
      this.pivot.set(x, -y, ground);
      this.move(target, this.cameraTurn, this.cameraShift);
      const own =
        pose.rolled &&
        this.track.pose(cx, cy, this.cameraPose, ground) &&
        this.cameraPose.rolled
          ? this.cameraPose
          : pose;
      this.normal.set(own.nx, own.ny, own.nz);
      this.cameraNormal.copy(this.normal);
      if (own !== pose) {
        this.cameraShift.set(own.shiftX, -own.shiftY, own.lift);
        AntiGravityRig.turnOf(own, this.normal, this.cameraTurn);
        this.pivot.set(cx, -cy, ground);
      }
      this.move(camera.position, this.cameraTurn, this.cameraShift);
      camera.up.copy(this.cameraNormal);
      return;
    }
    if (pose) {
      this.normal.set(pose.nx, pose.ny, pose.nz);
      this.shift.set(pose.shiftX, -pose.shiftY, pose.lift);
    } else {
      this.normal.copy(Z);
      this.shift.set(0, 0, 0);
    }
    if (follow) {
      this.cameraNormal.copy(this.normal);
      this.cameraShift.copy(this.shift);
    } else {
      this.cameraNormal.lerp(this.normal, step).normalize();
      this.cameraShift.lerp(this.shift, step);
    }
    if (this.cameraNormal.z > 0.999_99 && this.cameraShift.lengthSq() < 1e-4) {
      this.cameraNormal.copy(Z);
      this.cameraShift.set(0, 0, 0);
      camera.up.copy(Z);
      return;
    }
    this.cameraTurn.setFromUnitVectors(Z, this.cameraNormal);
    this.pivot.set(x, -y, ground);
    this.move(camera.position, this.cameraTurn, this.cameraShift);
    this.move(target, this.cameraTurn, this.cameraShift);
    camera.up.copy(this.cameraNormal);
  }

  /**
   * The kart moved on the map by (dx, dy) and its ground by dz, drawn where it was
   * (the island's climbing lanes' seams): the camera's smoothed shift moved back as
   * much, the camera stays where it is
   */
  rebase(dx: number, dy: number, dz: number) {
    this.cameraShift.x -= dx;
    this.cameraShift.y += dy;
    this.cameraShift.z -= dz;
  }

  /** The camera's roll now (radians from upright: 0 off the sections) */
  get cameraRoll(): number {
    return Math.acos(Math.min(1, this.cameraNormal.z));
  }

  /** A pose's turn: a ribbon's whole rotation, else from up to its normal */
  static turnOf(pose: SurfacePose, normal: Vector3, out: Quaternion) {
    if (pose.rigid) {
      out.set(pose.qx ?? 0, pose.qy ?? 0, pose.qz ?? 0, pose.qw ?? 1);
    } else {
      out.setFromUnitVectors(Z, normal);
    }
    return out;
  }

  /** A point turned round the pivot and moved by the shift */
  private move(point: Vector3, turn: Quaternion, shift: Vector3) {
    this.offset.subVectors(point, this.pivot).applyQuaternion(turn);
    point.copy(this.pivot).add(shift).add(this.offset);
  }
}
