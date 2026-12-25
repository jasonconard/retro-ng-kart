import {
  BufferGeometry,
  Group,
  Material,
  Mesh,
  Object3D,
  Vector3,
} from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

/**
 * Le corps du Capitaine fantôme : les morceaux de son modèle (assets/models/
 * boss-capitaine.glb), chacun à son articulation, tenus par un squelette fait ici. Il n'a
 * pas de jambes : trois langues de flamme verte ondulent sous son manteau. Rien n'est
 * créé après sa construction (capitaine-view.spec.ts).
 */

/** Ses articulations : le morceau, son parent (dans l'ordre des parents) */
const JOINTS = [
  ["hips", null],
  ["torso", "hips"],
  ["head", "torso"],
  ["armL", "torso"],
  ["foreL", "armL"],
  ["armR", "torso"],
  ["foreR", "armR"],
  ["sabre", "foreR"],
  ["tail0", "hips"],
  ["tail1", "hips"],
  ["tail2", "hips"],
] as const;
/** Ce qui luit, sur le même joint qu'un morceau */
const LIT = [
  ["lamp", "torso"],
  ["eyes", "head"],
] as const;
const FLAMES: readonly string[] = ["tail0", "tail1", "tail2"];

type JointName = (typeof JOINTS)[number][0];

/** Où il en est : ses angles (rad), sa hauteur (px) ; tout glisse vers `want` */
export const ANGLES = [
  "lean",
  "sway",
  "twist",
  "nod",
  "look",
  "armL",
  "armR",
  "wideL",
  "wideR",
  "foreL",
  "foreR",
  "blade",
  "rise",
] as const;
export type AngleName = (typeof ANGLES)[number];
export type Pose = Record<AngleName, number>;

export const still = (): Pose =>
  Object.fromEntries(ANGLES.map((name) => [name, 0])) as Pose;

export class CapitaineRig {
  readonly angles = still();
  readonly want = still();
  readonly body = new Group();
  /** Un coup vient de porter (1), il s'en remet (0) */
  flinch = 0;
  /** Son poing gauche, d'où part la chaîne ; sa lampe */
  readonly fist = new Object3D();
  readonly lamp = new Object3D();
  private readonly joints = new Map<string, Object3D>();

  constructor(root: Group, model: GLTF, cloth: Material, lit: Material) {
    const part = (name: string) =>
      model.scene.getObjectByName("Capitaine_" + name) as Mesh | undefined;
    const place = (name: string) => part(name)?.position ?? new Vector3();
    const mesh = (name: string, material: Material) => {
      const one = new Mesh(
        part(name)?.geometry ?? new BufferGeometry(),
        material
      );
      one.frustumCulled = false;
      return one;
    };
    for (const [name, parent] of JOINTS) {
      const joint = new Object3D();
      joint.position.copy(place(name));
      if (parent) {
        joint.position.sub(place(parent));
        this.joints.get(parent)!.add(joint);
      } else {
        this.body.add(joint);
      }
      joint.add(mesh(name, FLAMES.includes(name) ? lit : cloth));
      this.joints.set(name, joint);
    }
    for (const [name, parent] of LIT) {
      const one = mesh(name, lit);
      one.position.copy(place(name)).sub(place(parent));
      this.joints.get(parent)!.add(one);
    }
    this.lamp.position.copy(place("lamp")).sub(place("torso"));
    this.joints.get("torso")!.add(this.lamp);
    this.fist.position.set(1.8, -14, 5.6);
    this.joints.get("foreL")!.add(this.fist);
    // (le modèle : haut en y, devant en z ; la carte : haut en z)
    this.body.rotation.order = "ZXY";
    this.body.rotation.x = Math.PI / 2;
    root.add(this.body);
  }

  /** Ses angles glissent vers ceux voulus : `rate` par seconde */
  settle(dt: number, rate: number) {
    const k = 1 - Math.exp(-dt * rate);
    for (const name of ANGLES) {
      this.angles[name] += (this.want[name] - this.angles[name]) * k;
    }
  }

  /** Posé là, tourné vers `facing` ; `wide`, `tall` : il s'étire dans sa flamme */
  stand(
    x: number,
    y: number,
    z: number,
    facing: number,
    wide: number,
    tall: number,
    now: number
  ) {
    const { angles: a, body, flinch } = this;
    const joint = (name: JointName) => this.joints.get(name)!.rotation;
    const jolt = flinch * Math.sin(now / 16);
    body.position.set(x + 1.8 * jolt, -y, z + a.rise + 5 * flinch);
    body.rotation.z = facing;
    body.scale.set(wide, tall, wide);
    body.visible = wide > 0.01;
    joint("hips").set(a.lean * 0.3, 0, a.sway);
    // (touché : rejeté en arrière, les bras ouverts, la tête qui part)
    joint("torso").set(a.lean - 0.75 * flinch, a.twist, -a.sway * 0.4);
    joint("head").set(a.nod - 0.5 * flinch, a.look, -a.sway * 0.8);
    joint("armL").set(a.armL, 0, a.wideL + 0.9 * flinch);
    joint("armR").set(a.armR, 0, -a.wideR - 0.9 * flinch);
    joint("foreL").x = a.foreL;
    joint("foreR").x = a.foreR;
    joint("sabre").x = a.blade;
    for (const [k, name] of FLAMES.entries()) {
      const flame = this.joints.get(name)!;
      flame.rotation.set(
        a.lean * 0.5 + 0.16 * Math.sin(now / 210 + k * 2.2),
        0,
        0.13 * Math.sin(now / 170 + k * 1.3)
      );
      flame.scale.y = 1 + 0.14 * Math.sin(now / 95 + k * 2.6);
    }
    body.updateMatrixWorld(true);
  }
}
