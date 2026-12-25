import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Matrix4,
  Quaternion,
  Skeleton,
  Vector3,
} from "three";
import { CARPE_LONG } from "./carpe-falls";

/**
 * Le corps de la Carpe céleste : une colonne vertébrale posée sur le chemin que sa tête
 * vient de suivre, comme un poisson dans l'eau. Le chemin est gardé tous les STEP px, avec
 * le côté gauche du corps à cet endroit (il ne vrille pas quand elle plonge tout droit).
 * Repère du dessin : x à l'est, y au nord, z vers le haut.
 */

/** Un point du chemin tous les tant (px), leur nombre */
const STEP = 3;
const COUNT = 96;
/** Ses vertèbres, une tous les tant (px du modèle, du museau à la queue) */
export const BONES = 16;
export const BONE_GAP = CARPE_LONG / (BONES - 1);

export class CarpeTrail {
  /** Le chemin, en anneau : place (x, y, z), côté gauche (x, y, z) */
  private readonly at = new Float32Array(COUNT * 6);
  private newest = 0;
  readonly head = new Vector3();
  private readonly way = new Vector3(0, 0, 1);
  private readonly left = new Vector3(1, 0, 0);
  private readonly want = new Vector3();
  private readonly step = new Vector3();

  /** Reparue en `head`, tournée vers `way` : son corps tout droit derrière elle */
  reset(head: Vector3, way: Vector3, left: Vector3) {
    this.head.copy(head);
    this.way.copy(way).normalize();
    this.left.copy(left);
    this.newest = 0;
    for (let k = 0; k < COUNT; k++) {
      const o = this.index(k);
      for (let i = 0; i < 3; i++) {
        this.at[o + i] =
          head.getComponent(i) - this.way.getComponent(i) * k * STEP;
        this.at[o + 3 + i] = left.getComponent(i);
      }
    }
  }

  /** Le `k`e point derrière la tête */
  private index(k: number): number {
    return ((this.newest + k) % COUNT) * 6;
  }

  /** La tête avance jusqu'en `to` ; `wall` : contre la cascade, le dos vers le kart */
  follow(to: Vector3, wall: boolean) {
    this.head.copy(to);
    for (let guard = 0; guard < COUNT; guard++) {
      const o = this.index(0);
      this.step.set(
        to.x - this.at[o],
        to.y - this.at[o + 1],
        to.z - this.at[o + 2]
      );
      const far = this.step.length();
      if (far < STEP) {
        return;
      }
      this.step.multiplyScalar(1 / far);
      this.way.copy(this.step);
      this.roll(wall);
      this.newest = (this.newest + COUNT - 1) % COUNT;
      const n = this.index(0);
      for (let i = 0; i < 3; i++) {
        this.at[n + i] = this.at[o + i] + this.step.getComponent(i) * STEP;
        this.at[n + 3 + i] = this.left.getComponent(i);
      }
    }
  }

  /** Son côté gauche suit sans vriller, et revient à plat quand elle nage à plat */
  private roll(wall: boolean) {
    const { left, way, want } = this;
    left.addScaledVector(way, -left.dot(way));
    if (wall) {
      want.set(way.z > 0 ? -1 : 1, 0, 0);
      left.lerp(want, 0.3);
    } else if (Math.abs(way.z) < 0.85) {
      want.set(-way.y, way.x, 0).normalize();
      left.lerp(want, 0.12);
    }
    if (left.lengthSq() < 0.01) {
      left.set(-way.y, way.x, 0.01);
    }
    left.normalize();
  }

  /** La place à `s` px derrière la tête ; `left` : son côté gauche là */
  sample(s: number, out: Vector3, left?: Vector3): Vector3 {
    const first = this.index(0);
    const gap = Math.hypot(
      this.head.x - this.at[first],
      this.head.y - this.at[first + 1],
      this.head.z - this.at[first + 2]
    );
    if (s <= gap) {
      const t = gap > 0 ? s / gap : 0;
      out.set(
        this.head.x + (this.at[first] - this.head.x) * t,
        this.head.y + (this.at[first + 1] - this.head.y) * t,
        this.head.z + (this.at[first + 2] - this.head.z) * t
      );
      left?.set(this.at[first + 3], this.at[first + 4], this.at[first + 5]);
      return out;
    }
    const k = Math.min(COUNT - 2, (s - gap) / STEP);
    const a = this.index(Math.floor(k));
    const b = this.index(Math.floor(k) + 1);
    const t = k - Math.floor(k);
    out.set(
      this.at[a] + (this.at[b] - this.at[a]) * t,
      this.at[a + 1] + (this.at[b + 1] - this.at[a + 1]) * t,
      this.at[a + 2] + (this.at[b + 2] - this.at[a + 2]) * t
    );
    left?.set(this.at[a + 3], this.at[a + 4], this.at[a + 5]);
    return out;
  }
}

