import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Material,
  Mesh,
  Object3D,
  Sprite,
  SpriteMaterial,
  Vector3,
} from "three";
import { INK } from "./item-art";
import type { AuraPose } from "./item-auras";
import { ITEM_ORDER, clawGeometry } from "./item-models";

/**
 * The snatch (docs/nuit/2027-01-02-retouches.html, the player's choice): a grapple at
 * the end of its rope turns over the kart, wider and faster, up to the kart it robs,
 * shuts on its object and brings it back. An effect only: the object changes hands at
 * once (Powers.use). Each is made once and used again.
 */
export const LASSO = {
  /** Its turns, how long they last, how long it comes back (ms) */
  turns: 2.5,
  spin: 620,
  back: 360,
  /** How wide it turns, at first and at last (px), when it is let go (its share) */
  near: 4,
  wide: 10,
  loose: 0.72,
  /** Nobody to rob: how far it goes ahead (px) */
  empty: 26,
  /** The claw's size, its height as it starts and as it catches (px) */
  size: 1.7,
  high: 8,
  low: 4.5,
  /** Where the rope is held, over the kart (px) */
  hand: 4.5,
} as const;
/** The rope: its points, its sides, its radius and its ink's (px) */
const ROPE = { points: 16, sides: 6, radius: 0.2, ink: 0.36 } as const;
const TAU = Math.PI * 2;
const DOWN = new Vector3(0, -1, 0);

interface Lasso {
  claw: Mesh;
  shut: Mesh;
  rope: Mesh;
  loot: Sprite;
}

interface Throw {
  lasso: Lasso;
  at: number;
  /** The kart robbed (null: nobody in reach) */
  prey: object | null;
  caught: boolean;
  smokeAt: number;
}

/** What a throw tells its owner this frame */
export interface LassoStep {
  /** Where the claw is (the world's) */
  spot: Vector3;
  /** It shuts on its object now (once) */
  catches: boolean;
  /** A puff of smoke behind it now */
  smokes: boolean;
}

export class Lassos {
  private readonly thrown = new Map<object, Throw>();
  private readonly idle: Lasso[] = [];
  private shapes: { open: BufferGeometry; shut: BufferGeometry } | null = null;
  private readonly ropes: BufferGeometry[] = [];
  private readonly x = new Vector3();
  private readonly y = new Vector3();
  private readonly z = new Vector3();
  private readonly hand = new Vector3();
  private readonly goal = new Vector3();
  private readonly out = new Vector3();
  private readonly middle = new Vector3();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly step: LassoStep = {
    spot: new Vector3(),
    catches: false,
    smokes: false,
  };

  constructor(
    private readonly scene: Object3D,
    /** The claw's material (the items'), the rope's (flat colours by vertex) */
    private readonly looks: () => { claw: Material; rope: Material }
  ) {}

  /** Thrown by `kart` at `prey` (null: nobody); `loot`: what it brings back */
  throw(
    kart: object,
    prey: object | null,
    loot: SpriteMaterial | null,
    now: number
  ) {
    const before = this.thrown.get(kart);
    if (before) {
      this.putAway(kart, before);
    }
    const lasso = this.idle.pop() ?? this.make();
    if (loot) {
      lasso.loot.material = loot;
    }
    lasso.loot.visible = false;
    for (const part of parts(lasso)) {
      this.scene.add(part);
    }
    this.thrown.set(kart, {
      lasso,
      at: now,
      prey: loot ? prey : null,
      caught: false,
      smokeAt: now,
    });
  }

  /** The kart it robs, while it is out (undefined: none out) */
  preyOf(kart: object): object | null | undefined {
    return this.thrown.get(kart)?.prey;
  }

