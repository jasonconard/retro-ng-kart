import {
  Box3,
  Matrix4,
  Mesh,
  Object3D,
  Quaternion,
  Vector3,
} from "three/webgpu";

/**
 * The pilot's hands on the wheel's rim (or on a motorbike's bar): where the wrist goes and
 * how the hand turns, its fingers wrapped round it, for any vehicle and any turn of the
 * wheel. The hands' own shape: design/vehicles/blender/body_kit.py « hand »
 */

/** The rim held in the hand (m, the pilot's model): ahead of the wrist, beside the palm */
const HOLD_AHEAD = 0.045;
const HOLD_BESIDE = 0.045;
/** Half the thickness of a rim; how far from a bar's end its grip is held */
const RIM = 0.022;
const BAR_HOLD = 0.045;

/** What there is to hold: the grip's place on the wheel (its left side, the wheel's axes) */
export interface Grip {
  at: Vector3;
  /** A motorbike's bar: held from above, the thumbs inwards */
  bar: boolean;
  /** A round rim: the hands slide along it in the turns */
  ring: boolean;
  /** The wheel's own tilt (rad, about x) */
  tilt: number;
}

/** Measures the wheel (its object, unturned) */
export function gripOf(steer: Object3D, bar: boolean): Grip {
  const p = new Vector3();
  const points: Vector3[] = [];
  steer.traverse((o) => {
    const at = (o as Mesh).isMesh
      ? (o as Mesh).geometry.getAttribute("position")
      : null;
    for (let i = 0; at && i < at.count; i++) {
      p.fromBufferAttribute(at, i);
      if (o !== steer) {
        o.updateMatrix();
        p.applyMatrix4(o.matrix);
      }
      points.push(p.clone());
    }
  });
  const reach = points.reduce((most, { x }) => Math.max(most, x), 0);
  const at = new Vector3(Math.max(0.06, reach - (bar ? BAR_HOLD : RIM)), 0, 0);
  if (bar && points.length > 0) {
    // (the bar may rise and bend back: the middle of its end)
    const end = new Box3().setFromPoints(
      points.filter(({ x }) => x > reach - BAR_HOLD * 2)
    );
    const middle = end.getCenter(new Vector3());
    at.setY(middle.y).setZ(middle.z);
  }
  const high = points.reduce((most, { y }) => Math.max(most, y), 0);
  const ring = !bar && high > reach * 0.8;
  return { at, bar, ring, tilt: (steer.userData["base"] as number) ?? 0 };
}

/** The hand at rest in the pilot's axes: ahead, towards the little finger, its back */
function handBasis(side: number, out: Matrix4): Matrix4 {
  const ahead = new Vector3(-0.27 * side, 0.14, 1).normalize();
  const back = new Vector3(side, 0, 0);
  back.addScaledVector(ahead, -back.dot(ahead)).normalize();
  const little = new Vector3().crossVectors(ahead, back).multiplyScalar(side);
  if (little.y > 0) {
    little.negate();
  }
  return out.makeBasis(ahead, little, back);
}

/** One hand's hold, worked out once: from its rest to the wheel's axes */
export interface Hold {
  turn: Quaternion;
  wrist: Vector3;
}

/** `scale`: the pilot's model's */
export function holdOf(grip: Grip, side: number, scale: number): Hold {
  const ahead = new Vector3(0, 0, 1);
  const little = grip.bar ? new Vector3(side, 0, 0) : new Vector3(0, -1, 0);
  const back = grip.bar ? new Vector3(0, 1, 0) : new Vector3(side, 0, 0);
  const wanted = new Matrix4().makeBasis(ahead, little, back);
  const rest = handBasis(side, new Matrix4());
  return {
    turn: new Quaternion().setFromRotationMatrix(
      wanted.multiply(rest.transpose())
    ),
    wrist: new Vector3(grip.at.x * side, grip.at.y, grip.at.z)
      .addScaledVector(ahead, -HOLD_AHEAD * scale)
      .addScaledVector(back, HOLD_BESIDE * scale),
  };
}

const TILT = new Quaternion();
const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);

/** On a round rim, the hands follow this share of its turn */
const SLIDE = 0.5;

/** The hands' turn with the wheel now, in the pilot's axes (as kart3d.ts turns its object) */
export function wheelTurn(grip: Grip, wheel: number, out: Quaternion) {
  return out
    .setFromAxisAngle(X, grip.tilt)
    .multiply(TILT.setFromAxisAngle(Z, -wheel * (grip.ring ? SLIDE : 1)));
}
