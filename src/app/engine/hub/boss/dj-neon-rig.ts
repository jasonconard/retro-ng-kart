import {
  BufferGeometry,
  DoubleSide,
  Group,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  Object3D,
} from "three";
import { ramps } from "./wukong-view";

/**
 * Le corps de DJ Néon : les morceaux de son modèle (assets/models/boss-dj-neon.glb,
 * design/boss/blender/dj_neon_kit.py), chacun à son articulation, tenus par un squelette
 * fait ici. Pas de jambes : des anneaux de lumière. Une crête de sept barres, qui montent
 * et descendent avec le morceau. Rien n'est créé après sa construction.
 */

/** Ses articulations : le morceau, son parent (dans l'ordre des parents) */
const JOINTS = [
  ["torso", null],
  ["head", "torso"],
  ["upperL", "torso"],
  ["foreL", "upperL"],
  ["handL", "foreL"],
  ["upperR", "torso"],
  ["foreR", "upperR"],
  ["handR", "foreR"],
] as const;
/** Ce qui luit, sur le même joint qu'un morceau */
const LIT = [
  ["torso_glow", "torso"],
  ["tail_glow", "torso"],
  ["head_glow", "head"],
  ["foreL_glow", "foreL"],
  ["foreR_glow", "foreR"],
] as const;
export const CREST = 7;

type JointName = (typeof JOINTS)[number][0];

/** Où il en est : ses angles (rad), sa hauteur (px) ; tout glisse vers `want` */
export const ANGLES = [
  "lean",
  "sway",
  "twist",
  "nod",
  "look",
  "tilt",
  "liftL",
  "liftR",
  "wideL",
  "wideR",
  "bendL",
  "bendR",
  "turnL",
  "turnR",
  "rise",
] as const;
export type Pose = Record<(typeof ANGLES)[number], number>;
export const still = (): Pose =>
  Object.fromEntries(ANGLES.map((name) => [name, 0])) as Pose;

export interface NeonSkins {
  /** Ce qui a de la matière, ce qui luit, sa crête (une par barre, tour à tour) */
  solid: Material;
  glow: Material;
  crest: readonly Material[];
}

export class NeonRig {
  readonly root = new Group();
  readonly pose = still();
  private readonly joints = new Map<JointName, Group>();
  private readonly eyes: Mesh[] = [];
  private readonly bars: Mesh[] = [];
  private readonly base: number;

  constructor(scene: Object3D, skins: NeonSkins) {
    const take = (name: string) =>
      scene.getObjectByName(`Neon_${name}`) as Mesh | undefined;
    const at = new Map<string, [number, number, number]>();
    for (const [name, parent] of JOINTS) {
      const part = take(name);
      const joint = new Group();
      const { x, y, z } = part?.position ?? joint.position;
      at.set(name, [x, y, z]);
      const from = (parent && at.get(parent)) || [0, 0, 0];
      joint.position.set(x - from[0], y - from[1], z - from[2]);
      if (part) {
        joint.add(this.mesh(part.geometry, skins.solid));
      }
      (parent ? this.joints.get(parent)! : this.root).add(joint);
      this.joints.set(name, joint);
    }
    for (const [name, joint] of LIT) {
      const part = take(name);
      if (part) {
        this.joints.get(joint)!.add(this.mesh(part.geometry, skins.glow));
      }
    }
    const head = this.joints.get("head")!;
    const [hx, hy, hz] = at.get("head")!;
    for (const name of ["eyeL_glow", "eyeR_glow"]) {
      const part = take(name);
      if (part) {
        const eye = this.mesh(part.geometry, skins.glow);
        const { x, y, z } = part.position;
        eye.position.set(x - hx, y - hy, z - hz);
        head.add(eye);
        this.eyes.push(eye);
      }
    }
    const crest = take("crest_glow");
    for (let k = 0; crest && k < CREST; k++) {
      const bar = this.mesh(
        crest.geometry,
        skins.crest[k % skins.crest.length]
      );
      const arch = Math.sin((k / (CREST - 1)) * Math.PI);
      bar.position.set(-hx, 63.4 + 2.2 * arch - hy, 7.4 - k * 2.6 - hz);
      head.add(bar);
      this.bars.push(bar);
    }
    this.base = this.joints.get("torso")!.position.y;
  }

  private mesh(geometry: BufferGeometry, material: Material): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Une barre de sa crête (px) */
  bar(k: number, tall: number) {
    const one = this.bars[k];
    if (one) {
      one.scale.y = Math.max(0.6, tall);
    }
  }

  /** Ses yeux : 1 grands ouverts, 0 fermés */
  look(open: number) {
    for (const eye of this.eyes) {
      eye.scale.y = Math.max(0.12, open);
    }
  }

  /** Vers `want`, d'autant plus vite que `share` est grand (0..1) */
  toward(want: Pose, share: number) {
    for (const name of ANGLES) {
      this.pose[name] += (want[name] - this.pose[name]) * share;
    }
  }

  copy(other: NeonRig) {
    for (const name of ANGLES) {
      this.pose[name] = other.pose[name];
    }
  }

  apply() {
    const { pose, joints } = this;
    const torso = joints.get("torso")!;
    torso.position.y = this.base + pose.rise;
    torso.rotation.set(pose.lean, pose.twist, pose.sway);
    joints.get("head")!.rotation.set(pose.nod, pose.look, pose.tilt);
    // (lever un bras : vers l'avant puis le haut ; l'écarter : du corps)
    joints.get("upperL")!.rotation.set(-pose.liftL, 0, pose.wideL);
    joints.get("upperR")!.rotation.set(-pose.liftR, 0, -pose.wideR);
    joints.get("foreL")!.rotation.set(-pose.bendL, 0, 0);
    joints.get("foreR")!.rotation.set(-pose.bendR, 0, 0);
    joints.get("handL")!.rotation.set(0, pose.turnL, 0);
    joints.get("handR")!.rotation.set(0, pose.turnR, 0);
  }
}

/** Lui, de loin, qui joue au-dessus de l'héliport (boss-markers.ts) : face à l'ouest */
export function neonAsleep(scene: Object3D): Object3D {
  const all = new Group();
  const rig = new NeonRig(scene, {
    solid: new MeshToonMaterial({
      vertexColors: true,
      gradientMap: ramps().cloth,
      side: DoubleSide,
    }),
    glow: new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
    crest: [new MeshBasicMaterial({ vertexColors: true })],
  });
  for (let k = 0; k < CREST; k++) {
    rig.bar(k, [6, 9, 12, 10, 13, 8, 5][k]);
  }
  rig.pose.liftR = 1.9;
  rig.pose.bendR = 0.5;
  rig.pose.wideL = 0.5;
  rig.pose.nod = -0.1;
  rig.apply();
  rig.root.rotation.y = -Math.PI / 2;
  all.add(rig.root);
  return all;
}