  /** A frame of the kart's throw; `prey`: where its prey is. Null: none, or over */
  show(
    kart: object,
    now: number,
    pose: AuraPose,
    prey: Vector3 | null
  ): LassoStep | null {
    const one = this.thrown.get(kart);
    if (!one) {
      return null;
    }
    const age = now - one.at;
    if (age >= LASSO.spin + LASSO.back || age < 0) {
      this.putAway(kart, one);
      return null;
    }
    const { lasso } = one;
    const { spot } = this.step;
    this.x.set(1, 0, 0).applyQuaternion(pose.quaternion);
    this.y.set(0, 1, 0).applyQuaternion(pose.quaternion);
    this.z.set(0, 0, 1).applyQuaternion(pose.quaternion);
    this.hand.copy(pose.position).addScaledVector(this.y, LASSO.hand);
    // (from the kart to its prey, in the kart's axes: where the turns end)
    this.goal.copy(prey ?? pose.position);
    if (!prey) {
      this.goal.addScaledVector(this.z, -LASSO.empty);
    }
    this.out.copy(this.goal).sub(pose.position);
    const gx = this.out.dot(this.x);
    const gy = this.out.dot(this.y);
    const gz = this.out.dot(this.z);
    const reach = Math.hypot(gx, gz);
    const end = Math.atan2(gz, gx);
    const back = age - LASSO.spin;
    if (back < 0) {
      const u = age / LASSO.spin;
      // (round the kart, in front of the camera, then let go to its prey)
      const wide = Math.max(0, (u - LASSO.loose) / (1 - LASSO.loose)) ** 2;
      const near = LASSO.near + (LASSO.wide - LASSO.near) * u;
      // (faster and faster)
      const angle = end - (1 - u ** 1.4) * LASSO.turns * TAU;
      const r = near + (reach - near) * wide;
      const height = LASSO.high + (LASSO.low - LASSO.high + gy) * wide;
      spot
        .copy(pose.position)
        .addScaledVector(this.x, Math.cos(angle) * r)
        .addScaledVector(this.z, Math.sin(angle) * r)
        .addScaledVector(this.y, height);
    } else {
      const u = (back / LASSO.back) ** 2;
      spot
        .copy(this.goal)
        .addScaledVector(this.y, LASSO.low)
        .lerp(this.hand, u)
        .addScaledVector(this.y, Math.sin(u * Math.PI) * 4);
    }
    this.step.catches = back >= 0 && !one.caught && one.prey !== null;
    one.caught ||= back >= 0;
    this.step.smokes = back < 0 && now >= one.smokeAt;
    if (this.step.smokes) {
      one.smokeAt = now + 45;
    }
    // (its jaws away from the hand)
    this.out.copy(spot).sub(this.hand);
    const length = this.out.length() || 1;
    this.out.divideScalar(length);
    lasso.claw.visible = back < 0;
    lasso.shut.visible = back >= 0;
    const claw = back < 0 ? lasso.claw : lasso.shut;
    claw.position.copy(spot);
    claw.quaternion.setFromUnitVectors(DOWN, this.out);
    claw.scale.setScalar(LASSO.size);
    lasso.loot.visible = back >= 0 && one.prey !== null;
    lasso.loot.position.copy(spot).addScaledVector(this.out, 1.6);
    this.layRope(lasso.rope, spot, back < 0 ? Math.min(6, length * 0.16) : 0);
    return this.step;
  }

  /** A pause over (`waited` ms) */
  shift(waited: number) {
    for (const one of this.thrown.values()) {
      one.at += waited;
      one.smokeAt += waited;
    }
  }

  /** One of each, ready before the first is thrown */
  samples(): Mesh[] {
    const { claw, shut, rope } = this.make();
    return [claw, shut, rope];
  }

  dispose() {
    for (const [kart, one] of this.thrown) {
      this.putAway(kart, one);
    }
    this.idle.length = 0;
    this.shapes?.open.dispose();
    this.shapes?.shut.dispose();
    this.shapes = null;
    for (const rope of this.ropes) {
      rope.dispose();
    }
    this.ropes.length = 0;
  }

