/**
 * Retro NG Kart — the pilots modelled in Blender (design/vehicles/blender/pilots.blend),
 * exported as .glb with a skeleton, shown in toon shading.
 *
 * Same handles as buildPilot in models.js (root, torso, head, arms…), but the parts
 * are bones of one skinned mesh: `pose()` drives them each frame — the torso and
 * head turned in the pilot's own axes, the hands kept on the steering wheel by a
 * two-bone IK (whatever the vehicle), the cape flapping in the wind of speed.
 *
 * Blender: the seat at the origin, front = -Y; the exporter turns it into +Z, y up,
 * as the game wants. Bone names: root, spine, chest, head, upperarm.L/R,
 * forearm.L/R, hand.L/R, thigh/shin/foot.L/R, cape_1…4.
 */
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";

/** The pilots that have a Blender model */
export const GLB_PILOTS = ["loki", "tooney", "turbo-tina", "nonna-nitro", "ninja-drift", "dark-bald", "hat-trick", "luna-star", "punk-fox", "captain-bolt", "rex-rumble", "chef-pepper"];

/** Loads every .glb pilot; a missing file is skipped (the code-built pilot stays) */
export async function loadGlbPilots(T) {
  const loader = new GLTFLoader();
  const out = {};
  await Promise.all(
    GLB_PILOTS.map(async (id) => {
      try {
        out[id] = await loader.loadAsync(`models/${id}.glb`);
      } catch {
        /* not exported yet */
      }
    }),
  );
  return out;
}

/** Light ramps: two flat steps for cloth and skin, a third, bright one for metals */
function ramps(T) {
  const make = (levels) => {
    const t = new T.DataTexture(new Uint8Array(levels.flatMap((v) => [v, v, v, 255])), levels.length, 1);
    t.minFilter = t.magFilter = T.NearestFilter;
    t.needsUpdate = true;
    return t;
  };
  return { cloth: make([120, 255]), metal: make([110, 230, 255, 255]) };
}
let RAMPS = null;
const MODEL_SCALE = 0.88;
const METALS = /steel|gold|shine/;

/** The bone named n (three.js drops the dots of Blender's names) */
const bone = (root, n) => root.getObjectByName(n) ?? root.getObjectByName(n.replace(/\./g, ""));

/**
 * A pilot from its .glb: sitting at the origin (the seat), hands reaching for the
 * steering wheel at `steer` (relative to the seat)
 */
export function glbPilot(T, gltf, steer) {
  RAMPS ??= ramps(T);
  const root = new T.Group();
  const model = SkeletonUtils.clone(gltf.scene);
  // a touch smaller than modelled, to sit in the karts (the IK targets stay in seat space)
  model.scale.setScalar(MODEL_SCALE);
  root.add(model);
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    o.castShadow = true;
    const toon = (m) =>
      new T.MeshToonMaterial({
        name: m.name,
        color: m.color,
        gradientMap: METALS.test(m.name) ? RAMPS.metal : RAMPS.cloth,
        // see-through glass (a helmet bubble): blended, after the opaque parts
        transparent: m.transparent || m.opacity < 1,
        opacity: m.opacity,
        depthWrite: !(m.transparent || m.opacity < 1),
      });
    o.material = Array.isArray(o.material) ? o.material.map(toon) : toon(o.material);
  });
  const B = (n) => bone(model, n);
  const bones = {
    spine: B("spine"),
    head: B("head"),
    arms: ["L", "R"].map((s) => ({ upper: B("upperarm." + s), fore: B("forearm." + s), hand: B("hand." + s), side: s === "L" ? 1 : -1 })),
    cape: [1, 2, 3, 4].map((i) => B("cape_" + i)).filter(Boolean),
    ears: ["L", "R"].map((s) => B("ear." + s)).filter(Boolean),
  };
  const all = [];
  model.traverse((o) => { if (o.isBone) all.push(o); });
  const rest = new Map(all.map((b) => [b, b.quaternion.clone()]));
  root.updateMatrixWorld(true);
  return {
    root,
    // the handles models.js pilots have; the animation goes through pose()
    torso: new T.Object3D(),
    head: new T.Object3D(),
    arms: [],
    ears: [],
    scarf: null,
    glb: { model, bones, rest, steer: steer.clone() },
  };
}

/* ------------------------------------------------------------- posing -- */

/** Turns a bone by q, a rotation given in world space, about its own pivot */
function turnWorld(T, b, q) {
  const pw = b.parent.getWorldQuaternion(new T.Quaternion());
  const local = pw.clone().invert().multiply(q).multiply(pw);
  b.quaternion.premultiply(local);
  b.updateMatrixWorld(true);
}