/** Ses vertèbres, posées sur son chemin */
export class CarpeSpine {
  readonly bones: Bone[] = Array.from({ length: BONES }, () => new Bone());
  readonly skeleton: Skeleton;
  private readonly place = new Vector3();
  private readonly ahead = new Vector3();
  private readonly behind = new Vector3();
  private readonly left = new Vector3();
  private readonly up = new Vector3();
  private readonly basis = new Matrix4();

  constructor(readonly trail: CarpeTrail) {
    this.skeleton = new Skeleton(
      this.bones,
      this.bones.map((_, k) =>
        new Matrix4().makeTranslation(0, -k * BONE_GAP, 0)
      )
    );
  }

  /** `beat` : où en est son battement (rad), `wide` : son ampleur (px, à la queue) */
  pose(beat: number, wide: number) {
    const { trail, place, ahead, behind, left, up, basis } = this;
    for (const [k, bone] of this.bones.entries()) {
      const s = k * BONE_GAP;
      trail.sample(s, place, left);
      trail.sample(Math.max(0, s - 9), ahead);
      trail.sample(s + 9, behind);
      // (du museau vers la queue)
      behind.sub(ahead);
      if (behind.lengthSq() < 0.001) {
        behind.set(0, 1, 0);
      }
      behind.normalize();
      const t = s / CARPE_LONG;
      const phase = beat - t * 5.2;
      const swing = Math.sin(phase) * wide * (0.12 + t * t);
      left.addScaledVector(behind, -left.dot(behind)).normalize();
      // (le battement tourne aussi la vertèbre)
      const lean =
        (Math.cos(phase) * -5.2 * wide * (0.12 + t * t) +
          Math.sin(phase) * wide * 2 * t) /
        CARPE_LONG;
      place.addScaledVector(left, swing);
      behind.addScaledVector(left, lean).normalize();
      left.addScaledVector(behind, -left.dot(behind)).normalize();
      up.crossVectors(left, behind);
      basis.makeBasis(left, behind, up);
      bone.position.copy(place);
      bone.quaternion.setFromRotationMatrix(basis);
    }
  }

  /** La place et le sens d'une pièce tenue à `s` px du museau */
  hold(s: number, out: Vector3, turn: Quaternion) {
    const k = Math.min(BONES - 1, Math.max(0, Math.round(s / BONE_GAP)));
    const bone = this.bones[k];
    out.y -= k * BONE_GAP;
    out.applyQuaternion(bone.quaternion).add(bone.position);
    turn.copy(bone.quaternion);
  }
}

/** Chaque point du modèle suit les deux vertèbres dont il est le plus près */
export function boneWeights(geometry: BufferGeometry): BufferGeometry {
  const at = geometry.getAttribute("position");
  const index = new Uint16Array(at.count * 4);
  const weight = new Float32Array(at.count * 4);
  for (let k = 0; k < at.count; k++) {
    const s = Math.min(BONES - 1.001, Math.max(0, at.getY(k) / BONE_GAP));
    const low = Math.floor(s);
    index[k * 4] = low;
    index[k * 4 + 1] = low + 1;
    weight[k * 4] = 1 - (s - low);
    weight[k * 4 + 1] = s - low;
  }
  geometry.setAttribute("skinIndex", new BufferAttribute(index, 4));
  geometry.setAttribute("skinWeight", new BufferAttribute(weight, 4));
  return geometry;
}

/** Un modèle plié une fois pour toutes en arc de cercle (celle qui attend, de loin) */
export function bent(geometry: BufferGeometry, radius: number): BufferGeometry {
  const at = geometry.getAttribute("position");
  for (let k = 0; k < at.count; k++) {
    const a = at.getY(k) / radius;
    const r = radius + at.getX(k);
    at.setXYZ(k, Math.cos(a) * r, Math.sin(a) * r, at.getZ(k));
  }
  at.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}