  private putAway(kart: object, one: Throw) {
    for (const part of parts(one.lasso)) {
      part.removeFromParent();
    }
    this.thrown.delete(kart);
    this.idle.push(one.lasso);
  }

  private make(): Lasso {
    this.shapes ??= { open: clawGeometry(1), shut: clawGeometry(0.1) };
    const { claw, rope } = this.looks();
    const shape = ropeGeometry();
    this.ropes.push(shape);
    const lasso: Lasso = {
      claw: new Mesh(this.shapes.open, claw),
      shut: new Mesh(this.shapes.shut, claw),
      rope: new Mesh(shape, rope),
      loot: new Sprite(),
    };
    for (const part of parts(lasso)) {
      part.renderOrder = ITEM_ORDER;
    }
    // (its points move: never culled by the sphere of its first shape)
    lasso.rope.frustumCulled = false;
    lasso.loot.scale.setScalar(4.2);
    return lasso;
  }

  /** The rope from the hand to `end`, bent aside by `bend` px */
  private layRope(rope: Mesh, end: Vector3, bend: number) {
    const position = rope.geometry.getAttribute("position") as BufferAttribute;
    this.middle
      .crossVectors(this.y, this.out)
      .multiplyScalar(bend)
      .addScaledVector(this.hand, 0.5)
      .addScaledVector(end, 0.5);
    // (its two ways across: one aside, one up)
    this.a.crossVectors(this.out, this.y);
    if (this.a.lengthSq() < 1e-4) {
      this.a.copy(this.x);
    }
    this.a.normalize();
    this.b.crossVectors(this.a, this.out).normalize();
    const { points, sides } = ROPE;
    for (let skin = 0; skin < 2; skin++) {
      const radius = skin ? ROPE.ink : ROPE.radius;
      for (let i = 0; i < points; i++) {
        const u = i / (points - 1);
        const [p, q, r] = [(1 - u) ** 2, 2 * u * (1 - u), u * u];
        const cx = this.hand.x * p + this.middle.x * q + end.x * r;
        const cy = this.hand.y * p + this.middle.y * q + end.y * r;
        const cz = this.hand.z * p + this.middle.z * q + end.z * r;
        for (let j = 0; j < sides; j++) {
          const c = Math.cos((j / sides) * TAU) * radius;
          const s = Math.sin((j / sides) * TAU) * radius;
          position.setXYZ(
            (skin * points + i) * sides + j,
            cx + this.a.x * c + this.b.x * s,
            cy + this.a.y * c + this.b.y * s,
            cz + this.a.z * c + this.b.z * s
          );
        }
      }
    }
    position.needsUpdate = true;
  }
}

const parts = (lasso: Lasso): (Mesh | Sprite)[] => [
  lasso.claw,
  lasso.shut,
  lasso.rope,
  lasso.loot,
];

/** A rope and its ink (inside out: only its far side shows), its points to be laid */
function ropeGeometry(): BufferGeometry {
  const { points, sides } = ROPE;
  const count = points * sides;
  const colors = new Float32Array(count * 2 * 3);
  const index: number[] = [];
  const tint = new Color();
  for (let skin = 0; skin < 2; skin++) {
    tint.set(skin ? INK : "#d99a55");
    for (let i = 0; i < count; i++) {
      tint.toArray(colors, (skin * count + i) * 3);
    }
    for (let i = 0; i < points - 1; i++) {
      for (let j = 0; j < sides; j++) {
        const a = skin * count + i * sides + j;
        const b = skin * count + i * sides + ((j + 1) % sides);
        const [c, d] = [a + sides, b + sides];
        index.push(...(skin ? [a, b, c, b, d, c] : [a, c, b, b, c, d]));
      }
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(count * 2 * 3), 3)
  );
  shape.setAttribute("color", new BufferAttribute(colors, 3));
  shape.setIndex(index);
  return shape;
}