/** A rotation by an Euler given in the pilot's axes, as a world rotation */
function pilotEuler(T, root, x, y, z) {
  const rq = root.getWorldQuaternion(new T.Quaternion());
  const e = new T.Quaternion().setFromEuler(new T.Euler(x, y, z, "YXZ"));
  return rq.clone().multiply(e).multiply(rq.clone().invert());
}

/** Two-bone IK: the hand of `arm` onto `target` (world), the elbow kept on its side */
function reach(T, arm, target) {
  const { upper, fore, hand } = arm;
  const S = upper.getWorldPosition(new T.Vector3());
  const E = fore.getWorldPosition(new T.Vector3());
  const W = hand.getWorldPosition(new T.Vector3());
  const a = S.distanceTo(E), b = E.distanceTo(W);
  const toT = target.clone().sub(S);
  const d = Math.min(Math.max(toT.length(), Math.abs(a - b) + 1e-3), a + b - 1e-3);
  const n = toT.normalize();
  // the bend's side: where the elbow points now, off the shoulder→target line
  const pole = E.clone().sub(S);
  pole.sub(n.clone().multiplyScalar(pole.dot(n)));
  if (pole.lengthSq() < 1e-8) pole.set(0, -1, 0);
  pole.normalize();
  const cosA = (a * a + d * d - b * b) / (2 * a * d);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const E2 = S.clone().add(n.clone().multiplyScalar(a * cosA)).add(pole.multiplyScalar(a * sinA));
  turnWorld(T, upper, new T.Quaternion().setFromUnitVectors(E.clone().sub(S).normalize(), E2.clone().sub(S).normalize()));
  const E3 = fore.getWorldPosition(new T.Vector3());
  const W3 = hand.getWorldPosition(new T.Vector3());
  const T2 = S.clone().add(n.clone().multiplyScalar(d));
  turnWorld(T, fore, new T.Quaternion().setFromUnitVectors(W3.sub(E3).normalize(), T2.sub(E3).normalize()));
}

/**
 * Poses a .glb pilot for this frame. `o`: torso and head Eulers [x, y, z] in the
 * pilot's axes (as models.js pilots take them), `armsUp` 0…1 (victory), `wave`
 * (time), `speed` (the cape lifts with it), `wheel` (the steering wheel's turn:
 * the hands follow its rim)
 */
export function poseGlbPilot(T, pilot, o) {
  const { bones, rest, steer } = pilot.glb;
  for (const [b, q] of rest) b.quaternion.copy(q);
  pilot.root.updateMatrixWorld(true);
  const root = pilot.root;
  turnWorld(T, bones.spine, pilotEuler(T, root, ...o.torso));
  turnWorld(T, bones.head, pilotEuler(T, root, ...o.head));
  for (const arm of bones.arms) {
    // the hands on the rim, a little ahead of the wheel's centre, following its turn
    const ang = o.wheel * 0.9;
    const local = new T.Vector3(arm.side * 0.15 * Math.cos(ang), 0.02 - arm.side * 0.15 * Math.sin(ang) * 0.5, 0.02).add(steer);
    reach(T, arm, root.localToWorld(local));
    if (o.armsUp > 0) {
      turnWorld(T, arm.upper, pilotEuler(T, root, -2.4 * o.armsUp, 0, arm.side * 0.4 * o.armsUp));
      turnWorld(T, arm.fore, pilotEuler(T, root, 0.6 * o.armsUp * Math.sin(o.wave * 24), 0, 0));
    }
  }
  // long ears: pushed back by the wind, bouncing a little
  bones.ears.forEach((b, i) => {
    turnWorld(T, b, pilotEuler(T, root, -0.15 - Math.min(0.5, o.speed * 0.03) + Math.sin(o.wave * 7 + i) * 0.08, 0, 0));
  });
  // the cape: modelled flying back as at full speed; standing still it falls
  // down behind the seat; a wave runs down to its hem
  const lift = Math.min(1, o.speed / 14);
  bones.cape.forEach((b, i) => {
    const flap = Math.sin(o.wave * (6 + lift * 8) - i * 0.9) * (0.06 + 0.16 * lift) * (0.6 + i * 0.3);
    const roll = Math.sin(o.wave * 4.3 - i * 1.3) * 0.08 * (0.5 + lift);
    turnWorld(T, b, pilotEuler(T, root, -(i === 0 ? 0.55 : 0.3) * (1 - lift) + flap, 0, roll));
  });
}
